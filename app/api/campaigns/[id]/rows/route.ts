import { NextResponse } from "next/server";
import { importChunk, type ImportChunk } from "@/lib/importer";
import { badRequest, campaignId, notFound, serverError, type Ctx } from "@/lib/http";

export const maxDuration = 60;

export async function POST(req: Request, ctx: Ctx) {
  try {
    const id = await campaignId(ctx);
    if (!id) return notFound();
    const body = (await req.json()) as ImportChunk;
    if (!Array.isArray(body?.rows) || !Array.isArray(body?.errors)) return badRequest("Invalid payload");
    if (body.rows.length > 5000) return badRequest("Too many rows in one chunk");
    return NextResponse.json(await importChunk(id, body));
  } catch (err) {
    return serverError(err);
  }
}
