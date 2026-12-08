"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  FileText,
  FileCheck,
  Package,
  Users,
  Settings,
  Loader2,
  Inbox,
  Ellipsis,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LogoutButton } from "@/components/admin/LogoutButton";

const navItems = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/leads", label: "Leads", icon: Inbox },
  { href: "/admin/invoices", label: "Invoices", icon: FileText },
  { href: "/admin/estimates", label: "Estimates", icon: FileCheck },
  { href: "/admin/clients", label: "Clients", icon: Users },
  { href: "/admin/service-items", label: "Service Items", icon: Package },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

// Phone bottom bar: five direct links + "More" (seven items do not fit at 360 px).
const BOTTOM_BAR_COUNT = 5;
const bottomItems = navItems.slice(0, BOTTOM_BAR_COUNT);
const moreItems = navItems.slice(BOTTOM_BAR_COUNT);

const isActivePath = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + "/");

export default function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile, isLoading, isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  // Remember which page the "More" sheet was opened on, so navigating closes it.
  const [moreOpenOn, setMoreOpenOn] = useState<string | null>(null);
  const moreOpen = moreOpenOn === pathname;

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMoreOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  useEffect(() => {
    if (!isLoading && (!user || !isAdmin)) {
      const params = user && !isAdmin ? "?error=unauthorized" : "";
      router.replace(`/admin/login${params}`);
    }
  }, [user, isAdmin, isLoading, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--neutral-light-gray)]">
        <Loader2 className="w-8 h-8 text-[var(--accent-teal)] animate-spin" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[var(--neutral-light-gray)]">
      {/* Top Bar */}
      <header className="bg-white border-b border-[var(--border-light)] h-14 md:h-16 flex items-center justify-between px-4 md:px-6 sticky top-0 z-30">
        <div className="flex items-center gap-2 md:gap-3">
          <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-[var(--accent-teal)] flex items-center justify-center">
            <span className="text-xs md:text-sm font-bold text-white">JD</span>
          </div>
          <span className="font-semibold text-sm md:text-base text-[var(--text-primary)]">
            Admin
          </span>
        </div>
        <div className="flex items-center gap-2 md:gap-4">
          <span className="text-xs md:text-sm text-[var(--text-muted)] hidden sm:inline truncate max-w-[150px]">
            {profile?.username || profile?.email}
          </span>
          <LogoutButton />
        </div>
      </header>

      <div className="flex">
        {/* Sidebar - desktop only */}
        <aside className="w-64 bg-white border-r border-[var(--border-light)] min-h-[calc(100vh-4rem)] p-4 hidden md:block">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[var(--accent-teal)]/10 text-[var(--accent-teal)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--neutral-light-gray)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Content */}
        <main className="flex-1 min-w-0 p-4 md:p-6 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6">{children}</main>
      </div>

      {/* Mobile Bottom Navigation (z-40: above the sticky top bar and the "More"
          sheet, below modals at z-50) */}
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-[35]" onClick={() => setMoreOpenOn(null)}>
          <div className="absolute inset-0 bg-black/30" />
          <div
            id="admin-more-sheet"
            role="menu"
            aria-label="More pages"
            className="absolute left-2 right-2 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] bg-white rounded-xl border border-[var(--border-light)] shadow-xl p-2"
            onClick={(e) => e.stopPropagation()}
          >
            {moreItems.map((item) => {
              const isActive = isActivePath(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setMoreOpenOn(null)}
                  className={`flex items-center gap-3 px-3 min-h-12 rounded-lg text-sm font-medium ${
                    isActive
                      ? "bg-[var(--accent-teal)]/10 text-[var(--accent-teal)]"
                      : "text-[var(--text-secondary)] active:bg-[var(--neutral-light-gray)]"
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}
      <nav
        aria-label="Admin"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[var(--border-light)] z-40 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 h-[3.75rem]">
          {bottomItems.map((item) => {
            const isActive = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-w-0 min-h-11 text-[11px] leading-tight font-medium transition-colors ${
                  isActive
                    ? "text-[var(--accent-teal)]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                <item.icon className="w-5 h-5 shrink-0" />
                <span className="max-w-full px-0.5 whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
          {(() => {
            const isActive = moreItems.some((item) => isActivePath(pathname, item.href));
            return (
              <button
                type="button"
                onClick={() => setMoreOpenOn(moreOpen ? null : pathname)}
                aria-expanded={moreOpen}
                aria-controls="admin-more-sheet"
                className={`flex flex-col items-center justify-center gap-0.5 min-w-0 min-h-11 text-[11px] leading-tight font-medium transition-colors ${
                  isActive || moreOpen
                    ? "text-[var(--accent-teal)]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                <Ellipsis className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">More</span>
              </button>
            );
          })()}
        </div>
      </nav>
    </div>
  );
}
