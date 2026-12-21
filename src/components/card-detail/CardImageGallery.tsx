"use client";

import Link from "next/link";
import { Download, Image as ImageIcon, Shield, Sparkles, ZoomIn } from "lucide-react";
import type { CardWithRelations } from "@/types/database";
import { ProgressiveCardImage } from "../ProgressiveCardImage";

interface CardImageGalleryProps {
  card: CardWithRelations;
  activeImageUrl: string | null;
  onSelectImageUrl: (url: string) => void;
  onOpenLightbox: () => void;
  isAdmin: boolean;
  canDirectEdit: boolean;
}

export function CardImageGallery({
  card,
  activeImageUrl,
  onSelectImageUrl,
  onOpenLightbox,
  isAdmin,
  canDirectEdit,
}: CardImageGalleryProps) {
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
              <ProgressiveCardImage
                src={activeImageUrl}
                alt={card.name}
                targetWidth={1000}
                lazy={false}
                objectFit="contain"
                accentColor={card.faction.color_hex}
                className="aspect-[3/4] w-full bg-black/20"
                imgClassName="scale-[1.065]"
              />
              <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity backdrop-blur-sm">
                <ZoomIn className="h-3.5 w-3.5 text-[#bb86fc]" />
                Phóng to
              </span>
            </button>
          ) : (
            <div
              className="flex aspect-[3/4] flex-col items-center justify-center p-6 text-center"
              style={{
                background: `radial-gradient(circle at top, ${card.faction.color_hex}30, transparent 70%)`,
              }}
            >
              <span
                className="font-serif-title text-7xl font-bold opacity-20"
                style={{ color: card.faction.color_hex }}
              >
                {card.faction.name_zh || card.name.slice(0, 1)}
              </span>
              <p className="mt-3 font-serif-title text-xl font-bold">
                {card.name}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Chưa có ảnh thẻ trên Cloudinary
              </p>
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
            </div>
          )}

          {card.is_diy && (
            <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md border border-[var(--accent-secondary)]/60 diy-solid px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider shadow-lg">
              <Sparkles className="h-3.5 w-3.5" />
              DIY
            </span>
          )}
        </div>
      </div>

      {/* Download Buttons */}
      {activeImageUrl &&
        (() => {
          const baseImgUrl = activeImageUrl.split("?")[0];
          return (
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
          );
        })()}

      {/* Thumbnail switcher */}
      {card.images && card.images.length > 1 && (
        <div className="grid grid-cols-4 gap-2">
          {card.images.map((img) => (
            <button
              key={img.id}
              type="button"
              onClick={() => onSelectImageUrl(img.url)}
              className={`overflow-hidden rounded-lg border transition-all cursor-pointer ${
                activeImageUrl === img.url
                  ? "border-[var(--accent-gold)] ring-2 ring-[var(--accent-gold)]/40"
                  : "gold-border opacity-75 hover:opacity-100"
              }`}
            >
              <ProgressiveCardImage
                src={img.url}
                alt={img.label}
                targetWidth={480}
                lazy
                compactError
                accentColor={card.faction.color_hex}
                className="aspect-[3/4] w-full"
              />
              <span className="block truncate bg-[var(--bg-surface)] px-1 py-0.5 text-[10px] text-center">
                {img.label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
