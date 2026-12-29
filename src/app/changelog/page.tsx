import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, History, Sparkles } from "lucide-react";
import { ChangelogTimeline } from "@/components/ChangelogTimeline";
import { APP_CHANGELOG, LATEST_APP_VERSION } from "@/data/changelog";

export const metadata: Metadata = {
  title: "Changelog — Tam Quốc Sát Archive",
  description:
    "Theo dõi các tính năng mới, cải tiến giao diện và bản sửa lỗi qua từng phiên bản của Tam Quốc Sát Archive.",
};

export default function ChangelogPage() {
  const latestRelease = APP_CHANGELOG[0];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <Link
          href="/guozhan"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về Kho bài
        </Link>
      </div>

      {/* Header */}
      <section className="surface-card rounded-2xl p-6 sm:p-7 border-[var(--accent-gold)]/30">
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]">
            <History className="h-5 w-5" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/40 px-3 py-1 text-xs font-bold text-[var(--accent-gold)]">
            <Sparkles className="h-3.5 w-3.5" />
            Phiên bản hiện tại: {LATEST_APP_VERSION}
          </span>
          {latestRelease && (
            <span className="text-xs text-[var(--text-secondary)]">
              Cập nhật {latestRelease.date}
            </span>
          )}
        </div>

        <h1 className="font-serif-title text-2xl sm:text-3xl font-bold tracking-wide text-[var(--text-primary)]">
          Changelog
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Các tính năng mới, nâng cấp trải nghiệm và bản sửa lỗi của Tam Quốc Sát Archive.
        </p>
      </section>

      <ChangelogTimeline />
    </div>
  );
}
