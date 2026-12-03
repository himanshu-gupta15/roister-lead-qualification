// Generates fictional demo data: sample-data/dummy-leads.csv and sample-data/dummy-icp.pdf.
// Every company, person and domain here is made up. Run: npm run data:generate

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = join(__dirname, "..", "sample-data");

// small seeded RNG so the output is the same on every run
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

export const HEADER = [
  "First Name", "Last Name", "Full Name", "Title", "Organization", "Email", "Business Status", "Domain Settings",
  "Mobile Phone", "Location", "Country", "State", "City", "Seniority", "Department", "LinkedIn", "Last Updated",
  "AI Ark People ID", "Company Name", "Company Name for Emails", "Company Employee Count", "Company Size",
  "Company Total headcount growth (12 months)", "Company Industry", "Company Industry Tags",
  "Company Product and Services", "Company Description", "Company SEO Description", "Company Website",
  "Company LinkedIn", "Company LinkedIn Followers", "Company X (Twitter)", "Company Facebook", "Company Instagram",
  "Company Type", "Company Number Of Locations", "Company Location", "Company Country", "Company State",
  "Company City", "Company Primary Phone", "Company Founding Year", "Company Annual Revenue",
  "Company Total Funding", "Company Last Funding Type", "Company Last Funding Amount", "Company Last Funding Date",
  "Company AI Ark account ID", "Company Last Updated",
];

type Company = {
  name: string;
  domain: string;
  industry: string;
  tags: string;
  description: string;
  range: string;
  size: number;
  country: string;
  state: string;
  city: string;
};

const PLACES: [country: string, state: string, city: string][] = [
  ["United States", "Texas", "Austin"],
  ["United States", "New York", "New York"],
  ["United States", "California", "San Diego"],
  ["United States", "Illinois", "Chicago"],
  ["Canada", "Ontario", "Toronto"],
  ["United Kingdom", "England", "Manchester"],
  ["Germany", "Berlin", "Berlin"],
  ["Netherlands", "North Holland", "Amsterdam"],
  ["India", "Karnataka", "Bengaluru"],
  ["Australia", "New South Wales", "Sydney"],
];

const SEGMENTS = [
  { industry: "business consulting and services", tags: "consulting, market research, strategy", what: "market research and strategy consulting firm" },
  { industry: "market research", tags: "market research, analytics, surveys", what: "market insights agency running surveys and competitor research" },
  { industry: "software development", tags: "saas, b2b software, cloud", what: "B2B SaaS platform for operations teams" },
  { industry: "it services and it consulting", tags: "cloud infrastructure, devops, kubernetes", what: "cloud infrastructure and DevOps consultancy" },
  { industry: "advertising services", tags: "marketing agency, paid media, seo", what: "performance marketing agency" },
  { industry: "wholesale", tags: "manufacturing, distribution, wholesale", what: "industrial parts manufacturer and wholesaler" },
  { industry: "construction", tags: "construction, contracting", what: "commercial construction contractor" },
  { industry: "restaurants", tags: "food and beverage, hospitality", what: "regional restaurant group" },
];

const RANGES: [string, number, number][] = [
  ["11-50", 12, 49],
  ["51-200", 55, 195],
  ["51-200", 60, 190],
  ["201-500", 210, 480],
  ["1001-5000", 1200, 4800],
];

const NAME_A = ["Bright", "North", "Lumen", "Cobalt", "Harbor", "Summit", "Atlas", "Juniper", "Clearwater", "Redwood",
  "Silverline", "Kestrel", "Orchid", "Granite", "Beacon", "Meridian", "Pioneer", "Copper", "Vantage", "Willow"];
const NAME_B = ["Insights", "Analytics", "Partners", "Cloud", "Labs", "Strategy", "Research", "Systems", "Works", "Group"];
const SUFFIXES = ["", "", "", " Inc", " Inc.", ", LLC", " LLC", " Ltd.", " Ltd", " Corp", " Co.", " GmbH", " B.V."];
const TAGLINES = ["", "", "", "", "", " - Powered by AI", " | Growth Partners", " - Since 1998"];

