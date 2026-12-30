"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import {
  IocTypeBadge,
  SeverityBadge,
  StatusBadge,
  formatLocalTime,
} from "@/components/Badges";

interface DashboardData {
  counts: {
    activeIndicators: number;
    totalIndicators: number;
    ingestionRunsCount: number;
    wazuhEventsCount: number;
    totalIncidents: number;
    openIncidents: number;
    relationshipsCount: number;
  };
  recentIncidents: Array<{
    id: string;
    status: string;
    severity: string;
    wazuhRuleLevel: number;
    confidence: number;
    matchedField: string;
    matchedValue: string;
    createdAt: string;
    event: {
      externalId: string;
      eventTimestamp: string;
      agentName: string;
      ruleId: string;
      ruleLevel: number;
      ruleDescription: string | null;
    };
    indicator: {
      id: string;
      type: string;
      value: string;
      source: { name: string };
    };
  }>;
  recentIngestions: Array<{
    id: string;
    filename: string;
    format: string;
    status: string;
    acceptedCount: number;
    duplicateCount: number;
    rejectedCount: number;
    startedAt: string;
  }>;
  syncState: {
    lastSyncedAt: string | null;
    lastAlertTimestamp: string | null;
    lastStatus: string;
    lastError: string | null;
    totalEventsSynced: number;
  } | null;
  wazuhHealth: {
    configured: boolean;
    reachable: boolean;
    clusterName?: string;
    status?: string;
    indexPattern?: string;
    error?: string;
  };
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) {
        setLoadError("Failed to load dashboard summary.");
        return;
      }
      setData(await res.json());
    } catch {
      setLoadError("Network error while loading dashboard summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleQuickSync() {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await fetch("/api/wazuh/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lookbackMinutes: 1440, size: 100 }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncBanner({
          kind: "err",
          text: json.message ?? "Wazuh sync failed.",
        });
      } else {
        setSyncBanner({
          kind: "ok",
          text: `Synced ${json.fetchedCount} alerts from ${json.indexPattern} (${json.newEvents} new, ${json.matchesFound} IOC matches, ${json.incidentsCreated} new incidents).`,
        });
        await load();
      }
    } catch {
      setSyncBanner({ kind: "err", text: "Network error during Wazuh sync." });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] leading-tight text-[var(--ink-primary)]">
            Threat Intelligence Overview
          </h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-1.5 max-w-[62ch]">
            Active IOC inventory correlated against Wazuh Indexer security alerts for SOC L1 triage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/indicators"
            className="btn-secondary h-11 sm:h-8 px-3 text-[13px] inline-flex items-center"
          >
            Manage IOCs
          </Link>
          <button
            type="button"
            onClick={handleQuickSync}
            disabled={syncing}
            className="btn-primary h-11 sm:h-8 px-3.5 text-[13px] inline-flex items-center gap-2"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {syncing ? "Syncing Wazuh..." : "Sync Wazuh Alerts"}
          </button>
        </div>
      </div>

      {/* Inline Wazuh Health Strip */}
      <div className="pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12px] text-[var(--ink-muted)] border-t border-[var(--border-hairline)]">
        <div className="flex items-center gap-2">
          <span
            className="w-[7px] h-[7px] rounded-full shrink-0"
            style={{
              backgroundColor: data?.wazuhHealth.reachable
                ? "var(--ok-dot)"
                : data?.wazuhHealth.configured
                  ? "var(--sev-critical)"
                  : "var(--ink-muted)",
            }}
            aria-hidden="true"
          />
          <span>
            <strong className="font-medium text-[var(--ink-primary)]">Wazuh Indexer:</strong>{" "}
            {loading ? (
              "Checking connection..."
            ) : data?.wazuhHealth.reachable ? (
              <>
                {data.wazuhHealth.clusterName ?? "wazuh-cluster"} (
                <code className="font-mono-code text-[11px] text-[var(--ink-secondary)]">
                  {data.wazuhHealth.indexPattern}
                </code>
                )
              </>
            ) : (
              <span style={{ color: "var(--sev-critical)" }}>
                {data?.wazuhHealth.error ?? "Disconnected"}
              </span>
            )}
          </span>
        </div>
        <div className="tabular-nums">
          Last sync:{" "}
          <span className="font-medium text-[var(--ink-secondary)]">
            {formatLocalTime(data?.syncState?.lastSyncedAt)}
          </span>
        </div>
      </div>

      {/* Load Error Banner */}
      {loadError && (
        <div role="alert" className="banner-err px-4 py-2.5 text-[13px] flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={load} className="btn-secondary h-11 sm:h-8 px-3 text-[12px] shrink-0">
            Retry
          </button>
        </div>
      )}

      {/* Sync Banner */}
      {syncBanner && (
        <div
          role="status"
          className={`px-4 py-2.5 text-[13px] flex items-start gap-2.5 ${
            syncBanner.kind === "ok" ? "banner-ok" : "banner-err"
          }`}
        >
          {syncBanner.kind === "ok" ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{syncBanner.text}</span>
        </div>
      )}

      {/* 4-Column Horizontal Hairline KPI Strip */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 border-y border-[var(--border-hairline)]"
        role="region"
        aria-label="Operational summary"
      >
        <Link
          href="/indicators"
          className="py-4 pr-5 flex flex-col gap-1 interactive-row"
        >
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">
            Active indicators
          </span>
          <span className="text-[28px] font-semibold tracking-[-0.03em] leading-[1.1] tabular-nums text-[var(--ink-primary)]">
            {loading && !data ? (
              <span className="inline-block h-7 w-12 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse align-middle" />
            ) : (
              data?.counts.activeIndicators ?? "-"
            )}
          </span>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {data?.counts.totalIndicators ?? 0} total cataloged
          </span>
        </Link>

        <Link
          href="/incidents"
          className="py-4 pl-5 pr-5 border-l border-[var(--border-hairline)] flex flex-col gap-1 interactive-row"
        >
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">
            Open incidents
          </span>
          <span className="text-[28px] font-semibold tracking-[-0.03em] leading-[1.1] tabular-nums text-[var(--ink-primary)]">
            {loading && !data ? (
              <span className="inline-block h-7 w-12 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse align-middle" />
            ) : (
              data?.counts.openIncidents ?? "-"
            )}
          </span>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {data?.counts.totalIncidents ?? 0} total correlated
          </span>
        </Link>

        <Link
          href="/events"
          className="py-4 pr-5 lg:pl-5 border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] flex flex-col gap-1 interactive-row"
        >
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">
            Wazuh events stored
          </span>
          <span className="text-[28px] font-semibold tracking-[-0.03em] leading-[1.1] tabular-nums text-[var(--ink-primary)]">
            {loading && !data ? (
              <span className="inline-block h-7 w-16 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse align-middle" />
            ) : (
              data?.counts.wazuhEventsCount ?? "-"
            )}
          </span>
          <span className="text-[12px] text-[var(--ink-muted)]">
            normalized alerts
          </span>
        </Link>

        <Link
          href="/graph"
          className="py-4 pl-5 border-t lg:border-t-0 border-l border-[var(--border-hairline)] flex flex-col gap-1 interactive-row"
        >
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">
            Evidenced links
          </span>
          <span className="text-[28px] font-semibold tracking-[-0.03em] leading-[1.1] tabular-nums text-[var(--ink-primary)]">
            {loading && !data ? (
              <span className="inline-block h-7 w-12 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse align-middle" />
            ) : (
              data?.counts.relationshipsCount ?? "-"
            )}
          </span>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {data?.counts.ingestionRunsCount ?? 0} ingestion runs
          </span>
        </Link>
      </div>

      {/* Main Grid: Incidents Ledger + Ingestion List */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-8 items-start">
        {/* Recent Potential Incidents */}
        <section>
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              Recent potential incidents
            </h2>
            <Link
              href="/incidents"
              className="text-[12px] font-medium text-[var(--accent)] hover:underline inline-flex items-center min-h-[44px] sm:min-h-0"
            >
              Open triage queue
            </Link>
          </div>

          {loading && !data ? (
            <div className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]" aria-busy="true" aria-label="Loading recent incidents">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="py-3.5 flex items-center gap-4">
                  <div className="h-4 w-16 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                  <div className="h-4 flex-1 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                  <div className="h-4 w-14 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                </div>
              ))}
            </div>
          ) : !data || data.recentIncidents.length === 0 ? (
            <div className="py-10 text-center border-b border-[var(--border-hairline)]">
              <p className="text-[13px] font-medium text-[var(--ink-primary)]">
                {loadError ? "Unable to load correlated incidents" : "No correlated incidents yet"}
              </p>
              <p className="text-[12px] text-[var(--ink-muted)] mt-1 max-w-md mx-auto">
                {loadError ? (
                  "Use the Retry button above after checking API connectivity."
                ) : (
                  <>
                    Emit a synthetic event containing an active IOC (e.g.{" "}
                    <code className="font-mono-code bg-[var(--bg-subtle)] px-1 py-0.5 rounded-[2px] text-[var(--ink-primary)]">
                      198.51.100.25
                    </code>
                    ) via Wazuh agent, then click <strong>Sync Wazuh Alerts</strong>.
                  </>
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[12px] font-medium text-[var(--ink-muted)]">
                    <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Severity</th>
                    <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Observable</th>
                    <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Host and rule</th>
                    <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Confidence</th>
                    <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Status</th>
                    <th className="py-2.5 pl-3 text-right font-medium whitespace-nowrap sticky right-0 bg-[var(--bg-ground)] border-l border-[var(--border-hairline)] sm:border-l-0">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {data.recentIncidents.map((inc) => (
                    <tr key={inc.id} className="interactive-row">
                      <td className="py-3 pr-3 align-top">
                        <SeverityBadge severity={inc.severity} />
                      </td>
                      <td className="py-3 pr-3 align-top min-w-[220px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <IocTypeBadge type={inc.indicator.type} />
                          <span className="font-mono-code text-[12px] font-medium text-[var(--ink-primary)] break-words [overflow-wrap:anywhere]">
                            {inc.matchedValue}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono-code mt-0.5">
                          {inc.matchedField}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top whitespace-nowrap">
                        <div className="text-[13px] text-[var(--ink-primary)]">
                          {inc.event.agentName}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono-code mt-0.5 tabular-nums">
                          Rule {inc.event.ruleId} (level {inc.wazuhRuleLevel})
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top tabular-nums whitespace-nowrap text-[var(--ink-secondary)]">
                        {inc.confidence}%
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <StatusBadge status={inc.status} />
                      </td>
                      <td className="py-3 pl-3 align-top text-right whitespace-nowrap sticky right-0 bg-[var(--bg-ground)] border-l border-[var(--border-hairline)] sm:border-l-0">
                        <Link
                          href={`/incidents/${inc.id}`}
                          className="text-[12px] font-medium text-[var(--accent)] hover:underline inline-flex items-center min-h-[44px] sm:min-h-0"
                        >
                          Triage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Ingestions */}
        <aside>
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              Recent ingestion runs
            </h2>
            <Link
              href="/ingestions"
              className="text-[12px] font-medium text-[var(--accent)] hover:underline inline-flex items-center min-h-[44px] sm:min-h-0"
            >
              Import
            </Link>
          </div>

          {loading && !data ? (
            <div className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]" aria-busy="true">
              {[0, 1].map((idx) => (
                <div key={idx} className="py-3 space-y-2">
                  <div className="h-3.5 w-3/4 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                  <div className="h-3 w-1/2 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                </div>
              ))}
            </div>
          ) : !data || data.recentIngestions.length === 0 ? (
            <div className="py-8 text-[12px] text-[var(--ink-muted)] border-b border-[var(--border-hairline)]">
              No file ingestion runs recorded yet. Go to{" "}
              <Link href="/ingestions" className="text-[var(--accent)] underline">
                Ingestion
              </Link>{" "}
              to import sample JSON or CSV indicators.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {data.recentIngestions.map((run) => (
                <li key={run.id} className="py-3 interactive-row">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono-code text-[12px] font-medium text-[var(--ink-primary)] truncate">
                      {run.filename}
                    </span>
                    <StatusBadge status={run.status} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[12px] text-[var(--ink-muted)] tabular-nums">
                    <span>
                      {run.acceptedCount} acc, {run.duplicateCount} dup,{" "}
                      {run.rejectedCount} rej
                    </span>
                    <span className="uppercase font-mono-code text-[11px]">
                      {run.format}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
