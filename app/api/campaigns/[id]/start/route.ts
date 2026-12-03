import { NextResponse } from "next/server";
import { startProcessing } from "@/lib/pipeline";
import { campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export async function POST(_req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    await startProcessing(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
