import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    const rows = await query(
      `select row_number, message, left(raw, 300) as raw from import_errors
        where campaign_id = $1 order by row_number nulls last, id limit 500`,
      [id],
    );
    return NextResponse.json({ rows });
  } catch (err) {
    return serverError(err);
  }
}
