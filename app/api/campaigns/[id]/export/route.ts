import { query, queryOne } from "@/lib/db";
import { campaignId, notFound, type Ctx } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH = 2000;

function csvCell(value: unknown): string {
  const s = value == null ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const csvLine = (values: unknown[]) => values.map(csvCell).join(",") + "\r\n";

const QUALIFIED_COLUMNS = [
  ["First Name", "first_name"],
  ["Last Name", "last_name"],
  ["Email", "email"],
  ["Title", "title"],
  ["Company Name", "company_name"],
  ["Company Domain", "company_domain"],
  ["Company Fit Reason", "company_reason"],
  ["Title Fit Reason", "title_reason"],
] as const;

const ALL_COLUMNS = [
  ["Row", "row_number"],
  ["Email", "email"],
  ["First Name", "first_name"],
  ["Last Name", "last_name"],
  ["Clean First Name", "clean_first_name"],
  ["Clean Company Name", "clean_company_name"],
  ["Title", "title"],
  ["Company Name", "company_name"],
  ["Company Domain", "company_domain"],
  ["Company Fit", "company_fit"],
  ["Company Fit Reason", "company_reason"],
  ["Title Fit", "title_fit"],
  ["Title Fit Reason", "title_reason"],
  ["Status", "final_status"],
] as const;

/**
 * Streams the CSV in pages (keyset pagination on id) so large lists never sit in memory at once.
 * ?scope=qualified (default) exports the saved final list; ?scope=all exports every lead with its outcome.
 */
export async function GET(req: Request, ctx: Ctx) {
  const id = await campaignId(ctx);
  if (!id) return notFound();
  const campaign = await queryOne(`select name from campaigns where id = $1`, [id]);
  if (!campaign) return notFound();

  const all = new URL(req.url).searchParams.get("scope") === "all";
  const columns = all ? ALL_COLUMNS : QUALIFIED_COLUMNS;
  const table = all ? "leads" : "qualified_leads";
  const encoder = new TextEncoder();
  let lastId = 0;

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode("﻿" + csvLine(columns.map((c) => c[0]))));
    },
    async pull(controller) {
      const rows = await query(
        `select id, ${columns.map((c) => c[1]).join(", ")} from ${table}
          where campaign_id = $1 and id > $2 order by id limit ${BATCH}`,
        [id, lastId],
      );
      if (rows.length === 0) {
        controller.close();
        return;
      }
      lastId = Number(rows[rows.length - 1].id);
      controller.enqueue(encoder.encode(rows.map((r) => csvLine(columns.map((c) => r[c[1]]))).join("")));
    },
  });

  const slug = campaign.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "campaign";
  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-${all ? "all-leads" : "qualified"}.csv"`,
    },
  });
}
