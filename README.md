# roister – Lead List Qualification

Upload a leads CSV and an ICP PDF, and the app cleans the list, generates company-fit and title-fit prompts from the ICP, scores every lead with an LLM, runs post-fit data checks, and saves the final qualified list. You can export it as CSV.

**Stack:** Next.js 16 (App Router, TypeScript), PostgreSQL (Neon), Anthropic API (Claude) for prompt generation and classification.

## Running locally

Requirements: Node 20+, a Postgres database (a free Neon project works), and an Anthropic API key.

```bash
npm install
cp .env.example .env.local      # fill in DATABASE_URL and ANTHROPIC_API_KEY
npm run db:migrate              # creates the tables (safe to run again)
npm run dev                     # http://localhost:3000
```

Other scripts:

```bash
npm test          # unit tests for the cleaning / matching rules
npm run build     # production build
```

`npm run db:migrate` reads `DATABASE_URL` from the environment, so either export it first or run
`export $(cat .env.local | xargs) && npm run db:migrate`.

If you just want to click through the flow without an API key, set `LLM_PROVIDER=mock`. That swaps the LLM for simple keyword rules, so only use it for testing.

### Demo data

`sample-data/` holds a fictional leads CSV (415 rows, same 49 columns as the real export) and a one-page ICP PDF. You can upload them through **Create Campaign** to try the app. The CSV includes rows for each check: blank, malformed and duplicate emails, personal emails, a domain mismatch, a different TLD, name prefixes and emoji, and company suffixes and taglines.

```bash
npm run data:generate   # rebuild sample-data/ (deterministic)
npm run db:seed         # load two completed demo campaigns into the database
```

The seed script runs the real pipeline with the offline classifier and hand-written prompts, so it needs no API key. Re-running it replaces the earlier demo campaigns (any campaign named `Demo – …`).

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. On Neon, use the pooled connection string. |
| `ANTHROPIC_API_KEY` | yes | Used for prompt generation, company fit and title fit. |
| `LLM_MODEL` | no | Defaults to `claude-opus-5-5`. |
| `LLM_EFFORT` | no | `low` (default), `medium` or `high`. Low is enough for yes/no classification. |
| `LLM_CONCURRENCY` | no | Parallel LLM requests per processing slice (default 6). |
| `LLM_PROVIDER` | no | `anthropic` (default) or `mock`. |

## Deploying (Vercel + Neon)

1. Create a Neon project and copy the pooled connection string.
2. Run `npm run db:migrate` once with that `DATABASE_URL`.
3. Import the repo in Vercel and set `DATABASE_URL` and `ANTHROPIC_API_KEY` in the project settings.
4. Deploy. No other services are needed.

## How it works

```
Browser                                   Next.js API routes                     Postgres
───────                                   ──────────────────                     ────────
1. POST /api/campaigns (name + ICP PDF) → extract PDF text, create campaign  →  campaigns
2. parse CSV in the browser (Papa Parse,
   streamed 1 MB at a time)
   POST /rows in ~1000-row chunks       → map columns, bulk insert           →  leads, import_errors
3. POST /start                           → status = processing
4. POST /advance in a loop              → run the pipeline for ~45 s,         →  leads, *_verdicts,
   (while the page is open)                commit after every batch              qualified_leads
```

### Pipeline stages

The pipeline is a state machine stored on the campaign row (`stage` column):

| Stage | What happens |
| --- | --- |
| `clean` | Blank, malformed and duplicate emails are flagged in a few set-based SQL updates. Emails are trimmed and lower-cased first. The first occurrence of a duplicate is kept. |
| `prompts` | The ICP text is sent to the LLM, which writes a company-fit prompt and a title-fit prompt. Both can be edited on the **Prompts** tab. |
| `company_fit` | Leads are grouped by company (website domain, or the cleaned name if there is no website). Each unique company is scored once, 20 per request, several requests in parallel. Verdicts go to `company_verdicts`. |
| `title_fit` | Same idea for unique job titles of leads that passed company fit, 40 per request. |
| `finalize` | Personal email check, email-domain vs company-domain check, and first/company name cleaning, done in 2,000-row chunks. Then the qualified leads are written to `qualified_leads`, along with a copy of the prompts that were used. |

Each LLM request uses structured output (a JSON schema), so the response is always a list of `{id, verdict, reason}`. If the model skips an item it is asked again once. If it skips it a second time, the item is marked `no_fit` with a reason, so a single bad record can't stall a job.

### Handling large files

