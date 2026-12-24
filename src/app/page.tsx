"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileUp,
  Network,
  RefreshCw,
  XCircle,
} from "lucide-react";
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
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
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
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            Threat Intelligence &amp; SOC Triage Overview
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Operational IOC catalog correlated with live Wazuh Indexer security alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleQuickSync}
            disabled={syncing}
            className="btn-primary px-3.5 py-2 text-sm inline-flex items-center gap-2"
          >
            <RefreshCw
              className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {syncing ? "Syncing Wazuh..." : "Sync Wazuh Alerts"}
          </button>
          <Link
            href="/indicators"
            className="btn-secondary px-3.5 py-2 text-sm inline-flex items-center gap-1.5"
          >
            Manage IOCs
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Sync Banner */}
      {syncBanner && (
        <div
          role="status"
          className={`px-4 py-3 rounded-md border text-sm flex items-start gap-2.5 ${
            syncBanner.kind === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          {syncBanner.kind === "ok" ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
          ) : (
            <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
          )}
          <span>{syncBanner.text}</span>
        </div>
      )}

      {/* Wazuh Integration Health Strip */}
      <div className="surface-card px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              data?.wazuhHealth.reachable
                ? "bg-emerald-600"
                : data?.wazuhHealth.configured
                  ? "bg-red-600"
                  : "bg-slate-400"
            }`}
            aria-hidden="true"
          />
          <div className="text-sm">
            <span className="font-medium text-[#0F172A]">Wazuh Indexer: </span>
            {loading ? (
              <span className="text-[#475569]">Checking connection...</span>
            ) : data?.wazuhHealth.reachable ? (
              <span className="text-[#334155]">
                Connected ({data.wazuhHealth.clusterName ?? "wazuh-cluster"} ·{" "}
                <span className="font-mono-code text-xs">
                  {data.wazuhHealth.indexPattern}
                </span>
                )
              </span>
            ) : (
              <span className="text-red-700">
                {data?.wazuhHealth.error ?? "Disconnected"}
              </span>
            )}
          </div>
        </div>
        <div className="text-xs text-[#475569] tabular-nums">
          Last successful sync:{" "}
          <span className="font-medium text-[#0F172A]">
            {formatLocalTime(data?.syncState?.lastSyncedAt)}
          </span>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          href="/indicators"
          className="surface-card p-4 hover:border-[#94A3B8] transition-colors block"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>Active Indicators</span>
            <Database className="w-4 h-4 text-[#1E40AF]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-[#0F172A]">
              {data?.counts.activeIndicators ?? "—"}
            </span>
            <span className="text-xs text-[#475569]">
              of {data?.counts.totalIndicators ?? 0} total
            </span>
          </div>
        </Link>

        <Link
          href="/incidents"
          className="surface-card p-4 hover:border-[#94A3B8] transition-colors block"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>Open Potential Incidents</span>
            <AlertTriangle className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-[#0F172A]">
              {data?.counts.openIncidents ?? "—"}
            </span>
            <span className="text-xs text-[#475569]">
              of {data?.counts.totalIncidents ?? 0} total
            </span>
          </div>
        </Link>

        <Link
          href="/events"
          className="surface-card p-4 hover:border-[#94A3B8] transition-colors block"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>Wazuh Events Stored</span>
            <Activity className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-[#0F172A]">
              {data?.counts.wazuhEventsCount ?? "—"}
            </span>
            <span className="text-xs text-[#475569]">normalized alerts</span>
          </div>
        </Link>

        <Link
          href="/graph"
          className="surface-card p-4 hover:border-[#94A3B8] transition-colors block"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>Evidenced Relationships</span>
            <Network className="w-4 h-4 text-[#047857]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-[#0F172A]">
              {data?.counts.relationshipsCount ?? "—"}
            </span>
            <span className="text-xs text-[#475569]">
              {data?.counts.ingestionRunsCount ?? 0} ingestion runs
            </span>
          </div>
        </Link>
      </div>

      {/* Main Grid: Recent Incidents + Recent Ingestions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Potential Incidents */}
        <section className="xl:col-span-2 surface-card overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Recent Potential Incidents
              </h2>
              <p className="text-xs text-[#475569]">
                Exact IOC matches against Wazuh telemetry awaiting SOC L1 triage.
              </p>
            </div>
            <Link
              href="/incidents"
              className="text-xs font-medium text-[#1E40AF] hover:underline"
            >
              View triage queue
            </Link>
          </div>

          {!data || data.recentIncidents.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-[#0F172A]">
                No correlated incidents yet
              </p>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                Emit a synthetic event containing an active IOC (e.g.{" "}
                <code className="font-mono-code bg-slate-100 px-1 py-0.5 rounded">
                  198.51.100.25
                </code>
                ) via Wazuh agent, then click <strong>Sync Wazuh Alerts</strong>.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                  <tr>
                    <th className="px-4 py-2.5">Matched Observable</th>
                    <th className="px-4 py-2.5">Asset &amp; Rule</th>
                    <th className="px-4 py-2.5">IOC Sev / Conf</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.recentIncidents.map((inc) => (
                    <tr key={inc.id} className="interactive-row">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <IocTypeBadge type={inc.indicator.type} />
                          <span className="font-mono-code text-xs font-medium text-[#0F172A]">
                            {inc.matchedValue}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#475569] font-mono-code mt-0.5">
                          {inc.matchedField}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-[#0F172A]">
                          {inc.event.agentName}
                        </div>
                        <div className="text-[11px] text-[#475569]">
                          Rule {inc.event.ruleId} (Lvl {inc.wazuhRuleLevel})
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <SeverityBadge severity={inc.severity} />
                          <span className="text-xs tabular-nums text-[#334155]">
                            {inc.confidence}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={inc.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/incidents/${inc.id}`}
                          className="text-xs font-medium text-[#1E40AF] hover:underline"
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
        <section className="surface-card overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Recent Ingestion Runs
              </h2>
              <p className="text-xs text-[#475569]">JSON / CSV import audit log</p>
            </div>
            <Link
              href="/ingestions"
              className="text-xs font-medium text-[#1E40AF] hover:underline inline-flex items-center gap-1"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              Import
            </Link>
          </div>

          {!data || data.recentIngestions.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#475569]">
              No file ingestion runs recorded yet. Go to{" "}
              <Link href="/ingestions" className="text-[#1E40AF] underline">
                Ingestion
              </Link>{" "}
              to import sample JSON or CSV indicators.
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E8F0]">
              {data.recentIngestions.map((run) => (
                <li key={run.id} className="px-4 py-3 interactive-row">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#0F172A] truncate">
                      {run.filename}
                    </span>
                    <StatusBadge status={run.status} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#475569] tabular-nums">
                    <span>
                      +{run.acceptedCount} acc · {run.duplicateCount} dup ·{" "}
                      {run.rejectedCount} rej
                    </span>
                    <span className="uppercase font-mono-code">{run.format}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
