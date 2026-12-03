import { fmt } from "@/lib/format";
import type { Campaign } from "./types";

const STEPS = [
  { key: "import", label: "Import" },
  { key: "clean", label: "Clean" },
  { key: "prompts", label: "Prompts" },
  { key: "company_fit", label: "Company Fit" },
  { key: "title_fit", label: "Title Fit" },
  { key: "finalize", label: "Finalize" },
];
const ORDER = [...STEPS.map((s) => s.key), "done"];

function percent(c: Campaign) {
  const s = c.stats;
  const ratio = (done: number, total: number) => (total > 0 ? Math.min(1, done / total) : 1);
  switch (c.stage) {
    case "import":
    case "clean":
      return 3;
    case "prompts":
      return 8;
    case "company_fit":
      return 10 + 55 * ratio(s.companiesScored, s.companiesTotal);
    case "title_fit":
      return 65 + 25 * ratio(s.titlesScored, s.titlesTotal);
    case "finalize":
      return 92;
    default:
      return 100;
  }
}

const STAGE_TEXT: Record<string, string> = {
  import: "Importing leads…",
  clean: "Running preprocessing checks…",
  prompts: "Generating company-fit and title-fit prompts from the ICP…",
  company_fit: "Scoring companies against the ICP…",
  title_fit: "Scoring job titles…",
  finalize: "Running post-fit data checks and saving the final list…",
};

export function ProgressPanel({ campaign }: { campaign: Campaign }) {
  const current = ORDER.indexOf(campaign.stage);
  const pct = Math.round(percent(campaign));
  const s = campaign.stats;

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="stepper">
        {STEPS.map((step, i) => (
          <div key={step.key} className={`step ${i < current ? "done" : i === current ? "current" : ""}`}>
            <div className="dot">{i < current ? "✓" : ""}</div>
            {step.label}
          </div>
        ))}
      </div>

      {campaign.status === "failed" && (
        <div className="alert error">
          Processing stopped after repeated errors: {campaign.last_error}. Fix the cause and press Resume — work
          continues from the last completed batch.
        </div>
      )}
      {campaign.status === "paused" && (
        <div className="alert info">Paused. Press Resume to continue from the last completed batch.</div>
      )}
      {campaign.status === "processing" && campaign.last_error && (
        <div className="alert error small">Last attempt failed, retrying: {campaign.last_error}</div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <strong>{campaign.status === "processing" ? STAGE_TEXT[campaign.stage] ?? "Processing…" : "Progress"}</strong>
        <span>{pct}%</span>
      </div>
      <div className="progress">
        <div style={{ width: `${pct}%` }} />
      </div>

      <div className="stats" style={{ marginTop: 18 }}>
        <div className="stat">
          <div className="label">Leads Imported</div>
          <div className="value">{fmt(s.total)}</div>
        </div>
        <div className="stat">
          <div className="label">After Cleaning</div>
          <div className="value">{fmt(s.afterCleaning)}</div>
        </div>
        <div className="stat">
          <div className="label">Companies Scored</div>
          <div className="value">
            {fmt(s.companiesScored)} <span className="muted small">/ {fmt(s.companiesTotal)}</span>
          </div>
        </div>
        <div className="stat">
          <div className="label">Titles Scored</div>
          <div className="value">
            {fmt(s.titlesScored)} <span className="muted small">/ {fmt(s.titlesTotal)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
