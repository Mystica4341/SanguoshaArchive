"use client";

import Link from "next/link";
import {
  BadgeCheck,
  Heart,
  Image as ImageIcon,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import type { CardWithRelations } from "@/types/database";
import {
  formatHp,
  GAME_MODE_LABELS,
  getEffectiveGameMode,
  getPrimaryImage,
} from "@/lib/utils";
import { FactionBadge } from "../FactionBadge";
import { CardArtworkFrame } from "../CardArtworkFrame";

interface ArchiveCardGridProps {
  cards: CardWithRelations[];
  onZoomCard: (card: CardWithRelations) => void;
}

export function ArchiveCardGrid({ cards, onZoomCard }: ArchiveCardGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {cards.map((card) => {
        const primaryImg = getPrimaryImage(card.images);
        return (
          <Link
            key={card.id}
            href={`/cards/${card.slug}`}
            className={`group relative flex flex-col overflow-hidden rounded-xl surface-card transition-all hover:-translate-y-0.5 hover:shadow-xl ${
              card.is_diy
                ? "ring-1 ring-[var(--accent-secondary)]/45 hover:border-[var(--accent-secondary)]"
                : "hover:border-[var(--accent-gold)]/60"
            }`}
          >
            {/* Faction top accent bar (only when card has no image yet) */}
            {!primaryImg && (
              <div
                className="h-1.5 w-full"
                style={{
                  background: card.secondary_faction
                    ? `linear-gradient(90deg, ${card.faction.color_hex} 50%, ${card.secondary_faction.color_hex} 50%)`
                    : card.faction.color_hex,
                }}
              />
            )}

            {/* Unified Card Artwork Frame */}
            <CardArtworkFrame
              src={primaryImg?.url}
              alt={card.name}
              targetWidth={480}
              lazy
              hoverZoom
              accentColor={card.faction.color_hex}
              fallbackGlyph={card.faction.name_zh || card.name.slice(0, 1)}
              fallbackTitle={card.name}
              fallbackSubtitle={card.title}
              fallbackAction={
                <span className="mt-3 inline-flex items-center gap-1 rounded-full border gold-border px-2.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  <ImageIcon className="h-3 w-3" />
                  Chưa có ảnh thẻ
                </span>
              }
            >
              {/* Top-right: Compact Faction badge + Card Code + Quick Zoom (keeps top-left HP orbs & emblem uncovered!) */}
              <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <FactionBadge
                    faction={card.faction}
                    secondaryFaction={card.secondary_faction}
                    size="xs"
                  />
                  {(card.card_code || card.pack_number) && (
                    <span className="rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#bb86fc] backdrop-blur-sm">
                      {card.card_code || `#${card.pack_number}`}
                    </span>
                  )}
                </div>
                {primaryImg && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onZoomCard(card);
                    }}
                    title={`Phóng to ảnh ${card.name}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-black/70 text-white shadow-md backdrop-blur-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--accent-gold)] hover:text-[var(--accent-on-primary)] hover:border-[var(--accent-gold)] transition-all cursor-zoom-in"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Bottom-left: PROMINENT DIY TAG ON CARD IMAGE */}
              {card.is_diy && (
                <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md border border-[var(--accent-secondary)]/60 diy-solid px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider shadow-lg">
                  <Sparkles className="h-3 w-3" />
                  DIY
                </span>
              )}

              {/* Bottom-right: HP Overlay */}
              {card.hp !== null && (
                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-xs font-bold text-rose-400 backdrop-blur-sm">
                  <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
                  {formatHp(
                    card.hp,
                    card.hp_max,
                    card.extra_metadata?.hp_mode ?? "standard",
                    true
                  )}
                </span>
              )}
            </CardArtworkFrame>

            {/* Card Meta & Skill Preview */}
            <div className="flex flex-1 flex-col p-3.5">
              <div className="min-w-0">
                <h3 className="font-serif-title flex items-center gap-1.5 text-base font-bold group-hover:text-[var(--accent-gold)] transition-colors">
                  <span className="truncate">
                    {card.name}
                    {card.name_zh && (
                      <span className="ml-1.5 text-xs font-normal text-[var(--text-secondary)]">
                        {card.name_zh}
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
                </h3>
                {card.title && (
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {card.title}
                  </p>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="rounded bg-[var(--accent-gold-soft)] px-2 py-0.5 font-medium text-[var(--accent-gold)]">
                  {card.pack?.name}
                </span>
                <span className="rounded border gold-border px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  {GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)]}
                </span>
                {card.pack_number && (
                  <span className="rounded border gold-border px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                    STT: {card.pack_number}
                  </span>
                )}
              </div>

              {card.skills && card.skills.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1 border-t gold-border pt-2.5">
                  {card.skills.slice(0, 3).map((sk) => (
                    <span
                      key={sk.id}
                      className="rounded surface-elevated px-2 py-0.5 text-[11px] font-medium"
                    >
                      {sk.name}
                    </span>
                  ))}
                  {card.skills.length > 3 && (
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      +{card.skills.length - 3}
                    </span>
                  )}
                </div>
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
