"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Crown,
  GitCompare,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  ScanText,
  ScrollText,
  Shield,
  Sparkles,
  Sun,
  Swords,
  X,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { NotificationBell } from "./NotificationBell";
import { UserAvatar } from "./UserAvatar";
import { createClient } from "@/lib/supabase/client";
import { buildLoginHref } from "@/lib/auth-redirect";
import type { Profile } from "@/types/database";

interface NavbarProps {
  profile: Profile | null;
  supabaseReady: boolean;
}

const NAV_ITEMS = [
  { href: "/guozhan", label: "Quốc Chiến", icon: Swords, matchExact: false },
  { href: "/standard", label: "Vương Triều", icon: Crown, matchExact: false },
  { href: "/diy", label: "DIY", icon: Sparkles, matchExact: false },
  { href: "/ocr", label: "OCR", icon: ScanText, matchExact: false },
  { href: "/compare", label: "So sánh", icon: GitCompare, matchExact: false },
];

export function Navbar({ profile, supabaseReady }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleClearCacheAndRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);

    try {
      // 1. Clear browser Cache Storage API entries (never touches cookies / Supabase Auth)
      if (typeof window !== "undefined" && "caches" in window) {
        const cacheKeys = await window.caches.keys();
        await Promise.all(cacheKeys.map((key) => window.caches.delete(key)));
      }

      // 2. Clear sessionStorage (preserve any Supabase auth keys)
      if (typeof window !== "undefined") {
        for (const key of Object.keys(window.sessionStorage)) {
          if (!/^sb-|supabase/i.test(key)) {
            window.sessionStorage.removeItem(key);
          }
        }

        // 3. Clear app localStorage (preserve Supabase auth tokens & theme preference)
        for (const key of Object.keys(window.localStorage)) {
          if (key === "sgs-theme" || /^sb-|supabase/i.test(key)) continue;
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }

    // 4. Invalidate Next.js router cache & perform full reload (keeps Supabase auth cookies & OCR IndexedDB)
    router.refresh();
    window.dispatchEvent(new Event("sgs:refresh"));
    window.location.reload();
  };

  const handleLogout = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
      window.location.reload();
    }
  };

  const newCardHref = pathname.startsWith("/diy")
    ? "/cards/new?diy=1"
    : pathname.startsWith("/standard")
    ? "/cards/new?mode=standard"
    : "/cards/new?mode=guozhan";

  // Quốc Chiến (/guozhan) and Vương Triều (/standard) already display their own prominent "+ Thêm tướng" button
  const hideAddCardBtn = pathname === "/guozhan" || pathname === "/standard";
  const loginHref = buildLoginHref(pathname);

  return (
    <header className="sticky top-0 z-40 border-b gold-border bg-[var(--bg-surface)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] shadow-sm">
            <ScrollText className="h-5 w-5" />
          </div>
          <div className="leading-tight hidden sm:block">
            <span className="font-serif-title block text-base font-bold tracking-wide text-[var(--accent-gold)]">
              Tam Quốc Sát
            </span>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-[var(--text-secondary)]">
              Card Archive & OCR
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.matchExact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--accent-gold)]/30"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {!hideAddCardBtn && (
            <Link
              href={newCardHref}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Thêm bài
            </Link>
          )}

          {/* Clear FE Cache & Reload Button (Preserves Login) */}
          <button
            type="button"
            onClick={handleClearCacheAndRefresh}
            disabled={refreshing}
            className="flex h-9 w-9 items-center justify-center rounded-lg border gold-border hover:bg-[var(--accent-gold-soft)] transition-colors cursor-pointer disabled:opacity-60"
            title="Xóa cache trình duyệt & tải lại dữ liệu mới (giữ nguyên đăng nhập)"
            aria-label="Xóa cache và làm mới dữ liệu"
          >
            <RefreshCw
              className={`h-4 w-4 text-[var(--accent-gold)] transition-transform ${
                refreshing ? "animate-spin" : ""
              }`}
            />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-lg border gold-border hover:bg-[var(--accent-gold-soft)] transition-colors cursor-pointer"
            title={
              theme === "dark"
                ? "Chuyển sang giao diện sáng"
                : "Chuyển sang giao diện tối"
            }
            aria-label="Đổi giao diện sáng tối"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" />
            )}
          </button>

          <NotificationBell isLoggedIn={Boolean(profile)} />

          {profile ? (
            <div className="hidden sm:flex items-center gap-2 pl-1">
              {profile.role === "admin" && (
                <Link
                  href="/admin"
                  className="flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/10 px-2.5 py-1.5 text-xs font-medium text-purple-400 hover:bg-purple-500/20"
                  title="Bảng quản trị Admin"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Admin
                </Link>
              )}
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-lg border gold-border py-1 pl-1.5 pr-2.5 text-xs hover:bg-[var(--accent-gold-soft)] transition-colors"
                title="Hồ sơ cá nhân & Đổi Avatar"
              >
                <UserAvatar
                  name={profile.display_name}
                  avatarUrl={profile.avatar_url}
                  size="sm"
                />
                <span className="max-w-[100px] truncate font-medium">
                  {profile.display_name}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex h-9 w-9 items-center justify-center rounded-lg border gold-border text-[var(--text-secondary)] hover:text-red-400 hover:border-red-500/40 transition-colors cursor-pointer"
                title="Đăng xuất"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              href={loginHref}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-1.5 text-xs font-medium hover:bg-[var(--accent-gold-soft)] transition-colors"
            >
              <LogIn className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              {supabaseReady ? "Đăng nhập" : "Đăng nhập"}
            </Link>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex lg:hidden h-9 w-9 items-center justify-center rounded-lg border gold-border cursor-pointer"
            aria-label="Mở menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="lg:hidden border-t gold-border bg-[var(--bg-surface)] px-4 py-3 space-y-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.matchExact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  active
                    ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          <div className="pt-2 border-t gold-border flex flex-wrap gap-2 items-center">
            {!hideAddCardBtn && (
              <Link
                href={newCardHref}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3 py-2 text-xs font-semibold text-[var(--accent-on-primary)]"
              >
                <Plus className="h-4 w-4" />
                Thêm lá bài
              </Link>
            )}
            {profile?.role === "admin" && (
              <Link
                href="/admin"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/10 px-3 py-2 text-xs text-purple-400"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}
            {profile ? (
              <>
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center gap-2 rounded-lg border gold-border py-1.5 pl-2 pr-3 text-xs"
                >
                  <UserAvatar
                    name={profile.display_name}
                    avatarUrl={profile.avatar_url}
                    size="xs"
                  />
                  Hồ sơ ({profile.display_name})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-2 text-xs text-red-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất
                </button>
              </>
            ) : (
              <Link
                href={loginHref}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-2 text-xs"
              >
                <LogIn className="h-3.5 w-3.5" />
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
