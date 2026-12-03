"use client";

import Link from "next/link";
import Papa from "papaparse";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, fmt } from "@/lib/format";

type Row = { rowNumber: number; data: Record<string, string> };
type RowError = { rowNumber: number | null; message: string; raw?: string };

const MAX_ROWS_PER_REQUEST = 1000;
const MAX_BYTES_PER_REQUEST = 3_000_000; // stays under the 4.5 MB serverless body limit

function DropZone(props: {
  accept: string;
  file: File | null;
  onFile: (f: File) => void;
  title: string;
  hint: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={`dropzone ${over ? "active" : ""}`}
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) props.onFile(f);
      }}
    >
      <div style={{ fontSize: 22 }}>⇪</div>
      {props.file ? (
        <p>
          <strong>{props.file.name}</strong> · {(props.file.size / 1024).toFixed(0)} KB
          <br />
          <span className="link">Choose a different file</span>
        </p>
      ) : (
        <p>
          {props.title}, or <span className="link">choose file</span>
          <br />
          <span className="small">{props.hint}</span>
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept={props.accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) props.onFile(f);
        }}
      />
    </div>
  );
}

export default function NewCampaign() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [csv, setCsv] = useState<File | null>(null);
  const [icp, setIcp] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  async function sendRows(id: string, rows: Row[], errors: RowError[]) {
    // split into requests that are small enough for the API
    let batch: Row[] = [];
    let size = 0;
    const flush = async (errs: RowError[] = []) => {
      if (!batch.length && !errs.length) return;
      await api(`/api/campaigns/${id}/rows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: batch, errors: errs }),
      });
      batch = [];
      size = 0;
    };
    for (const row of rows) {
      const rowSize = JSON.stringify(row).length;
      if (batch.length >= MAX_ROWS_PER_REQUEST || size + rowSize > MAX_BYTES_PER_REQUEST) await flush();
      batch.push(row);
      size += rowSize;
    }
    await flush(errors);
  }

  function importCsv(id: string, file: File) {
    return new Promise<{ imported: number; failed: number }>((resolve, reject) => {
      let rowNumber = 0;
      let imported = 0;
      let failed = 0;
      let headerChecked = false;

      Papa.parse<Record<string, string>>(file, {
        header: true,
        skipEmptyLines: "greedy",
        chunkSize: 1024 * 1024,
        transformHeader: (h) => h.replace(/^﻿/, "").trim(),
        chunk: async (results, parser) => {
          parser.pause();
          try {
            if (!headerChecked) {
              const fields = (results.meta.fields ?? []).map((f) => f.toLowerCase());
              if (!fields.some((f) => f === "email" || f === "email address" || f === "work email")) {
                throw new Error("The CSV needs an Email column");
              }
              headerChecked = true;
            }

            // rows Papa flagged (wrong number of columns, broken quotes) are recorded and skipped
            const badRows = new Map<number, string>();
            for (const e of results.errors) {
              if (typeof e.row === "number") badRows.set(e.row, `${e.code}: ${e.message}`);
            }

            const rows: Row[] = [];
            const errors: RowError[] = [];
            results.data.forEach((data, i) => {
              rowNumber += 1;
              const problem = badRows.get(i);
              if (problem) {
                errors.push({ rowNumber, message: problem, raw: Object.values(data ?? {}).join(",").slice(0, 500) });
              } else {
                const { __parsed_extra, ...clean } = data as Record<string, any>;
                rows.push({ rowNumber, data: clean });
              }
            });

            await sendRows(id, rows, errors);
            imported += rows.length;
            failed += errors.length;
            setProgress(`Uploading leads… ${fmt(imported)} rows`);
            parser.resume();
          } catch (err) {
            parser.abort();
            reject(err);
          }
        },
        complete: () => resolve({ imported, failed }),
        error: (err) => reject(err),
      });
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Enter a campaign name");
    if (!csv) return setError("Upload a leads CSV");
    if (!icp) return setError("Upload the ICP PDF");

    setBusy(true);
    let id = "";
    try {
      setProgress("Reading ICP…");
      const form = new FormData();
      form.set("name", name.trim());
      form.set("icp", icp);
      form.set("csvFilename", csv.name);
      ({ id } = await api<{ id: string }>("/api/campaigns", { method: "POST", body: form }));

      setProgress("Uploading leads…");
      const { imported } = await importCsv(id, csv);
      if (imported === 0) throw new Error("No rows could be imported from the CSV");

      await api(`/api/campaigns/${id}/start`, { method: "POST" });
      router.push(`/campaigns/${id}`);
    } catch (err) {
      setError((err as Error).message);
      if (id) await fetch(`/api/campaigns/${id}`, { method: "DELETE" }).catch(() => {});
      setBusy(false);
      setProgress("");
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>
          <Link href="/" className="back">
            ←
          </Link>
          Create Campaign
        </h1>
      </div>

      <form className="card" style={{ maxWidth: 720 }} onSubmit={submit}>
        {error && <div className="alert error">{error}</div>}

        <div className="field">
          <label htmlFor="name">Campaign Name</label>
          <input
            id="name"
            className="input"
            placeholder="e.g. Honeybadger – Tech Companies"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
          />
        </div>

        <div className="field">
          <label>Upload Leads CSV</label>
          <DropZone accept=".csv,text/csv" file={csv} onFile={setCsv} title="Drag and drop your CSV here" hint="CSV, any size" />
        </div>

        <div className="field">
          <label>Upload ICP (PDF)</label>
          <DropZone
            accept="application/pdf,.pdf"
            file={icp}
            onFile={setIcp}
            title="Drag and drop your ICP here"
            hint="PDF (ICP / targeting definition)"
          />
        </div>

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
          {progress && <span className="muted" style={{ marginRight: "auto" }}>{progress}</span>}
          <Link href="/" className="btn">
            Cancel
          </Link>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Create Campaign"}
          </button>
        </div>
      </form>
    </>
  );
}
