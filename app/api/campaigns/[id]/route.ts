import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCampaign } from "@/lib/campaigns";
import { campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    const campaign = id && (await getCampaign(id));
    return campaign ? NextResponse.json(campaign) : notFound();
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    await query(`delete from campaigns where id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
