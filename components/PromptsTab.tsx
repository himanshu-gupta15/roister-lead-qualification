"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/format";
import type { Campaign } from "./types";

export function PromptsTab(props: {
  campaign: Campaign;
  onSaved: () => void;
  onRerun: (scope: "all" | "title") => void;
}) {
  const { campaign } = props;
  const [company, setCompany] = useState(campaign.company_prompt ?? "");
  const [title, setTitle] = useState(campaign.title_prompt ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  // fill in once the prompts have been generated
  useEffect(() => {
    if (!company && campaign.company_prompt) setCompany(campaign.company_prompt);
    if (!title && campaign.title_prompt) setTitle(campaign.title_prompt);
  }, [campaign.company_prompt, campaign.title_prompt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!campaign.company_prompt || !campaign.title_prompt) {
    return (
      <div className="card empty">
        The company-fit and title-fit prompts are generated from the ICP once processing reaches the Prompts step.
      </div>
    );
  }

  const dirty = company !== campaign.company_prompt || title !== campaign.title_prompt;
  const companyChanged = campaign.used_company_prompt != null && campaign.company_prompt !== campaign.used_company_prompt;
  const titleChanged = campaign.used_title_prompt != null && campaign.title_prompt !== campaign.used_title_prompt;
  const busy = campaign.status === "processing";

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      await api(`/api/campaigns/${campaign.id}/prompts`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyPrompt: company, titlePrompt: title }),
      });
      setMessage("Saved.");
      props.onSaved();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {busy && (
        <div className="alert info">
          Edits saved while the job is running apply to the batches that haven&apos;t been scored yet.
        </div>
      )}
      <div className="card">
        <h3>Company-Fit Prompt</h3>
        <textarea className="input" value={company} onChange={(e) => setCompany(e.target.value)} />
      </div>
      <div className="card">
        <h3>Title-Fit Prompt</h3>
        <textarea className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>

      <div className="toolbar" style={{ marginTop: 16 }}>
        <button className="btn btn-primary" onClick={save} disabled={!dirty || saving}>
          {saving ? "Saving…" : "Save prompts"}
        </button>
        {message && <span className="muted">{message}</span>}
        <span className="spacer" />
        <button
          className="btn"
          disabled={busy || dirty || campaign.status === "importing"}
          title="Score titles again with the current title prompt"
          onClick={() => props.onRerun("title")}
        >
          Re-run title fit
        </button>
        <button
          className="btn"
          disabled={busy || dirty || campaign.status === "importing"}
          title="Score companies and titles again with the current prompts"
          onClick={() => props.onRerun("all")}
        >
          Re-run company + title fit
        </button>
      </div>
      {(companyChanged || titleChanged) && !busy && (
        <p className="muted small">
          The saved prompts differ from the ones used for the current results. Re-run to apply them.
        </p>
      )}
    </>
  );
}
