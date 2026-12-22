"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BellOff,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  RotateCcw,
} from "lucide-react";
import {
  getActiveCardErrors,
  type CardErrorItem,
} from "@/lib/card-error-types";

interface CardErrorsPanelProps {
  errors: CardErrorItem[];
  canManageErrors: boolean;
  onToggleError: (
    action: "ignore" | "restore" | "restore_all",
    errorKey?: string
  ) => Promise<void>;
}

export function CardErrorsPanel({
  errors,
  canManageErrors,
  onToggleError,
}: CardErrorsPanelProps) {
  const [showIgnored, setShowIgnored] = useState(false);
  const [busyToken, setBusyToken] = useState<string | null>(null);

  const activeErrors = getActiveCardErrors(errors);
  const ignoredErrors = errors.filter((e) => e.ignored);

  // Invisible when no active errors and either no muted errors or user cannot manage them
  if (activeErrors.length === 0 && (!canManageErrors || ignoredErrors.length === 0)) {
    return null;
  }

  const runToggle = async (
    action: "ignore" | "restore" | "restore_all",
    errorKey?: string
  ) => {
    const token = `${action}:${errorKey ?? "*"}`;
    setBusyToken(token);
    try {
      await onToggleError(action, errorKey);
    } finally {
      setBusyToken(null);
    }
  };

  // Compact 1-line strip when all errors are muted (visible only to Admin / DIY owner)
  if (activeErrors.length === 0 && canManageErrors && ignoredErrors.length > 0) {
    return (
      <section className="rounded-xl border gold-border bg-[var(--bg-elevated)]/60 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowIgnored((v) => !v)}
            className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <BellOff className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>
              Đã tắt thông báo cho{" "}
              <strong className="text-[var(--text-primary)]">
                {ignoredErrors.length}
              </strong>{" "}
              cảnh báo lỗi trên lá bài này
            </span>
            {showIgnored ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            disabled={busyToken === "restore_all:*"}
            onClick={() => void runToggle("restore_all")}
            className="inline-flex items-center gap-1 rounded-md border gold-border px-2.5 py-1 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-50 cursor-pointer"
          >
            {busyToken === "restore_all:*" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <RotateCcw className="h-3 w-3" />
            )}
            Bật lại tất cả
          </button>
        </div>

        {showIgnored && (
          <div className="mt-2.5 space-y-1.5 border-t gold-border pt-2.5">
            {ignoredErrors.map((err) => {
              const isBusy = busyToken === `restore:${err.key}`;
              return (
                <div
                  key={err.key}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  <span className="break-words line-through">{err.message}</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void runToggle("restore", err.key)}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3 w-3" />
                    )}
                    Bật lại
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-rose-500/50 bg-rose-500/[0.08] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Phát hiện {activeErrors.length} lỗi trên lá bài</span>
        </div>
        {canManageErrors && (
          <span className="text-[11px] text-[var(--text-secondary)]">
            Có thể tắt thủ công các cảnh báo cố ý (trừ MISSING &amp; Báo lỗi ảnh)
          </span>
        )}
      </div>

      <div className="space-y-2">
        {activeErrors.map((err) => {
          const isBusy = busyToken === `ignore:${err.key}`;
          return (
            <div
              key={err.key}
              className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 rounded-xl border border-rose-500/30 bg-[var(--bg-canvas)]/80 px-3 py-2 text-xs"
            >
              <div className="flex items-start gap-2 min-w-0">
                <span className="mt-0.5 shrink-0 rounded bg-rose-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {err.shortLabel}
                </span>
                <span className="break-words leading-relaxed text-[var(--text-primary)]">
                  {err.message}
                </span>
              </div>

              {canManageErrors &&
                (err.dismissible ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void runToggle("ignore", err.key)}
                    title="Tắt thông báo lỗi này (không hiện badge ngoài Grid nữa)"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border gold-border bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-rose-400/60 hover:bg-rose-500/15 disabled:opacity-50 cursor-pointer"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <BellOff className="h-3 w-3" />
                    )}
                    Tắt thông báo
                  </button>
                ) : (
                  <span
                    title="Lỗi MISSING tag/tần suất và Báo lỗi ảnh không thể tắt thủ công — cần sửa hoặc duyệt"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-300"
                  >
                    <Lock className="h-3 w-3" />
                    Cần sửa
                  </span>
                ))}
            </div>
          );
        })}
      </div>

      {canManageErrors && ignoredErrors.length > 0 && (
        <div className="border-t border-rose-500/25 pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowIgnored((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <BellOff className="h-3.5 w-3.5" />
              <span>Đã tắt thông báo ({ignoredErrors.length})</span>
              {showIgnored ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              disabled={busyToken === "restore_all:*"}
              onClick={() => void runToggle("restore_all")}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:underline disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Bật lại tất cả
            </button>
          </div>

          {showIgnored && (
            <div className="mt-2 space-y-1.5">
              {ignoredErrors.map((err) => {
                const isBusy = busyToken === `restore:${err.key}`;
                return (
                  <div
                    key={err.key}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-canvas)]/60 px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                  >
                    <span className="break-words line-through">
                      {err.message}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void runToggle("restore", err.key)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      Bật lại
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
