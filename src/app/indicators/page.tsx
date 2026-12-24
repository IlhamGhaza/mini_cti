"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Download, Plus, Search, X } from "lucide-react";
import {
  IocTypeBadge,
  SeverityBadge,
  StatusBadge,
  formatLocalTime,
} from "@/components/Badges";

interface IndicatorItem {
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
  _count: {
    enrichmentResults: number;
    relationships: number;
    incidents: number;
  };
}

export default function IndicatorsPage() {
  const [items, setItems] = useState<IndicatorItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    type: "ipv4",
    value: "",
    sourceName: "Manual Analyst Entry",
    confidence: 80,
    severity: "high",
    status: "active",
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (q.trim()) params.set("q", q.trim());
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (severityFilter !== "all") params.set("severity", severityFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await fetch(`/api/indicators?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setItems(json.items);
        setTotal(json.pagination.total);
        setTotalPages(json.pagination.totalPages);
      }
    } finally {
      setLoading(false);
    }
  }, [page, q, typeFilter, severityFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch("/api/indicators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.message ?? "Failed to create indicator.");
      } else {
        setShowCreate(false);
        setForm({
          type: "ipv4",
          value: "",
          sourceName: "Manual Analyst Entry",
          confidence: 80,
          severity: "high",
          status: "active",
          notes: "",
        });
        setPage(1);
        await load();
      }
    } catch {
      setFormError("Network error while creating indicator.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] leading-tight text-[var(--ink-primary)]">
            Indicators of Compromise
          </h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-1">
            Normalized, deduplicated indicators with source provenance, confidence, and lifecycle status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <a
            href={`/api/indicators/export/wazuh-cdb${typeFilter !== "all" ? `?type=${encodeURIComponent(typeFilter)}` : ""}`}
            download
            className="btn-secondary h-8 px-3 text-[13px] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Wazuh CDB
          </a>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreate(true);
            }}
            className="btn-primary h-8 px-3.5 text-[13px] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add indicator
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search
            className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search value, normalized IOC, or notes..."
            aria-label="Search indicators"
            className="field-input w-full h-9 pl-9 pr-3 text-[13px]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value);
            }}
            className="field-input h-9 px-2.5 text-[13px]"
          >
            <option value="all">All types</option>
            <option value="ipv4">IPv4</option>
            <option value="ipv6">IPv6</option>
            <option value="domain">Domain</option>
            <option value="url">URL</option>
            <option value="md5">MD5</option>
            <option value="sha1">SHA1</option>
            <option value="sha256">SHA256</option>
            <option value="email">Email</option>
          </select>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => {
              setPage(1);
              setSeverityFilter(e.target.value);
            }}
            className="field-input h-9 px-2.5 text-[13px]"
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="informational">Informational</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="field-input h-9 px-2.5 text-[13px]"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="under_review">Under review</option>
            <option value="inactive">Inactive</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      </div>

      {/* Ledger Table */}
      <section>
        <div className="swiss-section-head">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
            Indicator ledger
          </h2>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {total} total
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[12px] font-medium text-[var(--ink-muted)]">
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Type and value</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Source</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Severity</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Confidence</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Status</th>
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">Last seen</th>
                <th className="py-2.5 text-right font-medium whitespace-nowrap">Links</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[12px] text-[var(--ink-muted)]">
                    Loading indicators...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[12px] text-[var(--ink-muted)]">
                    No indicators match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((ioc) => (
                  <tr key={ioc.id} className="interactive-row">
                    <td className="py-3 pr-3 min-w-[220px] max-w-[300px]">
                      <div className="flex items-center gap-2">
                        <IocTypeBadge type={ioc.type} />
                        <Link
                          href={`/indicators/${ioc.id}`}
                          className="font-mono-code text-[12px] font-medium text-[var(--accent)] hover:underline break-all"
                        >
                          {ioc.value}
                        </Link>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-[12px] text-[var(--ink-secondary)] min-w-[140px]">
                      {ioc.source.name}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <SeverityBadge severity={ioc.severity} />
                    </td>
                    <td className="py-3 pr-3 text-[12px] tabular-nums text-[var(--ink-primary)] whitespace-nowrap">
                      {ioc.confidence} / 100
                    </td>
                    <td className="py-3 pr-3">
                      <StatusBadge status={ioc.status} />
                    </td>
                    <td className="py-3 pr-3 text-[12px] tabular-nums text-[var(--ink-muted)] whitespace-nowrap">
                      {formatLocalTime(ioc.lastSeen)}
                    </td>
                    <td className="py-3 text-right text-[12px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                      {ioc._count.relationships} rel, {ioc._count.incidents} inc
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="py-3 border-t border-[var(--border-hairline)] flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
          <span className="tabular-nums">
            Showing {items.length} of {total} indicators
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-secondary px-2.5 py-1 text-[12px]"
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
              className="btn-secondary px-2.5 py-1 text-[12px]"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Create Indicator Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-ioc-title"
        >
          <div className="surface-card w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
              <h2 id="create-ioc-title" className="text-[15px] font-semibold text-[var(--ink-primary)]">
                Add indicator of compromise
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close modal"
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div role="alert" className="banner-err px-3 py-2 text-[12px]">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="ioc-type"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    IOC type
                  </label>
                  <select
                    id="ioc-type"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="field-input w-full h-9 px-2.5 text-[13px]"
                  >
                    <option value="ipv4">IPv4</option>
                    <option value="ipv6">IPv6</option>
                    <option value="domain">Domain</option>
                    <option value="url">URL</option>
                    <option value="md5">MD5</option>
                    <option value="sha1">SHA1</option>
                    <option value="sha256">SHA256</option>
                    <option value="email">Email</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="ioc-value"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Observable value
                  </label>
                  <input
                    id="ioc-value"
                    type="text"
                    required
                    value={form.value}
                    onChange={(e) => setForm({ ...form, value: e.target.value })}
                    placeholder="e.g. 198.51.100.25"
                    className="field-input w-full h-9 px-3 text-[13px] font-mono-code"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ioc-source"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Intelligence source
                </label>
                <input
                  id="ioc-source"
                  type="text"
                  required
                  value={form.sourceName}
                  onChange={(e) =>
                    setForm({ ...form, sourceName: e.target.value })
                  }
                  className="field-input w-full h-9 px-3 text-[13px]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="ioc-severity"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Severity
                  </label>
                  <select
                    id="ioc-severity"
                    value={form.severity}
                    onChange={(e) =>
                      setForm({ ...form, severity: e.target.value })
                    }
                    className="field-input w-full h-9 px-2.5 text-[13px]"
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
                    htmlFor="ioc-confidence"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Confidence (0–100)
                  </label>
                  <input
                    id="ioc-confidence"
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={form.confidence}
                    onChange={(e) =>
                      setForm({ ...form, confidence: Number(e.target.value) })
                    }
                    className="field-input w-full h-9 px-2.5 text-[13px] tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ioc-status"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="ioc-status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="field-input w-full h-9 px-2.5 text-[13px]"
                  >
                    <option value="active">Active</option>
                    <option value="under_review">Under review</option>
                    <option value="inactive">Inactive</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="ioc-notes"
                  className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Analyst notes
                </label>
                <textarea
                  id="ioc-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Context, reference ticket, or synthetic test note..."
                  className="field-input w-full px-3 py-1.5 text-[13px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="btn-secondary h-8 px-3.5 text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary h-8 px-4 text-[13px]"
                >
                  {submitting ? "Saving..." : "Save indicator"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
