import { fmt } from "@/lib/format";
import type { Campaign } from "./types";

export function OverviewTab({ campaign }: { campaign: Campaign }) {
  const s = campaign.stats;
  const companyDone = ["title_fit", "finalize", "done"].includes(campaign.stage);
  const titleDone = ["finalize", "done"].includes(campaign.stage);
  const done = campaign.stage === "done";
  const maybe = (ready: boolean, n: number) => (ready ? fmt(n) : "—");

  const rows: [string, string, boolean?][] = [
    ["Import", "", true],
    ["Total imported leads", fmt(s.total)],
    ["Rows that could not be parsed (skipped)", fmt(s.importErrors)],
    ["Preprocessing", "", true],
    ["Blank emails (dropped)", fmt(s.blankEmail)],
    ["Malformed emails (dropped)", fmt(s.malformedEmail)],
    ["Duplicate emails (dropped)", fmt(s.duplicateEmail)],
    ["Leads remaining after preprocessing", fmt(s.afterCleaning)],
    ["Company fit", "", true],
    ["Company fit", maybe(companyDone, s.companyFit)],
    ["Company no fit (dropped)", maybe(companyDone, s.companyNoFit)],
    ["Title fit", "", true],
    ["Title fit", maybe(titleDone, s.titleFit)],
    ["Title no fit (dropped)", maybe(titleDone, s.titleNoFit)],
    ["Post-fit data checks", "", true],
    ["Personal email addresses (dropped)", maybe(done, s.personalEmail)],
    ["Email domain does not match company (dropped)", maybe(done, s.domainMismatch)],
    ["Final qualified leads", maybe(done, s.qualified)],
  ];

  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="label">Total Imported</div>
          <div className="value">{fmt(s.total)}</div>
        </div>
        <div className="stat">
          <div className="label">After Cleaning</div>
          <div className="value">{fmt(s.afterCleaning)}</div>
        </div>
        <div className="stat">
          <div className="label">Company Fit</div>
          <div className="value">{maybe(companyDone, s.companyFit)}</div>
        </div>
        <div className="stat">
          <div className="label">Title Fit</div>
          <div className="value">{maybe(titleDone, s.titleFit)}</div>
        </div>
        <div className="stat warn">
          <div className="label">Dropped – Personal Email</div>
          <div className="value">{maybe(done, s.personalEmail)}</div>
        </div>
        <div className="stat warn">
          <div className="label">Dropped – Domain Mismatch</div>
          <div className="value">{maybe(done, s.domainMismatch)}</div>
        </div>
        <div className="stat good">
          <div className="label">Final Qualified Leads</div>
          <div className="value">{maybe(done, s.qualified)}</div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Processing Breakdown</h3>
        <table className="breakdown">
          <tbody>
            {rows.map(([label, value, section]) => (
              <tr key={label + section} className={section ? "section" : ""}>
                <td>{label}</td>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
