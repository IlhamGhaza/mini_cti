"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileUp, Upload } from "lucide-react";
import { StatusBadge, formatLocalTime } from "@/components/Badges";

interface IngestionRunSummary {
  id: string;
  filename: string;
  format: string;
  status: string;
  acceptedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  startedAt: string;
  finishedAt: string | null;
}

interface IngestionRunDetail extends IngestionRunSummary {
  items: Array<{
    id: string;
    rowNumber: number;
    rawValue: string;
    rowStatus: string;
    errorMessage: string | null;
    indicator: { id: string; type: string; value: string; status: string } | null;
  }>;
}

const SAMPLE_JSON = JSON.stringify(
  [
    {
      type: "ipv4",
      value: "198.51.100.25",
      source: "Challenge Simulation Feed",
      confidence: 85,
      severity: "high",
      status: "active",
      notes: "Duplicate test against seeded IP",
    },
    {
      type: "ipv4",
      value: "203.0.113.44",
      source: "Challenge Simulation Feed",
      confidence: 75,
      severity: "medium",
      status: "active",
      notes: "RFC 5737 TEST-NET-3 synthetic IP",
    },
    {
      type: "sha256",
      value: "not-a-valid-sha256-hash",
      source: "Challenge Simulation Feed",
      confidence: 50,
      severity: "low",
    },
  ],
  null,
  2
);

const SAMPLE_CSV = `type,value,source,confidence,severity,status,notes
ipv4,198.51.100.25,Challenge Simulation Feed,85,high,active,Existing seeded IP (duplicate)
domain,sim-c2.example,Challenge Simulation Feed,70,medium,active,RFC 2606 reserved example domain
md5,zzzz_invalid_md5,Challenge Simulation Feed,40,low,active,Malformed MD5 for rejection test`;

