"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Copy, Download, Save } from "lucide-react";
import {
  IocTypeBadge,
  SeverityBadge,
  StatusBadge,
  formatLocalTime,
} from "@/components/Badges";

interface IncidentDetail {
  id: string;
  status: string;
  severity: string;
  wazuhRuleLevel: number;
  confidence: number;
  matchedField: string;
  matchedValue: string;
  recommendation: string;
  analystNotes: string | null;
  dispositionReason: string | null;
  createdAt: string;
  updatedAt: string;
  event: {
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
    rawEvent: Record<string, unknown>;
  };
  indicator: {
    id: string;
    type: string;
    value: string;
    valueNormalized: string;
    confidence: number;
    severity: string;
    status: string;
    firstSeen: string;
    lastSeen: string;
    notes: string | null;
    source: { name: string; kind: string };
    enrichmentResults: Array<{
      id: string;
      provider: string;
      status: string;
      queriedAt: string;
    }>;
    relationships: Array<{
      id: string;
      relationshipType: string;
      isDemo: boolean;
      entity: { name: string; entityType: string };
    }>;
  };
  evidence: Array<{
    id: string;
    evidenceType: string;
    description: string;
    evidenceData: Record<string, unknown>;
    createdAt: string;
  }>;
}

export default function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [inc, setInc] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("under_review");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/incidents/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data: IncidentDetail = await res.json();
        setInc(data);
        setStatus(data.status);
        setReason(data.dispositionReason ?? "");
        setNotes(data.analystNotes ?? "");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleTriageSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/incidents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          dispositionReason: reason,
          analystNotes: notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "err", text: json.message ?? "Failed to update triage." });
      } else {
        setInc(json);
        setFeedback({ kind: "ok", text: "SOC L1 triage decision saved and logged to evidence trail." });
      }
    } catch {
      setFeedback({ kind: "err", text: "Network error saving triage." });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="text-sm text-[#475569] py-8">Loading incident...</div>;
  }
  if (!inc) {
    return (
      <div className="space-y-3 py-8">
        <p className="text-sm text-red-700">Incident not found.</p>
        <Link href="/incidents" className="text-sm text-[#1E40AF] underline">
          Back to Queue
        </Link>
      </div>
    );
  }

  const requiresReason = status === "escalated" || status === "false_positive";

  async function handleCopyEscalationBrief() {
    if (!inc) return;
    const brief = [
      `# SOC L1 -> L2 Escalation Brief`,
      `- **Incident ID:** ${inc.id}`,
      `- **Status:** ${inc.status.toUpperCase()}${inc.dispositionReason ? ` (${inc.dispositionReason})` : ""}`,
      `- **Event Timestamp (UTC):** ${inc.event.eventTimestamp}`,
      `- **Affected Asset / Agent:** ${inc.event.agentName}${inc.event.agentId ? ` (ID ${inc.event.agentId})` : ""}`,
      `- **Wazuh Alert:** Rule ${inc.event.ruleId} (Level ${inc.wazuhRuleLevel}) — ${inc.event.ruleDescription ?? "N/A"}`,
      `- **Wazuh Document ID:** ${inc.event.externalId} (Index: ${inc.event.indexName ?? "N/A"})`,
      ``,
      `## Matched Indicator of Compromise`,
      `- **Observable:** ${inc.indicator.type.toUpperCase()} \`${inc.matchedValue}\` (matched field: \`${inc.matchedField}\`)`,
      `- **Intel Source:** ${inc.indicator.source.name}`,
      `- **IOC Severity / Confidence:** ${inc.severity.toUpperCase()} / ${inc.confidence}/100`,
      `- **Linked Threat Entities:** ${
        inc.indicator.relationships.length > 0
          ? inc.indicator.relationships
              .map((r) => `${r.relationshipType} ${r.entity.name}${r.isDemo ? " [Demo]" : ""}`)
              .join("; ")
          : "None"
      }`,
      ``,
      `## Evidence Chain`,
      ...inc.evidence.map((e, i) => `${i + 1}. [${e.evidenceType.toUpperCase()}] ${e.description}`),
      ``,
      `## SOC L1 Analyst Notes`,
      inc.analystNotes?.trim() || "(No analyst notes recorded yet)",
    ].join("\n");

    await navigator.clipboard.writeText(brief);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2200);
  }

  function handleExportJson() {
    if (!inc) return;
    const blob = new Blob([JSON.stringify(inc, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `incident-${inc.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/incidents"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Potential Incidents
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-[#0F172A]">
                Potential Incident
              </h1>
              <StatusBadge status={inc.status} />
              <SeverityBadge severity={inc.severity} />
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 tabular-nums">
                IOC Confidence: {inc.confidence}/100
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 tabular-nums">
                Wazuh Rule Level: {inc.wazuhRuleLevel}
              </span>
            </div>
            <p className="text-xs text-[#475569]">
              Matched <code className="font-mono-code text-[#0F172A]">{inc.matchedField}</code> ={" "}
              <code className="font-mono-code font-semibold text-[#1E40AF]">{inc.matchedValue}</code>{" "}
              on asset <strong className="text-[#0F172A]">{inc.event.agentName}</strong> at{" "}
              {formatLocalTime(inc.event.eventTimestamp)}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyEscalationBrief}
              className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              {copiedBrief ? "Copied SOC Brief!" : "Copy SOC Escalation Brief"}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export JSON
            </button>
          </div>
        </div>
      </div>

      {/* Analyst Caution Banner */}
      <div className="px-4 py-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong>SOC L1 Guidance:</strong> An exact IOC match indicates a triage lead, not confirmed compromise. Verify whether this event is synthetic, expected, or corroborated by adjacent host telemetry before escalating to L2.
        </div>
      </div>

      {/* Context Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="surface-card p-4 space-y-2.5 text-xs">
          <h2 className="text-sm font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-2">
            Wazuh Telemetry Context
          </h2>
          <dl className="grid grid-cols-3 gap-y-2">
            <dt className="text-[#475569]">Asset / Agent</dt>
            <dd className="col-span-2 font-medium text-[#0F172A]">
              {inc.event.agentName} {inc.event.agentId ? `(ID ${inc.event.agentId})` : ""}
            </dd>
            <dt className="text-[#475569]">Event Timestamp</dt>
            <dd className="col-span-2 tabular-nums">{formatLocalTime(inc.event.eventTimestamp)}</dd>
            <dt className="text-[#475569]">Wazuh Rule</dt>
            <dd className="col-span-2 font-medium">
              Rule {inc.event.ruleId} (Level {inc.event.ruleLevel}) — {inc.event.ruleDescription}
            </dd>
            <dt className="text-[#475569]">Wazuh Doc ID</dt>
            <dd className="col-span-2 font-mono-code break-all">{inc.event.externalId}</dd>
            <dt className="text-[#475569]">Index</dt>
            <dd className="col-span-2 font-mono-code">{inc.event.indexName ?? "—"}</dd>
          </dl>
        </section>

        <section className="surface-card p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Matched IOC Provenance
            </h2>
            <Link
              href={`/indicators/${inc.indicator.id}`}
              className="text-[#1E40AF] font-medium hover:underline"
            >
              Open IOC Detail
            </Link>
          </div>
          <dl className="grid grid-cols-3 gap-y-2">
            <dt className="text-[#475569]">Indicator</dt>
            <dd className="col-span-2 flex items-center gap-2">
              <IocTypeBadge type={inc.indicator.type} />
              <span className="font-mono-code font-medium">{inc.indicator.value}</span>
            </dd>
            <dt className="text-[#475569]">Intel Source</dt>
            <dd className="col-span-2 font-medium">{inc.indicator.source.name}</dd>
            <dt className="text-[#475569]">Severity / Conf</dt>
            <dd className="col-span-2">
              {inc.indicator.severity} · {inc.indicator.confidence}/100 (stored separately from Wazuh Level {inc.wazuhRuleLevel})
            </dd>
            <dt className="text-[#475569]">Linked Entities</dt>
            <dd className="col-span-2">
              {inc.indicator.relationships.length > 0
                ? inc.indicator.relationships
                    .map((r) => `${r.relationshipType} ${r.entity.name}${r.isDemo ? " [Demo]" : ""}`)
                    .join("; ")
                : "None"}
            </dd>
          </dl>
        </section>
      </div>

      {/* Triage Form + Recommended Next Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 surface-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            SOC L1 Triage &amp; Escalation Decision
          </h2>

          {feedback && (
            <div
              role="status"
              className={`px-3 py-2 text-xs rounded border flex items-center gap-2 ${
                feedback.kind === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-red-50 border-red-200 text-red-900"
              }`}
            >
              {feedback.kind === "ok" && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <form onSubmit={handleTriageSave} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="triage-status"
                  className="block text-xs font-medium text-[#334155] mb-1"
                >
                  Review Status
                </label>
                <select
                  id="triage-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
                >
                  <option value="new">New</option>
                  <option value="under_review">Under Review</option>
                  <option value="escalated">Escalated (to SOC L2 / IR)</option>
                  <option value="false_positive">False Positive (with reason)</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="triage-reason"
                  className="block text-xs font-medium text-[#334155] mb-1"
                >
                  Disposition / Escalation Reason {requiresReason ? "(Required)" : "(Optional)"}
                </label>
                <input
                  id="triage-reason"
                  type="text"
                  required={requiresReason}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Verified controlled synthetic test event / Escalated due to..."
                  className="w-full px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="triage-notes"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Analyst Investigation Notes
              </label>
              <textarea
                id="triage-notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document what was checked: asset context, adjacent logs, IOC provenance, and why this is or is not escalated..."
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {saving ? "Saving Decision..." : "Save Triage Decision"}
            </button>
          </form>
        </section>

        <section className="surface-card p-4 space-y-2.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Recommended Follow-up (SOC L1)
          </h2>
          <div className="text-xs text-[#334155] whitespace-pre-line leading-relaxed">
            {inc.recommendation}
          </div>
        </section>
      </div>

      {/* Evidence Chain + Raw JSON */}
      <section className="surface-card p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#0F172A]">
          Evidence Chain ({inc.evidence.length} records)
        </h2>
        <ul className="space-y-2">
          {inc.evidence.map((ev) => (
            <li
              key={ev.id}
              className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code font-semibold text-[#1E40AF] uppercase">
                  {ev.evidenceType}
                </span>
                <span className="text-[11px] text-[#475569] tabular-nums">
                  {formatLocalTime(ev.createdAt)}
                </span>
              </div>
              <p className="text-[#0F172A]">{ev.description}</p>
            </li>
          ))}
        </ul>

        <details className="pt-2">
          <summary className="text-xs font-medium text-[#1E40AF] cursor-pointer">
            Inspect Raw Wazuh Alert JSON
          </summary>
          <pre className="mt-2 p-3 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-mono-code overflow-x-auto max-h-80">
            {JSON.stringify(inc.event.rawEvent, null, 2)}
          </pre>
        </details>
      </section>
    </div>
  );
}
