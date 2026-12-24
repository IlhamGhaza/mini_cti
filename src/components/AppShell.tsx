"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Database,
  FileUp,
  LayoutDashboard,
  Menu,
  Network,
  Shield,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/indicators", label: "Indicators (IOC)", icon: Database },
  { href: "/ingestions", label: "Ingestion", icon: FileUp },
  { href: "/graph", label: "Relationship Graph", icon: Network },
  { href: "/events", label: "Wazuh Events", icon: Activity },
  { href: "/incidents", label: "Potential Incidents", icon: AlertTriangle },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0] z-30">
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#E2E8F0]">
          <div className="w-7 h-7 rounded bg-[#1E40AF] text-white flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight text-[#0F172A] truncate">
              Mini CTI Platform
            </div>
            <div className="text-[11px] text-[#475569] truncate">
              SOC L1 &amp; Wazuh Workbench
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary navigation">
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
                className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#EFF6FF] text-[#1E40AF] border border-[#DBEAFE]"
                    : "text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 h-14 bg-white border-b border-[#E2E8F0] px-4 flex items-center justify-between z-40">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-[#1E40AF] text-white flex items-center justify-center">
            <Shield className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="text-sm font-semibold">Mini CTI Platform</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="p-2 rounded-md border border-[#CBD5E1] text-[#0F172A]"
        >
          {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 top-14 bg-white z-30 p-4 space-y-1 border-t border-[#E2E8F0]">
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
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium ${
                  active
                    ? "bg-[#EFF6FF] text-[#1E40AF] border border-[#DBEAFE]"
                    : "text-[#334155] hover:bg-[#F1F5F9]"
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
      <main className="flex-1 lg:pl-60 pt-14 lg:pt-0 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
      </main>
    </div>
  );
}
