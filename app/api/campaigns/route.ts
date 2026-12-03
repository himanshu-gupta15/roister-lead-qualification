import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { listCampaigns } from "@/lib/campaigns";
import { badRequest, serverError } from "@/lib/http";
import { pdfToText } from "@/lib/pdf";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ campaigns: await listCampaigns() });
  } catch (err) {
    return serverError(err);
  }
}

/** Creates the campaign and stores the ICP. The CSV rows are sent afterwards in chunks. */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const name = String(form.get("name") ?? "").trim();
    const icp = form.get("icp");
    const csvFilename = String(form.get("csvFilename") ?? "").trim() || null;

    if (!name) return badRequest("Campaign name is required");
    if (!(icp instanceof File) || icp.size === 0) return badRequest("ICP PDF is required");
    if (icp.size > 4 * 1024 * 1024) return badRequest("ICP PDF must be under 4 MB");

    let icpText: string;
    try {
      icpText = await pdfToText(await icp.arrayBuffer());
    } catch {
      return badRequest("Could not read the ICP PDF");
    }
    if (icpText.length < 50) return badRequest("The ICP PDF does not contain readable text");

    const row = await queryOne(
      `insert into campaigns (name, csv_filename, icp_filename, icp_text) values ($1, $2, $3, $4) returning id`,
      [name, csvFilename, icp.name, icpText],
    );
    return NextResponse.json({ id: row.id });
  } catch (err) {
    return serverError(err);
  }
}

