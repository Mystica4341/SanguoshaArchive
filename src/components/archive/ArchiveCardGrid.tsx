"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BadgeCheck,
  BellOff,
  Heart,
  Image as ImageIcon,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  X,
  ZoomIn,
} from "lucide-react";
import type { CardWithRelations, Profile } from "@/types/database";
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
  getPrimaryImage,
} from "@/lib/utils";
import { FactionBadge } from "../FactionBadge";
import { CardArtworkFrame } from "../CardArtworkFrame";

interface ArchiveCardGridProps {
  cards: CardWithRelations[];
  onZoomCard: (card: CardWithRelations) => void;
  cardErrorsMap?: Record<string, CardErrorItem[]>;
  profile?: Profile | null;
  onToggleCardError?: (
    cardId: string,
    action: "ignore" | "restore" | "restore_all",
    errorKey?: string
  ) => Promise<boolean>;
}

export function ArchiveCardGrid({
  cards,
  onZoomCard,
  cardErrorsMap = {},
  profile = null,
  onToggleCardError,
}: ArchiveCardGridProps) {
  const [openPopoverCardId, setOpenPopoverCardId] = useState<string | null>(
    null
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!openPopoverCardId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPopoverCardId(null);
    };
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-error-popover-root]")) {
        setOpenPopoverCardId(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDocMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDocMouseDown);
    };
  }, [openPopoverCardId]);

  const triggerToggle = async (
    cardId: string,
    action: "ignore" | "restore" | "restore_all",
    errorKey?: string
  ) => {
    if (!onToggleCardError) return;
    const token = `${cardId}:${action}:${errorKey ?? "*"}`;
    setBusyKey(token);
    try {
      await onToggleCardError(cardId, action, errorKey);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {cards.map((card) => {
        const primaryImg = getPrimaryImage(card.images);
        const allErrors = cardErrorsMap[card.id] ?? [];
        const activeErrors = getActiveCardErrors(allErrors);
        const ignoredErrors = allErrors.filter((e) => e.ignored);
        const hasErrors = activeErrors.length > 0;
        const errorBadgeLabel = formatCardErrorBadgeLabel(allErrors);
        const errorTooltip = activeErrors.map((e) => `• ${e.message}`).join("\n");

        const canManageErrors = Boolean(
          onToggleCardError &&
            profile &&
            !profile.is_banned &&
            (profile.role === "admin" ||
              (card.is_diy && card.created_by === profile.id))
        );
        const isPopoverOpen = openPopoverCardId === card.id && hasErrors;

        return (
          <Link
            key={card.id}
            href={`/cards/${card.slug}`}
            className={`group relative flex flex-col overflow-hidden rounded-xl surface-card transition-all hover:-translate-y-0.5 hover:shadow-xl ${
              hasErrors
                ? "ring-1 ring-rose-500/75 hover:border-rose-400"
                : card.is_diy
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
                <span className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border gold-border px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Chưa có ảnh thẻ
                </span>
              }
            >
              {/* Top-left: Error badge (ONLY when card has active errors) */}
              {hasErrors && (
                <div
                  data-error-popover-root
                  className="group/err absolute left-2.5 top-2.5 z-20"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setOpenPopoverCardId((prev) =>
                        prev === card.id ? null : card.id
                      );
                    }}
                    title={
                      canManageErrors
                        ? `${errorTooltip}\n(Bấm để tắt nhanh từng lỗi)`
                        : errorTooltip
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-rose-300/60 bg-rose-600/95 px-2 py-0.5 text-xs font-extrabold text-white shadow-lg backdrop-blur-sm hover:bg-rose-500 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {errorBadgeLabel}
                  </button>

                  {/* Hover Preview (when popover not pinned open) */}
                  {!isPopoverOpen && (
                    <div className="pointer-events-none absolute left-0 top-full mt-1.5 hidden w-60 max-w-[16rem] rounded-lg border border-rose-500/60 bg-neutral-950/95 p-2.5 text-[11px] leading-relaxed text-rose-100 shadow-2xl backdrop-blur-md group-hover/err:block">
                      <p className="mb-1 font-bold text-rose-400">
                        Phát hiện {activeErrors.length} lỗi:
                      </p>
                      <ul className="space-y-1">
                        {activeErrors.slice(0, 5).map((err) => (
                          <li key={err.key} className="break-words">
                            • {err.message}
                          </li>
                        ))}
                        {activeErrors.length > 5 && (
                          <li className="text-rose-300/80">
                            …và {activeErrors.length - 5} lỗi khác
                          </li>
                        )}
                      </ul>
                      {canManageErrors && (
                        <p className="mt-1.5 border-t border-rose-500/25 pt-1 text-[10px] text-rose-300/90">
                          Bấm vào badge để tắt nhanh từng lỗi
                        </p>
                      )}
                    </div>
                  )}

                  {/* Click-pinned Interactive Popover */}
                  {isPopoverOpen && (
                    <div
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      className="absolute left-0 top-full mt-1.5 w-64 max-w-[calc(100vw-3rem)] rounded-xl border border-rose-500/70 bg-neutral-950/95 p-2.5 text-xs text-rose-100 shadow-2xl backdrop-blur-md"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2 border-b border-rose-500/25 pb-1.5">
                        <span className="font-bold text-rose-400">
                          Phát hiện {activeErrors.length} lỗi
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenPopoverCardId(null);
                          }}
                          className="rounded p-0.5 text-rose-300/80 hover:bg-white/10 hover:text-white cursor-pointer"
                          title="Đóng"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                        {activeErrors.map((err) => {
                          const isBusy =
                            busyKey === `${card.id}:ignore:${err.key}`;
                          return (
                            <div
                              key={err.key}
                              className="flex items-start justify-between gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5 text-[11px] leading-snug"
                            >
                              <span className="break-words text-rose-100">
                                {err.message}
                              </span>
                              {canManageErrors &&
                                (err.dismissible ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      void triggerToggle(
                                        card.id,
                                        "ignore",
                                        err.key
                                      );
                                    }}
                                    title="Tắt thông báo lỗi này trên lá bài"
                                    className="inline-flex shrink-0 items-center gap-1 rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-white/20 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <BellOff className="h-3 w-3" />
                                    )}
                                    Tắt
                                  </button>
                                ) : (
                                  <span
                                    title="Lỗi hệ thống / báo lỗi ảnh không thể tắt thủ công — cần sửa hoặc duyệt"
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300"
                                  >
                                    <Lock className="h-2.5 w-2.5" />
                                    Cần sửa
                                  </span>
                                ))}
                            </div>
                          );
                        })}
                      </div>

                      {canManageErrors && ignoredErrors.length > 0 && (
                        <div className="mt-2 border-t border-white/10 pt-1.5">
                          <div className="mb-1 flex items-center justify-between text-[10px] text-neutral-400">
                            <span>Đã tắt ({ignoredErrors.length})</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                void triggerToggle(card.id, "restore_all");
                              }}
                              className="text-emerald-400 hover:underline cursor-pointer"
                            >
                              Bật lại hết
                            </button>
                          </div>
                          <div className="max-h-24 space-y-1 overflow-y-auto">
                            {ignoredErrors.map((err) => (
                              <div
                                key={err.key}
                                className="flex items-center justify-between gap-2 text-[10px] text-neutral-400"
                              >
                                <span className="truncate line-through">
                                  {err.message}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    void triggerToggle(
                                      card.id,
                                      "restore",
                                      err.key
                                    );
                                  }}
                                  className="inline-flex shrink-0 items-center gap-0.5 text-emerald-400 hover:underline cursor-pointer"
                                >
                                  <RotateCcw className="h-2.5 w-2.5" />
                                  Bật
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Top-right: Faction badge + Card Code + Quick Zoom (keeps top-left HP orbs & emblem uncovered!) */}
              <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1.5">
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <FactionBadge
                    faction={card.faction}
                    secondaryFaction={card.secondary_faction}
                    size="xs"
                  />
                  {(card.card_code || card.pack_number) && (
                    <span className="rounded-md bg-black/80 px-2 py-0.5 font-mono text-xs font-semibold text-[#bb86fc] backdrop-blur-sm shadow-sm">
                      {formatCardCode(card.card_code) ||
                        `#${formatPackNumber(card.pack_number)}`}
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
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/70 text-white shadow-md backdrop-blur-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--accent-gold)] hover:text-[var(--accent-on-primary)] hover:border-[var(--accent-gold)] transition-all cursor-zoom-in"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Bottom-left: PROMINENT DIY TAG ON CARD IMAGE */}
              {card.is_diy && (
                <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md border border-[var(--accent-secondary)]/60 diy-solid px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider shadow-lg">
                  <Sparkles className="h-3.5 w-3.5" />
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
            <div className="flex flex-1 flex-col p-4">
              <div className="min-w-0">
                <h3 className="font-serif-title flex items-center gap-1.5 text-lg font-bold group-hover:text-[var(--accent-gold)] transition-colors">
                  <span className="truncate">
                    {card.name}
                    {card.name_zh && (
                      <span className="ml-1.5 text-sm font-normal text-[var(--text-secondary)]">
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
                  <p className="truncate text-sm text-[var(--text-secondary)]">
                    {card.title}
                  </p>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded bg-[var(--accent-gold-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent-gold)]">
                  {card.pack?.name}
                </span>
                <span className="rounded border gold-border px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                  {GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)]}
                </span>
                {card.pack_number && (
                  <span className="rounded border gold-border px-2 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
                    STT: {formatPackNumber(card.pack_number)}
                  </span>
                )}
              </div>

              {card.skills && card.skills.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 border-t gold-border pt-2.5">
                  {card.skills.slice(0, 3).map((sk) => (
                    <span
                      key={sk.id}
                      className="rounded surface-elevated px-2.5 py-0.5 text-xs font-medium"
                    >
                      {sk.name}
                    </span>
                  ))}
                  {card.skills.length > 3 && (
                    <span className="text-xs text-[var(--text-secondary)]">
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
