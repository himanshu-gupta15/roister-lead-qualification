"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { ProgressPanel } from "@/components/ProgressPanel";
import { OverviewTab } from "@/components/OverviewTab";
import { PromptsTab } from "@/components/PromptsTab";
import { FilesTab } from "@/components/FilesTab";
import { LeadsTab } from "@/components/LeadsTab";
import { api } from "@/lib/format";
import type { Campaign } from "@/components/types";

const TABS = ["Overview", "Prompts", "Files", "Leads"] as const;
type Tab = (typeof TABS)[number];

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");

  const load = useCallback(async () => {
    try {
      setCampaign(await api<Campaign>(`/api/campaigns/${id}`));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // While the job is processing, keep calling /advance. Each call does one time-boxed slice of work.
  // If the tab is closed the job simply waits, and continues from the last saved batch next time.
  const status = campaign?.status;
  useEffect(() => {
    if (status !== "processing") return;
    let stop = false;
    (async () => {
      while (!stop) {
        try {
          const res = await api<{ campaign: Campaign }>(`/api/campaigns/${id}/advance`, { method: "POST" });
          if (stop) break;
          setCampaign(res.campaign);
          if (res.campaign.status !== "processing") break;
          // another tab may hold the lease; don't hammer the API
          if (!res.campaign.last_error) await new Promise((r) => setTimeout(r, 500));
          else await new Promise((r) => setTimeout(r, 3000));
        } catch {
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [status, id]);

  async function control(action: "pause" | "resume" | "rerun", scope?: "all" | "title") {
    try {
      setError("");
      const c = await api<Campaign>(`/api/campaigns/${id}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, scope }),
      });
      setCampaign(c);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!campaign) {
    return error ? <div className="alert error">{error}</div> : <p className="muted">Loading…</p>;
  }

  const active = campaign.status !== "completed";

  return (
    <>
      <div className="page-head">
        <h1>
          <Link href="/" className="back">
            ←
          </Link>
          {campaign.name}
          <StatusBadge value={campaign.status} />
        </h1>
        <div style={{ display: "flex", gap: 8 }}>
          {campaign.status === "processing" && (
            <button className="btn" onClick={() => control("pause")}>
              ❚❚ Pause
            </button>
          )}
          {(campaign.status === "paused" || campaign.status === "failed") && (
            <button className="btn btn-primary" onClick={() => control("resume")}>
              ▶ Resume
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      {active && <ProgressPanel campaign={campaign} />}

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && <OverviewTab campaign={campaign} />}
      {tab === "Prompts" && <PromptsTab campaign={campaign} onSaved={load} onRerun={(s) => control("rerun", s)} />}
      {tab === "Files" && <FilesTab campaign={campaign} />}
      {tab === "Leads" && <LeadsTab campaign={campaign} />}
    </>
  );
}
