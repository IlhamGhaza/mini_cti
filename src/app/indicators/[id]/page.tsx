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
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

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
    try {
      const res = await fetch(`/api/indicators/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data: IndicatorDetail = await res.json();
        setIoc(data);
        setEditStatus(data.status);
        setEditSeverity(data.severity);
        setEditConfidence(data.confidence);
        setEditNotes(data.notes ?? "");
      }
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
      if (res.ok) {
        setMessage("Indicator metadata updated.");
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleEnrich() {
    setEnriching(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/indicators/${id}/enrich`, {
        method: "POST",
      });
      if (res.ok) {
        setMessage("Enrichment completed with provider provenance recorded.");
        await load();
      }
    } finally {
      setEnriching(false);
    }
  }

  async function handleAddRel(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch("/api/graph", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        indicatorId: id,
        ...relForm,
      }),
    });
    if (res.ok) {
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
    }
  }

  if (loading) {
    return <div className="text-sm text-[#475569] py-8">Loading indicator...</div>;
  }
  if (!ioc) {
    return (
      <div className="space-y-3 py-8">
        <p className="text-sm font-medium text-red-700">Indicator not found.</p>
        <Link href="/indicators" className="text-sm text-[#1E40AF] underline">
          Back to Indicators
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/indicators"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Indicators
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <IocTypeBadge type={ioc.type} />
              <h1 className="text-xl font-semibold font-mono-code text-[#0F172A] break-all">
                {ioc.value}
              </h1>
              <SeverityBadge severity={ioc.severity} />
              <StatusBadge status={ioc.status} />
            </div>
            <p className="text-xs text-[#475569]">
              Normalized:{" "}
              <span className="font-mono-code">{ioc.valueNormalized}</span> · Source:{" "}
              <strong className="text-[#0F172A]">{ioc.source.name}</strong> · First
              seen: {formatLocalTime(ioc.firstSeen)} · Last seen:{" "}
              {formatLocalTime(ioc.lastSeen)}
            </p>
          </div>

          <button
            type="button"
            onClick={handleEnrich}
            disabled={enriching}
            className="btn-primary px-3.5 py-2 text-sm inline-flex items-center gap-2 self-start sm:self-auto"
          >
            <RefreshCw
              className={`w-4 h-4 ${enriching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {enriching ? "Running Enrichment..." : "Run Enrichment"}
          </button>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs rounded-md bg-blue-50 border border-blue-200 text-blue-900"
        >
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Metadata Edit Form */}
        <section className="surface-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Lifecycle &amp; Confidence
          </h2>
          <form onSubmit={handleSaveMeta} className="space-y-3">
            <div>
              <label htmlFor="meta-status" className="block text-xs font-medium text-[#334155] mb-1">
                Status
              </label>
              <select
                id="meta-status"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
              >
                <option value="active">Active (eligible for correlation)</option>
                <option value="under_review">Under Review</option>
                <option value="inactive">Inactive (excluded from correlation)</option>
                <option value="expired">Expired</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="meta-sev" className="block text-xs font-medium text-[#334155] mb-1">
                  Severity
                </label>
                <select
                  id="meta-sev"
                  value={editSeverity}
                  onChange={(e) => setEditSeverity(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
                >
                  <option value="informational">Informational</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label htmlFor="meta-conf" className="block text-xs font-medium text-[#334155] mb-1">
                  Confidence (0–100)
                </label>
                <input
                  id="meta-conf"
                  type="number"
                  min={0}
                  max={100}
                  value={editConfidence}
                  onChange={(e) => setEditConfidence(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm tabular-nums border border-[#CBD5E1] rounded-md"
                />
              </div>
            </div>
            <div>
              <label htmlFor="meta-notes" className="block text-xs font-medium text-[#334155] mb-1">
                Analyst Notes
              </label>
              <textarea
                id="meta-notes"
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="btn-secondary w-full py-1.5 text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </section>

        {/* Enrichment Provenance Panel */}
        <section className="lg:col-span-2 surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Enrichment Results &amp; Provenance
              </h2>
              <p className="text-xs text-[#475569]">
                Provider status, lookup timestamp, and returned attributes. Unconfigured providers are explicitly marked Unavailable.
              </p>
            </div>
          </div>

          {ioc.enrichmentResults.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-[#CBD5E1] rounded-md">
              <StatusBadge status="not_queried" />
              <p className="text-xs text-[#475569] mt-2">
                No enrichment lookup has been executed for this indicator yet. Click{" "}
                <strong>Run Enrichment</strong> to query configured providers and local RFC classifiers.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {ioc.enrichmentResults.map((enr) => (
                <div
                  key={enr.id}
                  className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {enr.provider}
                      </span>
                      <StatusBadge status={enr.status} />
                    </div>
                    <span className="text-[11px] text-[#475569] tabular-nums">
                      Queried: {formatLocalTime(enr.queriedAt)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    {Object.entries(enr.result).map(([k, v]) => {
                      if (k === "rawSummary") return null;
                      return (
                        <div key={k} className="flex gap-1.5">
                          <span className="text-[#475569] capitalize shrink-0">
                            {k}:
                          </span>
                          <span className="text-[#0F172A] break-words">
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Threat Entity Relationships
              </h2>
              <p className="text-xs text-[#475569]">
                Every relationship requires a documented source and evidence.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRelForm((v) => !v)}
              className="btn-secondary px-2.5 py-1 text-xs inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Link
            </button>
          </div>

          {showRelForm && (
            <form
              onSubmit={handleAddRel}
              className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={relForm.entityType}
                  onChange={(e) =>
                    setRelForm({ ...relForm, entityType: e.target.value })
                  }
                  className="px-2 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white"
                >
                  <option value="campaign">Campaign</option>
                  <option value="malware">Malware</option>
                  <option value="threat_actor">Threat Actor</option>
                  <option value="tool">Tool</option>
                  <option value="infrastructure">Infrastructure</option>
                </select>
                <select
                  value={relForm.relationshipType}
                  onChange={(e) =>
                    setRelForm({ ...relForm, relationshipType: e.target.value })
                  }
                  className="px-2 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white"
                >
                  <option value="indicates">indicates</option>
                  <option value="part_of">part_of</option>
                  <option value="communicates_with">communicates_with</option>
                  <option value="attributed_to">attributed_to</option>
                  <option value="drops">drops</option>
                </select>
              </div>
              <input
                type="text"
                required
                placeholder="Threat entity name (e.g. Demo Campaign)"
                value={relForm.entityName}
                onChange={(e) =>
                  setRelForm({ ...relForm, entityName: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white"
              />
              <input
                type="text"
                required
                placeholder="Source name"
                value={relForm.sourceName}
                onChange={(e) =>
                  setRelForm({ ...relForm, sourceName: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white"
              />
              <textarea
                required
                minLength={5}
                rows={2}
                placeholder="Evidence supporting this relationship (required)"
                value={relForm.evidence}
                onChange={(e) =>
                  setRelForm({ ...relForm, evidence: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white"
              />
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-xs text-[#334155]">
                  <input
                    type="checkbox"
                    checked={relForm.isDemo}
                    onChange={(e) =>
                      setRelForm({ ...relForm, isDemo: e.target.checked })
                    }
                  />
                  Mark as Demo/Illustrative
                </label>
                <button type="submit" className="btn-primary px-3 py-1 text-xs">
                  Save Relationship
                </button>
              </div>
            </form>
          )}

          {ioc.relationships.length === 0 ? (
            <p className="text-xs text-[#475569] py-4">
              No relationships linked yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {ioc.relationships.map((rel) => (
                <li
                  key={rel.id}
                  className="p-3 rounded-md border border-[#E2E8F0] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-medium text-[#0F172A]">
                      <span className="font-mono-code text-[#1E40AF]">
                        {rel.relationshipType}
                      </span>{" "}
                      → {rel.entity.name}{" "}
                      <span className="text-[#475569] uppercase text-[10px]">
                        ({rel.entity.entityType.replace("_", " ")})
                      </span>
                    </div>
                    {rel.isDemo && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        Demo/Illustrative
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#334155]">{rel.evidence}</p>
                  <div className="text-[11px] text-[#475569]">
                    Source: {rel.source.name} · Confidence: {rel.confidence}/100
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="surface-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Correlated Potential Incidents ({ioc.incidents.length})
          </h2>
          {ioc.incidents.length === 0 ? (
            <p className="text-xs text-[#475569] py-4">
              No Wazuh alerts have matched this indicator yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {ioc.incidents.map((inc) => (
                <li
                  key={inc.id}
                  className="p-3 rounded-md border border-[#E2E8F0] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#0F172A]">
                      {inc.event.agentName} · Rule {inc.event.ruleId} (Lvl{" "}
                      {inc.wazuhRuleLevel})
                    </div>
                    <div className="text-[11px] text-[#475569] font-mono-code">
                      {inc.matchedField} = {inc.matchedValue}
                    </div>
                    <div className="text-[11px] text-[#475569] tabular-nums">
                      {formatLocalTime(inc.event.eventTimestamp)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={inc.status} />
                    <Link
                      href={`/incidents/${inc.id}`}
                      className="text-xs font-medium text-[#1E40AF] hover:underline"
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
