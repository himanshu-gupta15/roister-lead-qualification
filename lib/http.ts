import { NextResponse } from "next/server";
import { isUuid } from "./campaigns";

export type Ctx = { params: Promise<{ id: string }> };

export async function campaignId(ctx: Ctx) {
  const { id } = await ctx.params;
  return isUuid(id) ? id : null;
}

export const notFound = () => NextResponse.json({ error: "Campaign not found" }, { status: 404 });
export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

export function serverError(err: unknown) {
  console.error(err);
  return NextResponse.json({ error: err instanceof Error ? err.message : "Unexpected error" }, { status: 500 });
}