function makeCompanies(n: number): Company[] {
  const out: Company[] = [];
  const used = new Set<string>();
  while (out.length < n) {
    const base = `${pick(NAME_A)}${rand() < 0.5 ? "" : " "}${pick(NAME_B)}`;
    const slug = base.toLowerCase().replace(/[^a-z]/g, "");
    if (used.has(slug)) continue;
    used.add(slug);
    const seg = pick(SEGMENTS);
    const [range, lo, hi] = pick(RANGES);
    const [country, state, city] = pick(PLACES);
    const tld = country === "United Kingdom" ? "co.uk" : country === "Germany" ? "de" : pick(["com", "com", "io", "co"]);
    out.push({
      name: `${base}${pick(SUFFIXES)}${pick(TAGLINES)}`,
      domain: `${slug}.${tld}`,
      industry: seg.industry,
      tags: seg.tags,
      description: `${base} is a ${seg.what} based in ${city}, serving mid-market clients.`,
      range,
      size: Math.round(lo + rand() * (hi - lo)),
      country,
      state,
      city,
    });
  }
  // a few hand-written names that exercise the cleaning rules
  const extras: [string, string][] = [
    ["KSC, Inc (Keystone Strategy Consulting)", "keystonestrategy.com"],
    ["Pinewood Market Research Pte Ltd", "pinewoodresearch.com"],
    ["Orbit Advisory Co., Ltd.", "orbitadvisory.com"],
    ["Tandem Insights L.L.C.", "tandeminsights.com"],
  ];
  for (const [name, domain] of extras) {
    out.push({
      name, domain, industry: "business consulting and services", tags: "consulting, market research",
      description: "Independent market research and consulting firm.", range: "51-200", size: 120,
      country: "United States", state: "Massachusetts", city: "Boston",
    });
  }
  return out;
}

const FIRST = ["Olivia", "Liam", "Emma", "Noah", "Ava", "Ethan", "Sophia", "Mason", "Mia", "Lucas", "Amelia", "Arjun",
  "Priya", "Daniel", "Chloe", "Mateo", "Hannah", "Omar", "Grace", "Leo", "Isla", "Ravi", "Nora", "Felix"];
const LAST = ["Carter", "Nguyen", "Patel", "Schmidt", "Brooks", "Rivera", "Kim", "Walsh", "Moreau", "Okafor", "Reyes",
  "Lindqvist", "Hughes", "Sato", "Bennett", "Kowalski", "Fischer", "Mehta", "Doyle", "Santos"];
const TITLES = [
  "Chief Marketing Officer", "Director of Sales", "VP of Strategy", "Sales Manager", "Regional Sales Manager",
  "Head of Marketing", "VP Sales", "Director of Business Development", "Marketing Manager", "Senior Sales Manager",
  "Software Engineer", "Engineering Manager", "HR Generalist", "Office Administrator", "Accountant",
  "Sales Development Representative", "Customer Support Specialist", "Chief Financial Officer",
];

function row(values: Record<string, string>) {
  return HEADER.map((h) => values[h] ?? "");
}

