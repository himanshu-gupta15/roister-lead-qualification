create extension if not exists pgcrypto;

create table if not exists campaigns (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  status          text not null default 'importing',  -- importing | processing | paused | completed | failed
  stage           text not null default 'import',     -- import | clean | prompts | company_fit | title_fit | finalize | done
  csv_filename    text,
  icp_filename    text,
  icp_text        text,
  company_prompt  text,
  title_prompt    text,
  used_company_prompt text,
  used_title_prompt   text,
  import_errors_count int not null default 0,
  last_error      text,
  fail_count      int not null default 0,
  lease_until     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  completed_at    timestamptz
);

create table if not exists leads (
  id               bigserial primary key,
  campaign_id      uuid not null references campaigns(id) on delete cascade,
  row_number       int not null,
  raw              jsonb not null,
  email            text,
  email_norm       text,
  first_name       text,
  last_name        text,
  title            text,
  title_key        text,
  company_name     text,
  company_key      text,
  company_domain   text,
  preprocess_status text,   -- ok | blank_email | malformed_email | duplicate_email
  company_fit      text,    -- fit | no_fit
  company_reason   text,
  title_fit        text,
  title_reason     text,
  check_status     text,    -- ok | personal_email | domain_mismatch
  clean_first_name text,
  clean_last_name  text,
  clean_company_name text,
  final_status     text     -- qualified, or the reason the lead was dropped
);

create unique index if not exists leads_campaign_row on leads (campaign_id, row_number);
create index if not exists leads_campaign_company on leads (campaign_id, company_key) where preprocess_status = 'ok';
create index if not exists leads_campaign_title on leads (campaign_id, title_key) where company_fit = 'fit';
create index if not exists leads_campaign_final on leads (campaign_id, final_status);

create table if not exists import_errors (
  id          bigserial primary key,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  row_number  int,
  message     text not null,
  raw         text
);
create index if not exists import_errors_campaign on import_errors (campaign_id);

-- one verdict per unique company / title in a campaign, so each is only sent to the LLM once
create table if not exists company_verdicts (
  campaign_id uuid not null references campaigns(id) on delete cascade,
  company_key text not null,
  verdict     text not null,
  reason      text,
  primary key (campaign_id, company_key)
);

create table if not exists title_verdicts (
  campaign_id uuid not null references campaigns(id) on delete cascade,
  title_key   text not null,
  verdict     text not null,
  reason      text,
  primary key (campaign_id, title_key)
);

-- the final list, written once the pipeline finishes
create table if not exists qualified_leads (
  id            bigserial primary key,
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  lead_id       bigint not null references leads(id) on delete cascade,
  first_name    text,
  last_name     text,
  email         text,
  title         text,
  company_name  text,
  company_domain text,
  company_reason text,
  title_reason  text,
  created_at    timestamptz not null default now()
);
create index if not exists qualified_leads_campaign on qualified_leads (campaign_id, id);
