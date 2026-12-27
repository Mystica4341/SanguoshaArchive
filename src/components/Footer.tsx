import Link from "next/link";
import {
  Crown,
  ExternalLink,
  GitCompare,
  History,
  Plus,
  ScanText,
  ScrollText,
  Sparkles,
  Swords,
} from "lucide-react";
import { LATEST_APP_VERSION } from "@/data/changelog";

const GITHUB_URL = "https://github.com/Mystica4341/SanguoshaArchive";

const EXPLORE_LINKS = [
  { href: "/", label: "Quốc Chiến", icon: Swords },
  { href: "/standard", label: "Vương Triều", icon: Crown },
  { href: "/diy", label: "Kho bài DIY", icon: Sparkles },
  { href: "/compare", label: "So sánh Biến thể", icon: GitCompare },
  { href: "/ocr", label: "Công cụ Quét OCR", icon: ScanText },
  { href: "/changelog", label: "Lịch sử cập nhật", icon: History },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-12 border-t gold-border bg-[var(--bg-surface)]/80 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Column 1: Brand & Description */}
          <div className="md:col-span-5 space-y-3.5">
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] shadow-sm">
                <ScrollText className="h-5 w-5" />
              </div>
              <div className="leading-tight">
                <span className="font-serif-title block text-lg font-bold tracking-wide text-[var(--accent-gold)]">
                  Tam Quốc Sát Archive
                </span>
                <span className="block text-xs uppercase tracking-[0.2em] text-[var(--text-secondary)]">
                  Card Archive &amp; Community Wiki
                </span>
              </div>
            </Link>

            <p className="max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Thư viện lưu trữ, phân loại và tra cứu thẻ bài Tam Quốc Sát cho cả
              phiên bản Chính thức và DIY — hỗ trợ Quốc Chiến, Vương Triều, đối
              chiếu biến thể tướng, lịch sử chỉnh sửa Wiki và trích xuất văn bản
              thẻ bài.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5 rounded-full border gold-border bg-[var(--bg-canvas)] px-2.5 py-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                Ngụy
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border gold-border bg-[var(--bg-canvas)] px-2.5 py-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                Thục
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border gold-border bg-[var(--bg-canvas)] px-2.5 py-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Ngô
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border gold-border bg-[var(--bg-canvas)] px-2.5 py-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                Quần
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border gold-border bg-[var(--bg-canvas)] px-2.5 py-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
                Tấn
              </span>
            </div>
          </div>

          {/* Column 2: Quick Navigation */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent-gold)]">
              Khám phá
            </h3>
            <ul className="space-y-2 text-sm">
              {EXPLORE_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] transition-colors"
                    >
                      <Icon className="h-4 w-4 opacity-80" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Column 3: Project & Contribute */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent-gold)]">
              Dự án &amp; Đóng góp
            </h3>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Dự án lưu trữ cộng đồng được xây dựng nhằm giúp người chơi quản lý,
              tra cứu và cập nhật bộ thẻ Tam Quốc Sát dễ dàng hơn.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/cards/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3.5 py-2 text-sm font-semibold text-[var(--accent-on-primary)] hover:opacity-90 transition-opacity"
              >
                <Plus className="h-4 w-4" />
                Đóng góp lá bài
              </Link>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)]/60 hover:text-[var(--accent-gold)] transition-colors"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
                </svg>
                GitHub
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright & Disclaimer Bar */}
      <div className="border-t gold-border bg-black/15">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:px-6">
          <p className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
            <span>
              © {year} <span className="font-semibold text-[var(--text-primary)]">Tam Quốc Sát Archive</span>. Phát triển bởi{" "}
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--accent-gold)] hover:underline"
              >
                Mirera
              </a>
              .
            </span>
            <Link
              href="/changelog"
              title="Xem lịch sử cập nhật"
              className="inline-flex items-center rounded-full border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-gold)] hover:opacity-85 transition-opacity"
            >
              {LATEST_APP_VERSION}
            </Link>
          </p>
          <p className="text-center sm:text-right text-xs opacity-80">
            Dự án cộng đồng phi lợi nhuận • Bản quyền nguyên tác thuộc Yoka Games &amp; các tác giả bản dịch/DIY.
          </p>
        </div>
      </div>
    </footer>
  );
}
