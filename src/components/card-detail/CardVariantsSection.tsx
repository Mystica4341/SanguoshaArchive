"use client";

import Link from "next/link";
import { GitCompare, Users } from "lucide-react";
import type { CardWithRelations } from "@/types/database";
import {
  formatCardCode,
  formatHp,
  formatPackNumber,
  getPrimaryImage,
} from "@/lib/utils";

interface CardVariantsSectionProps {
  card: CardWithRelations;
  variants: CardWithRelations[];
}

export function CardVariantsSection({
  card,
  variants,
}: CardVariantsSectionProps) {
  return (
    <section className="surface-card rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[var(--accent-gold)]" />
          <h2 className="font-serif-title text-base font-bold">
            Các biến thể khác của {card.name} ({variants.length})
          </h2>
        </div>
        <Link
          href={`/compare?left=${card.slug}`}
          className="text-xs font-medium text-[var(--accent-gold)] hover:underline"
        >
          Mở trang So sánh nâng cao →
        </Link>
      </div>

      {variants.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)]">
          Chưa có biến thể nào khác của <strong>{card.name}</strong> (vd: Giới Hạn Đột Phá, Quốc Chiến, hoặc DIY). Khi thêm lá bài mới có cùng tên tướng, hệ thống sẽ tự động liên kết tại đây.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {variants.map((v) => {
            const vImg = getPrimaryImage(v.images);
            return (
              <div
                key={v.id}
                className="flex items-center justify-between gap-3 rounded-xl border gold-border bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-gold)]/60 transition-colors"
              >
                <Link
                  href={`/cards/${v.slug}`}
                  className="flex items-center gap-3 min-w-0 flex-1 group"
                >
                  <div className="h-12 w-9 shrink-0 overflow-hidden rounded border gold-border bg-[var(--bg-elevated)] flex items-center justify-center">
                    {vImg ? (
                      <img
                        src={vImg.url}
                        alt={v.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span
                        className="font-serif-title text-sm font-bold"
                        style={{ color: v.faction.color_hex }}
                      >
                        {v.faction.name_zh || v.name[0]}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold group-hover:text-[var(--accent-gold)]">
                        {v.pack?.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          v.is_diy
                            ? "bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
                            : "bg-emerald-500/15 text-emerald-400"
                        }`}
                      >
                        {v.is_diy ? "DIY" : "Chính thức"}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[var(--text-secondary)]">
                      {v.faction.name} •{" "}
                      {formatHp(
                        v.hp,
                        v.hp_max,
                        v.extra_metadata?.hp_mode ?? "standard",
                        true
                      )}{" "}
                      máu •{" "}
                      {formatCardCode(v.card_code) ||
                        `#${formatPackNumber(v.pack_number) || "—"}`}
                    </p>
                  </div>
                </Link>

                <Link
                  href={`/compare?left=${card.slug}&right=${v.slug}`}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1.5 text-[11px] font-medium hover:bg-[var(--accent-gold-soft)] hover:text-[var(--accent-gold)]"
                  title="So sánh song song với bản hiện tại"
                >
                  <GitCompare className="h-3.5 w-3.5" />
                  So sánh
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
