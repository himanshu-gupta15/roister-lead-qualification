import { query, queryOne } from "./db";
import { getStats } from "./stats";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (id: string) => UUID_RE.test(id);

export async function listCampaigns() {
  return query(
    `select c.id, c.name, c.status, c.stage, c.created_at, c.completed_at,
            (select count(*)::int from leads l where l.campaign_id = c.id) as leads,
            (select count(*)::int from qualified_leads q where q.campaign_id = c.id) as qualified
       from campaigns c order by c.created_at desc`,
  );
}

export async function getCampaign(id: string) {
  if (!isUuid(id)) return null;
  const c = await queryOne(
    `select id, name, status, stage, csv_filename, icp_filename, icp_text, company_prompt, title_prompt,
            used_company_prompt, used_title_prompt, last_error, fail_count, created_at, updated_at, completed_at
       from campaigns where id = $1`,
    [id],
  );
  if (!c) return null;
  return { ...c, stats: await getStats(id) };
}
