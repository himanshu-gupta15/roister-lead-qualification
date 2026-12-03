import { NextResponse } from "next/server";
import { pause, rerunFit, resume } from "@/lib/pipeline";
import { getCampaign } from "@/lib/campaigns";
import { badRequest, campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export async function POST(req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    const { action, scope } = await req.json();
    if (action === "pause") await pause(id);
    else if (action === "resume") await resume(id);
    else if (action === "rerun") await rerunFit(id, scope === "title" ? "title" : "all");
    else return badRequest("Unknown action");
    return NextResponse.json(await getCampaign(id));
  } catch (err) {
    return serverError(err);
  }
}
