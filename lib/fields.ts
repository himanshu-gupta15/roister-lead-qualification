// Column names in the leads CSV export. Lookup is case-insensitive and ignores extra spaces.

export type RawRow = Record<string, string>;

function lookup(row: RawRow, names: string[]): string {
  for (const name of names) {
    if (row[name] !== undefined) return String(row[name] ?? "").trim();
  }
  const wanted = names.map((n) => n.toLowerCase());
  for (const key of Object.keys(row)) {
    if (wanted.includes(key.trim().toLowerCase())) return String(row[key] ?? "").trim();
  }
  return "";
}

export const field = {
  email: (r: RawRow) => lookup(r, ["Email", "Email Address", "Work Email"]),
  firstName: (r: RawRow) => lookup(r, ["First Name", "FirstName"]),
  lastName: (r: RawRow) => lookup(r, ["Last Name", "LastName"]),
  title: (r: RawRow) => lookup(r, ["Title", "Job Title"]),
  company: (r: RawRow) => lookup(r, ["Company Name", "Organization", "Company"]),
  website: (r: RawRow) => lookup(r, ["Company Website", "Website", "Company Domain"]),
};

const COMPANY_PROFILE_FIELDS: [label: string, columns: string[], maxLen?: number][] = [
  ["Name", ["Company Name", "Organization"]],
  ["Website", ["Company Website"]],
  ["Industry", ["Company Industry"]],
  ["Industry tags", ["Company Industry Tags"], 300],
  ["Employees", ["Company Employee Count"]],
  ["Exact headcount", ["Company Size"]],
  ["Headcount growth (12m)", ["Company Total headcount growth (12 months)"]],
  ["Type", ["Company Type"]],
  ["Location", ["Company Location"]],
  ["Country", ["Company Country"]],
  ["Founded", ["Company Founding Year"]],
  ["Annual revenue", ["Company Annual Revenue"]],
  ["Total funding", ["Company Total Funding"]],
  ["Products and services", ["Company Product and Services"], 400],
  ["Description", ["Company Description", "Company SEO Description"], 700],
];

/** Compact text description of a company for the LLM. */
export function companyProfile(row: RawRow): string {
  const lines: string[] = [];
  for (const [label, columns, maxLen] of COMPANY_PROFILE_FIELDS) {
    let value = lookup(row, columns).replace(/\s+/g, " ");
    if (!value) continue;
    if (maxLen && value.length > maxLen) value = value.slice(0, maxLen) + "…";
    lines.push(`${label}: ${value}`);
  }
  if (lines.length <= 2) lines.push("(no firmographic data available)");
  return lines.join("\n");
}
