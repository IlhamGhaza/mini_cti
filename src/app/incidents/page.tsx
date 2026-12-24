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
      <div className="pb-4 border-b border-[#E2E8F0]">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
          Potential Incidents — SOC L1 Triage Queue
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Each record represents an exact IOC match against a Wazuh alert. Validate context and evidence before escalating.
        </p>
      </div>

      <div className="surface-card p-3 flex flex-wrap gap-2.5">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="new">New</option>
          <option value="under_review">Under Review</option>
          <option value="escalated">Escalated</option>
          <option value="false_positive">False Positive</option>
          <option value="closed">Closed</option>
        </select>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
        >
          <option value="all">All IOC Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
          <option value="informational">Informational</option>
        </select>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
              <tr>
                <th className="px-4 py-2.5">Matched IOC &amp; Field</th>
                <th className="px-4 py-2.5">Asset &amp; Wazuh Rule</th>
                <th className="px-4 py-2.5">IOC Severity / Conf</th>
                <th className="px-4 py-2.5">Wazuh Level</th>
                <th className="px-4 py-2.5">Event Time</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Triage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#475569]">
                    Loading potential incidents...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#475569]">
                    No potential incidents found. Sync Wazuh alerts containing an active IOC to generate one.
                  </td>
                </tr>
              ) : (
                items.map((inc) => (
                  <tr key={inc.id} className="interactive-row">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <IocTypeBadge type={inc.indicator.type} />
                        <span className="font-mono-code text-xs font-medium text-[#0F172A]">
                          {inc.matchedValue}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-code text-[#475569] mt-0.5">
                        {inc.matchedField} · {inc.indicator.source.name}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-[#0F172A]">
                        {inc.event.agentName}
                      </div>
                      <div className="text-[11px] text-[#475569]">
                        Rule {inc.event.ruleId}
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
                    <td className="px-4 py-3 text-xs tabular-nums text-[#0F172A]">
                      Level {inc.wazuhRuleLevel}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#475569]">
                      {formatLocalTime(inc.event.eventTimestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inc.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/incidents/${inc.id}`}
                        className="btn-secondary px-2.5 py-1 text-xs inline-block"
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
      </div>
    </div>
  );
}
