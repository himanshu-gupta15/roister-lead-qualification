import { pool, query, queryOne } from "./db";
import {
  cleanCompanyName,
  cleanFirstName,
  cleanLastName,
  emailMatchesCompany,
  isPersonalEmail,
} from "./cleaning";
import { companyProfile, type RawRow } from "./fields";
import { classifyCompanies, classifyTitles, generatePrompts, type Classification } from "./llm";

/*
 * The pipeline is a small state machine stored on the campaign row:
 *
 *   clean -> prompts -> company_fit -> title_fit -> finalize -> done
 *
 * `advance()` does as much work as it can inside a time budget and then returns.
 * Every batch is committed before the next one starts, so a crash, a timeout or a pause
 * only loses the batch that was in flight. Calling `advance()` again picks up from there.
 * A short lease on the campaign row stops two callers from working on the same campaign at once.
 */

export const STAGES = ["import", "clean", "prompts", "company_fit", "title_fit", "finalize", "done"] as const;
export type Stage = (typeof STAGES)[number];

const COMPANIES_PER_CALL = 20;
const TITLES_PER_CALL = 40;
const PARALLEL_CALLS = Math.max(1, Number(process.env.LLM_CONCURRENCY) || 6);
const FINALIZE_CHUNK = 2000;
const LEASE_SECONDS = 120;
const MAX_FAILS = 5;

export type AdvanceResult = { ran: boolean; stage: string; status: string; error?: string };

