// Loads demo campaigns built from fictional data, so the dashboard has something to show.
// Uses the real pipeline with the offline keyword classifier (no API key needed).
// Run: npm run db:seed   (re-running replaces the previous demo campaigns)

process.env.LLM_PROVIDER = "mock";

import { query, queryOne, pool } from "../lib/db";
import { importChunk } from "../lib/importer";
import { advance, startProcessing } from "../lib/pipeline";
import { DUMMY_ICP, generateDummyLeads } from "./generate-dummy";

const COMPANY_PROMPT = `You decide whether a company matches Demo Co's ICP.

Fit when ALL of these hold:
- Segment: market research & consulting firms, B2B SaaS companies, or marketing agencies.
- Headcount: roughly 51-200 employees (accept 11-50 and 201-500 as borderline only if the segment is a strong match).
- Location: North America or Europe.

No fit when:
- The industry is unrelated (construction, restaurants, retail, etc.).
- Headcount is above 500.
- Located outside North America / Europe.
- There is not enough data to judge.`;

const TITLE_PROMPT = `You decide whether a job title is a relevant buyer for Demo Co.

Fit:
- Primary: Chief Marketing Officer, Director of Sales.
- Secondary: VP of Strategy, Sales Manager.
- Close variants: Head of Marketing, VP Sales, Regional / Senior Sales Manager, Director of Business Development.

No fit:
- Engineering, finance, HR, support and admin roles.
- Individual contributors such as SDRs and coordinators.`;

const DEMOS = [
  { name: "Demo – Market Research & Consulting", rows: 400 },
  { name: "Demo – SaaS & Agencies (large list)", rows: 3000 },
];

async function seedOne(name: string, count: number) {
  const [header, ...data] = generateDummyLeads(count);
  const c = await queryOne(
    `insert into campaigns (name, csv_filename, icp_filename, icp_text, company_prompt, title_prompt)
     values ($1, 'dummy-leads.csv', 'dummy-icp.pdf', $2, $3, $4) returning id`,
    [name, DUMMY_ICP, COMPANY_PROMPT, TITLE_PROMPT],
  );
  const rows = data.map((values, i) => ({
    rowNumber: i + 1,
    data: Object.fromEntries(header.map((h, j) => [h, values[j]])),
  }));
  for (let i = 0; i < rows.length; i += 1000) {
    await importChunk(c.id, { rows: rows.slice(i, i + 1000), errors: [] });
  }
  await importChunk(c.id, { rows: [], errors: [{ rowNumber: rows.length + 1, message: "TooFewFields: Too few fields: expected 49 fields but parsed 3", raw: "broken,demo,row" }] });
  await startProcessing(c.id);
  let status = "processing";
  while (status === "processing") ({ status } = await advance(c.id, 60_000));
  const s = await queryOne(`select count(*)::int as n from qualified_leads where campaign_id = $1`, [c.id]);
  console.log(`${name}: ${rows.length} leads, ${s.n} qualified (${status})`);
}

async function main() {
  await query(`delete from campaigns where name like 'Demo – %'`);
  for (const d of DEMOS) await seedOne(d.name, d.rows);
  await pool().end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
