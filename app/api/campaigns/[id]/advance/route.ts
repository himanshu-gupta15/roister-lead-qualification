import { NextResponse } from "next/server";
import { advance } from "@/lib/pipeline";
import { getCampaign } from "@/lib/campaigns";
import { campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Runs the pipeline for up to ~45s (a batch already in flight may run a little over), then returns the latest state.
// The campaign page calls this in a loop while the job is processing.
export async function POST(_req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    const result = await advance(id, 45_000);
    const campaign = await getCampaign(id);
    return NextResponse.json({ result, campaign });
  } catch (err) {
    return serverError(err);
  }
}
