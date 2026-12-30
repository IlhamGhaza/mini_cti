"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Plus, RefreshCw, Save } from "lucide-react";
import {
  IocTypeBadge,
  SeverityBadge,
  StatusBadge,
  formatLocalTime,
} from "@/components/Badges";

interface IndicatorDetail {
  id: string;
  type: string;
  value: string;
  valueNormalized: string;
  confidence: number;
  severity: string;
  status: string;
  firstSeen: string;
  lastSeen: string;
  tags: string[];
  notes: string | null;
  source: { name: string; kind: string };
  enrichmentResults: Array<{
    id: string;
    provider: string;
    status: string;
    result: Record<string, unknown>;
    queriedAt: string;
  }>;
  relationships: Array<{
    id: string;
    relationshipType: string;
    evidence: string;
    confidence: number;
    isDemo: boolean;
    createdAt: string;
    entity: { id: string; entityType: string; name: string; isDemo: boolean };
    source: { name: string };
  }>;
  incidents: Array<{
    id: string;
    status: string;
    severity: string;
    wazuhRuleLevel: number;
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
  }>;
}

export default function IndicatorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [ioc, setIoc] = useState<IndicatorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [relSaving, setRelSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editStatus, setEditStatus] = useState("active");
  const [editSeverity, setEditSeverity] = useState("medium");
  const [editConfidence, setEditConfidence] = useState(70);
  const [editNotes, setEditNotes] = useState("");

  const [showRelForm, setShowRelForm] = useState(false);
  const [relForm, setRelForm] = useState({
    entityType: "campaign",
    entityName: "",
    relationshipType: "indicates",
    sourceName: "Manual Analyst Assessment",
    evidence: "",
    confidence: 75,
    isDemo: true,
  });

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/indicators/${id}`, { cache: "no-store" });
      if (res.status === 404) {
        setIoc(null);
        return;
      }
      if (!res.ok) {
        setLoadError("Failed to load indicator details.");
        return;
      }
      const data: IndicatorDetail = await res.json();
      setIoc(data);
      setEditStatus(data.status);
      setEditSeverity(data.severity);
      setEditConfidence(data.confidence);
      setEditNotes(data.notes ?? "");
    } catch {
      setLoadError("Network error while loading indicator details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSaveMeta(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(`/api/indicators/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          severity: editSeverity,
          confidence: editConfidence,
          notes: editNotes,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.message ?? "Failed to update indicator metadata.");
        return;
      }
      setMessage("Indicator metadata updated.");
      await load();
    } catch {
      setError("Network error while updating indicator metadata.");
    } finally {
      setSaving(false);
    }
  }

  async function handleEnrich() {
    setEnriching(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(`/api/indicators/${id}/enrich`, {
        method: "POST",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.message ?? "Failed to run enrichment.");
        return;
      }
      setMessage("Enrichment completed with provider provenance recorded.");
      await load();
    } catch {
      setError("Network error while running enrichment.");
    } finally {
      setEnriching(false);
    }
  }

  async function handleAddRel(e: React.FormEvent) {
    e.preventDefault();
    setRelSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/graph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          indicatorId: id,
          ...relForm,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.message ?? "Failed to add evidenced relationship.");
        return;
      }
      setShowRelForm(false);
      setRelForm({
        entityType: "campaign",
        entityName: "",
        relationshipType: "indicates",
        sourceName: "Manual Analyst Assessment",
        evidence: "",
        confidence: 75,
        isDemo: true,
      });
      setMessage("Evidenced relationship added.");
      await load();
    } catch {
      setError("Network error while adding relationship.");
    } finally {
      setRelSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-4" aria-busy="true" aria-label="Loading indicator">
        <div className="h-6 w-56 rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded-[2px] bg-[var(--bg-subtle)] animate-pulse" />
        <div className="h-48 w-full rounded-[3px] bg-[var(--bg-subtle)] animate-pulse" />
      </div>
    );
  }
  if (loadError && !ioc) {
    return (
      <div className="space-y-3 py-8">
        <div role="alert" className="banner-err px-4 py-3 text-[13px] flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={load} className="btn-secondary h-11 sm:h-8 px-3 text-[12px] shrink-0">
            Retry
          </button>
        </div>
        <Link href="/indicators" className="text-[13px] text-[var(--accent)] underline inline-flex items-center min-h-[44px] sm:min-h-0">
          Back to indicators
        </Link>
      </div>
    );
  }
  if (!ioc) {
    return (
      <div className="space-y-3 py-8">
        <p className="text-[13px] font-medium" style={{ color: "var(--sev-critical)" }}>
          Indicator not found.
        </p>
        <Link href="/indicators" className="text-[13px] text-[var(--accent)] underline inline-flex items-center min-h-[44px] sm:min-h-0">
          Back to indicators
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/indicators"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] mb-3 min-h-[44px] sm:min-h-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to indicators
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <IocTypeBadge type={ioc.type} />
              <h1 className="text-[20px] font-semibold font-mono-code text-[var(--ink-primary)] break-words [overflow-wrap:anywhere]">
                {ioc.value}
              </h1>
              <SeverityBadge severity={ioc.severity} />
              <StatusBadge status={ioc.status} />
            </div>
            <p className="text-[12px] text-[var(--ink-muted)] tabular-nums">
              Normalized:{" "}
              <span className="font-mono-code text-[var(--ink-secondary)]">
                {ioc.valueNormalized}
              </span>
              {"  |  "}Source:{" "}
              <strong className="font-medium text-[var(--ink-primary)]">
                {ioc.source.name}
              </strong>
              {"  |  "}First seen: {formatLocalTime(ioc.firstSeen)}
              {"  |  "}Last seen: {formatLocalTime(ioc.lastSeen)}
            </p>
          </div>

          <button
            type="button"
            onClick={handleEnrich}
            disabled={enriching}
            className="btn-primary h-11 sm:h-8 px-3.5 text-[13px] inline-flex items-center gap-2 self-start sm:self-auto shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${enriching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {enriching ? "Running enrichment..." : "Run enrichment"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="banner-err px-4 py-2.5 text-[12px]">
          {error}
        </div>
      )}

      {message && (
        <div role="status" className="banner-info px-4 py-2.5 text-[12px]">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Metadata Edit Form */}
        <section className="space-y-4">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Lifecycle and confidence
            </h2>
          </div>
          <form onSubmit={handleSaveMeta} className="space-y-3">
            <div>
              <label
                htmlFor="meta-status"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
              >
                Status
              </label>
              <select
                id="meta-status"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px]"
              >
                <option value="active">Active (eligible for correlation)</option>
                <option value="under_review">Under review</option>
                <option value="inactive">Inactive (excluded from correlation)</option>
                <option value="expired">Expired</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="meta-sev"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Severity
                </label>
                <select
                  id="meta-sev"
                  value={editSeverity}
                  onChange={(e) => setEditSeverity(e.target.value)}
                  className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px]"
                >
                  <option value="informational">Informational</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="meta-conf"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Confidence (0-100)
                </label>
                <input
                  id="meta-conf"
                  type="number"
                  min={0}
                  max={100}
                  value={editConfidence}
                  onChange={(e) => setEditConfidence(Number(e.target.value))}
                  className="field-input w-full h-11 sm:h-9 px-2.5 text-[13px] tabular-nums"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="meta-notes"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
              >
                Analyst notes
              </label>
              <textarea
                id="meta-notes"
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="field-input w-full px-2.5 py-1.5 text-[13px]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="btn-secondary w-full h-11 sm:h-8 text-[13px] inline-flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              {saving ? "Saving..." : "Save changes"}
            </button>
          </form>
        </section>

        {/* Enrichment Provenance Panel */}
        <section className="lg:col-span-2 space-y-4">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Enrichment results and provenance
            </h2>
            <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
              {ioc.enrichmentResults.length} records
            </span>
          </div>

          {ioc.enrichmentResults.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[var(--border-strong)] rounded-[3px]">
              <StatusBadge status="not_queried" />
              <p className="text-[12px] text-[var(--ink-muted)] mt-2 max-w-md mx-auto">
                No enrichment lookup has been executed for this indicator yet. Click{" "}
                <strong>Run enrichment</strong> to query configured providers and local RFC classifiers.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]">
              {ioc.enrichmentResults.map((enr) => (
                <div key={enr.id} className="py-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
                        {enr.provider}
                      </span>
                      <StatusBadge status={enr.status} />
                    </div>
                    <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      Queried {formatLocalTime(enr.queriedAt)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
                    {Object.entries(enr.result).map(([k, v]) => {
                      if (k === "rawSummary") return null;
                      return (
                        <div key={k} className="flex gap-1.5">
                          <span className="text-[var(--ink-muted)] capitalize shrink-0">
                            {k}:
                          </span>
                          <span className="text-[var(--ink-primary)] break-words">
                            {v === null || v === undefined || v === ""
                              ? "Unavailable"
                              : String(v)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Relationships + Correlated Incidents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <section className="space-y-4">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Threat entity relationships
            </h2>
            <button
              type="button"
              onClick={() => setShowRelForm((v) => !v)}
              className="btn-secondary h-11 sm:h-7 px-2.5 text-[12px] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add link
            </button>
          </div>

          {showRelForm && (
            <form
              onSubmit={handleAddRel}
              className="surface-card p-3.5 space-y-2.5 bg-[var(--bg-subtle)]"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="rel-entity-type"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Entity type
                  </label>
                  <select
                    id="rel-entity-type"
                    value={relForm.entityType}
                    onChange={(e) =>
                      setRelForm({ ...relForm, entityType: e.target.value })
                    }
                    className="field-input w-full h-11 sm:h-8 px-2 text-[12px]"
                  >
                    <option value="campaign">Campaign</option>
                    <option value="malware">Malware</option>
                    <option value="threat_actor">Threat actor</option>
                    <option value="tool">Tool</option>
                    <option value="infrastructure">Infrastructure</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="rel-type"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Relationship type
                  </label>
                  <select
                    id="rel-type"
                    value={relForm.relationshipType}
                    onChange={(e) =>
                      setRelForm({ ...relForm, relationshipType: e.target.value })
                    }
                    className="field-input w-full h-11 sm:h-8 px-2 text-[12px]"
                  >
                    <option value="indicates">indicates</option>
                    <option value="part_of">part_of</option>
                    <option value="communicates_with">communicates_with</option>
                    <option value="attributed_to">attributed_to</option>
                    <option value="drops">drops</option>
                  </select>
                </div>
              </div>
              <div>
                <label
                  htmlFor="rel-entity-name"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Threat entity name
                </label>
                <input
                  id="rel-entity-name"
                  type="text"
                  required
                  placeholder="e.g. Demo Campaign"
                  value={relForm.entityName}
                  onChange={(e) =>
                    setRelForm({ ...relForm, entityName: e.target.value })
                  }
                  className="field-input w-full h-11 sm:h-8 px-2.5 text-[12px]"
                />
              </div>
              <div>
                <label
                  htmlFor="rel-source"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Source name
                </label>
                <input
                  id="rel-source"
                  type="text"
                  required
                  placeholder="e.g. Manual Analyst Assessment"
                  value={relForm.sourceName}
                  onChange={(e) =>
                    setRelForm({ ...relForm, sourceName: e.target.value })
                  }
                  className="field-input w-full h-11 sm:h-8 px-2.5 text-[12px]"
                />
              </div>
              <div>
                <label
                  htmlFor="rel-evidence"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Supporting evidence
                </label>
                <textarea
                  id="rel-evidence"
                  required
                  minLength={5}
                  rows={2}
                  placeholder="Evidence supporting this relationship (required)"
                  value={relForm.evidence}
                  onChange={(e) =>
                    setRelForm({ ...relForm, evidence: e.target.value })
                  }
                  className="field-input w-full px-2.5 py-1.5 text-[12px]"
                />
              </div>
              <div className="flex items-center justify-between pt-1 gap-2">
                <label className="inline-flex items-center gap-2 text-[12px] text-[var(--ink-secondary)] min-h-[44px] sm:min-h-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={relForm.isDemo}
                    onChange={(e) =>
                      setRelForm({ ...relForm, isDemo: e.target.checked })
                    }
                  />
                  Mark as demo
                </label>
                <button
                  type="submit"
                  disabled={relSaving}
                  className="btn-primary h-11 sm:h-7 px-3 text-[12px]"
                >
                  {relSaving ? "Saving..." : "Save link"}
                </button>
              </div>
            </form>
          )}

          {ioc.relationships.length === 0 ? (
            <p className="text-[12px] text-[var(--ink-muted)] py-4 border-b border-[var(--border-hairline)]">
              No relationships linked yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]">
              {ioc.relationships.map((rel) => (
                <li key={rel.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-medium text-[var(--ink-primary)]">
                      <span className="font-mono-code text-[var(--accent)]">
                        {rel.relationshipType}
                      </span>{" "}
                      {rel.entity.name}{" "}
                      <span className="text-[var(--ink-muted)] text-[11px] font-mono-code">
                        ({rel.entity.entityType.replace("_", " ")})
                      </span>
                    </div>
                    {rel.isDemo && (
                      <span className="banner-warn text-[11px] px-1.5 py-[1px] rounded-[2px]">
                        Demo
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-[var(--ink-secondary)]">
                    {rel.evidence}
                  </p>
                  <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                    Source: {rel.source.name}, confidence {rel.confidence}/100
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-4">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Correlated potential incidents
            </h2>
            <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
              {ioc.incidents.length} matched
            </span>
          </div>
          {ioc.incidents.length === 0 ? (
            <p className="text-[12px] text-[var(--ink-muted)] py-4 border-b border-[var(--border-hairline)]">
              No Wazuh alerts have matched this indicator yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]">
              {ioc.incidents.map((inc) => (
                <li
                  key={inc.id}
                  className="py-3 flex items-center justify-between gap-3 interactive-row"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[var(--ink-primary)]">
                      {inc.event.agentName} | Rule {inc.event.ruleId} (level{" "}
                      {inc.wazuhRuleLevel})
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] font-mono-code">
                      {inc.matchedField} = {inc.matchedValue}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {formatLocalTime(inc.event.eventTimestamp)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge status={inc.status} />
                    <Link
                      href={`/incidents/${inc.id}`}
                      className="text-[12px] font-medium text-[var(--accent)] hover:underline inline-flex items-center min-h-[44px] sm:min-h-0"
                    >
                      Open
                    </Link>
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
