"use client";

import React from "react";
import type { CardDefinition, CardInstance } from "@/game-engine";
import {
  CARD_DEFINITIONS,
  formatRank,
  formatSuitSymbol,
  getCardColor,
} from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";
import {
  useCardTitleLayouts,
  type CardTitleLayoutSpec,
} from "@/lib/card-title-layout";

interface PlayingCardProps {
  card: CardInstance;
  size?: "sm" | "md" | "lg";
  selected?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  isJudge?: boolean;
  showTooltip?: boolean;
  badgeText?: string;
  subBadgeText?: string;
  onClick?: () => void;
  dataCardAnchor?: string;
}

const SIZE_CLASSES = {
  sm: "w-[74px] h-[102px]",
  md: "w-[96px] h-[132px]",
  lg: "w-[112px] h-[154px]",
};

function ParchmentEmblem({ def }: { def: CardDefinition }) {
  if (def.equipSlot === "weapon") {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 text-[#5a2b16]" fill="none">
        <path
          d="M36 6L42 12L21 33L15 27L36 6Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M12 24L24 36M14 34L8 40"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (def.equipSlot === "armor") {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 text-[#1e3a5f]" fill="none">
        <path
          d="M24 6L38 12V24C38 33 31 39 24 42C17 39 10 33 10 24V12L24 6Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="23" r="6" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  if (def.equipSlot === "horse_minus" || def.equipSlot === "horse_plus") {
    const isMinus = def.equipSlot === "horse_minus";
    return (
      <div className="flex flex-col items-center leading-none">
        <span
          className={`font-serif-title text-2xl font-black ${
            isMinus ? "text-red-800" : "text-emerald-900"
          }`}
        >
          {isMinus ? "-1" : "+1"}
        </span>
        <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-stone-700">
          {isMinus ? "Tấn công" : "Phòng thủ"}
        </span>
      </div>
    );
  }
  // Scroll emblem
  return (
    <svg viewBox="0 0 48 48" className="h-9 w-9 text-[#6b3c10]" fill="none">
      <rect
        x="10"
        y="9"
        width="28"
        height="30"
        rx="4"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="2.3"
      />
      <path
        d="M16 17H32M16 24H32M16 31H25"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ParchmentCardFace({
  def,
  size,
}: {
  def: CardDefinition;
  size: "sm" | "md" | "lg";
}) {
  const accentBorder =
    def.category === "equipment"
      ? def.equipSlot === "weapon"
        ? "border-[#8b3a1e]/55"
        : def.equipSlot === "armor"
          ? "border-[#1f4e78]/55"
          : "border-[#2e6b4e]/55"
      : "border-[#7c5318]/55";

  const categoryTag =
    def.equipSlot === "weapon"
      ? `Vũ khí · Tầm ${def.weaponRange ?? 1}`
      : def.equipSlot === "armor"
        ? "Phòng cụ"
        : def.equipSlot === "horse_minus"
          ? "Chiến mã -1"
          : def.equipSlot === "horse_plus"
            ? "Chiến mã +1"
            : def.kind === "scroll_nullification"
              ? "Cẩm nang · Phản chế"
              : "Cẩm nang";

  return (
    <div className="relative flex h-full w-full flex-col justify-between bg-gradient-to-b from-[#efe5cd] via-[#e2d2b0] to-[#c9b288] p-1.5 text-stone-900">
      {/* Subtle vintage double ink frame */}
      <div
        className={`pointer-events-none absolute inset-1 rounded-[5px] border ${accentBorder}`}
      />
      <div className="pointer-events-none absolute inset-[6px] rounded-[3px] border border-stone-800/15" />

      {/* Title shifted slightly right of top-left Suit/Rank badge */}
      <div className="relative z-10 pl-7 pr-0.5 pt-0.5 text-right">
        <p
          className={`font-serif-title font-black leading-[1.08] tracking-tight text-[#2b180e] ${
            size === "sm" ? "text-[10px]" : size === "lg" ? "text-[13px]" : "text-[11.5px]"
          }`}
        >
          {def.name}
        </p>
      </div>

      {/* Center Emblem */}
      <div className="relative z-10 my-auto flex flex-col items-center justify-center py-0.5">
        <ParchmentEmblem def={def} />
      </div>

      {/* Bottom category ribbon */}
      <div className="relative z-10 rounded bg-[#2d1b11]/88 px-1 py-[2px] text-center">
        <p className="truncate text-[8.5px] font-bold tracking-wide text-amber-200">
          {categoryTag}
        </p>
      </div>
    </div>
  );
}

export function CardCalligraphyTitle({
  spec,
}: {
  spec: CardTitleLayoutSpec;
}) {
  return (
    <div
      className="pointer-events-none absolute z-15 flex flex-col justify-start select-none text-[#16100a]"
      style={{
        top: `${spec.topPct}%`,
        left: `${spec.leftPct}%`,
        width: `${spec.widthPct}%`,
        textAlign: spec.align,
      }}
    >
      <div
        className="font-card-calligraphy tracking-tight"
        style={{
          fontSize: `${spec.fontSizeCqw}cqw`,
          lineHeight: spec.lineHeight,
          textShadow: "0 1px 0 rgba(255,250,238,0.65)",
        }}
      >
        {spec.lines.map((line, i) => (
          <div key={i} className="whitespace-nowrap">
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}

export const PlayingCard = React.memo(function PlayingCard({
  card,
  size = "md",
  selected = false,
  playable = true,
  dimmed = false,
  isJudge = false,
  showTooltip = true,
  badgeText,
  subBadgeText,
  onClick,
  dataCardAnchor,
}: PlayingCardProps) {
  const def = CARD_DEFINITIONS[card.kind];
  const color = getCardColor(card.suit);
  const rank = formatRank(card.rank);
  const suitSymbol = formatSuitSymbol(card.suit);
  const isRed = color === "red";
  const titleLayouts = useCardTitleLayouts();
  const titleSpec =
    titleLayouts.enabled && def.imagePath
      ? titleLayouts.cards[card.kind]
      : undefined;

  return (
    <button
      type="button"
      data-card-anchor={dataCardAnchor}
      onClick={onClick}
      disabled={!onClick}
      className={`group relative select-none rounded-lg text-left transition-all duration-150 ${SIZE_CLASSES[size]} ${
        selected
          ? "-translate-y-4 z-30"
          : playable
            ? "hover:-translate-y-2 hover:z-40 cursor-pointer"
            : "hover:z-40"
      }`}
    >
      {/* Rich Pop-up Tooltip ABOVE the card on hover */}
      {showTooltip && (
        <div className="pointer-events-none invisible absolute bottom-full left-1/2 z-[95] mb-2 w-[230px] -translate-x-1/2 rounded-xl border border-amber-400/65 bg-[#15100c]/98 p-2.5 text-left opacity-0 shadow-[0_12px_30px_rgba(0,0,0,0.92)] backdrop-blur-md transition-all duration-120 group-hover:visible group-hover:opacity-100">
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/25 pb-1">
            <span className="font-serif-title text-xs font-black text-amber-200">
              {def.name}
            </span>
            <span className={`text-xs font-black ${isRed ? "text-red-400" : "text-stone-100"}`}>
              {suitSymbol}
              {rank}
            </span>
          </div>
          <p className="mt-1 text-[9.5px] font-bold uppercase tracking-wide text-amber-300/80">
            {def.shortSubTitle}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-stone-200">
            {def.effectLabel || def.description}
          </p>
        </div>
      )}

      {/* Clipped inner card frame */}
      <div
        style={{ containerType: "inline-size" }}
        className={`relative h-full w-full overflow-hidden rounded-lg border transition-all duration-150 ${
          isJudge
            ? "border-2 border-fuchsia-400 ring-2 ring-cyan-300/80 shadow-[0_0_20px_rgba(217,70,239,0.65)]"
            : selected
              ? "border-amber-300 ring-2 ring-amber-400/90 shadow-[0_12px_28px_rgba(251,191,36,0.45)]"
              : playable
                ? "border-amber-200/40 group-hover:border-amber-300/90 group-hover:shadow-[0_10px_22px_rgba(0,0,0,0.65)]"
                : "border-stone-700/60"
        } ${dimmed && !selected ? "brightness-50 saturate-50" : "brightness-100"}`}
      >
        {/* Artwork from public/game-assets/cards/*.webp or authentic parchment fallback */}
        {def.imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={def.imagePath}
            alt={def.name}
            draggable={false}
            className="h-full w-full object-cover"
          />
        ) : (
          <ParchmentCardFace def={def} size={size} />
        )}

        {/* Dynamic UVN But Long 2 Calligraphy Title (for textless Scroll/Equipment cards) */}
        {titleSpec && <CardCalligraphyTitle spec={titleSpec} />}

        {/* Suit & Rank Flush Top-Left (zero wasted corner padding!) */}
        <div
          className={`pointer-events-none absolute left-0 top-0 z-20 flex flex-col items-center leading-none rounded-br-md bg-[#f5ecd9]/85 px-1 pt-[2px] pb-[1px] ${
            isRed ? "text-red-600" : "text-stone-950"
          }`}
          style={{ textShadow: "0 1px 0 rgba(255,255,255,0.9)" }}
        >
          <span
            className={`font-black tracking-tighter leading-[0.95] ${
              size === "sm"
                ? "text-[13px]"
                : size === "lg"
                  ? "text-[20px]"
                  : "text-[17px]"
            }`}
          >
            {rank}
          </span>
          <span
            className={`-mt-[1px] leading-[0.95] ${
              size === "sm"
                ? "text-[12px]"
                : size === "lg"
                  ? "text-[18px]"
                  : "text-[15px]"
            }`}
          >
            {suitSymbol}
          </span>
        </div>

        {/* Distinct Judge Card Stamp (no need to read small caption!) */}
        {isJudge && (
          <div className="pointer-events-none absolute right-0 top-0 z-25 rounded-bl-md bg-gradient-to-r from-fuchsia-600 to-indigo-600 px-1.5 py-[2px] text-[8.5px] font-black tracking-wide text-white shadow">
            ⚖ PHÁN XÉT
          </div>
        )}

        {/* Optional Center Table Actor / Action Caption */}
        {(badgeText || subBadgeText) && (
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 px-1 py-1 text-center leading-tight ${
              isJudge
                ? "bg-gradient-to-t from-fuchsia-950/95 via-indigo-950/88 to-indigo-950/60"
                : "bg-gradient-to-t from-black/95 via-black/82 to-black/60"
            }`}
          >
            {badgeText && (
              <p className="truncate text-[10px] font-black text-amber-200">
                {badgeText}
              </p>
            )}
            {subBadgeText && (
              <p className="truncate text-[9px] font-semibold text-stone-200/90">
                {subBadgeText}
              </p>
            )}
          </div>
        )}
      </div>
    </button>
  );
});

export function CardBack({
  size = "sm",
  label,
  onClick,
  selected = false,
}: {
  size?: "sm" | "md";
  label?: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative flex items-center justify-center overflow-hidden rounded-lg border bg-stone-900 shadow-md transition-all ${
        size === "sm" ? "w-[68px] h-[94px]" : "w-[96px] h-[132px]"
      } ${
        selected
          ? "border-amber-300 ring-2 ring-amber-400 -translate-y-1"
          : onClick
            ? "border-amber-500/40 hover:border-amber-300 hover:-translate-y-1 cursor-pointer"
            : "border-stone-500/60"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={gameAssetUrl("card-back.webp")}
        alt="Mặt lưng lá bài"
        draggable={false}
        className="h-full w-full object-cover"
      />
      {label && (
        <span className="absolute bottom-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-black text-amber-200 shadow">
          {label}
        </span>
      )}
    </button>
  );
}
