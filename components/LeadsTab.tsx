"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "./StatusBadge";
import { api, fmt } from "@/lib/format";
import type { Campaign } from "./types";

type Lead = {
  id: number;
  row_number: number;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  title: string | null;
  company_name: string | null;
  clean_first_name: string | null;
  clean_last_name: string | null;
  clean_company_name: string | null;
  company_fit: string | null;
  company_reason: string | null;
  title_fit: string | null;
  title_reason: string | null;
  final_status: string | null;
};

const STATUS_OPTIONS = [
  ["", "Status: All"],
  ["qualified", "Qualified"],
  ["blank_email", "Blank email"],
  ["malformed_email", "Malformed email"],
  ["duplicate_email", "Duplicate email"],
  ["company_no_fit", "Company no fit"],
  ["title_no_fit", "Title no fit"],
  ["personal_email", "Personal email"],
  ["domain_mismatch", "Domain mismatch"],
];

export function LeadsTab({ campaign }: { campaign: Campaign }) {
  const done = campaign.status === "completed";
  const [companyFit, setCompanyFit] = useState("");
  const [titleFit, setTitleFit] = useState("");
  const [status, setStatus] = useState(done ? "qualified" : "");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pageSize: number; rows: Lead[] } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    setPage(1);
  }, [companyFit, titleFit, status, search]);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page) });
    if (companyFit) params.set("companyFit", companyFit);
    if (titleFit) params.set("titleFit", titleFit);
    if (status) params.set("status", status);
    if (search) params.set("q", search);
    api(`/api/campaigns/${campaign.id}/leads?${params}`).then(setData).catch(() => setData(null));
  }, [campaign.id, companyFit, titleFit, status, search, page, campaign.stage]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const from = data && data.total ? (page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(page * data.pageSize, data.total) : 0;

  return (
    <>
      {done && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Prompts used for this list</h3>
          <details>
            <summary>Company-fit prompt</summary>
            <pre className="prompt">{campaign.used_company_prompt}</pre>
          </details>
          <details style={{ marginTop: 8 }}>
            <summary>Title-fit prompt</summary>
            <pre className="prompt">{campaign.used_title_prompt}</pre>
          </details>
        </div>
      )}

      <div className="toolbar">
        <select className="input" style={{ width: "auto" }} value={companyFit} onChange={(e) => setCompanyFit(e.target.value)}>
          <option value="">Company Fit: All</option>
          <option value="fit">Company Fit: Fit</option>
          <option value="no_fit">Company Fit: No fit</option>
        </select>
        <select className="input" style={{ width: "auto" }} value={titleFit} onChange={(e) => setTitleFit(e.target.value)}>
          <option value="">Title Fit: All</option>
          <option value="fit">Title Fit: Fit</option>
          <option value="no_fit">Title Fit: No fit</option>
        </select>
        <select className="input" style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_OPTIONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <input className="input" style={{ width: 220 }} placeholder="Search email, company, title" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="spacer" />
        <a className="btn" href={`/api/campaigns/${campaign.id}/export?scope=all`}>
          ⤓ Export all leads
        </a>
        <a
          className={`btn btn-primary`}
          href={done ? `/api/campaigns/${campaign.id}/export` : undefined}
          aria-disabled={!done}
          style={done ? undefined : { opacity: 0.5, pointerEvents: "none" }}
        >
          ⤓ Export qualified CSV
        </a>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Email</th>
              <th>Name</th>
              <th>Title</th>
              <th>Company</th>
              <th>Company Fit</th>
              <th>Title Fit</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.length === 0 && (
              <tr>
                <td colSpan={8} className="muted">
                  No leads match these filters.
                </td>
              </tr>
            )}
            {data?.rows.map((l) => (
              <tr key={l.id}>
                <td className="muted">{l.row_number}</td>
                <td>{l.email || <span className="muted">(blank)</span>}</td>
                <td>
                  {l.clean_first_name != null ? `${l.clean_first_name} ${l.clean_last_name ?? ""}` : `${l.first_name ?? ""} ${l.last_name ?? ""}`}
                </td>
                <td>{l.title}</td>
                <td>{l.clean_company_name || l.company_name}</td>
                <td>
                  <StatusBadge value={l.company_fit} />
                  {l.company_reason && <div className="reason">{l.company_reason}</div>}
                </td>
                <td>
                  <StatusBadge value={l.title_fit} />
                  {l.title_reason && <div className="reason">{l.title_reason}</div>}
                </td>
                <td>
                  <StatusBadge value={l.final_status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span className="muted">
          {fmt(from)}–{fmt(to)} of {fmt(data?.total ?? 0)}
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ‹ Prev
          </button>
          <span className="muted" style={{ padding: "5px 8px" }}>
            Page {page} of {pages}
          </span>
          <button className="btn btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next ›
          </button>
        </div>
      </div>
    </>
  );
}