export default function IngestionsPage() {
  const [runs, setRuns] = useState<IngestionRunSummary[]>([]);
  const [runsLoading, setRunsLoading] = useState(true);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [selectedRun, setSelectedRun] = useState<IngestionRunDetail | null>(null);
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [filename, setFilename] = useState("sample-iocs.json");
  const [content, setContent] = useState("");
  const [defaultSource, setDefaultSource] = useState("Challenge Simulation Feed");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    setRunsError(null);
    setRunsLoading(true);
    try {
      const res = await fetch("/api/ingestions", { cache: "no-store" });
      if (!res.ok) {
        setRunsError("Failed to load ingestion run history.");
        return;
      }
      const json = await res.json();
      setRuns(json.items);
    } catch {
      setRunsError("Network error while loading ingestion run history.");
    } finally {
      setRunsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  async function inspectRun(id: string) {
    setInspectingId(id);
    setInspectError(null);
    try {
      const res = await fetch(`/api/ingestions/${id}`, { cache: "no-store" });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setInspectError(json?.message ?? "Failed to load ingestion run details.");
        return;
      }
      setSelectedRun(await res.json());
    } catch {
      setInspectError("Network error while loading ingestion run details.");
    } finally {
      setInspectingId(null);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    setFormat(file.name.toLowerCase().endsWith(".csv") ? "csv" : "json");
    setContent(await file.text());
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/ingestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename,
          format,
          content,
          defaultSourceName: defaultSource,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Ingestion failed.");
      } else {
        setSelectedRun(json);
        await loadRuns();
      }
    } catch {
      setError("Network error while running ingestion.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--border-hairline)]">
        <h1 className="text-[24px] font-semibold tracking-[-0.025em] leading-tight text-[var(--ink-primary)]">
          Threat Intelligence Ingestion
        </h1>
        <p className="text-[13px] text-[var(--ink-muted)] mt-1">
          Import IOCs from JSON or CSV with deterministic normalization, deduplication, and row-level error reporting.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-8 items-start">
        {/* Upload / Paste Form */}
        <section className="xl:col-span-2 space-y-4">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Import indicators
            </h2>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFormat("json");
                  setFilename("sample-mixed.json");
                  setContent(SAMPLE_JSON);
                }}
                className="btn-secondary h-11 sm:h-7 px-2.5 text-[11px]"
              >
                Sample JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormat("csv");
                  setFilename("sample-mixed.csv");
                  setContent(SAMPLE_CSV);
                }}
                className="btn-secondary h-11 sm:h-7 px-2.5 text-[11px]"
              >
                Sample CSV
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="banner-err px-3 py-2 text-[12px]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="file-upload"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
              >
                Upload JSON or CSV file
              </label>
              <label
                htmlFor="file-upload"
                className="flex items-center justify-center gap-2 px-3 py-3 border border-dashed border-[var(--border-strong)] rounded-[3px] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer text-[12px] text-[var(--ink-secondary)] transition-colors"
              >
                <Upload className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <span>Choose .json or .csv file (or paste below)</span>
              </label>
              <input
                id="file-upload"
                type="file"
                accept=".json,.csv,text/csv,application/json"
                onChange={handleFileSelect}
                className="sr-only"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="ingest-format"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Format
                </label>
                <select
                  id="ingest-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as "json" | "csv")}
                  className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px]"
                >
                  <option value="json">JSON array</option>
                  <option value="csv">CSV with header</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="ingest-filename"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Batch / filename
                </label>
                <input
                  id="ingest-filename"
                  type="text"
                  required
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ingest-source"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
              >
                Default source (when row omits source)
              </label>
              <input
                id="ingest-source"
                type="text"
                value={defaultSource}
                onChange={(e) => setDefaultSource(e.target.value)}
                className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px]"
              />
            </div>

            <div>
              <label
                htmlFor="ingest-content"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
              >
                Payload content
              </label>
              <textarea
                id="ingest-content"
                rows={9}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Paste JSON array or CSV rows here..."
                className="field-input w-full px-3 py-2 text-[12px] font-mono-code"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !content.trim()}
              className="btn-primary w-full h-11 sm:h-9 text-[13px] inline-flex items-center justify-center gap-2"
            >
              <FileUp className="w-4 h-4" aria-hidden="true" />
              {submitting ? "Processing ingestion..." : "Run ingestion"}
            </button>
          </form>
        </section>

        {/* History + Row-level Outcomes */}
        <section className="xl:col-span-3 space-y-6">
          {inspectError && (
            <div role="alert" className="banner-err px-4 py-2.5 text-[12px]">
              {inspectError}
            </div>
          )}

          {selectedRun && (
            <div>
              <div className="swiss-section-head">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                    Run detail: {selectedRun.filename}
                  </h2>
                  <p className="text-[12px] text-[var(--ink-muted)] tabular-nums mt-0.5">
                    Accepted {selectedRun.acceptedCount}, duplicate{" "}
                    {selectedRun.duplicateCount}, rejected{" "}
                    {selectedRun.rejectedCount}
                  </p>
                </div>
                <StatusBadge status={selectedRun.status} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">Row</th>
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">Raw value</th>
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">Outcome</th>
                      <th className="py-2 font-medium whitespace-nowrap">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {selectedRun.items.map((item) => (
                      <tr key={item.id} className="interactive-row">
                        <td className="py-2.5 pr-3 tabular-nums text-[var(--ink-muted)]">
                          #{item.rowNumber}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-code text-[var(--ink-primary)] break-words [overflow-wrap:anywhere]">
                          {item.rawValue}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={item.rowStatus} />
                        </td>
                        <td className="py-2.5 text-[var(--ink-secondary)]">
                          {item.errorMessage ? (
                            item.errorMessage
                          ) : item.indicator ? (
                            <Link
                              href={`/indicators/${item.indicator.id}`}
                              className="text-[var(--accent)] font-medium hover:underline inline-flex items-center min-h-[44px] sm:min-h-0"
                            >
                              View IOC
                            </Link>
                          ) : (
                            "Imported"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <div className="swiss-section-head">
              <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                Ingestion run history
              </h2>
              <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
                {runs.length} runs
              </span>
            </div>
            {runsError && (
              <div role="alert" className="banner-err px-4 py-2.5 text-[12px] flex items-center justify-between gap-3 my-3">
                <span>{runsError}</span>
                <button type="button" onClick={loadRuns} className="btn-secondary h-11 sm:h-8 px-3 text-[12px] shrink-0">
                  Retry
                </button>
              </div>
            )}
            {runsLoading ? (
              <div className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]" aria-busy="true" aria-label="Loading ingestion history">
                {[0, 1].map((idx) => (
                  <div key={idx} className="py-3.5 flex items-center gap-4">
                    <div className="h-4 w-40 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                    <div className="h-4 flex-1 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                  </div>
                ))}
              </div>
            ) : runs.length === 0 ? (
              <div className="py-8 text-center text-[12px] text-[var(--ink-muted)] border-b border-[var(--border-hairline)]">
                {runsError ? "Unable to load ingestion history. Use Retry above." : "No ingestion runs recorded yet."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                      <th className="py-2.5 pr-3 font-medium whitespace-nowrap">File</th>
                      <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Format</th>
                      <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Status</th>
                      <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Acc / Dup / Rej</th>
                      <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Started</th>
                      <th className="py-2.5 pl-3 text-right font-medium whitespace-nowrap sticky right-0 bg-[var(--bg-ground)] border-l border-[var(--border-hairline)] sm:border-l-0">Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {runs.map((run) => (
                      <tr key={run.id} className="interactive-row">
                        <td className="py-2.5 pr-3 font-mono-code font-medium text-[var(--ink-primary)]">
                          {run.filename}
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-mono-code text-[var(--ink-muted)]">
                          {run.format}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={run.status} />
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-[var(--ink-secondary)]">
                          {run.acceptedCount} / {run.duplicateCount} /{" "}
                          {run.rejectedCount}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-[var(--ink-muted)] whitespace-nowrap">
                          {formatLocalTime(run.startedAt)}
                        </td>
                        <td className="py-2.5 pl-3 text-right sticky right-0 bg-[var(--bg-ground)] border-l border-[var(--border-hairline)] sm:border-l-0">
                          <button
                            type="button"
                            disabled={inspectingId === run.id}
                            onClick={() => inspectRun(run.id)}
                            className="text-[var(--accent)] font-medium hover:underline cursor-pointer inline-flex items-center justify-end min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 disabled:opacity-50"
                          >
                            {inspectingId === run.id ? "Loading..." : "Inspect"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