function makeLeads(companies: Company[], n: number): string[][] {
  const rows: string[][] = [];
  for (let i = 0; i < n; i++) {
    const c = pick(companies);
    const first = pick(FIRST);
    const last = pick(LAST);
    const title = pick(TITLES);
    const local = rand() < 0.5 ? `${first}.${last}` : `${first[0]}${last}`;
    rows.push(
      row({
        "First Name": first,
        "Last Name": last,
        "Full Name": `${first} ${last}`,
        Title: title,
        Organization: c.name,
        Email: `${local.toLowerCase()}${i}@${c.domain}`,
        Location: `${c.city}, ${c.country}`,
        Country: c.country,
        State: c.state,
        City: c.city,
        Seniority: /chief|vp/i.test(title) ? "c_suite" : /director|head/i.test(title) ? "director" : "manager",
        "Company Name": c.name,
        "Company Name for Emails": c.name,
        "Company Employee Count": c.range,
        "Company Size": String(c.size),
        "Company Industry": c.industry,
        "Company Industry Tags": c.tags,
        "Company Description": c.description,
        "Company Website": `https://www.${c.domain}`,
        "Company Location": `${c.city}, ${c.state}, ${c.country}`,
        "Company Country": c.country,
        "Company State": c.state,
        "Company City": c.city,
        "Company Type": "Privately Held",
      }),
    );
  }

  // edge cases for the preprocessing and post-fit checks
  const fit = companies.find((c) => c.range === "51-200" && /United States|Canada/.test(c.country)) ?? companies[0];
  const base = (first: string, last: string, email: string, extra: Record<string, string> = {}) =>
    row({
      "First Name": first, "Last Name": last, "Full Name": `${first} ${last}`, Title: "Director of Sales",
      "Company Name": fit.name, Organization: fit.name, Email: email, "Company Employee Count": fit.range,
      "Company Size": String(fit.size), "Company Industry": fit.industry, "Company Description": fit.description,
      "Company Website": `https://${fit.domain}`, "Company Country": fit.country, "Company Location": fit.country,
      ...extra,
    });
  const [label] = fit.domain.split(".");
  rows.push(
    base("Blank", "Email", ""),
    base("Blank", "Spaces", "   "),
    base("Bad", "Format", "not-an-email"),
    base("Bad", "Domain", "someone@nodomain"),
    base("Double", "At", "a@@b.com"),
    base("Dupe", "One", `dupe@${fit.domain}`),
    base("Dupe", "Two", `  DUPE@${fit.domain.toUpperCase()}  `),
    base("Personal", "Gmail", "personal.lead@gmail.com"),
    base("Personal", "Outlook", "someone@outlook.com"),
    base("Other", "Domain", "lead@completely-unrelated.com"),
    base("Different", "Tld", `tld.variant@${label}.net`),
    base("Dr. Mary Ann", "Prefix", `mary.prefix@${fit.domain}`),
    base("Prof. John", "Prefix", `john.prefix@${fit.domain}`),
    base("Sara 🚀", "Emoji", `sara.emoji@${fit.domain}`),
    base("Ms Jane", "Prefix", `jane.prefix@${fit.domain}`),
  );
  return rows;
}

function csv(rows: string[][]) {
  const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

// ---------------------------------------------------------------- tiny single-page PDF writer

export const DUMMY_ICP = `Demo Co - Ideal Customer Profile (fictional)

ICP SUMMARY
Company: Demo Co, an outbound sales automation platform for B2B teams.
Best-fit segments: Market Research & Consulting Firms, SaaS Companies, Marketing Agencies.

SEGMENT: Market Research & Consulting Firms
Description: Firms offering market insights, research and consulting services.
Industry: Professional Services. Niche: Consulting. Sub-niche: Market Research & Consulting.
Pains: High SDR costs; manual lead qualification; low-quality leads.

FIRMOGRAPHICS
Headcount: 51-100, 101-200
Target location: North America, Europe

DECISION MAKERS
Primary buyer titles: Chief Marketing Officer, Director of Sales
Secondary buyer titles: VP of Strategy, Sales Manager

SIGNALS
Positive: goal to cut costs; expanding sales efforts.
Negative: growing in-house SDR team; recently moved to a new platform.
Disqualifying: no budget for tech investments; relies solely on inbound marketing.`;

function pdf(text: string) {
  const esc = (s: string) => s.replace(/[\\()]/g, (m) => `\\${m}`);
  const lines = text.split("\n");
  const content = [
    "BT", "/F1 11 Tf", "14 TL", "50 790 Td",
    ...lines.map((l, i) => (i === 0 ? `(${esc(l)}) Tj` : `T* (${esc(l)}) Tj`)),
    "ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

export function generateDummyLeads(count = 400) {
  const companies = makeCompanies(60);
  return [HEADER, ...makeLeads(companies, count)];
}

if (require.main === module) {
  mkdirSync(OUT, { recursive: true });
  const rows = generateDummyLeads(400);
  writeFileSync(join(OUT, "dummy-leads.csv"), csv(rows));
  writeFileSync(join(OUT, "dummy-icp.pdf"), pdf(DUMMY_ICP));
  console.log(`Wrote ${rows.length - 1} leads and the ICP to sample-data/`);
}
