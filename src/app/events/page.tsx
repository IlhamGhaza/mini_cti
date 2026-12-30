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
  const [debouncedRule, setDebouncedRule] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedRule(ruleFilter.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [ruleFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (matchedOnly) params.set("matchedOnly", "true");
      if (debouncedRule) params.set("ruleId", debouncedRule);

      const res = await fetch(`/api/events?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setLoadError("Failed to load Wazuh events.");
        return;
      }
      const json = await res.json();
      setEvents(json.items);
      setTotal(json.pagination.total);
      setTotalPages(json.pagination.totalPages);
    } catch {
      setLoadError("Network error while loading Wazuh events.");
    } finally {
      setLoading(false);
    }
  }, [page, matchedOnly, debouncedRule]);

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
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] leading-tight text-[var(--ink-primary)]">
            Wazuh Security Events
          </h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-1">
            Server-side synced Wazuh Indexer alerts with extracted observables and exact IOC correlation status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => runSync("100100")}
            className="btn-secondary h-11 sm:h-8 px-3 text-[12px] inline-flex items-center"
          >
            Sync rule 100100
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => runSync()}
            className="btn-primary h-11 sm:h-8 px-3.5 text-[13px] inline-flex items-center gap-2"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {syncing ? "Syncing..." : "Sync all alerts (24h)"}
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="banner-err px-4 py-2.5 text-[12px] flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={load} className="btn-secondary h-11 sm:h-8 px-3 text-[12px] shrink-0">
            Retry
          </button>
        </div>
      )}

      {syncMsg && (
        <div role="status" className="banner-ok px-4 py-2.5 text-[12px]">
          {syncMsg}
        </div>
      )}
      {syncError && (
        <div role="alert" className="banner-err px-4 py-2.5 text-[12px]">
          {syncError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={ruleFilter}
          onChange={(e) => setRuleFilter(e.target.value)}
          placeholder="Filter by Rule ID (e.g. 100100)"
          aria-label="Filter by Wazuh Rule ID"
          className="field-input h-11 sm:h-9 px-3 text-[13px] w-full sm:w-60"
        />
        <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--ink-secondary)] cursor-pointer min-h-[44px] sm:min-h-0">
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

      {/* Events Ledger */}
      <section>
        <div className="swiss-section-head">
          <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
            Event log
          </h2>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {total} total
          </span>
        </div>

        {loading ? (
          <div className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]" aria-busy="true" aria-label="Loading Wazuh events">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="py-3.5 flex items-center gap-4">
                <div className="h-4 w-28 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                <div className="h-4 flex-1 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
                <div className="h-4 w-20 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--ink-muted)] border-b border-[var(--border-hairline)]">
            {loadError
              ? "Unable to load Wazuh events. Use Retry above."
              : <>No Wazuh events stored yet. Click <strong>Sync all alerts (24h)</strong> to fetch from Wazuh Indexer.</>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                  <th className="py-2.5 pr-2 w-12 sm:w-8 whitespace-nowrap"><span className="sr-only">Expand</span></th>
                  <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Timestamp</th>
                  <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Agent</th>
                  <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Wazuh rule</th>
                  <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Extracted observables</th>
                  <th className="py-2.5 font-medium whitespace-nowrap">Correlation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {events.map((ev) => {
                  const isOpen = expandedId === ev.id;
                  return (
                    <Fragment key={ev.id}>
                      <tr className="interactive-row">
                        <td className="py-1.5 sm:py-3 pr-2 align-top">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : ev.id)}
                            aria-label="Toggle raw Wazuh JSON"
                            aria-expanded={isOpen}
                            className="h-11 w-11 sm:h-7 sm:w-7 inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 pr-3 align-top tabular-nums whitespace-nowrap text-[var(--ink-secondary)]">
                          {formatLocalTime(ev.eventTimestamp)}
                          <div className="text-[11px] font-mono-code text-[var(--ink-muted)]">
                            _id: {ev.externalId.slice(0, 14)}…
                          </div>
                        </td>
                        <td className="py-3 pr-3 align-top font-medium text-[var(--ink-primary)]">
                          {ev.agentName}
                        </td>
                        <td className="py-3 pr-3 align-top min-w-[180px]">
                          <div className="font-medium text-[var(--ink-primary)] tabular-nums">
                            Rule {ev.ruleId} (level {ev.ruleLevel})
                          </div>
                          <div className="text-[var(--ink-muted)] max-w-md truncate">
                            {ev.ruleDescription}
                          </div>
                        </td>
                        <td className="py-3 pr-3 align-top min-w-[180px]">
                          {Array.isArray(ev.extractedObservables) &&
                          ev.extractedObservables.length > 0 ? (
                            <div className="space-y-1">
                              {ev.extractedObservables.map((o, idx) => (
                                <div key={idx} className="font-mono-code text-[11px]">
                                  <span className="text-[var(--ink-muted)]">{o.fieldPath}:</span>{" "}
                                  <span className="text-[var(--ink-primary)]">{o.rawValue}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[var(--ink-muted)]">None</span>
                          )}
                        </td>
                        <td className="py-3 align-top">
                          {ev.incidents.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              {ev.incidents.map((inc) => (
                                <Link
                                  key={inc.id}
                                  href={`/incidents/${inc.id}`}
                                  className="inline-flex items-center gap-2 text-[var(--accent)] font-medium hover:underline min-h-[44px] sm:min-h-0"
                                >
                                  <StatusBadge status={inc.status} />
                                  <span>View incident</span>
                                </Link>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[var(--ink-muted)]">No IOC match</span>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr key={`${ev.id}-raw`} className="bg-[var(--bg-subtle)]">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="text-[11px] font-semibold text-[var(--ink-secondary)] mb-1.5 font-mono-code">
                              Index: {ev.indexName} | _id: {ev.externalId}
                            </div>
                            <pre className="p-3 rounded-[3px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] font-mono-code text-[var(--ink-primary)] overflow-x-auto max-h-72">
                              {JSON.stringify(ev.rawEvent, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="py-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-muted)]">
          <span className="tabular-nums">
            Showing {events.length} of {total} events
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-secondary h-11 sm:h-8 px-3 text-[12px]"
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
              className="btn-secondary h-11 sm:h-8 px-3 text-[12px]"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