- **The CSV is never uploaded as one file.** The browser parses it in a stream and sends chunks of at most 1,000 rows / 3 MB. This avoids serverless body-size limits and keeps memory flat. Rows that Papa Parse can't parse (wrong number of columns, broken quotes) are recorded in `import_errors`, and the import continues.
- **Inserts are bulk.** Each chunk is a single `INSERT … SELECT FROM jsonb_to_recordset(...)`. A unique key on `(campaign_id, row_number)` makes a retried chunk harmless.
- **Preprocessing runs in SQL** (regex check + a `row_number()` window for duplicates), not row by row in Node.
- **LLM work is de-duplicated.** In a real list many leads share a company and titles repeat a lot. Scoring unique companies and titles cuts the number of requests dramatically. In the 30k-row test file there are ~16k unique companies but only ~250 unique titles.
- **Work is done in time-boxed slices.** Each `/advance` call does at most ~45 s of work, so it fits inside serverless time limits no matter how big the list is.
- **Exports stream** with keyset pagination (`id > last_id`), 2,000 rows per query.
- **Lead table is paginated on the server** and filterable by company fit, title fit and status.

Tested locally with a generated 30,000-row / 59 MB CSV: the import took about 2 seconds, and the whole pipeline with the mock classifier took about 7 seconds. With a real model, the time depends on the number of unique companies and on the LLM concurrency.

### Stop, resume and recovery

- **Pause / Resume** buttons are on the campaign page. Pausing takes effect between batches.
- Every batch is committed before the next one starts, and the next batch is chosen as "companies/titles with no verdict yet". After a crash, a timeout or a closed tab, the job continues from the last completed batch, and finished work is never redone.
- A 2-minute lease on the campaign row stops two tabs or requests from processing the same campaign at the same time. If a worker dies, the lease expires and the next `/advance` call takes over.
- If a step fails 5 times in a row (for example an invalid API key), the campaign is marked `failed` and shows the error. **Resume** retries from where it stopped.
- **Re-run** on the Prompts tab re-scores with edited prompts. Choose title fit only, or company and title fit. Preprocessing results are kept.

Processing is driven by the open campaign page (or the dashboard). That keeps the app to a single Vercel deployment with no queue or worker service. The trade-off is that a job waits while no one has the app open, then resumes when someone does. If needed, a cron job or a queue (e.g. QStash / Inngest) could call `/advance` instead, and no pipeline code would change.

### Data checks and cleaning rules

All of these are in `lib/cleaning.ts` and covered by `tests/cleaning.test.ts`.

- **Malformed email:** standard `local@domain.tld` shape, no consecutive dots, TLD of 2+ letters.
- **Personal email:** gmail.com, googlemail.com, yahoo.com, ymail.com, hotmail.com, outlook.com, live.com, msn.com, icloud.com, me.com, aol.com, protonmail.com, proton.me. A lead is kept if the company's own domain is that provider.
- **Domain match:** compares the registrable name of the email domain with the company website (`acme.io` matches `acme.com`, `mail.acme.co.uk` matches `acme.com`). Close variants also match (shared prefix such as `insource` / `insourcess`, `adapttechteam` / `adapttechnology`). With no website, it falls back to the company name or its initials.
- **First names:** strips Dr / Prof / Professor / Mr / Mrs / Ms / Miss / Sir (with or without a period), emoji and symbols. If something was stripped and more than one word is left, only the first word is kept (`Dr. Mary Ann` becomes `Mary`, `Jane Smith` stays `Jane Smith`). ALL CAPS and all-lowercase names are re-cased.
- **Company names:** strips legal suffixes (Inc, LLC, Ltd, Pte Ltd, Co Ltd, LLP, L.P., Corp, GmbH, …), including forms with commas or periods. It drops taglines after ` - `, ` | ` or ` : `, and handles brackets (`TFWW, Inc (TForce Worldwide)` becomes `TForce Worldwide`, and `Golden Star Technology Inc (GST)` becomes `Golden Star Technology`).

## Project layout

```
app/
  page.tsx                     campaigns dashboard
  campaigns/new/page.tsx       create campaign + streamed CSV upload
  campaigns/[id]/page.tsx      progress, overview, prompts, files, leads tabs
  api/campaigns/...            REST endpoints (create, rows, start, advance, control, prompts, leads, export)
components/                    tab and progress components
lib/
  pipeline.ts                  the processing state machine
  llm.ts                       prompt generation + batched classification
  cleaning.ts                  email / domain / name rules
  importer.ts                  chunk import
  stats.ts                     processing summary query
db/schema.sql                  tables and indexes
scripts/migrate.ts             applies schema.sql
tests/                         unit tests
```
