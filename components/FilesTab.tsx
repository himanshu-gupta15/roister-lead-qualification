"use client";

import { useEffect, useState } from "react";
import { api, fmt } from "@/lib/format";
import type { Campaign } from "./types";

type ImportError = { row_number: number | null; message: string; raw: string | null };

export function FilesTab({ campaign }: { campaign: Campaign }) {
  const [errors, setErrors] = useState<ImportError[] | null>(null);

  useEffect(() => {
    api<{ rows: ImportError[] }>(`/api/campaigns/${campaign.id}/errors`)
      .then((d) => setErrors(d.rows))
      .catch(() => setErrors([]));
  }, [campaign.id]);

  return (
    <>
      <div className="grid-2">
        <div className="card">
          <h3>Leads CSV</h3>
          <p>
            <strong>{campaign.csv_filename ?? "leads.csv"}</strong>
          </p>
          <p className="muted">
            {fmt(campaign.stats.total)} rows imported · {fmt(campaign.stats.importErrors)} rows could not be parsed
          </p>
        </div>
        <div className="card">
          <h3>ICP</h3>
          <p>
            <strong>{campaign.icp_filename ?? "icp.pdf"}</strong>
          </p>
          <p className="muted">{fmt(campaign.icp_text?.length ?? 0)} characters of text extracted</p>
        </div>
      </div>

      <div className="card">
        <h3>Import errors</h3>
        {errors === null ? (
          <p className="muted">Loading…</p>
        ) : errors.length === 0 ? (
          <p className="muted">Every row was parsed successfully.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Error</th>
                  <th>Content</th>
                </tr>
              </thead>
              <tbody>
                {errors.map((e, i) => (
                  <tr key={i}>
                    <td>{e.row_number ?? "—"}</td>
                    <td>{e.message}</td>
                    <td className="small muted" style={{ wordBreak: "break-all" }}>
                      {e.raw}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <details>
          <summary>Extracted ICP text</summary>
          <pre className="prompt" style={{ marginTop: 10 }}>
            {campaign.icp_text}
          </pre>
        </details>
      </div>
    </>
  );
}
