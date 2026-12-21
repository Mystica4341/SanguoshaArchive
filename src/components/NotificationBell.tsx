"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Edit3,
  GitPullRequest,
  MessageSquare,
  PlusCircle,
  RotateCcw,
  XCircle,
} from "lucide-react";
import type { NotificationItem } from "@/types/database";
import { formatRelativeTimeVi } from "@/lib/utils";

export function NotificationBell({ isLoggedIn }: { isLoggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications: NotificationItem[];
          unreadCount: number;
        };
        setItems(data.notifications ?? []);
        setUnreadCount(data.unreadCount ?? 0);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 45000);
    const onGlobalRefresh = () => fetchNotifications();
    window.addEventListener("sgs:refresh", onGlobalRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("sgs:refresh", onGlobalRefresh);
    };
  }, [isLoggedIn]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const markOneRead = async (id: string) => {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    });
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const renderIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "card_create":
        return <PlusCircle className="h-4 w-4 text-emerald-500 shrink-0" />;
      case "card_rollback":
        return <RotateCcw className="h-4 w-4 text-purple-400 shrink-0" />;
      case "comment_new":
        return <MessageSquare className="h-4 w-4 text-sky-400 shrink-0" />;
      case "proposal_new":
        return <GitPullRequest className="h-4 w-4 text-sky-400 shrink-0" />;
      case "proposal_approved":
        return <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />;
      case "proposal_rejected":
        return <XCircle className="h-4 w-4 text-red-400 shrink-0" />;
      default:
        return <Edit3 className="h-4 w-4 text-amber-400 shrink-0" />;
    }
  };

  const getNotificationHref = (n: NotificationItem) => {
    if (!n.card_slug) return "/";
    if (
      n.type === "proposal_new" ||
      n.type === "proposal_approved" ||
      n.type === "proposal_rejected"
    ) {
      return `/cards/${n.card_slug}?tab=proposals`;
    }
    return `/cards/${n.card_slug}`;
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) fetchNotifications();
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border gold-border hover:bg-[var(--accent-gold-soft)] transition-colors cursor-pointer"
        title="Thông báo chỉnh sửa & hoạt động"
        aria-label="Thông báo"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl surface-card shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between border-b gold-border px-4 py-3">
            <span className="text-sm font-semibold">
              Thông báo Wiki ({unreadCount} mới)
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-xs text-[var(--accent-gold)] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Đánh dấu đã đọc
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {loading && items.length === 0 ? (
              <p className="p-4 text-center text-xs text-[var(--text-secondary)]">
                Đang tải thông báo...
              </p>
            ) : items.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--text-secondary)]">
                Chưa có thông báo hoạt động nào.
              </p>
            ) : (
              items.map((n) => (
                <Link
                  key={n.id}
                  href={getNotificationHref(n)}
                  onClick={() => {
                    if (!n.is_read) markOneRead(n.id);
                    setOpen(false);
                  }}
                  className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--accent-gold-soft)] ${
                    n.is_read ? "opacity-75" : "bg-[var(--accent-gold-soft)]/50"
                  }`}
                >
                  <div className="mt-0.5">{renderIcon(n.type)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-snug">
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-2">
                      {n.message}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {formatRelativeTimeVi(n.created_at)}
                    </p>
                  </div>
                  {!n.is_read && (
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-[var(--accent-gold)] shrink-0" />
                  )}
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
