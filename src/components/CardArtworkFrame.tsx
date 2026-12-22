"use client";

import { ProgressiveCardImage } from "./ProgressiveCardImage";

/**
 * Single source of truth for Sanguosha card artwork framing across the entire app
 * (Archive Grid, Card Detail & Thumbnails, Card Form previews, and Compare view).
 * Edit these 4 values to adjust aspect ratio, fit mode, or zoom everywhere at once.
 */
export const CARD_ARTWORK_CONFIG = {
  aspectClass: "aspect-[3/4]",
  objectFit: "contain" as const,
  baseScaleClass: "scale-[1.065]",
  hoverScaleClass: "group-hover:scale-[1.1]",
};

export interface CardArtworkFrameProps {
  src?: string | null;
  alt: string;
  targetWidth?: 480 | 1000 | 1600;
  lazy?: boolean;
  hoverZoom?: boolean;
  accentColor?: string;
  /** Compact mode for small thumbnails (Compare / Detail thumbnail strip) */
  compact?: boolean;
  /** Optional placeholder details when `src` is empty */
  fallbackGlyph?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string | null;
  fallbackAction?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

export function CardArtworkFrame({
  src,
  alt,
  targetWidth = 480,
  lazy = true,
  hoverZoom = false,
  accentColor,
  compact = false,
  fallbackGlyph,
  fallbackTitle,
  fallbackSubtitle,
  fallbackAction,
  className = "",
  children,
}: CardArtworkFrameProps) {
  const imgScaleClass = hoverZoom
    ? `${CARD_ARTWORK_CONFIG.baseScaleClass} ${CARD_ARTWORK_CONFIG.hoverScaleClass}`
    : CARD_ARTWORK_CONFIG.baseScaleClass;

  return (
    <div
      className={`relative ${CARD_ARTWORK_CONFIG.aspectClass} w-full overflow-hidden bg-black/20 ${className}`}
    >
      {src ? (
        <ProgressiveCardImage
          src={src}
          alt={alt}
          targetWidth={targetWidth}
          lazy={lazy}
          objectFit={CARD_ARTWORK_CONFIG.objectFit}
          compactError={compact}
          accentColor={accentColor}
          className="h-full w-full bg-black/20"
          imgClassName={imgScaleClass}
        />
      ) : compact ? (
        <div
          className="flex h-full w-full items-center justify-center text-center"
          style={
            accentColor
              ? {
                  background: `radial-gradient(circle at top, ${accentColor}30, transparent 70%)`,
                }
              : undefined
          }
        >
          <span
            className="font-serif-title text-2xl font-bold opacity-50 select-none"
            style={accentColor ? { color: accentColor } : undefined}
          >
            {fallbackGlyph || alt.slice(0, 1)}
          </span>
        </div>
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center p-5 text-center"
          style={
            accentColor
              ? {
                  background: `radial-gradient(circle at top, ${accentColor}30, transparent 70%)`,
                }
              : undefined
          }
        >
          <span
            className="font-serif-title text-6xl sm:text-7xl font-bold opacity-20 select-none"
            style={accentColor ? { color: accentColor } : undefined}
          >
            {fallbackGlyph || alt.slice(0, 1)}
          </span>
          {fallbackTitle && (
            <span className="mt-3 font-serif-title text-2xl font-bold tracking-tight">
              {fallbackTitle}
            </span>
          )}
          {fallbackSubtitle && (
            <span className="mt-1 text-sm text-[var(--text-secondary)]">
              {fallbackSubtitle}
            </span>
          )}
          {fallbackAction}
        </div>
      )}

      {children}
    </div>
  );
}
