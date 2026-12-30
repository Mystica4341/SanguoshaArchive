"use client";

import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";
import type {
  CardInstance,
  EquipSlot,
  FactionCode,
  GameMode,
  GeneralSlotState,
  SanitizedPlayerView,
} from "@/game-engine";
import {
  CARD_DEFINITIONS,
  FACTION_COLORS,
  FACTION_LABELS,
  formatRank,
  formatSuitSymbol,
  getCardColor,
} from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";

interface PlayerSeatFrameProps {
  player: SanitizedPlayerView;
  mode: GameMode;
  isSelf?: boolean;
  isActiveTurn?: boolean;
  isPrompted?: boolean;
  isTargetable?: boolean;
  isSelectedTarget?: boolean;
  skillsDisabled?: boolean;
  handLimit?: number;
  size?: "compact" | "normal" | "self";
  hitEffect?: "damage" | "recover" | null;
  onSelectTarget?: () => void;
  onInspect?: () => void;
}

const FACTION_ICON_PATH: Partial<Record<FactionCode, string>> = {
  wei: gameAssetUrl("factions/wei.webp"),
  shu: gameAssetUrl("factions/shu.webp"),
  wu: gameAssetUrl("factions/wu.webp"),
  qun: gameAssetUrl("factions/qun.webp"),
  careerist: gameAssetUrl("factions/careerist.webp"),
};

function FactionCornerBadge({
  faction,
  size = "normal",
}: {
  faction: FactionCode;
  size?: "compact" | "normal" | "self";
}) {
  const iconSrc = FACTION_ICON_PATH[faction];
  const imgSize =
    size === "self"
      ? "h-[48px] w-[48px]"
      : size === "compact"
        ? "h-[38px] w-[38px]"
        : "h-[44px] w-[44px]";
  const hiddenSize =
    size === "self"
      ? "h-[44px] w-[44px]"
      : size === "compact"
        ? "h-[36px] w-[36px]"
        : "h-[40px] w-[40px]";
  const hiddenText =
    size === "self"
      ? "text-[15px]"
      : size === "compact"
        ? "text-[12.5px]"
        : "text-[14px]";

  if (iconSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={iconSrc}
        alt={FACTION_LABELS[faction]}
        title={`Thế lực ${FACTION_LABELS[faction]}`}
        draggable={false}
        className={`${imgSize} shrink-0 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)]`}
      />
    );
  }
  return (
    <div
      title="Chưa lộ thế lực (Ẩn)"
      className={`relative flex ${hiddenSize} shrink-0 items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)]`}
    >
      <svg viewBox="0 0 40 40" className="h-full w-full">
        <polygon
          points="12,2 28,2 38,12 38,28 28,38 12,38 2,28 2,12"
          fill="#0c0a09"
          stroke="#dc2626"
          strokeWidth="2.8"
        />
        <polygon
          points="14,6 26,6 34,14 34,26 26,34 14,34 6,26 6,14"
          fill="none"
          stroke="#991b1b"
          strokeWidth="1.2"
        />
      </svg>
      <span
        className={`pointer-events-none absolute ${hiddenText} font-black leading-none text-white`}
      >
        Ẩn
      </span>
    </div>
  );
}

const MARK_LABELS: Record<string, string> = {
  am_duong_ngu: "Âm Dương Ngư",
  tien_phong: "Tiên phong",
  chau_lien: "Châu Liên",
  bao_le: "Bạo Lệ",
};

const EQUIP_SLOT_ORDER: Array<{ slot: EquipSlot; icon: string }> = [
  { slot: "weapon", icon: "⚔" },
  { slot: "armor", icon: "🛡" },
  { slot: "horse_minus", icon: "🐎-1" },
  { slot: "horse_plus", icon: "🐎+1" },
  { slot: "treasure", icon: "📦" },
];

function getHpOrbSrc(hp: number, hpMax: number): string {
  const ratio = hpMax > 0 ? hp / hpMax : 0;
  if (ratio > 0.6) return gameAssetUrl("hp-green.webp");
  if (ratio > 0.3) return gameAssetUrl("hp-orange.webp");
  return gameAssetUrl("hp-red.webp");
}

