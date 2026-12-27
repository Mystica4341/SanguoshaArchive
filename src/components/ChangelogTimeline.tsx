"use client";

import { useMemo, useState } from "react";
import {
  Bug,
  Filter,
  Gauge,
  Palette,
  ScanText,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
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
  ocr: {
    label: "OCR & AI",
    badgeClass:
      "border-teal-500/30 bg-teal-500/12 text-teal-700 dark:text-teal-300",
    icon: ScanText,
  },
  ui: {
    label: "Giao diện",
    badgeClass:
      "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
    icon: Palette,
  },
  perf: {
    label: "Hiệu năng",
    badgeClass:
      "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    icon: Gauge,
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
  { id: "ocr", label: "OCR & AI" },
  { id: "ui", label: "Giao diện" },
  { id: "perf", label: "Hiệu năng" },
  { id: "fix", label: "Sửa lỗi" },
];

export function ChangelogTimeline() {
  const [category, setCategory] = useState<"all" | ChangelogCategory>("all");
  const [query, setQuery] = useState("");

  const filteredReleases = useMemo(() => {
    const q = query.trim().toLowerCase();

    return APP_CHANGELOG.map((release) => {
      const releaseMetaMatches =
        !q ||
        release.version.toLowerCase().includes(q) ||
        release.title.toLowerCase().includes(q) ||
        release.summary.toLowerCase().includes(q);

      const items = release.items.filter((item) => {
        if (category !== "all" && item.category !== category) return false;
        if (!q || releaseMetaMatches) return true;
        return (
          (item.title && item.title.toLowerCase().includes(q)) ||
          item.text.toLowerCase().includes(q)
        );
      });

      return { ...release, items };
    }).filter((release) => release.items.length > 0);
  }, [category, query]);

  const totalItems = useMemo(
    () => filteredReleases.reduce((sum, r) => sum + r.items.length, 0),
    [filteredReleases],
  );

  return (
    <div className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="surface-card rounded-xl p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 mr-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <Filter className="h-3.5 w-3.5" />
            Lọc:
          </span>
          {FILTER_OPTIONS.map((opt) => {
            const active = category === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategory(opt.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all border ${
                  active
                    ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] border-[var(--accent-gold)] shadow-sm"
                    : "gold-border bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-gold)]/50"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm phiên bản, tính năng..."
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] pl-9 pr-8 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent-gold)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Results meta when filtering */}
      {(category !== "all" || query.trim()) && (
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1">
          <span>
            Đang hiển thị{" "}
            <strong className="text-[var(--text-primary)]">
              {filteredReleases.length}
            </strong>{" "}
            phiên bản ({totalItems} mục thay đổi)
          </span>
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setQuery("");
            }}
            className="font-semibold text-[var(--accent-gold)] hover:underline"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      )}

      {/* Timeline */}
      {filteredReleases.length === 0 ? (
        <div className="surface-card rounded-xl p-10 text-center space-y-2">
          <p className="text-base font-semibold text-[var(--text-primary)]">
            Không tìm thấy thay đổi phù hợp
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            Thử từ khóa khác hoặc chọn bộ lọc &ldquo;Tất cả&rdquo;.
          </p>
        </div>
      ) : (
        <div className="relative space-y-6 before:hidden md:before:block md:before:absolute md:before:left-[19px] md:before:top-4 md:before:bottom-4 md:before:w-px md:before:bg-[var(--border-subtle)]">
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
                    ? "border-[var(--accent-gold)] bg-[var(--accent-gold)] shadow-[0_0_12px_rgba(187,134,252,0.5)]"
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
                <div className="flex flex-wrap items-center gap-2.5 mb-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/40 px-3 py-1 text-xs font-bold tracking-wide text-[var(--accent-gold)]">
                    <Tag className="h-3.5 w-3.5" />
                    {release.version}
                  </span>

                  {release.isLatest && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Mới nhất
                    </span>
                  )}

                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {release.date}
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-snug">
                  {release.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {release.summary}
                </p>

                {/* Change Items */}
                <ul className="mt-4 space-y-3 border-t gold-border pt-4">
                  {release.items.map((item, idx) => {
                    const meta = CATEGORY_META[item.category];
                    const Icon = meta.icon;
                    return (
                      <li
                        key={`${release.version}-${idx}`}
                        className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3 text-sm leading-relaxed"
                      >
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 self-start rounded-md border px-2 py-0.5 text-[11px] font-semibold sm:mt-0.5 ${meta.badgeClass}`}
                        >
                          <Icon className="h-3 w-3" />
                          {meta.label}
                        </span>
                        <div className="text-[var(--text-primary)]">
                          {item.title && (
                            <span className="font-semibold text-[var(--text-primary)]">
                              {item.title}:{" "}
                            </span>
                          )}
                          <span className="text-[var(--text-secondary)]">
                            {item.text}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