export async function advance(campaignId: string, budgetMs = 40_000): Promise<AdvanceResult> {
  const started = Date.now();
  const timeLeft = () => budgetMs - (Date.now() - started);

  const campaign = await queryOne(
    `update campaigns set lease_until = now() + make_interval(secs => $2)
      where id = $1 and status = 'processing' and (lease_until is null or lease_until < now())
      returning *`,
    [campaignId, LEASE_SECONDS],
  );
  if (!campaign) {
    const c = await queryOne(`select stage, status from campaigns where id = $1`, [campaignId]);
    return { ran: false, stage: c?.stage, status: c?.status };
  }

  let stage: Stage = campaign.stage;
  try {
    while (stage !== "done") {
      // LLM stages need room for a full batch; the cheap SQL stages don't
      const needed = stage === "company_fit" || stage === "title_fit" || stage === "prompts" ? 25_000 : 5_000;
      if (timeLeft() < needed) break;

      // stop between batches if the user paused
      const fresh = await queryOne(`select status from campaigns where id = $1`, [campaignId]);
      if (fresh?.status !== "processing") break;

      const finished = await runStep(campaignId, stage, timeLeft);
      if (finished) {
        stage = STAGES[STAGES.indexOf(stage) + 1];
        await query(
          `update campaigns set stage = $2, updated_at = now(),
             status = case when $2 = 'done' then 'completed' else status end,
             completed_at = case when $2 = 'done' then now() else completed_at end
           where id = $1`,
          [campaignId, stage],
        );
      }
    }
    await query(`update campaigns set fail_count = 0, last_error = null, lease_until = null where id = $1`, [
      campaignId,
    ]);
    return { ran: true, stage, status: stage === "done" ? "completed" : "processing" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[pipeline] campaign ${campaignId} stage ${stage}:`, err);
    const row = await queryOne(
      `update campaigns set last_error = $2, fail_count = fail_count + 1, lease_until = null,
         status = case when fail_count + 1 >= $3 then 'failed' else status end, updated_at = now()
       where id = $1 returning status`,
      [campaignId, message, MAX_FAILS],
    );
    return { ran: true, stage, status: row?.status ?? "processing", error: message };
  }
}

/** Runs one unit of work for a stage. Returns true when the stage is complete. */
async function runStep(campaignId: string, stage: Stage, timeLeft: () => number): Promise<boolean> {
  switch (stage) {
    case "import":
      return true;
    case "clean":
      await preprocess(campaignId);
      return true;
    case "prompts":
      await ensurePrompts(campaignId);
      return true;
    case "company_fit":
      return companyFitBatch(campaignId);
    case "title_fit":
      return titleFitBatch(campaignId);
    case "finalize":
      return finalizeChunk(campaignId, timeLeft);
    default:
      return true;
  }
}

// ------------------------------------------------------------------ 1. preprocessing

/** Blank, malformed and duplicate e-mail checks. Done in SQL so it is a few statements regardless of size. */
async function preprocess(campaignId: string) {
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query(
      `update leads set preprocess_status = null, company_fit = null, company_reason = null,
         title_fit = null, title_reason = null, check_status = null, final_status = null
       where campaign_id = $1`,
      [campaignId],
    );
    await client.query(
      `update leads set preprocess_status = 'blank_email', final_status = 'blank_email'
       where campaign_id = $1 and coalesce(email_norm, '') = ''`,
      [campaignId],
    );
    // same rule as isValidEmail() in lib/cleaning.ts
    await client.query(
      `update leads set preprocess_status = 'malformed_email', final_status = 'malformed_email'
       where campaign_id = $1 and preprocess_status is null
         and not (length(email_norm) <= 254 and email_norm ~ $2)`,
      [
        campaignId,
        "^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,24}$",
      ],
    );
    // keep the first occurrence of each address
    await client.query(
      `update leads l set preprocess_status = 'duplicate_email', final_status = 'duplicate_email'
       from (
         select id, row_number() over (partition by email_norm order by row_number) as rn
         from leads where campaign_id = $1 and preprocess_status is null
       ) d
       where l.id = d.id and d.rn > 1`,
      [campaignId],
    );
    await client.query(
      `update leads set preprocess_status = 'ok' where campaign_id = $1 and preprocess_status is null`,
      [campaignId],
    );
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

// ------------------------------------------------------------------ 2. prompts

async function ensurePrompts(campaignId: string) {
  const c = await queryOne(`select icp_text, company_prompt, title_prompt from campaigns where id = $1`, [campaignId]);
  if (c.company_prompt && c.title_prompt) return;
  if (!c.icp_text) throw new Error("No ICP text available to generate prompts from");
  const prompts = await generatePrompts(c.icp_text);
  await query(
    `update campaigns set company_prompt = coalesce(company_prompt, $2), title_prompt = coalesce(title_prompt, $3)
     where id = $1`,
    [campaignId, prompts.company_fit_prompt, prompts.title_fit_prompt],
  );
}

// ------------------------------------------------------------------ 3. company fit

async function runInChunks<T>(items: T[], size: number, fn: (chunk: T[]) => Promise<void>) {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  await Promise.all(chunks.map(fn));
}

/**
 * Ask the model, then ask once more for anything it skipped. If something is still missing
 * it is recorded as no_fit so the job can't loop forever on one record.
 */
async function classifyAll(
  classify: (items: { id: string; text: string }[]) => Promise<Classification[]>,
  items: { id: string; text: string }[],
) {
  const results = new Map<string, Classification>();
  for (const r of await classify(items)) results.set(r.id, r);
  const missing = items.filter((i) => !results.has(i.id));
  if (missing.length) {
    for (const r of await classify(missing)) results.set(r.id, r);
  }
  return items.map(
    (i) => results.get(i.id) ?? { id: i.id, verdict: "no_fit" as const, reason: "No verdict returned by the model" },
  );
}

async function companyFitBatch(campaignId: string): Promise<boolean> {
  const { company_prompt } = await queryOne(`select company_prompt from campaigns where id = $1`, [campaignId]);

  // one representative row per company that has no verdict yet
  const pending = await query<{ company_key: string; raw: RawRow }>(
    `select distinct on (l.company_key) l.company_key, l.raw
       from leads l
      where l.campaign_id = $1 and l.preprocess_status = 'ok'
        and not exists (select 1 from company_verdicts v where v.campaign_id = $1 and v.company_key = l.company_key)
      order by l.company_key, l.row_number
      limit $2`,
    [campaignId, COMPANIES_PER_CALL * PARALLEL_CALLS],
  );

  if (pending.length === 0) {
    await query(
      `update leads l set company_fit = v.verdict, company_reason = v.reason,
         final_status = case when v.verdict = 'fit' then null else 'company_no_fit' end
       from company_verdicts v
       where l.campaign_id = $1 and l.preprocess_status = 'ok'
         and v.campaign_id = $1 and v.company_key = l.company_key`,
      [campaignId],
    );
    return true;
  }

  await runInChunks(pending, COMPANIES_PER_CALL, async (chunk) => {
    const items = chunk.map((p, i) => ({ id: `c${i + 1}`, text: companyProfile(p.raw) }));
    const verdicts = await classifyAll((batch) => classifyCompanies(company_prompt, batch), items);
    await saveVerdicts(
      "company_verdicts",
      "company_key",
      campaignId,
      verdicts.map((v, i) => ({ key: chunk[i].company_key, verdict: v.verdict, reason: v.reason })),
    );
  });
  return false;
}

// ------------------------------------------------------------------ 4. title fit

async function titleFitBatch(campaignId: string): Promise<boolean> {
  const { title_prompt } = await queryOne(`select title_prompt from campaigns where id = $1`, [campaignId]);

  const pending = await query<{ title_key: string; title: string }>(
    `select distinct on (l.title_key) l.title_key, l.title
       from leads l
      where l.campaign_id = $1 and l.company_fit = 'fit'
        and not exists (select 1 from title_verdicts v where v.campaign_id = $1 and v.title_key = l.title_key)
      order by l.title_key, l.row_number
      limit $2`,
    [campaignId, TITLES_PER_CALL * PARALLEL_CALLS],
  );

  if (pending.length === 0) {
    await query(
      `update leads l set title_fit = v.verdict, title_reason = v.reason,
         final_status = case when v.verdict = 'fit' then null else 'title_no_fit' end
       from title_verdicts v
       where l.campaign_id = $1 and l.company_fit = 'fit'
         and v.campaign_id = $1 and v.title_key = l.title_key`,
      [campaignId],
    );
    return true;
  }

  await runInChunks(pending, TITLES_PER_CALL, async (chunk) => {
    const items = chunk.map((p, i) => ({ id: `t${i + 1}`, text: `Job title: ${p.title || "(blank)"}` }));
    const verdicts = await classifyAll((batch) => classifyTitles(title_prompt, batch), items);
    await saveVerdicts(
      "title_verdicts",
      "title_key",
      campaignId,
      verdicts.map((v, i) => ({ key: chunk[i].title_key, verdict: v.verdict, reason: v.reason })),
    );
  });
  return false;
}

async function saveVerdicts(
  table: "company_verdicts" | "title_verdicts",
  keyColumn: "company_key" | "title_key",
  campaignId: string,
  rows: { key: string; verdict: string; reason: string }[],
) {
  await query(
    `insert into ${table} (campaign_id, ${keyColumn}, verdict, reason)
     select $1, x.key, x.verdict, x.reason
       from jsonb_to_recordset($2::jsonb) as x(key text, verdict text, reason text)
     on conflict (campaign_id, ${keyColumn}) do update set verdict = excluded.verdict, reason = excluded.reason`,
    [campaignId, JSON.stringify(rows)],
  );
}

// ------------------------------------------------------------------ 5. post-fit checks + final list

async function finalizeChunk(campaignId: string, timeLeft: () => number): Promise<boolean> {
  while (timeLeft() > 3_000) {
    const rows = await query(
      `select id, email_norm, first_name, last_name, company_name, company_domain
         from leads
        where campaign_id = $1 and title_fit = 'fit' and check_status is null
        order by id limit $2`,
      [campaignId, FINALIZE_CHUNK],
    );
    if (rows.length === 0) break;

    const updates = rows.map((r) => {
      let check = "ok";
      if (isPersonalEmail(r.email_norm, r.company_domain)) check = "personal_email";
      else if (!emailMatchesCompany(r.email_norm, r.company_domain, r.company_name)) check = "domain_mismatch";
      return {
        id: r.id,
        check,
        first: cleanFirstName(r.first_name),
        last: cleanLastName(r.last_name),
        company: cleanCompanyName(r.company_name),
      };
    });

    await query(
      `update leads l set check_status = x.check,
         final_status = case when x.check = 'ok' then 'qualified' else x.check end,
         clean_first_name = x.first, clean_last_name = x.last, clean_company_name = x.company
       from jsonb_to_recordset($2::jsonb) as x(id bigint, "check" text, first text, last text, company text)
       where l.campaign_id = $1 and l.id = x.id`,
      [campaignId, JSON.stringify(updates)],
    );
  }

  const remaining = await queryOne(
    `select count(*)::int as n from leads where campaign_id = $1 and title_fit = 'fit' and check_status is null`,
    [campaignId],
  );
  if (remaining.n > 0) return false;

  // save the final list together with the prompts that produced it
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query(`delete from qualified_leads where campaign_id = $1`, [campaignId]);
    await client.query(
      `insert into qualified_leads (campaign_id, lead_id, first_name, last_name, email, title, company_name,
                                    company_domain, company_reason, title_reason)
       select campaign_id, id, clean_first_name, clean_last_name, email_norm, title, clean_company_name,
              company_domain, company_reason, title_reason
         from leads where campaign_id = $1 and final_status = 'qualified'
        order by row_number`,
      [campaignId],
    );
    await client.query(
      `update campaigns set used_company_prompt = company_prompt, used_title_prompt = title_prompt where id = $1`,
      [campaignId],
    );
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
  return true;
}

// ------------------------------------------------------------------ controls

export async function startProcessing(campaignId: string) {
  await query(
    `update campaigns set status = 'processing', stage = 'clean', fail_count = 0, last_error = null, updated_at = now()
     where id = $1 and status = 'importing'`,
    [campaignId],
  );
}

export async function pause(campaignId: string) {
  await query(`update campaigns set status = 'paused', updated_at = now() where id = $1 and status = 'processing'`, [
    campaignId,
  ]);
}

export async function resume(campaignId: string) {
  await query(
    `update campaigns set status = 'processing', fail_count = 0, last_error = null, lease_until = null, updated_at = now()
     where id = $1 and status in ('paused', 'failed')`,
    [campaignId],
  );
}

/** Re-run fit checks with the current (possibly edited) prompts. Preprocessing results are kept. */
export async function rerunFit(campaignId: string, scope: "all" | "title") {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const c = await client.query(`select status from campaigns where id = $1 for update`, [campaignId]);
    if (!c.rows[0] || c.rows[0].status === "importing") throw new Error("Campaign is not ready to re-run");

    await client.query(`delete from qualified_leads where campaign_id = $1`, [campaignId]);
    await client.query(`delete from title_verdicts where campaign_id = $1`, [campaignId]);
    if (scope === "all") {
      await client.query(`delete from company_verdicts where campaign_id = $1`, [campaignId]);
      await client.query(
        `update leads set company_fit = null, company_reason = null, title_fit = null, title_reason = null,
           check_status = null, final_status = null
         where campaign_id = $1 and preprocess_status = 'ok'`,
        [campaignId],
      );
    } else {
      await client.query(
        `update leads set title_fit = null, title_reason = null, check_status = null, final_status = null
         where campaign_id = $1 and company_fit = 'fit'`,
        [campaignId],
      );
    }
    await client.query(
      `update campaigns set status = 'processing', stage = $2, completed_at = null, fail_count = 0,
         last_error = null, lease_until = null, updated_at = now()
       where id = $1`,
      [campaignId, scope === "all" ? "company_fit" : "title_fit"],
    );
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