function HiddenGeneralFace({
  fullWidth,
  positionLabel,
}: {
  fullWidth: boolean;
  positionLabel?: string;
}) {
  return (
    <div
      className={`relative flex h-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#161518] via-[#0c0b0e] to-[#060608] ${
        fullWidth ? "w-full" : "w-1/2"
      }`}
    >
      <div className="pointer-events-none absolute inset-1 rounded border border-red-900/40" />

      {/* Crimson Octagon (Bát giác đỏ) + White "Tướng" calligraphy */}
      <div className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 100 100"
          className={
            fullWidth
              ? "h-[88px] w-[88px] drop-shadow-[0_0_12px_rgba(220,38,38,0.55)]"
              : "h-[62px] w-[62px] drop-shadow-[0_0_8px_rgba(220,38,38,0.5)]"
          }
        >
          <polygon
            points="30,4 70,4 96,30 96,70 70,96 30,96 4,70 4,30"
            fill="#b91c1c"
            stroke="#fca5a5"
            strokeWidth="2.5"
            strokeOpacity="0.65"
          />
          <polygon
            points="33,11 67,11 89,33 89,67 67,89 33,89 11,67 11,33"
            fill="#991b1b"
            stroke="#fecaca"
            strokeWidth="1.2"
            strokeOpacity="0.4"
          />
        </svg>
        <span
          className={`pointer-events-none absolute font-serif-title font-black tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] ${
            fullWidth ? "text-[19px]" : "text-[12.5px]"
          }`}
        >
          Tướng
        </span>
      </div>

      {positionLabel && (
        <span className="absolute bottom-1.5 inset-x-0 text-center text-[10px] font-bold tracking-wide text-stone-400">
          {positionLabel}
        </span>
      )}
    </div>
  );
}

