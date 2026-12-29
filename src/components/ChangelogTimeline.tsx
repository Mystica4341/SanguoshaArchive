"use client";

import { useMemo, useState } from "react";
import { Bug, Palette, Sparkles, Tag } from "lucide-react";
import {
  APP_CHANGELOG,
  type ChangelogCategory,
} from "@/data/changelog";

const CATEGORY_META: Record<
  ChangelogCategory,
  {
    label: string;
    badgeClass: string;
    icon: typeof Sparkles;
  }
> = {
  feature: {
    label: "Tính năng",
    badgeClass:
      "border-purple-500/30 bg-purple-500/12 text-purple-700 dark:text-purple-300",
    icon: Sparkles,
  },
  ui: {
    label: "Giao diện",
    badgeClass:
      "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
    icon: Palette,
  },
  fix: {
    label: "Sửa lỗi",
    badgeClass:
      "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    icon: Bug,
  },
};

const FILTER_OPTIONS: Array<{
  id: "all" | ChangelogCategory;
  label: string;
}> = [
  { id: "all", label: "Tất cả" },
  { id: "feature", label: "Tính năng" },
  { id: "ui", label: "Giao diện" },
  { id: "fix", label: "Sửa lỗi" },
];

interface ChangelogTimelineProps {
  limit?: number;
  showFilters?: boolean;
}

export function ChangelogTimeline({
  limit,
  showFilters = true,
}: ChangelogTimelineProps = {}) {
  const [category, setCategory] = useState<"all" | ChangelogCategory>("all");

  const filteredReleases = useMemo(() => {
    const base =
      category === "all"
        ? APP_CHANGELOG
        : APP_CHANGELOG.map((release) => ({
            ...release,
            items: release.items.filter((item) => item.category === category),
          })).filter((release) => release.items.length > 0);
    return typeof limit === "number" && limit > 0 ? base.slice(0, limit) : base;
  }, [category, limit]);

  return (
    <div className="space-y-6">
      {/* Compact Category Filter */}
      {showFilters && (
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_OPTIONS.map((opt) => {
            const active = category === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategory(opt.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all border cursor-pointer ${
                  active
                    ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] border-[var(--accent-gold)] shadow-sm"
                    : "gold-border bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-gold)]/50"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Timeline */}
      <div className="relative space-y-5 before:hidden md:before:block md:before:absolute md:before:left-[19px] md:before:top-4 md:before:bottom-4 md:before:w-px md:before:bg-[var(--border-subtle)]">
        {filteredReleases.map((release) => (
          <article
            key={release.version}
            id={release.version}
            className="relative md:pl-12"
          >
            {/* Timeline Dot */}
            <div
              aria-hidden="true"
              className={`hidden md:flex absolute left-2 top-6 h-5 w-5 items-center justify-center rounded-full border-2 ${
                release.isLatest
                  ? "border-[var(--accent-gold)] bg-[var(--accent-gold)] shadow-[0_0_12px_rgba(187,134,252,0.45)]"
                  : "border-[var(--accent-gold)]/60 bg-[var(--bg-canvas)]"
              }`}
            >
              {release.isLatest && (
                <span className="h-2 w-2 rounded-full bg-[var(--accent-on-primary)]" />
              )}
            </div>

            <div
              className={`surface-card rounded-xl p-5 sm:p-6 transition-colors ${
                release.isLatest
                  ? "border-[var(--accent-gold)]/60 ring-1 ring-[var(--accent-gold)]/20"
                  : ""
              }`}
            >
              {/* Release Header */}
              <div className="flex flex-wrap items-center gap-2.5 mb-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/40 px-3 py-0.5 text-xs font-bold tracking-wide text-[var(--accent-gold)]">
                  <Tag className="h-3.5 w-3.5" />
                  {release.version}
                </span>

                {release.isLatest && (
                  <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Mới nhất
                  </span>
                )}

                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {release.date}
                </span>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
                {release.title}
              </h2>

              {/* Change Items */}
              <ul className="mt-3.5 space-y-2.5 border-t gold-border pt-3.5">
                {release.items.map((item, idx) => {
                  const meta = CATEGORY_META[item.category];
                  const Icon = meta.icon;
                  return (
                    <li
                      key={`${release.version}-${idx}`}
                      className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-3 text-sm leading-relaxed"
                    >
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 self-start rounded-md border px-2 py-0.5 text-[11px] font-semibold sm:mt-0.5 ${meta.badgeClass}`}
                      >
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        {item.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
