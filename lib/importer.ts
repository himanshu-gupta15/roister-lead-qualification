import { query, queryOne } from "./db";
import { companyKey, extractDomain, normalizeEmail, titleKey } from "./cleaning";
import { field, type RawRow } from "./fields";

export type ImportChunk = {
  rows: { rowNumber: number; data: RawRow }[];
  errors: { rowNumber: number | null; message: string; raw?: string }[];
};

/** Insert one chunk of parsed CSV rows. Rows that fail mapping are recorded as import errors. */
export async function importChunk(campaignId: string, chunk: ImportChunk) {
  const campaign = await queryOne(`select status from campaigns where id = $1`, [campaignId]);
  if (!campaign) throw new Error("Campaign not found");
  if (campaign.status !== "importing") throw new Error("Campaign is no longer accepting rows");

  const errors = [...chunk.errors];
  const leads = [];
  for (const { rowNumber, data } of chunk.rows) {
    try {
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Row is not an object");
      const website = field.website(data);
      const company = field.company(data);
      const domain = extractDomain(website);
      const email = field.email(data);
      leads.push({
        row_number: rowNumber,
        raw: data,
        email,
        email_norm: normalizeEmail(email),
        first_name: field.firstName(data),
        last_name: field.lastName(data),
        title: field.title(data),
        title_key: titleKey(field.title(data)),
        company_name: company,
        company_key: companyKey(domain, company),
        company_domain: domain,
      });
    } catch (err) {
      errors.push({ rowNumber, message: err instanceof Error ? err.message : String(err) });
    }
  }

  if (leads.length) {
    await query(
      `insert into leads (campaign_id, row_number, raw, email, email_norm, first_name, last_name, title, title_key,
                          company_name, company_key, company_domain)
       select $1, x.row_number, x.raw, x.email, x.email_norm, x.first_name, x.last_name, x.title, x.title_key,
              x.company_name, x.company_key, x.company_domain
         from jsonb_to_recordset($2::jsonb) as x(
           row_number int, raw jsonb, email text, email_norm text, first_name text, last_name text, title text,
           title_key text, company_name text, company_key text, company_domain text)
       on conflict (campaign_id, row_number) do nothing`,
      [campaignId, JSON.stringify(leads)],
    );
  }
  if (errors.length) {
    await query(
      `insert into import_errors (campaign_id, row_number, message, raw)
       select $1, x.row_number, x.message, x.raw
         from jsonb_to_recordset($2::jsonb) as x(row_number int, message text, raw text)`,
      [campaignId, JSON.stringify(errors.map((e) => ({ row_number: e.rowNumber, message: e.message, raw: e.raw ?? null })))],
    );
    await query(`update campaigns set import_errors_count = import_errors_count + $2 where id = $1`, [
      campaignId,
      errors.length,
    ]);
  }
  return { inserted: leads.length, errors: errors.length };
}
