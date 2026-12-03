"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { api, fmt, fmtDate } from "@/lib/format";

type Row = {
  id: string;
  name: string;
  status: string;
  leads: number;
  qualified: number;
  created_at: string;
};

export default function Dashboard() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      const data = await api<{ campaigns: Row[] }>("/api/campaigns");
      setCampaigns(data.campaigns);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // keep running jobs moving while the dashboard is open
  const running = campaigns?.find((c) => c.status === "processing")?.id;
  useEffect(() => {
    if (!running) return;
    let stop = false;
    (async () => {
      while (!stop) {
        try {
          const { campaign } = await api(`/api/campaigns/${running}/advance`, { method: "POST" });
          if (campaign.status !== "processing") break;
        } catch {
          await new Promise((r) => setTimeout(r, 3000));
        }
        if (!stop) await load();
      }
      if (!stop) load();
    })();
    return () => {
      stop = true;
    };
  }, [running]);

  async function remove(id: string, name: string) {
    if (!confirm(`Delete campaign "${name}" and all of its leads?`)) return;
    await api(`/api/campaigns/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <>
      <div className="page-head">
        <h1>Campaigns</h1>
        <Link href="/campaigns/new" className="btn btn-primary">
          + Create Campaign
        </Link>
      </div>

      {error && <div className="alert error">{error}</div>}

      {campaigns && campaigns.length === 0 ? (
        <div className="card empty">
          <p>No campaigns yet.</p>
          <Link href="/campaigns/new" className="btn btn-primary">
            Create your first campaign
          </Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Campaign Name</th>
                <th>Leads</th>
                <th>Qualified</th>
                <th>Status</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {!campaigns && (
                <tr>
                  <td colSpan={6} className="muted">
                    Loading…
                  </td>
                </tr>
              )}
              {campaigns?.map((c) => (
                <tr key={c.id} className="row-link" onClick={() => router.push(`/campaigns/${c.id}`)}>
                  <td>
                    <strong>{c.name}</strong>
                  </td>
                  <td>{fmt(c.leads)}</td>
                  <td>{c.status === "completed" ? fmt(c.qualified) : "—"}</td>
                  <td>
                    <StatusBadge value={c.status} />
                  </td>
                  <td>{fmtDate(c.created_at)}</td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(c.id, c.name);
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
