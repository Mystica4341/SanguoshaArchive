import Link from "next/link";
import { ArrowRight, History, Sparkles } from "lucide-react";
import { LandingHero } from "@/components/LandingHero";
import { ChangelogTimeline } from "@/components/ChangelogTimeline";
import { APP_CHANGELOG, LATEST_APP_VERSION } from "@/data/changelog";

const RECENT_CHANGELOG_LIMIT = 4;

export default function HomeLandingPage() {
  const latestRelease = APP_CHANGELOG[0];

  return (
    <div className="w-full">
      {/* Full-Width Random Splash Artwork + Top-Left Calligraphy Logo */}
      <LandingHero />

      {/* Recent Changelog Section */}
      <section className="mx-auto max-w-4xl px-4 pt-4 pb-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b gold-border pb-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]">
                <History className="h-4 w-4" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/40 px-3 py-0.5 text-xs font-bold text-[var(--accent-gold)]">
                <Sparkles className="h-3.5 w-3.5" />
                {LATEST_APP_VERSION}
              </span>
              {latestRelease && (
                <span className="text-xs text-[var(--text-secondary)]">
                  Cập nhật {latestRelease.date}
                </span>
              )}
            </div>
            <h1 className="font-serif-title text-2xl sm:text-3xl font-bold tracking-wide text-[var(--text-primary)]">
              Changelog gần đây
            </h1>
          </div>

          <Link
            href="/changelog"
            className="inline-flex items-center gap-1.5 rounded-lg border gold-border bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-gold)]/60 hover:text-[var(--accent-gold)] transition-colors"
          >
            Xem tất cả
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <ChangelogTimeline limit={RECENT_CHANGELOG_LIMIT} showFilters={false} />

        {APP_CHANGELOG.length > RECENT_CHANGELOG_LIMIT && (
          <div className="flex justify-center pt-2">
            <Link
              href="/changelog"
              className="inline-flex items-center gap-2 rounded-xl border gold-border bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] transition-colors"
            >
              Xem toàn bộ {APP_CHANGELOG.length} phiên bản Changelog
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
