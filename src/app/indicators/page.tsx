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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            Indicators of Compromise (IOC)
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Normalized, deduplicated indicators with source provenance, confidence, and lifecycle status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <a
            href={`/api/indicators/export/wazuh-cdb${typeFilter !== "all" ? `?type=${encodeURIComponent(typeFilter)}` : ""}`}
            download
            className="btn-secondary px-3 py-2 text-sm inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Export Wazuh CDB
          </a>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreate(true);
            }}
            className="btn-primary px-3.5 py-2 text-sm inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Indicator
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-3 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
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
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white text-[#0F172A]"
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
            className="px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
          >
            <option value="all">All Types</option>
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
            className="px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
          >
            <option value="all">All Severities</option>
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
            className="px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="under_review">Under Review</option>
            <option value="inactive">Inactive</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
              <tr>
                <th className="px-4 py-2.5">Type &amp; Value</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Severity</th>
                <th className="px-4 py-2.5">Confidence</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Last Seen</th>
                <th className="px-4 py-2.5 text-right">Links</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#475569]">
                    Loading indicators...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#475569]">
                    No indicators match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((ioc) => (
                  <tr key={ioc.id} className="interactive-row">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <IocTypeBadge type={ioc.type} />
                        <Link
                          href={`/indicators/${ioc.id}`}
                          className="font-mono-code text-xs font-medium text-[#1E40AF] hover:underline break-all"
                        >
                          {ioc.value}
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#334155]">
                      {ioc.source.name}
                    </td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={ioc.severity} />
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#0F172A]">
                      {ioc.confidence} / 100
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ioc.status} />
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#475569]">
                      {formatLocalTime(ioc.lastSeen)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {ioc._count.relationships} rel · {ioc._count.incidents} inc
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#475569]">
          <span className="tabular-nums">
            Showing {items.length} of {total} indicators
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

      {/* Create Indicator Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-ioc-title"
        >
          <div className="surface-card w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 id="create-ioc-title" className="text-base font-semibold">
                Add Indicator of Compromise
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close modal"
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="px-3 py-2 text-xs rounded bg-red-50 border border-red-200 text-red-800"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="ioc-type"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    IOC Type
                  </label>
                  <select
                    id="ioc-type"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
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
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    Observable Value
                  </label>
                  <input
                    id="ioc-value"
                    type="text"
                    required
                    value={form.value}
                    onChange={(e) => setForm({ ...form, value: e.target.value })}
                    placeholder="e.g. 198.51.100.25"
                    className="w-full px-3 py-1.5 text-sm font-mono-code border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ioc-source"
                  className="block text-xs font-medium text-[#334155] mb-1"
                >
                  Intelligence Source (Provenance)
                </label>
                <input
                  id="ioc-source"
                  type="text"
                  required
                  value={form.sourceName}
                  onChange={(e) =>
                    setForm({ ...form, sourceName: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] rounded-md"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="ioc-severity"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    Severity
                  </label>
                  <select
                    id="ioc-severity"
                    value={form.severity}
                    onChange={(e) =>
                      setForm({ ...form, severity: e.target.value })
                    }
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
                  <label
                    htmlFor="ioc-confidence"
                    className="block text-xs font-medium text-[#334155] mb-1"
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
                    className="w-full px-2.5 py-1.5 text-sm tabular-nums border border-[#CBD5E1] rounded-md"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ioc-status"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="ioc-status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="under_review">Under Review</option>
                    <option value="inactive">Inactive</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="ioc-notes"
                  className="block text-xs font-medium text-[#334155] mb-1"
                >
                  Analyst Notes
                </label>
                <textarea
                  id="ioc-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Context, reference ticket, or synthetic test note..."
                  className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="btn-secondary px-3.5 py-1.5 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary px-4 py-1.5 text-sm"
                >
                  {submitting ? "Saving..." : "Save Indicator"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
