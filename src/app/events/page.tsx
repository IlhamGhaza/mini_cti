"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { StatusBadge, formatLocalTime } from "@/components/Badges";

interface WazuhEventItem {
  id: string;
  externalId: string;
  indexName: string | null;
  eventTimestamp: string;
  agentId: string | null;
  agentName: string;
  ruleId: string;
  ruleLevel: number;
  ruleDescription: string | null;
  ruleGroups: string[];
  extractedObservables: Array<{
    fieldPath: string;
    rawValue: string;
    normalizedType: string | null;
    normalizedValue: string | null;
    valid: boolean;
  }>;
  rawEvent: Record<string, unknown>;
  incidents: Array<{
    id: string;
    status: string;
    matchedField: string;
    matchedValue: string;
  }>;
}

export default function WazuhEventsPage() {
  const [events, setEvents] = useState<WazuhEventItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [ruleFilter, setRuleFilter] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "20",
    });
    if (matchedOnly) params.set("matchedOnly", "true");
    if (ruleFilter.trim()) params.set("ruleId", ruleFilter.trim());

    const res = await fetch(`/api/events?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      setEvents(json.items);
      setTotal(json.pagination.total);
      setTotalPages(json.pagination.totalPages);
    }
  }, [page, matchedOnly, ruleFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function runSync(filterRuleId?: string) {
    setSyncing(true);
    setSyncMsg(null);
    setSyncError(null);
    try {
      const res = await fetch("/api/wazuh/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lookbackMinutes: 1440,
          size: 100,
          ...(filterRuleId ? { ruleId: filterRuleId } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncError(json.message ?? "Wazuh sync failed.");
      } else {
        setSyncMsg(
          `Fetched ${json.fetchedCount} alerts from ${json.indexPattern}: ${json.newEvents} new, ${json.duplicateEvents} already stored, ${json.matchesFound} IOC matches, ${json.incidentsCreated} new incidents.`
        );
        await load();
      }
    } catch {
      setSyncError("Network error calling /api/wazuh/sync.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            Wazuh Security Events
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Server-side synced Wazuh Indexer alerts with extracted observables and exact IOC correlation status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => runSync("100100")}
            className="btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            Sync Rule 100100 (Demo)
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => runSync()}
            className="btn-primary px-3.5 py-2 text-sm inline-flex items-center gap-2"
          >
            <RefreshCw
              className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {syncing ? "Syncing..." : "Sync All Alerts (24h)"}
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="px-4 py-2.5 text-xs rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900">
          {syncMsg}
        </div>
      )}
      {syncError && (
        <div className="px-4 py-2.5 text-xs rounded-md bg-red-50 border border-red-200 text-red-900">
          {syncError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="surface-card p-3 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={ruleFilter}
          onChange={(e) => {
            setPage(1);
            setRuleFilter(e.target.value);
          }}
          placeholder="Filter by Rule ID (e.g. 100100)"
          aria-label="Filter by Wazuh Rule ID"
          className="px-3 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white w-56"
        />
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer">
          <input
            type="checkbox"
            checked={matchedOnly}
            onChange={(e) => {
              setPage(1);
              setMatchedOnly(e.target.checked);
            }}
          />
          Show IOC-matched events only
        </label>
      </div>

      {/* Events Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
              <tr>
                <th className="px-3 py-2.5 w-8"></th>
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Agent</th>
                <th className="px-3 py-2.5">Wazuh Rule</th>
                <th className="px-3 py-2.5">Extracted Observables</th>
                <th className="px-3 py-2.5">Correlation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#475569]">
                    No Wazuh events stored yet. Click <strong>Sync All Alerts</strong> to fetch from Wazuh Indexer.
                  </td>
                </tr>
              ) : (
                events.map((ev) => {
                  const isOpen = expandedId === ev.id;
                  return (
                    <Fragment key={ev.id}>
                      <tr className="interactive-row">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : ev.id)}
                            aria-label="Toggle raw Wazuh JSON"
                            className="p-0.5 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums whitespace-nowrap text-[#334155]">
                          {formatLocalTime(ev.eventTimestamp)}
                          <div className="text-[10px] font-mono-code text-[#64748B]">
                            _id: {ev.externalId.slice(0, 14)}…
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                          {ev.agentName}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[#0F172A]">
                            Rule {ev.ruleId} (Level {ev.ruleLevel})
                          </div>
                          <div className="text-[#475569] max-w-md truncate">
                            {ev.ruleDescription}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          {Array.isArray(ev.extractedObservables) &&
                          ev.extractedObservables.length > 0 ? (
                            <div className="space-y-1">
                              {ev.extractedObservables.map((o, idx) => (
                                <div key={idx} className="font-mono-code text-[11px]">
                                  <span className="text-[#475569]">{o.fieldPath}:</span>{" "}
                                  <span className="text-[#0F172A]">{o.rawValue}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[#94A3B8]">None</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {ev.incidents.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              {ev.incidents.map((inc) => (
                                <Link
                                  key={inc.id}
                                  href={`/incidents/${inc.id}`}
                                  className="inline-flex items-center gap-1.5 text-[#1E40AF] font-medium hover:underline"
                                >
                                  <StatusBadge status={inc.status} />
                                  <span>View Incident</span>
                                </Link>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[#64748B]">No IOC match</span>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr key={`${ev.id}-raw`} className="bg-[#F8FAFC]">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="text-[11px] font-semibold text-[#334155] mb-1">
                              Raw Wazuh Alert Document (Index: {ev.indexName} · _id:{" "}
                              {ev.externalId})
                            </div>
                            <pre className="p-3 rounded bg-white border border-[#E2E8F0] text-[11px] font-mono-code overflow-x-auto max-h-72">
                              {JSON.stringify(ev.rawEvent, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#475569]">
          <span className="tabular-nums">
            Showing {events.length} of {total} events
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-secondary px-2.5 py-1 text-xs disabled:opacity-40"
            >
              Previous
            </button>
            <span className="tabular-nums">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn-secondary px-2.5 py-1 text-xs disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
