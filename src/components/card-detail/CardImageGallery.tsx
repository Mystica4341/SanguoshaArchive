"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Download,
  Flag,
  Image as ImageIcon,
  Shield,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import type { CardImage, CardWithRelations } from "@/types/database";
import { buildLoginHref } from "@/lib/auth-redirect";
import { CardArtworkFrame } from "../CardArtworkFrame";

export interface PendingImageIssueBadgeItem {
  proposalId: string;
  imageId: string;
  imageLabel: string;
  note: string;
  proposerName: string;
}

interface CardImageGalleryProps {
  card: CardWithRelations;
  activeImageUrl: string | null;
  onSelectImageUrl: (url: string) => void;
  onOpenLightbox: () => void;
  isAdmin: boolean;
  canDirectEdit: boolean;
  isLoggedIn: boolean;
  pendingImageNotes?: PendingImageIssueBadgeItem[];
  onOpenReportImage?: (image: CardImage) => void;
  onJumpToProposals?: () => void;
}

export function CardImageGallery({
  card,
  activeImageUrl,
  onSelectImageUrl,
  onOpenLightbox,
  isAdmin,
  canDirectEdit,
  isLoggedIn,
  pendingImageNotes = [],
  onOpenReportImage,
  onJumpToProposals,
}: CardImageGalleryProps) {
  const activeImageObj =
    (card.images ?? []).find((img) => img.url === activeImageUrl) ??
    card.images?.[0] ??
    null;

  const activeImageNotes = activeImageObj
    ? pendingImageNotes.filter((n) => n.imageId === activeImageObj.id)
    : [];

  const pendingNoteCountByImgId = new Map<string, number>();
  for (const n of pendingImageNotes) {
    pendingNoteCountByImgId.set(
      n.imageId,
      (pendingNoteCountByImgId.get(n.imageId) ?? 0) + 1
    );
  }
  return (
    <div className="lg:col-span-4 space-y-3">
      <div
        className={`overflow-hidden rounded-2xl surface-card ${
          card.is_diy ? "ring-1 ring-[var(--accent-secondary)]/50" : ""
        }`}
      >
        {!activeImageUrl && (
          <div
            className="h-1.5 w-full"
            style={{
              background: card.secondary_faction
                ? `linear-gradient(90deg, ${card.faction.color_hex} 50%, ${card.secondary_faction.color_hex} 50%)`
                : card.faction.color_hex,
            }}
          />
        )}

        <div className="relative">
          {activeImageUrl ? (
            <button
              type="button"
              onClick={onOpenLightbox}
              className="group relative block w-full cursor-zoom-in bg-black/20"
              title="Bấm để phóng to & soi chi tiết lá bài"
            >
              <CardArtworkFrame
                src={activeImageUrl}
                alt={card.name}
                targetWidth={1000}
                lazy={false}
                accentColor={card.faction.color_hex}
              >
                <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity backdrop-blur-sm">
                  <ZoomIn className="h-3.5 w-3.5 text-[#bb86fc]" />
                  Phóng to
                </span>
              </CardArtworkFrame>
            </button>
          ) : (
            <CardArtworkFrame
              src={null}
              alt={card.name}
              accentColor={card.faction.color_hex}
              fallbackGlyph={card.faction.name_zh || card.name.slice(0, 1)}
              fallbackTitle={card.name}
              fallbackSubtitle="Chưa có ảnh thẻ trên Cloudinary"
              fallbackAction={
                <Link
                  href={
                    canDirectEdit
                      ? `/cards/${card.slug}/edit`
                      : `/cards/${card.slug}/propose`
                  }
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-1.5 text-xs hover:bg-[var(--accent-gold-soft)]"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  {canDirectEdit ? "Tải ảnh lên ngay" : "Đề xuất thêm ảnh"}
                </Link>
              }
            />
          )}

          {card.is_diy && (
            <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md border border-[var(--accent-secondary)]/60 diy-solid px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider shadow-lg">
              <Sparkles className="h-3.5 w-3.5" />
              DIY
            </span>
          )}

          {/* Live Warning Badge when this image has pending error notes */}
          {activeImageNotes.length > 0 && (
            <button
              type="button"
              onClick={() => onJumpToProposals?.()}
              className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-rose-400/70 bg-rose-950/85 px-2.5 py-1 text-[11px] font-bold text-rose-200 shadow-lg backdrop-blur-sm hover:bg-rose-900/90 transition-colors cursor-pointer"
              title={activeImageNotes
                .map((n) => `${n.note} (${n.proposerName})`)
                .join(" | ")}
            >
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              Ảnh đang bị báo lỗi ({activeImageNotes.length})
            </button>
          )}
        </div>
      </div>

      {/* Inline Pending Image Issue Callout below card frame */}
      {activeImageNotes.length > 0 && (
        <div className="rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              Ghi chú lỗi ảnh đang chờ Admin xử lý:
            </span>
            {onJumpToProposals && (
              <button
                type="button"
                onClick={onJumpToProposals}
                className="shrink-0 text-[11px] font-semibold text-sky-300 hover:underline cursor-pointer"
              >
                Xem đề xuất →
              </button>
            )}
          </div>
          <ul className="space-y-1 text-[11px] text-rose-200/95">
            {activeImageNotes.map((item, idx) => (
              <li key={`${item.proposalId}-${idx}`} className="leading-snug">
                • <span>{item.note}</span>{" "}
                <span className="text-rose-300/75">({item.proposerName})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Download & Quick Report Image Buttons */}
      {activeImageUrl &&
        (() => {
          const baseImgUrl = activeImageUrl.split("?")[0];
          return (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <a
                  href={`${baseImgUrl}?download=1`}
                  download
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border gold-border bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-gold-soft)] hover:text-[var(--accent-gold)] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải ảnh (Có Watermark)
                </a>
                {isAdmin && (
                  <a
                    href={`${baseImgUrl}?original=1&download=1`}
                    download
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/25 transition-colors"
                    title="Chỉ Admin mới tải được ảnh gốc không watermark"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Tải ảnh gốc (Admin)
                  </a>
                )}
              </div>

              {activeImageObj &&
                (isLoggedIn && onOpenReportImage ? (
                  <button
                    type="button"
                    onClick={() => onOpenReportImage(activeImageObj)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/[0.07] px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                    title="Ghi chú lỗi trên ảnh này (vd: sai máu, sai chữ, ảnh mờ) để báo Admin"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Báo lỗi ảnh này cho Admin
                  </button>
                ) : (
                  <Link
                    href={buildLoginHref(`/cards/${card.slug}`)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border gold-border bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-rose-300 transition-colors"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Đăng nhập để báo lỗi ảnh
                  </Link>
                ))}
            </div>
          );
        })()}

      {/* Thumbnail switcher */}
      {card.images && card.images.length > 1 && (
        <div className="grid grid-cols-4 gap-2">
          {card.images.map((img) => {
            const imgWarnCount = pendingNoteCountByImgId.get(img.id) ?? 0;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => onSelectImageUrl(img.url)}
                className={`relative overflow-hidden rounded-lg border transition-all cursor-pointer ${
                  activeImageUrl === img.url
                    ? "border-[var(--accent-gold)] ring-2 ring-[var(--accent-gold)]/40"
                    : imgWarnCount > 0
                    ? "border-rose-400/70 opacity-90 hover:opacity-100"
                    : "gold-border opacity-75 hover:opacity-100"
                }`}
              >
                <CardArtworkFrame
                  src={img.url}
                  alt={img.label}
                  targetWidth={480}
                  lazy
                  compact
                  accentColor={card.faction.color_hex}
                />
                {imgWarnCount > 0 && (
                  <span
                    className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white shadow"
                    title={`Ảnh này có ${imgWarnCount} báo lỗi đang chờ duyệt`}
                  >
                    !
                  </span>
                )}
                <span className="block truncate bg-[var(--bg-surface)] px-1 py-0.5 text-[10px] text-center">
                  {img.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
