import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink, History, Sparkles } from "lucide-react";
import { ChangelogTimeline } from "@/components/ChangelogTimeline";
import { APP_CHANGELOG, LATEST_APP_VERSION } from "@/data/changelog";

const GITHUB_URL = "https://github.com/Mystica4341/SanguoshaArchive";

export const metadata: Metadata = {
  title: "Lịch sử cập nhật (Changelog) — Tam Quốc Sát Archive",
  description:
    "Theo dõi các tính năng mới, cải tiến OCR/AI, nâng cấp giao diện và sửa lỗi qua từng phiên bản của Tam Quốc Sát Archive.",
};

export default function ChangelogPage() {
  const latestRelease = APP_CHANGELOG[0];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      {/* Top breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về Kho bài
        </Link>

        <a
          href={`${GITHUB_URL}/commits`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] transition-colors"
        >
          Xem commits trên GitHub
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Hero Header */}
      <section className="surface-card rounded-2xl p-6 sm:p-8 border-[var(--accent-gold)]/30">
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]">
            <History className="h-5 w-5" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/40 px-3 py-1 text-xs font-bold text-[var(--accent-gold)]">
            <Sparkles className="h-3.5 w-3.5" />
            Phiên bản hiện tại: {LATEST_APP_VERSION}
          </span>
          {latestRelease && (
            <span className="text-xs text-[var(--text-secondary)]">
              Cập nhật {latestRelease.date} • {APP_CHANGELOG.length} mốc phát hành
            </span>
          )}
        </div>

        <h1 className="font-serif-title text-2xl sm:text-3xl font-bold tracking-wide text-[var(--text-primary)]">
          Lịch sử cập nhật
        </h1>
        <p className="mt-2 max-w-2xl text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
          Tổng hợp toàn bộ tính năng mới, cải tiến công cụ OCR &amp; AI Fix, tối
          ưu giao diện và các bản sửa lỗi của{" "}
          <span className="font-semibold text-[var(--text-primary)]">
            Tam Quốc Sát Archive
          </span>
          .
        </p>
      </section>

      {/* Filterable Timeline */}
      <ChangelogTimeline />
    </div>
  );
}
