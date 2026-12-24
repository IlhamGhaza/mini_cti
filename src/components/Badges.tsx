"use client";

export function SeverityBadge({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const styles: Record<string, string> = {
    critical: "bg-red-50 text-red-700 border-red-200",
    high: "bg-orange-50 text-orange-700 border-orange-200",
    medium: "bg-amber-50 text-amber-800 border-amber-200",
    low: "bg-sky-50 text-sky-700 border-sky-200",
    informational: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border capitalize whitespace-nowrap ${
        styles[s] ?? "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {s}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  const labels: Record<string, string> = {
    active: "Active",
    inactive: "Inactive",
    expired: "Expired",
    under_review: "Under Review",
    new: "New",
    escalated: "Escalated",
    closed: "Closed",
    false_positive: "False Positive",
    completed: "Completed",
    partial: "Partial",
    failed: "Failed",
    success: "Success",
    unavailable: "Unavailable",
    not_queried: "Not Queried",
    rate_limited: "Rate Limited",
    error: "Error",
    accepted: "Accepted",
    duplicate: "Duplicate",
    rejected: "Rejected",
  };
  const styles: Record<string, string> = {
    active: "bg-emerald-50 text-emerald-800 border-emerald-200",
    completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
    success: "bg-emerald-50 text-emerald-800 border-emerald-200",
    accepted: "bg-emerald-50 text-emerald-800 border-emerald-200",
    new: "bg-blue-50 text-blue-800 border-blue-200",
    under_review: "bg-amber-50 text-amber-800 border-amber-200",
    partial: "bg-amber-50 text-amber-800 border-amber-200",
    duplicate: "bg-amber-50 text-amber-800 border-amber-200",
    rate_limited: "bg-amber-50 text-amber-800 border-amber-200",
    escalated: "bg-red-50 text-red-700 border-red-200",
    failed: "bg-red-50 text-red-700 border-red-200",
    rejected: "bg-red-50 text-red-700 border-red-200",
    error: "bg-red-50 text-red-700 border-red-200",
    inactive: "bg-slate-100 text-slate-600 border-slate-200",
    expired: "bg-slate-100 text-slate-600 border-slate-200",
    closed: "bg-slate-100 text-slate-700 border-slate-200",
    false_positive: "bg-slate-100 text-slate-700 border-slate-300",
    unavailable: "bg-slate-100 text-slate-700 border-slate-300",
    not_queried: "bg-slate-50 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${
        styles[s] ?? "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {labels[s] ?? status}
    </span>
  );
}

export function IocTypeBadge({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium font-mono-code rounded bg-slate-100 text-slate-700 border border-slate-200 uppercase whitespace-nowrap">
      {type}
    </span>
  );
}

export function formatLocalTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}
