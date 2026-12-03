import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { badRequest, campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export async function PUT(req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    const { companyPrompt, titlePrompt } = await req.json();
    if (typeof companyPrompt !== "string" || typeof titlePrompt !== "string") return badRequest("Both prompts are required");
    if (!companyPrompt.trim() || !titlePrompt.trim()) return badRequest("Prompts cannot be empty");
    await query(`update campaigns set company_prompt = $2, title_prompt = $3, updated_at = now() where id = $1`, [
      id,
      companyPrompt,
      titlePrompt,
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
