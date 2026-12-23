"use client";

import Link from "next/link";
import { AlertTriangle, BadgeCheck } from "lucide-react";
import type { CardWithRelations } from "@/types/database";
import {
  formatCardErrorBadgeLabel,
  getActiveCardErrors,
  type CardErrorItem,
} from "@/lib/card-error-types";
import {
  formatCardCode,
  formatHp,
  formatPackNumber,
  GAME_MODE_LABELS,
  getEffectiveGameMode,
} from "@/lib/utils";
import { FactionBadge } from "../FactionBadge";

interface ArchiveCardTableProps {
  cards: CardWithRelations[];
  cardErrorsMap?: Record<string, CardErrorItem[]>;
}

export function ArchiveCardTable({
  cards,
  cardErrorsMap = {},
}: ArchiveCardTableProps) {
  return (
    <div className="surface-card overflow-x-auto rounded-2xl">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b gold-border bg-[var(--bg-elevated)] text-xs uppercase tracking-wider text-[var(--text-secondary)]">
            <th className="px-4 py-3">Pack / Chế độ</th>
            <th className="px-4 py-3">Mã / STT</th>
            <th className="px-4 py-3">Thế lực</th>
            <th className="px-4 py-3">Tướng &amp; Xưng hào</th>
            <th className="px-4 py-3 text-center">Máu</th>
            <th className="px-4 py-3">Kỹ năng</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {cards.map((card) => {
            const allErrors = cardErrorsMap[card.id] ?? [];
            const activeErrors = getActiveCardErrors(allErrors);
            const hasErrors = activeErrors.length > 0;
            const errorBadgeLabel = formatCardErrorBadgeLabel(allErrors);
            const errorTooltip = activeErrors
              .map((e) => `• ${e.message}`)
              .join("\n");

            return (
              <tr
                key={card.id}
                className={`transition-colors ${
                  hasErrors
                    ? "bg-rose-500/[0.06] hover:bg-rose-500/[0.12]"
                    : "hover:bg-[var(--accent-gold-soft)]/40"
                }`}
              >
              <td className="px-4 py-3 whitespace-nowrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[var(--accent-gold)]">
                    {card.pack?.name}
                  </span>
                  {card.is_diy && (
                    <span className="inline-flex items-center gap-0.5 rounded diy-solid px-1.5 py-0.5 text-[10px] font-extrabold">
                      DIY
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)]}
                </div>
              </td>
              <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                <div>{formatCardCode(card.card_code) || "—"}</div>
                {card.pack_number && (
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    STT: {formatPackNumber(card.pack_number)}
                  </div>
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <FactionBadge
                  faction={card.faction}
                  secondaryFaction={card.secondary_faction}
                />
              </td>
              <td className="px-4 py-3">
                <Link
                  href={`/cards/${card.slug}`}
                  className="font-serif-title inline-flex items-center gap-1.5 font-bold hover:text-[var(--accent-gold)] transition-colors"
                >
                  <span>
                    {card.name}
                    {card.name_zh && (
                      <span className="ml-1 text-xs font-normal text-[var(--text-secondary)]">
                        ({card.name_zh})
                      </span>
                    )}
                  </span>
                  {card.extra_metadata?.is_verified && (
                    <span
                      className="inline-flex shrink-0 text-emerald-400"
                      title={
                        card.extra_metadata.verified_by_name
                          ? `Đã kiểm duyệt không lỗi (Admin: ${card.extra_metadata.verified_by_name})`
                          : "Đã kiểm duyệt (Không lỗi)"
                      }
                    >
                      <BadgeCheck className="h-4 w-4" />
                    </span>
                  )}
                  {hasErrors && (
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-500/60 bg-rose-600/90 px-1.5 py-0.5 text-[11px] font-bold text-white"
                      title={errorTooltip}
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      {errorBadgeLabel}
                    </span>
                  )}
                </Link>
                {card.title && (
                  <div className="text-xs text-[var(--text-secondary)]">
                    {card.title}
                  </div>
                )}
              </td>
              <td className="px-4 py-3 text-center font-semibold text-rose-400 whitespace-nowrap">
                {formatHp(
                  card.hp,
                  card.hp_max,
                  card.extra_metadata?.hp_mode ?? "standard",
                  true
                )}
              </td>
              <td className="px-4 py-3 max-w-md">
                <div className="flex flex-wrap gap-1">
                  {(card.skills ?? []).map((s) => (
                    <span
                      key={s.id}
                      className="rounded surface-elevated px-2 py-0.5 text-xs font-medium"
                      title={s.description}
                    >
                      {s.name}
                    </span>
                  ))}
                </div>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
