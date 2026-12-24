"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  IocTypeBadge,
  SeverityBadge,
  StatusBadge,
  formatLocalTime,
} from "@/components/Badges";

interface IncidentRow {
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
  _count: { evidence: number };
}

export default function IncidentsPage() {
  const [items, setItems] = useState<IncidentRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (severityFilter !== "all") params.set("severity", severityFilter);
      const res = await fetch(`/api/incidents?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setItems(json.items);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[var(--border-hairline)]">
        <h1 className="text-[24px] font-semibold tracking-[-0.025em] leading-tight text-[var(--ink-primary)]">
          Potential Incidents
        </h1>
        <p className="text-[13px] text-[var(--ink-muted)] mt-1">
          Exact IOC matches against Wazuh alerts awaiting SOC L1 validation and escalation.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="field-input h-9 px-2.5 text-[13px]"
        >
          <option value="all">All statuses</option>
          <option value="new">New</option>
          <option value="under_review">Under review</option>
          <option value="escalated">Escalated</option>
          <option value="false_positive">False positive</option>
          <option value="closed">Closed</option>
        </select>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="field-input h-9 px-2.5 text-[13px]"
        >
          <option value="all">All IOC severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
          <option value="informational">Informational</option>
        </select>
      </div>

      <section>
        <div className="swiss-section-head">
          <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
            SOC L1 triage queue
          </h2>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {items.length} records
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[12px] font-medium text-[var(--ink-muted)]">
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Severity</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Matched IOC and field</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Asset and rule</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Confidence</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Wazuh level</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Event time</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Status</th>
                <th className="py-2.5 text-right font-medium whitespace-nowrap">Triage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[12px] text-[var(--ink-muted)]">
                    Loading potential incidents...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[12px] text-[var(--ink-muted)]">
                    No potential incidents found. Sync Wazuh alerts containing an active IOC to generate one.
                  </td>
                </tr>
              ) : (
                items.map((inc) => (
                  <tr key={inc.id} className="interactive-row">
                    <td className="py-3 pr-3 align-top">
                      <SeverityBadge severity={inc.severity} />
                    </td>
                    <td className="py-3 pr-3 align-top min-w-[220px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <IocTypeBadge type={inc.indicator.type} />
                        <span className="font-mono-code text-[12px] font-medium text-[var(--ink-primary)] break-all">
                          {inc.matchedValue}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-code text-[var(--ink-muted)] mt-0.5">
                        {inc.matchedField} ({inc.indicator.source.name})
                      </div>
                    </td>
                    <td className="py-3 pr-3 align-top whitespace-nowrap">
                      <div className="text-[13px] text-[var(--ink-primary)]">
                        {inc.event.agentName}
                      </div>
                      <div className="text-[11px] font-mono-code text-[var(--ink-muted)]">
                        Rule {inc.event.ruleId}
                      </div>
                    </td>
                    <td className="py-3 pr-3 align-top text-[12px] tabular-nums whitespace-nowrap text-[var(--ink-secondary)]">
                      {inc.confidence}%
                    </td>
                    <td className="py-3 pr-3 align-top text-[12px] tabular-nums text-[var(--ink-primary)] whitespace-nowrap">
                      Level {inc.wazuhRuleLevel}
                    </td>
                    <td className="py-3 pr-3 align-top text-[12px] tabular-nums text-[var(--ink-muted)] whitespace-nowrap">
                      {formatLocalTime(inc.event.eventTimestamp)}
                    </td>
                    <td className="py-3 pr-3 align-top">
                      <StatusBadge status={inc.status} />
                    </td>
                    <td className="py-3 align-top text-right whitespace-nowrap">
                      <Link
                        href={`/incidents/${inc.id}`}
                        className="text-[12px] font-medium text-[var(--accent)] hover:underline"
                      >
                        Review ({inc._count.evidence})
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
