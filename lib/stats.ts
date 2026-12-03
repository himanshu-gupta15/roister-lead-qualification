import { query, queryOne } from "./db";

export type CampaignStats = {
  total: number;
  blankEmail: number;
  malformedEmail: number;
  duplicateEmail: number;
  afterCleaning: number;
  companyFit: number;
  companyNoFit: number;
  companiesTotal: number;
  companiesScored: number;
  titleFit: number;
  titleNoFit: number;
  titlesTotal: number;
  titlesScored: number;
  personalEmail: number;
  domainMismatch: number;
  qualified: number;
  importErrors: number;
};

export async function getStats(campaignId: string): Promise<CampaignStats> {
  const s = await queryOne(
    `select
       count(*)::int as total,
       count(*) filter (where preprocess_status = 'blank_email')::int as blank_email,
       count(*) filter (where preprocess_status = 'malformed_email')::int as malformed_email,
       count(*) filter (where preprocess_status = 'duplicate_email')::int as duplicate_email,
       count(*) filter (where preprocess_status = 'ok')::int as after_cleaning,
       count(*) filter (where company_fit = 'fit')::int as company_fit,
       count(*) filter (where company_fit = 'no_fit')::int as company_no_fit,
       count(distinct company_key) filter (where preprocess_status = 'ok')::int as companies_total,
       count(*) filter (where title_fit = 'fit')::int as title_fit,
       count(*) filter (where title_fit = 'no_fit')::int as title_no_fit,
       count(distinct title_key) filter (where company_fit = 'fit')::int as titles_total,
       count(*) filter (where check_status = 'personal_email')::int as personal_email,
       count(*) filter (where check_status = 'domain_mismatch')::int as domain_mismatch,
       count(*) filter (where final_status = 'qualified')::int as qualified
     from leads where campaign_id = $1`,
    [campaignId],
  );
  const [v] = await query(
    `select
       (select count(*)::int from company_verdicts where campaign_id = $1) as companies_scored,
       (select count(*)::int from title_verdicts where campaign_id = $1) as titles_scored,
       (select import_errors_count from campaigns where id = $1) as import_errors`,
    [campaignId],
  );
  return {
    total: s.total,
    blankEmail: s.blank_email,
    malformedEmail: s.malformed_email,
    duplicateEmail: s.duplicate_email,
    afterCleaning: s.after_cleaning,
    companyFit: s.company_fit,
    companyNoFit: s.company_no_fit,
    companiesTotal: s.companies_total,
    companiesScored: Math.min(v.companies_scored, s.companies_total),
    titleFit: s.title_fit,
    titleNoFit: s.title_no_fit,
    titlesTotal: s.titles_total,
    titlesScored: v.titles_scored,
    personalEmail: s.personal_email,
    domainMismatch: s.domain_mismatch,
    qualified: s.qualified,
    importErrors: v.import_errors ?? 0,
  };
}
