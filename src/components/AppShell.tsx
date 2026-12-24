"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Database,
  FileUp,
  LayoutDashboard,
  Menu,
  Moon,
  Network,
  Shield,
  Sun,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/indicators", label: "Indicators", icon: Database },
  { href: "/ingestions", label: "Ingestion", icon: FileUp },
  { href: "/graph", label: "Relationship Graph", icon: Network },
  { href: "/events", label: "Wazuh Events", icon: Activity },
  { href: "/incidents", label: "Incidents", icon: AlertTriangle },
];

function getBreadcrumbLabel(pathname: string): string {
  if (pathname === "/") return "Overview";
  if (pathname.startsWith("/indicators/")) return "Indicators / Detail";
  if (pathname.startsWith("/indicators")) return "Indicators";
  if (pathname.startsWith("/ingestions")) return "Ingestion";
  if (pathname.startsWith("/graph")) return "Relationship Graph";
  if (pathname.startsWith("/events")) return "Wazuh Events";
  if (pathname.startsWith("/incidents/")) return "Incidents / Triage";
  if (pathname.startsWith("/incidents")) return "Incidents";
  return "Overview";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (current === "dark") {
      setTheme("dark");
    }
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("mini-cti-theme", next);
    } catch {
      // ignore storage errors
    }
  }

  const crumb = getBreadcrumbLabel(pathname);

  return (
    <div className="min-h-screen flex bg-[var(--bg-ground)] text-[var(--ink-primary)]">
      {/* Desktop Left Rail (220px Swiss Ops Ledger) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[220px] lg:fixed lg:inset-y-0 bg-[var(--bg-rail)] border-r border-[var(--border-hairline)] z-30">
        <div className="h-[52px] px-[18px] flex items-center gap-2.5 border-b border-[var(--border-hairline)]">
          <div className="w-[22px] h-[22px] rounded-[2px] bg-[var(--ink-primary)] text-[var(--bg-ground)] flex items-center justify-center shrink-0">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
          </div>
          <span className="text-[14px] font-bold tracking-[-0.02em] text-[var(--ink-primary)] truncate">
            Mini CTI
          </span>
        </div>

        <nav className="flex-1 py-3 flex flex-col" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-4 py-2 text-[13px] border-l-2 transition-colors ${
                  active
                    ? "border-l-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-primary)] font-semibold"
                    : "border-l-transparent text-[var(--ink-secondary)] font-medium hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="px-[18px] py-3.5 border-t border-[var(--border-hairline)] space-y-2.5">
          <div className="text-[12px] text-[var(--ink-muted)]">
            SOC L1 &amp; Wazuh Workbench
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-secondary w-full h-8 px-2.5 text-[12px] inline-flex items-center justify-center gap-1.5"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Light mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dark mode</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 h-[52px] bg-[var(--bg-rail)] border-b border-[var(--border-hairline)] px-4 flex items-center justify-between z-40">
        <div className="flex items-center gap-2.5">
          <div className="w-[22px] h-[22px] rounded-[2px] bg-[var(--ink-primary)] text-[var(--bg-ground)] flex items-center justify-center">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
          </div>
          <span className="text-[14px] font-bold tracking-[-0.02em]">Mini CTI</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="btn-secondary h-8 w-8 inline-flex items-center justify-center"
          >
            {theme === "dark" ? (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="btn-secondary h-8 w-8 inline-flex items-center justify-center"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 top-[52px] bg-[var(--bg-rail)] z-30 py-3 border-t border-[var(--border-hairline)]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 px-5 py-2.5 text-[14px] border-l-2 ${
                  active
                    ? "border-l-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-primary)] font-semibold"
                    : "border-l-transparent text-[var(--ink-secondary)] font-medium hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-[220px] pt-[52px] lg:pt-0 min-w-0 flex flex-col">
        {/* Desktop Slim Top Bar */}
        <header className="hidden lg:flex h-[52px] px-7 border-b border-[var(--border-hairline)] bg-[var(--bg-ground)] items-center justify-between gap-4 shrink-0">
          <div className="text-[13px] text-[var(--ink-muted)] flex items-center gap-2">
            <span>Workbench</span>
            <span aria-hidden="true">/</span>
            <strong className="text-[var(--ink-primary)] font-semibold">{crumb}</strong>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-secondary h-8 px-2.5 text-[12px] inline-flex items-center gap-1.5"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Light mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dark mode</span>
              </>
            )}
          </button>
        </header>

        <main className="flex-1 min-w-0">
          <div className="max-w-[1320px] px-4 sm:px-6 lg:px-7 py-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