function PortraitHalf({
  slot,
  positionLabel,
  fullWidth,
  isSelf = false,
  equipReservePx = 0,
}: {
  slot: GeneralSlotState | null;
  positionLabel: string;
  fullWidth: boolean;
  isSelf?: boolean;
  equipReservePx?: number;
}) {
  // Show portrait when revealed OR when the sanitizer intentionally provided the general
  // (either own face-down general, or privately peeked opponent slot via [Tiên Phong]!)
  const showPortrait = Boolean(slot && slot.generalId !== "hidden");

  if (!slot || !showPortrait) {
    return (
      <HiddenGeneralFace fullWidth={fullWidth} positionLabel={positionLabel} />
    );
  }

  const isFaceDownSelf = !slot.revealed && isSelf;
  const isPeekedOpponent = !slot.revealed && !isSelf;
  const factionColor = FACTION_COLORS[slot.faction];

  return (
    <div
      className={`relative h-full overflow-hidden ${
        fullWidth ? "w-full" : "w-1/2"
      }`}
      style={{
        background: `linear-gradient(160deg, ${factionColor}44 0%, #1c1412 65%, #0c0908 100%)`,
      }}
    >
      {/* Subtle faction monogram fallback while portrait loads */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="font-serif-title text-xl font-extrabold text-amber-100/75">
          {slot.name.slice(0, 1)}
        </span>
      </div>

      {(() => {
        const imgSrc = !fullWidth
          ? (slot.gzImageUrl ?? slot.imageUrl)
          : slot.imageUrl;
        if (!imgSrc) return null;
        return (
          // Server-cropped clean portrait (dedicated 2:5 GuoZhan half-frame crop when available!)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imgSrc}
            alt={slot.name}
            draggable={false}
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className={`relative h-full w-full object-cover ${
              !fullWidth && slot.gzImageUrl ? "object-center" : "object-[50%_20%]"
            } transition-all ${
              isFaceDownSelf || isPeekedOpponent ? "brightness-75 saturate-75" : ""
            }`}
          />
        );
      })()}

      {/* Subtle status pill for face-down self ("Đang úp") or privately peeked opponent ("Đã soi") */}
      {isFaceDownSelf && (
        <div className="pointer-events-none absolute inset-x-0.5 top-7 z-10 flex justify-center">
          <span className="rounded bg-black/80 px-1.5 py-[1px] text-[8.5px] font-bold text-amber-200 border border-amber-400/40 shadow">
            Đang úp
          </span>
        </div>
      )}
      {isPeekedOpponent && (
        <div className="pointer-events-none absolute inset-x-0.5 top-7 z-10 flex justify-center">
          <span className="rounded bg-cyan-950/90 px-1.5 py-[1px] text-[8.5px] font-bold text-cyan-200 border border-cyan-400/50 shadow">
            Đã soi
          </span>
        </div>
      )}

      {/* General name ribbon positioned cleanly above any equipped overlay strips */}
      <div
        className="pointer-events-none absolute inset-x-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent px-1.5 pb-1 pt-4"
        style={{ bottom: `${equipReservePx}px` }}
      >
        <p className="truncate text-[12px] font-bold leading-tight text-amber-50 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          {slot.name}
        </p>
      </div>
    </div>
  );
}

export const PlayerSeatFrame = React.memo(function PlayerSeatFrame({
  player,
  mode,
  isSelf = false,
  isActiveTurn = false,
  isPrompted = false,
  isTargetable = false,
  isSelectedTarget = false,
  skillsDisabled = false,
  handLimit,
  size = "normal",
  hitEffect = null,
  onSelectTarget,
  onInspect,
}: PlayerSeatFrameProps) {
  const [hoveredEquip, setHoveredEquip] = useState<CardInstance | null>(null);
  const [hoveredJudge, setHoveredJudge] = useState<CardInstance | null>(null);
  const [hoverInfo, setHoverInfo] = useState(false);

  const factionColor = FACTION_COLORS[player.faction];
  const fullOrbs = Math.max(0, Math.floor(player.hp));
  const totalSlots = Math.max(1, Math.floor(player.hpMax));
  const activeOrbSrc = getHpOrbSrc(player.hp, player.hpMax);

  const dims =
    size === "compact"
      ? "w-[154px] h-[204px]"
      : size === "self"
        ? "w-[192px] h-[250px]"
        : "w-[178px] h-[234px]";

  const markEntries = Object.entries(player.marks).filter(([, count]) => count > 0);
  const hasWeapon = Boolean(player.equip.weapon);
  const hasArmor = Boolean(player.equip.armor);
  const hasHorseMinus = Boolean(player.equip.horse_minus);
  const hasHorsePlus = Boolean(player.equip.horse_plus);
  const hasAnyHorse = hasHorseMinus || hasHorsePlus;
  const hasTreasure = Boolean(player.equip.treasure);
  const equipRowCount =
    (hasWeapon ? 1 : 0) +
    (hasArmor ? 1 : 0) +
    (hasAnyHorse ? 1 : 0) +
    (hasTreasure ? 1 : 0);

  // Max 4 equip rows (Horse -1 & +1 share 1 row) so general names stay crisp!
  const equipReservePx = equipRowCount > 0 ? equipRowCount * 18 + 6 : 0;

  const visibleGenerals = [
    player.primary && player.primary.generalId !== "hidden"
      ? { label: mode === "guozhan" ? "Chủ tướng" : "Võ tướng", slot: player.primary }
      : null,
    mode === "guozhan" && player.deputy && player.deputy.generalId !== "hidden"
      ? { label: "Phó tướng", slot: player.deputy }
      : null,
  ].filter(Boolean) as Array<{ label: string; slot: GeneralSlotState }>;

  const frameRef = useRef<HTMLDivElement | null>(null);
  const bothHiddenUnknown =
    mode === "guozhan" &&
    !isSelf &&
    (!player.primary || player.primary.generalId === "hidden") &&
    (!player.deputy || player.deputy.generalId === "hidden");

  const getPortalPos = (width: number, preferAbove: boolean): React.CSSProperties => {
    if (typeof window === "undefined" || !frameRef.current) {
      return { left: 16, top: 16 };
    }
    const rect = frameRef.current.getBoundingClientRect();
    const pad = 12;
    const rawLeft = preferAbove
      ? rect.right - width
      : rect.left + rect.width / 2 - width / 2;
    const left = Math.max(pad, Math.min(window.innerWidth - width - pad, rawLeft));
    if (preferAbove || rect.bottom + 240 > window.innerHeight) {
      return {
        left,
        bottom: Math.max(pad, window.innerHeight - rect.top + 8),
      };
    }
    return {
      left,
      top: Math.min(window.innerHeight - 120, rect.bottom + 8),
    };
  };

  return (
    <div
      ref={frameRef}
      data-seat-anchor={player.seatIndex}
      onClick={isTargetable ? onSelectTarget : undefined}
      role={isTargetable ? "button" : undefined}
      tabIndex={isTargetable ? 0 : undefined}
      className={`relative select-none rounded-xl transition-all duration-150 ${dims} ${
        !player.alive ? "grayscale opacity-55" : ""
      } ${hitEffect === "damage" ? "animate-tqs-seat-hit" : ""} ${
        isTargetable ? "cursor-pointer hover:scale-[1.03]" : ""
      }`}
      style={{
        boxShadow: isSelectedTarget
          ? "0 0 0 3px #f87171, 0 0 24px rgba(248,113,113,0.75)"
          : isPrompted
            ? "0 0 0 2.5px #fbbf24, 0 0 20px rgba(251,191,36,0.55)"
            : isActiveTurn
              ? `0 0 0 2px ${factionColor}, 0 0 18px ${factionColor}66`
              : `0 0 0 1.5px ${factionColor}aa, 0 6px 18px rgba(0,0,0,0.65)`,
      }}
    >
      {/* Base Player Frame.png artwork */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={gameAssetUrl("player-frame.webp")}
        alt="Player Frame"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full rounded-xl object-fill"
      />

      {/* PROTRUDING TOP-LEFT OCTAGON FACTION ICON (matches ref overlap over outer frame corner!) */}
      <div className="pointer-events-none absolute -left-2.5 -top-2.5 z-30">
        <FactionCornerBadge faction={player.faction} size={size} />
      </div>

      {/* LEFT SIDEBAR (~18.5% width): Yin-Yang HP Orbs positioned cleanly below protruding Faction Icon */}
      <div className="absolute inset-y-1 left-0 flex w-[18.5%] flex-col items-center justify-end py-0.5">
        {/* Stacked Yin-Yang HP Orbs */}
        <div className="flex flex-col items-center gap-[3px] pb-5">
          {totalSlots <= 5 ? (
            Array.from({ length: totalSlots }).map((_, idx) => {
              const isFull = idx < fullOrbs;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={idx}
                  src={activeOrbSrc}
                  alt="HP"
                  draggable={false}
                  className={`h-[21px] w-[21px] object-contain drop-shadow ${
                    isFull ? "opacity-100" : "opacity-20 grayscale"
                  }`}
                />
              );
            })
          ) : (
            <div className="flex flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeOrbSrc}
                alt="HP"
                className="h-6 w-6 object-contain"
              />
              <span className="text-[11px] font-black text-amber-100">
                {player.hp}/{player.hpMax}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT MAIN PORTRAIT PANE (~80% width, FULL HEIGHT — no redundant faction/HP footer!) */}
      <div className="absolute inset-y-[4px] right-[4px] left-[19%] flex flex-col overflow-hidden rounded-lg bg-[#2a1514]">
        {/* Top Player Header Bar */}
        <div
          className="flex items-center justify-between gap-1 px-2 py-0.5 text-[11px] font-bold text-white shadow"
          style={{
            background: `linear-gradient(90deg, ${factionColor}cc 0%, #1c1412ee 100%)`,
          }}
        >
          <span className="truncate">
            <span className="mr-1 text-amber-300">{player.seatIndex + 1}</span>
            {player.displayName}
          </span>
          {player.isBot && (
            <span className="shrink-0 rounded bg-black/50 px-1 text-[8.5px] text-sky-300">
              AI
            </span>
          )}
          {!player.isBot && player.isDelegated && (
            <span className="shrink-0 rounded bg-amber-500/80 px-1 text-[8.5px] text-black">
              ỦY THÁC
            </span>
          )}
        </div>

        {/* Full-Height Portrait Zone */}
        <div className="relative flex flex-1 overflow-hidden">
          {mode === "guozhan" ? (
            bothHiddenUnknown ? (
              <HiddenGeneralFace fullWidth />
            ) : (
              <>
                <PortraitHalf
                  slot={player.primary}
                  positionLabel="Chủ"
                  fullWidth={false}
                  isSelf={isSelf}
                  equipReservePx={equipReservePx}
                />
                <div className="w-[1px] bg-amber-200/30" />
                <PortraitHalf
                  slot={player.deputy}
                  positionLabel="Phó"
                  fullWidth={false}
                  isSelf={isSelf}
                  equipReservePx={equipReservePx}
                />
              </>
            )
          ) : (
            <PortraitHalf
              slot={player.primary}
              positionLabel="Tướng"
              fullWidth
              isSelf={isSelf}
              equipReservePx={equipReservePx}
            />
          )}

          {/* Iconic Diagonal Iron Chain Overlay when player is Hoành Trí (chained) */}
          {player.chained && (
            <div
              className="pointer-events-none absolute inset-0 z-[12] overflow-hidden"
              title="Hoành Trí: Khi chịu Sát thương Hỏa hoặc Lôi sẽ truyền sang tất cả người chơi đang Hoành Trí khác"
            >
              <svg
                viewBox="0 0 180 220"
                preserveAspectRatio="none"
                className="h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
              >
                <defs>
                  <linearGradient id="tqsIronChain" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="45%" stopColor="#e2e8f0" />
                    <stop offset="70%" stopColor="#64748b" />
                    <stop offset="100%" stopColor="#cbd5e1" />
                  </linearGradient>
                </defs>
                {/* Crossed heavy iron chain links across the portrait */}
                <g transform="translate(90 105) rotate(-32)">
                  {[-96, -72, -48, -24, 0, 24, 48, 72, 96].map((x, idx) => (
                    <g key={`c1_${idx}`}>
                      <rect
                        x={x - 13}
                        y={idx % 2 === 0 ? -7 : -5.5}
                        width={26}
                        height={idx % 2 === 0 ? 14 : 11}
                        rx={idx % 2 === 0 ? 7 : 5.5}
                        fill="none"
                        stroke="#0f172a"
                        strokeWidth={idx % 2 === 0 ? 6.5 : 5.5}
                      />
                      <rect
                        x={x - 13}
                        y={idx % 2 === 0 ? -7 : -5.5}
                        width={26}
                        height={idx % 2 === 0 ? 14 : 11}
                        rx={idx % 2 === 0 ? 7 : 5.5}
                        fill="none"
                        stroke="url(#tqsIronChain)"
                        strokeWidth={idx % 2 === 0 ? 3.5 : 2.6}
                      />
                    </g>
                  ))}
                </g>
                <g transform="translate(90 112) rotate(24)" opacity="0.88">
                  {[-96, -72, -48, -24, 0, 24, 48, 72, 96].map((x, idx) => (
                    <g key={`c2_${idx}`}>
                      <rect
                        x={x - 12}
                        y={idx % 2 === 0 ? -6.5 : -5}
                        width={24}
                        height={idx % 2 === 0 ? 13 : 10}
                        rx={idx % 2 === 0 ? 6.5 : 5}
                        fill="none"
                        stroke="#0f172a"
                        strokeWidth={5.5}
                      />
                      <rect
                        x={x - 12}
                        y={idx % 2 === 0 ? -6.5 : -5}
                        width={24}
                        height={idx % 2 === 0 ? 13 : 10}
                        rx={idx % 2 === 0 ? 6.5 : 5}
                        fill="none"
                        stroke="url(#tqsIronChain)"
                        strokeWidth={2.8}
                      />
                    </g>
                  ))}
                </g>
              </svg>
              <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 flex justify-center">
                <span className="rounded border border-amber-300/80 bg-slate-950/90 px-2 py-0.5 text-[10px] font-black tracking-wider text-amber-200 shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                  ⛓ HOÀNH TRÍ
                </span>
              </div>
            </div>
          )}

          {/* Stacked Marker Pills + General Piles + Chained/Flipped/Locked Badges (top-left inside portrait pane) */}
          {(markEntries.length > 0 ||
            player.chained ||
            player.flippedOver ||
            skillsDisabled ||
            Object.entries(player.specialPiles ?? {}).some(
              ([k, arr]) => k !== "wooden_ox" && arr.length > 0
            )) && (
            <div className="pointer-events-none absolute left-1 top-1 z-10 flex flex-col gap-0.5 max-w-[78%]">
              {skillsDisabled && (
                <span
                  className="truncate rounded border border-rose-400/75 bg-rose-950/95 px-1.5 py-[1px] text-[9.5px] font-black text-rose-100 shadow"
                  title="Kỹ năng phi Tỏa Định Kỹ đang bị vô hiệu hóa đến hết lượt (Thiết Kỵ)"
                >
                  🔒 Khóa KN
                </span>
              )}
              {player.flippedOver && (
                <span className="truncate rounded border border-purple-400/60 bg-purple-950/90 px-1.5 py-[1px] text-[9.5px] font-black text-purple-100">
                  ↻ Chồng tướng
                </span>
              )}
              {player.chained && (
                <span className="truncate rounded border border-sky-400/60 bg-sky-950/90 px-1.5 py-[1px] text-[9.5px] font-black text-sky-100">
                  ⛓ Hoành Trí
                </span>
              )}
              {Object.entries(player.specialPiles ?? {})
                .filter(([k, arr]) => k !== "wooden_ox" && arr.length > 0)
                .map(([k, arr]) => (
                  <span
                    key={`pile_${k}`}
                    className="truncate rounded border border-emerald-400/50 bg-emerald-950/85 px-1.5 py-[1px] text-[9.5px] font-bold text-emerald-100"
                  >
                    📦 {player.generalPileMeta?.[k]?.label ?? k} ({arr.length})
                  </span>
                ))}
              {markEntries.map(([key, count]) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1 truncate rounded bg-black/78 px-1.5 py-[1px] text-[9.5px] font-semibold text-amber-100 border border-amber-400/35"
                >
                  {key === "am_duong_ngu" && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={gameAssetUrl("hp-half.webp")}
                      alt="Âm Dương Ngư"
                      className="h-3 w-3 shrink-0 object-contain"
                    />
                  )}
                  <span className="truncate">
                    {MARK_LABELS[key] ?? key}
                    {count > 1 ? ` ×${count}` : ""}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Info (i) Button — Hover shows instant skills pop-up, Click opens full inspect modal */}
          {onInspect && (
            <button
              type="button"
              onMouseEnter={() => setHoverInfo(true)}
              onMouseLeave={() => setHoverInfo(false)}
              onClick={(e) => {
                e.stopPropagation();
                onInspect();
              }}
              className="absolute right-1 top-1 z-20 flex h-5.5 w-5.5 items-center justify-center rounded border border-amber-300/60 bg-black/75 text-amber-200 hover:bg-amber-400 hover:text-black transition-colors"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Alcohol Buff Banner */}
          {player.alcoholBuffActive && (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 bg-red-900/85 py-0.5 text-center text-[10.5px] font-black tracking-wide text-amber-200">
              TỬU (+1 SÁT)
            </div>
          )}

          {/* Compact Equipment Overlay Strips (MAX 4 rows: Weapon, Armor, Horse -1/+1 split 2 cols, Treasure) + Hover Info */}
          {equipRowCount > 0 && (
            <div className="absolute inset-x-0 bottom-0 z-15 flex flex-col gap-[2px] bg-gradient-to-t from-black/92 via-black/78 to-transparent px-1 pb-1 pt-2">
              {player.equip.weapon && (() => {
                const eq = player.equip.weapon!;
                const isRed = getCardColor(eq.suit) === "red";
                return (
                  <div
                    onMouseEnter={() => setHoveredEquip(eq)}
                    onMouseLeave={() => setHoveredEquip(null)}
                    className="flex items-center justify-between rounded border border-amber-300/25 bg-black/82 px-1.5 py-[1.5px] text-[10px] font-semibold text-amber-100 hover:border-amber-300/80 hover:bg-stone-900/95 transition-colors cursor-help"
                  >
                    <span className="truncate">
                      <span className="mr-1 opacity-80">⚔</span>
                      {CARD_DEFINITIONS[eq.kind].name}
                    </span>
                    <span className={`ml-1 shrink-0 font-bold ${isRed ? "text-red-400" : "text-stone-300"}`}>
                      {formatSuitSymbol(eq.suit)}
                      {formatRank(eq.rank)}
                    </span>
                  </div>
                );
              })()}

              {player.equip.armor && (() => {
                const eq = player.equip.armor!;
                const isRed = getCardColor(eq.suit) === "red";
                return (
                  <div
                    onMouseEnter={() => setHoveredEquip(eq)}
                    onMouseLeave={() => setHoveredEquip(null)}
                    className="flex items-center justify-between rounded border border-sky-300/25 bg-black/82 px-1.5 py-[1.5px] text-[10px] font-semibold text-amber-100 hover:border-sky-300/80 hover:bg-stone-900/95 transition-colors cursor-help"
                  >
                    <span className="truncate">
                      <span className="mr-1 opacity-80">🛡</span>
                      {CARD_DEFINITIONS[eq.kind].name}
                    </span>
                    <span className={`ml-1 shrink-0 font-bold ${isRed ? "text-red-400" : "text-stone-300"}`}>
                      {formatSuitSymbol(eq.suit)}
                      {formatRank(eq.rank)}
                    </span>
                  </div>
                );
              })()}

              {hasAnyHorse && (
                <div className={hasHorseMinus && hasHorsePlus ? "grid grid-cols-2 gap-[2px]" : "flex flex-col"}>
                  {player.equip.horse_minus && (() => {
                    const eq = player.equip.horse_minus!;
                    const isRed = getCardColor(eq.suit) === "red";
                    return (
                      <div
                        onMouseEnter={() => setHoveredEquip(eq)}
                        onMouseLeave={() => setHoveredEquip(null)}
                        className="flex items-center justify-between rounded border border-rose-300/25 bg-black/82 px-1 py-[1.5px] text-[9.5px] font-semibold text-amber-100 hover:border-rose-300/80 hover:bg-stone-900/95 transition-colors cursor-help"
                      >
                        <span className="truncate">
                          <span className="mr-0.5 text-rose-300">-1</span>
                          {CARD_DEFINITIONS[eq.kind].name}
                        </span>
                        <span className={`ml-0.5 shrink-0 font-bold ${isRed ? "text-red-400" : "text-stone-300"}`}>
                          {formatSuitSymbol(eq.suit)}
                          {formatRank(eq.rank)}
                        </span>
                      </div>
                    );
                  })()}
                  {player.equip.horse_plus && (() => {
                    const eq = player.equip.horse_plus!;
                    const isRed = getCardColor(eq.suit) === "red";
                    return (
                      <div
                        onMouseEnter={() => setHoveredEquip(eq)}
                        onMouseLeave={() => setHoveredEquip(null)}
                        className="flex items-center justify-between rounded border border-emerald-300/25 bg-black/82 px-1 py-[1.5px] text-[9.5px] font-semibold text-amber-100 hover:border-emerald-300/80 hover:bg-stone-900/95 transition-colors cursor-help"
                      >
                        <span className="truncate">
                          <span className="mr-0.5 text-emerald-300">+1</span>
                          {CARD_DEFINITIONS[eq.kind].name}
                        </span>
                        <span className={`ml-0.5 shrink-0 font-bold ${isRed ? "text-red-400" : "text-stone-300"}`}>
                          {formatSuitSymbol(eq.suit)}
                          {formatRank(eq.rank)}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              )}

              {player.equip.treasure && (() => {
                const eq = player.equip.treasure!;
                const isRed = getCardColor(eq.suit) === "red";
                return (
                  <div
                    onMouseEnter={() => setHoveredEquip(eq)}
                    onMouseLeave={() => setHoveredEquip(null)}
                    className="flex items-center justify-between rounded border border-amber-400/30 bg-black/82 px-1.5 py-[1.5px] text-[10px] font-semibold text-amber-100 hover:border-amber-300/85 hover:bg-stone-900/95 transition-colors cursor-help"
                  >
                    <span className="truncate">
                      <span className="mr-1 opacity-80">📦</span>
                      {CARD_DEFINITIONS[eq.kind].name}
                      {player.woodenOxCount > 0 ? ` (${player.woodenOxCount})` : ""}
                    </span>
                    <span className={`ml-1 shrink-0 font-bold ${isRed ? "text-red-400" : "text-stone-300"}`}>
                      {formatSuitSymbol(eq.suit)}
                      {formatRank(eq.rank)}
                    </span>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Target Reticle Crosshair */}
          {(isTargetable || isSelectedTarget) && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/25">
              <svg
                viewBox="0 0 64 64"
                className={`h-12 w-12 drop-shadow-[0_0_10px_rgba(0,0,0,0.95)] ${
                  isSelectedTarget ? "scale-110 animate-pulse" : "opacity-95"
                }`}
              >
                <circle
                  cx="32"
                  cy="32"
                  r="19"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="6.5"
                  opacity="0.9"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="19"
                  fill="none"
                  stroke={isSelectedTarget ? "#fbbf24" : "#ef4444"}
                  strokeWidth="3.8"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="6"
                  fill={isSelectedTarget ? "#fbbf24" : "#ef4444"}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <line x1="32" y1="5" x2="32" y2="17" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" />
                <line x1="32" y1="5" x2="32" y2="17" stroke={isSelectedTarget ? "#fbbf24" : "#ef4444"} strokeWidth="3.2" strokeLinecap="round" />
                <line x1="32" y1="47" x2="32" y2="59" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" />
                <line x1="32" y1="47" x2="32" y2="59" stroke={isSelectedTarget ? "#fbbf24" : "#ef4444"} strokeWidth="3.2" strokeLinecap="round" />
                <line x1="5" y1="32" x2="17" y2="32" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" />
                <line x1="5" y1="32" x2="17" y2="32" stroke={isSelectedTarget ? "#fbbf24" : "#ef4444"} strokeWidth="3.2" strokeLinecap="round" />
                <line x1="47" y1="32" x2="59" y2="32" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" />
                <line x1="47" y1="32" x2="59" y2="32" stroke={isSelectedTarget ? "#fbbf24" : "#ef4444"} strokeWidth="3.2" strokeLinecap="round" />
              </svg>
              <span
                className={`mt-1 rounded px-1.5 py-0.5 text-[9.5px] font-black tracking-wide shadow ${
                  isSelectedTarget
                    ? "bg-amber-400 text-black"
                    : "bg-red-600/95 text-white"
                }`}
              >
                {isSelectedTarget ? "ĐÃ NHẮM" : "CHỌN MỤC TIÊU"}
              </span>
            </div>
          )}

          {/* Damage / Recover subtle tint feedback */}
          {hitEffect === "damage" && (
            <div className="pointer-events-none absolute inset-0 z-20 bg-red-600/35 transition-opacity" />
          )}
          {hitEffect === "recover" && (
            <div className="pointer-events-none absolute inset-0 z-20 bg-emerald-400/25 transition-opacity" />
          )}

          {/* Eliminated Stamp */}
          {!player.alive && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/65">
              <span className="-rotate-12 rounded border-2 border-red-500 px-2.5 py-0.5 text-xs font-black tracking-widest text-red-400">
                TỬ TRẬN
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Left Hand Count Badge */}
      <div className="absolute -bottom-1 -left-1 z-30 flex flex-col items-center justify-center rounded border border-amber-400/70 bg-stone-950/95 px-2 py-0.5 shadow-lg">
        <span className="text-[12px] font-black leading-none text-amber-100">
          {isSelf && handLimit !== undefined
            ? `${player.handCount}/${handLimit}`
            : player.handCount}
        </span>
      </div>

      {/* Delayed Time Scroll (Cẩm Nang Thời Gian) Judge Badges: ABOVE self frame, BELOW opponent frames */}
      {player.judge.length > 0 && (
        <div
          className={`absolute inset-x-0 z-35 flex flex-wrap justify-center gap-1 ${
            isSelf ? "bottom-full mb-1.5" : "top-full mt-1"
          }`}
        >
          {player.judge.map((jc) => {
            const def = CARD_DEFINITIONS[jc.kind];
            const isLightning = jc.kind === "scroll_lightning";
            const isRed = getCardColor(jc.suit) === "red";
            return (
              <div
                key={jc.instanceId}
                onMouseEnter={() => setHoveredJudge(jc)}
                onMouseLeave={() => setHoveredJudge(null)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-black shadow-lg cursor-help ${
                  isLightning
                    ? "border-cyan-300/80 bg-cyan-950/95 text-cyan-100 shadow-cyan-500/25"
                    : "border-purple-300/75 bg-purple-950/95 text-purple-100 shadow-purple-500/25"
                }`}
              >
                <span>{isLightning ? "⚡" : "⏳"}</span>
                <span className="max-w-[115px] truncate">{def.name}</span>
                <span className={`text-[10px] ${isRed ? "text-red-300" : "text-stone-200"}`}>
                  {formatSuitSymbol(jc.suit)}
                  {formatRank(jc.rank)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Hover Tooltip: Equipment or Judge Card Details (portaled to body so it floats above ALL frames!) */}
      {typeof document !== "undefined" &&
        (hoveredEquip || hoveredJudge) &&
        (() => {
          const card = (hoveredEquip ?? hoveredJudge)!;
          const def = CARD_DEFINITIONS[card.kind];
          const isRed = getCardColor(card.suit) === "red";
          return createPortal(
            <div
              style={getPortalPos(240, Boolean(isSelf))}
              className="pointer-events-none fixed z-[9999] w-[240px] rounded-xl border border-amber-400/70 bg-[#14100d]/98 p-2.5 text-left text-xs text-stone-100 shadow-[0_14px_38px_rgba(0,0,0,0.94)] backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2 border-b border-amber-500/25 pb-1">
                <span className="font-black text-amber-200">{def.name}</span>
                <span className={`font-black ${isRed ? "text-red-400" : "text-stone-200"}`}>
                  {formatSuitSymbol(card.suit)}
                  {formatRank(card.rank)}
                </span>
              </div>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-amber-300/80">
                {def.shortSubTitle}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-stone-200">
                {def.effectLabel || def.description}
              </p>
            </div>,
            document.body
          );
        })()}

      {/* Hover Tooltip on (i) Button: Portaled to document.body at z-[9999] so it NEVER sinks behind neighbor frames! */}
      {typeof document !== "undefined" &&
        hoverInfo &&
        createPortal(
          <div
            style={getPortalPos(290, Boolean(isSelf))}
            className="pointer-events-none fixed z-[9999] w-[290px] rounded-xl border border-amber-400/75 bg-[#14100d]/98 p-3 text-left text-xs text-stone-100 shadow-[0_18px_48px_rgba(0,0,0,0.96)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-amber-500/30 pb-1.5">
              <span className="font-black text-amber-200">
                {player.displayName} · {FACTION_LABELS[player.faction]}
              </span>
              <span className="text-[10px] font-bold text-stone-400">
                ♥ {player.hp}/{player.hpMax}
              </span>
            </div>
            {visibleGenerals.length === 0 ? (
              <p className="mt-2 text-[11px] italic text-stone-400">
                Cả hai lá võ tướng đều đang úp.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {visibleGenerals.map(({ label, slot }) => (
                  <div key={slot.generalId + label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-amber-300">
                        {slot.name}
                      </span>
                      <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[9.5px] font-bold text-stone-300">
                        {label}
                      </span>
                    </div>
                    {slot.skillsMeta.map((sk) => (
                      <div
                        key={sk.id}
                        className="rounded border border-stone-800 bg-black/50 p-1.5"
                      >
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-bold text-amber-100">[{sk.name}]</span>
                          {(sk.tags ?? []).map((t) => (
                            <span
                              key={t}
                              className="rounded bg-amber-500/15 px-1 text-[9px] font-bold text-amber-300"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-stone-300">
                          {sk.description}
                        </p>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
});
