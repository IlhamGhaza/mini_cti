"use client";

export function SeverityBadge({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const colors: Record<string, string> = {
    critical: "var(--sev-critical)",
    high: "var(--sev-high)",
    medium: "var(--sev-medium)",
    low: "var(--sev-low)",
    informational: "var(--ink-muted)",
  };
  const color = colors[s] ?? "var(--ink-muted)";

  return (
    <span
      className="inline-flex items-center gap-2 text-[12px] font-semibold capitalize whitespace-nowrap"
      style={{ color }}
    >
      <span
        className="w-[3px] h-3 rounded-[1px] shrink-0"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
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
    under_review: "Under review",
    new: "New",
    escalated: "Escalated",
    closed: "Closed",
    false_positive: "False positive",
    completed: "Completed",
    partial: "Partial",
    failed: "Failed",
    success: "Success",
    unavailable: "Unavailable",
    not_queried: "Not queried",
    rate_limited: "Rate limited",
    error: "Error",
    accepted: "Accepted",
    duplicate: "Duplicate",
    rejected: "Rejected",
  };
  const colorMap: Record<string, string> = {
    active: "var(--ok)",
    completed: "var(--ok)",
    success: "var(--ok)",
    accepted: "var(--ok)",
    new: "var(--accent)",
    under_review: "var(--sev-high)",
    partial: "var(--sev-high)",
    duplicate: "var(--sev-high)",
    rate_limited: "var(--sev-high)",
    escalated: "var(--sev-critical)",
    failed: "var(--sev-critical)",
    rejected: "var(--sev-critical)",
    error: "var(--sev-critical)",
    inactive: "var(--ink-muted)",
    expired: "var(--ink-muted)",
    closed: "var(--ink-muted)",
    false_positive: "var(--ink-muted)",
    unavailable: "var(--ink-muted)",
    not_queried: "var(--ink-muted)",
  };
  const color = colorMap[s] ?? "var(--ink-secondary)";

  return (
    <span
      className="inline-flex items-center text-[12px] font-semibold whitespace-nowrap"
      style={{ color }}
    >
      {labels[s] ?? status}
    </span>
  );
}

export function IocTypeBadge({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center px-1.5 py-[1px] text-[11px] font-medium font-mono-code rounded-[2px] border border-[var(--border-strong)] text-[var(--ink-secondary)] uppercase whitespace-nowrap">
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
