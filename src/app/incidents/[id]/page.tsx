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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState("under_review");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/incidents/${id}`, { cache: "no-store" });
      if (res.status === 404) {
        setInc(null);
        return;
      }
      if (!res.ok) {
        setLoadError("Failed to load incident details.");
        return;
      }
      const data: IncidentDetail = await res.json();
      setInc(data);
      setStatus(data.status);
      setReason(data.dispositionReason ?? "");
      setNotes(data.analystNotes ?? "");
    } catch {
      setLoadError("Network error while loading incident details.");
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
    return (
      <div className="space-y-4 py-4" aria-busy="true" aria-label="Loading incident">
        <div className="h-6 w-48 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
        <div className="h-40 w-full rounded-[3px] bg-[var(--bg-subtle)] animate-pulse" />
      </div>
    );
  }
  if (loadError && !inc) {
    return (
      <div className="space-y-3 py-8">
        <div role="alert" className="banner-err px-4 py-3 text-[13px] flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={load} className="btn-secondary h-11 sm:h-8 px-3 text-[12px] shrink-0">
            Retry
          </button>
        </div>
        <Link href="/incidents" className="text-[13px] text-[var(--accent)] underline inline-flex items-center min-h-[44px] sm:min-h-0">
          Back to queue
        </Link>
      </div>
    );
  }
  if (!inc) {
    return (
      <div className="space-y-3 py-8">
        <p className="text-[13px]" style={{ color: "var(--sev-critical)" }}>
          Incident not found.
        </p>
        <Link href="/incidents" className="text-[13px] text-[var(--accent)] underline inline-flex items-center min-h-[44px] sm:min-h-0">
          Back to queue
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
      `- **Wazuh Alert:** Rule ${inc.event.ruleId} (Level ${inc.wazuhRuleLevel}): ${inc.event.ruleDescription ?? "N/A"}`,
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

    try {
      await navigator.clipboard.writeText(brief);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2200);
    } catch {
      setFeedback({
        kind: "err",
        text: "Clipboard access denied. Copy the brief manually or use Export JSON.",
      });
    }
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
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] mb-3 min-h-[44px] sm:min-h-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to potential incidents
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                Potential Incident
              </h1>
              <StatusBadge status={inc.status} />
              <SeverityBadge severity={inc.severity} />
              <span className="text-[11px] font-mono-code px-1.5 py-[1px] rounded-[2px] border border-[var(--border-strong)] text-[var(--ink-secondary)] tabular-nums">
                Conf {inc.confidence}/100
              </span>
              <span className="text-[11px] font-mono-code px-1.5 py-[1px] rounded-[2px] border border-[var(--border-strong)] text-[var(--ink-secondary)] tabular-nums">
                Wazuh L{inc.wazuhRuleLevel}
              </span>
            </div>
            <p className="text-[12px] text-[var(--ink-muted)] tabular-nums">
              Matched{" "}
              <code className="font-mono-code text-[var(--ink-primary)]">
                {inc.matchedField}
              </code>{" "}
              ={" "}
              <code className="font-mono-code font-semibold text-[var(--accent)]">
                {inc.matchedValue}
              </code>{" "}
              on{" "}
              <strong className="font-medium text-[var(--ink-primary)]">
                {inc.event.agentName}
              </strong>{" "}
              at {formatLocalTime(inc.event.eventTimestamp)}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyEscalationBrief}
              className="btn-secondary h-11 sm:h-8 px-3 text-[12px] inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              {copiedBrief ? "Copied brief" : "Copy escalation brief"}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="btn-secondary h-11 sm:h-8 px-3 text-[12px] inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export JSON
            </button>
          </div>
        </div>
      </div>

      {/* Analyst Caution Banner */}
      <div className="banner-warn px-4 py-3 text-[12px] flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong>SOC L1 guidance:</strong> An exact IOC match indicates a triage lead, not confirmed compromise. Verify whether this event is synthetic, expected, or corroborated by adjacent host telemetry before escalating to L2.
        </div>
      </div>

      {/* Context Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <section className="space-y-3">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Wazuh telemetry context
            </h2>
          </div>
          <dl className="divide-y divide-[var(--border-hairline)] text-[12px]">
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Asset / agent</dt>
              <dd className="col-span-2 font-medium text-[var(--ink-primary)]">
                {inc.event.agentName} {inc.event.agentId ? `(ID ${inc.event.agentId})` : ""}
              </dd>
            </div>
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Event timestamp</dt>
              <dd className="col-span-2 tabular-nums text-[var(--ink-primary)]">
                {formatLocalTime(inc.event.eventTimestamp)}
              </dd>
            </div>
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Wazuh rule</dt>
              <dd className="col-span-2 font-medium text-[var(--ink-primary)]">
                Rule {inc.event.ruleId} (level {inc.event.ruleLevel}){inc.event.ruleDescription ? `: ${inc.event.ruleDescription}` : ""}
              </dd>
            </div>
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Wazuh doc ID</dt>
              <dd className="col-span-2 font-mono-code break-words [overflow-wrap:anywhere] text-[var(--ink-primary)]">
                {inc.event.externalId}
              </dd>
            </div>
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Index</dt>
              <dd className="col-span-2 font-mono-code text-[var(--ink-primary)]">
                {inc.event.indexName ?? "-"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="space-y-3">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Matched IOC provenance
            </h2>
            <Link
              href={`/indicators/${inc.indicator.id}`}
              className="text-[12px] font-medium text-[var(--accent)] hover:underline inline-flex items-center min-h-[44px] sm:min-h-0"
            >
              Open IOC detail
            </Link>
          </div>
          <dl className="divide-y divide-[var(--border-hairline)] text-[12px]">
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Indicator</dt>
              <dd className="col-span-2 flex items-center gap-2 flex-wrap">
                <IocTypeBadge type={inc.indicator.type} />
                <span className="font-mono-code font-medium text-[var(--ink-primary)] break-words [overflow-wrap:anywhere]">
                  {inc.indicator.value}
                </span>
              </dd>
            </div>
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Intel source</dt>
              <dd className="col-span-2 font-medium text-[var(--ink-primary)]">
                {inc.indicator.source.name}
              </dd>
            </div>
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Severity / conf.</dt>
              <dd className="col-span-2 text-[var(--ink-primary)] tabular-nums">
                {inc.indicator.severity}, {inc.indicator.confidence}/100 (stored separately from Wazuh level {inc.wazuhRuleLevel})
              </dd>
            </div>
            <div className="py-2 grid grid-cols-3 gap-2">
              <dt className="text-[var(--ink-muted)]">Linked entities</dt>
              <dd className="col-span-2 text-[var(--ink-primary)]">
                {inc.indicator.relationships.length > 0
                  ? inc.indicator.relationships
                      .map((r) => `${r.relationshipType} ${r.entity.name}${r.isDemo ? " [Demo]" : ""}`)
                      .join("; ")
                  : "None"}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Triage Form + Recommended Next Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <section className="lg:col-span-2 space-y-4">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              SOC L1 triage and escalation decision
            </h2>
          </div>

          {feedback && (
            <div
              role="status"
              className={`px-3 py-2 text-[12px] flex items-center gap-2 ${
                feedback.kind === "ok" ? "banner-ok" : "banner-err"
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
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Review status
                </label>
                <select
                  id="triage-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px]"
                >
                  <option value="new">New</option>
                  <option value="under_review">Under review</option>
                  <option value="escalated">Escalated (to SOC L2 / IR)</option>
                  <option value="false_positive">False positive (with reason)</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="triage-reason"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Disposition / escalation reason {requiresReason ? "(required)" : "(optional)"}
                </label>
                <input
                  id="triage-reason"
                  type="text"
                  required={requiresReason}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Verified controlled synthetic test event..."
                  className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="triage-notes"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
              >
                Analyst investigation notes
              </label>
              <textarea
                id="triage-notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document what was checked: asset context, adjacent logs, IOC provenance, and why this is or is not escalated..."
                className="field-input w-full px-3 py-2 text-[13px]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary h-11 sm:h-9 px-4 text-[13px] inline-flex items-center gap-2"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              {saving ? "Saving decision..." : "Save triage decision"}
            </button>
          </form>
        </section>

        <section className="space-y-3">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Recommended follow-up
            </h2>
          </div>
          <div className="text-[12px] text-[var(--ink-secondary)] whitespace-pre-line leading-relaxed">
            {inc.recommendation}
          </div>
        </section>
      </div>

      {/* Evidence Chain + Raw JSON */}
      <section className="space-y-4">
        <div className="swiss-section-head">
          <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
            Evidence chain
          </h2>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {inc.evidence.length} records
          </span>
        </div>
        <ul className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]">
          {inc.evidence.map((ev) => (
            <li key={ev.id} className="py-3 text-[12px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code font-semibold text-[var(--accent)] uppercase text-[11px]">
                  {ev.evidenceType}
                </span>
                <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                  {formatLocalTime(ev.createdAt)}
                </span>
              </div>
              <p className="text-[var(--ink-primary)]">{ev.description}</p>
            </li>
          ))}
        </ul>

        <details className="pt-1">
          <summary className="text-[12px] font-medium text-[var(--accent)] cursor-pointer min-h-[44px] sm:min-h-0 flex items-center">
            Inspect raw Wazuh alert JSON
          </summary>
          <pre className="mt-2 p-3 rounded-[3px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11px] font-mono-code text-[var(--ink-primary)] overflow-x-auto max-h-80">
            {JSON.stringify(inc.event.rawEvent, null, 2)}
          </pre>
        </details>
      </section>
    </div>
  );
}
