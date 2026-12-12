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
  ListChecks,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LogoutButton } from "@/components/admin/LogoutButton";

const navItems = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/todo", label: "To-do", icon: ListChecks },
  { href: "/admin/leads", label: "Leads", icon: Inbox },
  { href: "/admin/invoices", label: "Invoices", icon: FileText },
  { href: "/admin/estimates", label: "Estimates", icon: FileCheck },
  { href: "/admin/clients", label: "Clients", icon: Users },
  { href: "/admin/service-items", label: "Service Items", icon: Package },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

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
  // Remember which page the phone menu was opened on, so navigating closes it.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === pathname;

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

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
      <header className="bg-white border-b border-[var(--border-light)] h-14 md:h-16 flex items-center justify-between px-4 md:px-6 sticky top-0 z-40">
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
          {/* Phone menu toggle: opens the page list as a vertical drop-down */}
          <button
            type="button"
            onClick={() => setMenuOpenOn(menuOpen ? null : pathname)}
            aria-expanded={menuOpen}
            aria-controls="admin-phone-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 -mr-2 rounded-lg text-[var(--text-primary)] active:bg-[var(--neutral-light-gray)]"
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* Phone menu: every page in one vertical list under the top bar
          (z-[35]: below the sticky top bar, below modals at z-50) */}
      {menuOpen && (
        <div className="md:hidden fixed inset-x-0 top-14 bottom-0 z-[35]" onClick={() => setMenuOpenOn(null)}>
          <div className="absolute inset-0 bg-black/30" />
          <nav
            id="admin-phone-menu"
            aria-label="Admin"
            className="relative bg-white border-b border-[var(--border-light)] shadow-xl p-2 max-h-full overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {navItems.map((item) => {
              const isActive = isActivePath(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMenuOpenOn(null)}
                  className={`flex items-center gap-3 px-3 min-h-12 rounded-lg text-base font-medium ${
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
          </nav>
        </div>
      )}

      <div className="flex">
        {/* Sidebar - desktop only */}
        <aside className="w-64 bg-white border-r border-[var(--border-light)] min-h-[calc(100vh-4rem)] p-4 hidden md:block">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = isActivePath(pathname, item.href);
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
        <main className="flex-1 min-w-0 p-4 md:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-6">{children}</main>
      </div>
    </div>
  );
}
