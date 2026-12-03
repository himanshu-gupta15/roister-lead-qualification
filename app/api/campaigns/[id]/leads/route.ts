import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const STATUSES = new Set([
  "qualified", "blank_email", "malformed_email", "duplicate_email",
  "company_no_fit", "title_no_fit", "personal_email", "domain_mismatch",
]);

export async function GET(req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const companyFit = url.searchParams.get("companyFit");
    const titleFit = url.searchParams.get("titleFit");
    const status = url.searchParams.get("status");
    const search = url.searchParams.get("q")?.trim();

    const where = ["campaign_id = $1"];
    const params: unknown[] = [id];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace("?", `$${params.length}`));
    };
    if (companyFit === "fit" || companyFit === "no_fit") add("company_fit = ?", companyFit);
    if (titleFit === "fit" || titleFit === "no_fit") add("title_fit = ?", titleFit);
    if (status && STATUSES.has(status)) add("final_status = ?", status);
    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      where.push(`(email_norm ilike ${p} or company_name ilike ${p} or title ilike ${p})`);
    }

    const whereSql = where.join(" and ");
    const { n } = await queryOne(`select count(*)::int as n from leads where ${whereSql}`, params);
    const rows = await query(
      `select id, row_number, email, first_name, last_name, title, company_name, company_domain,
              clean_first_name, clean_last_name, clean_company_name,
              company_fit, company_reason, title_fit, title_reason, preprocess_status, check_status, final_status
         from leads where ${whereSql}
        order by row_number
        limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
      params,
    );
    return NextResponse.json({ total: n, page, pageSize: PAGE_SIZE, rows });
  } catch (err) {
    return serverError(err);
  }
}
