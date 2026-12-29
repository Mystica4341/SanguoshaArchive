"use client";

import { Info } from "lucide-react";
import type {
  EquipSlot,
  FactionCode,
  GameMode,
  GeneralSlotState,
  SanitizedPlayerView,
} from "@/game-engine";
import {
  CARD_DEFINITIONS,
  FACTION_COLORS,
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
  handLimit?: number;
  size?: "compact" | "normal" | "self";
  hitEffect?: "damage" | "recover" | null;
  onSelectTarget?: () => void;
  onInspect?: () => void;
}

const FACTION_VERTICAL: Record<FactionCode, string[]> = {
  wei: ["N", "G", "Ụ", "Y"],
  shu: ["T", "H", "Ụ", "C"],
  wu: ["N", "G", "Ô"],
  qun: ["Q", "U", "Ầ", "N"],
  careerist: ["D", "Ã"],
  hidden: ["?"],
};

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

      {slot.imageUrl && (
        // Server-cropped clean portrait from /api/game/portrait (no skill box, no watermark!)
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={slot.imageUrl}
          alt={slot.name}
          draggable={false}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          className={`relative h-full w-full object-cover object-[50%_20%] transition-all ${
            isFaceDownSelf || isPeekedOpponent ? "brightness-75 saturate-75" : ""
          }`}
        />
      )}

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

export function PlayerSeatFrame({
  player,
  mode,
  isSelf = false,
  isActiveTurn = false,
  isPrompted = false,
  isTargetable = false,
  isSelectedTarget = false,
  handLimit,
  size = "normal",
  hitEffect = null,
  onSelectTarget,
  onInspect,
}: PlayerSeatFrameProps) {
  const factionColor = FACTION_COLORS[player.faction];
  const fullOrbs = Math.max(0, Math.floor(player.hp));
  const totalSlots = Math.max(1, Math.floor(player.hpMax));
  const activeOrbSrc = getHpOrbSrc(player.hp, player.hpMax);

  // ~22% larger seat frames for crisp readability of portraits, names & markers
  const dims =
    size === "compact"
      ? "w-[164px] h-[216px]"
      : size === "self"
        ? "w-[196px] h-[256px]"
        : "w-[186px] h-[244px]";

  const markEntries = Object.entries(player.marks).filter(([, count]) => count > 0);
  const equippedItems = EQUIP_SLOT_ORDER.filter(
    (item) => player.equip[item.slot] !== null
  );
  // Reserve vertical space above translucent equipment overlay bars so names stay crisp
  const equipReservePx =
    equippedItems.length > 0 ? equippedItems.length * 18 + 6 : 0;

  const bothHiddenUnknown =
    mode === "guozhan" &&
    !isSelf &&
    (!player.primary || player.primary.generalId === "hidden") &&
    (!player.deputy || player.deputy.generalId === "hidden");

  return (
    <div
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

      {/* LEFT SIDEBAR (~17% width): Vertical Faction + Yin-Yang HP Orbs */}
      <div className="absolute inset-y-1.5 left-0.5 flex w-[17%] flex-col items-center justify-between py-1">
        {/* Vertical Faction Name */}
        <div
          className="flex flex-col items-center text-[11px] font-black leading-[1.08] tracking-tighter drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
          style={{ color: player.faction === "hidden" ? "#d6d3d1" : factionColor }}
        >
          {FACTION_VERTICAL[player.faction].map((ch, idx) => (
            <span key={idx}>{ch}</span>
          ))}
        </div>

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

          {/* Stacked Marker Pills (top-left inside portrait pane) */}
          {markEntries.length > 0 && (
            <div className="pointer-events-none absolute left-1 top-1 z-10 flex flex-col gap-0.5 max-w-[78%]">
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

          {/* Info (i) Button (top-right inside portrait pane) */}
          {onInspect && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspect();
              }}
              title="Xem chi tiết tướng & kỹ năng"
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

          {/* Translucent Equipment Overlay Strips (ONLY shown when equipped — Ref Cam Ninh style!) */}
          {equippedItems.length > 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-15 flex flex-col gap-[2px] bg-gradient-to-t from-black/90 via-black/75 to-transparent px-1 pb-1 pt-2">
              {equippedItems.map(({ slot, icon }) => {
                const eq = player.equip[slot]!;
                const isRed = getCardColor(eq.suit) === "red";
                return (
                  <div
                    key={slot}
                    className="flex items-center justify-between rounded bg-black/80 px-1.5 py-[1.5px] text-[10px] font-semibold text-amber-100 border border-amber-300/20 backdrop-blur-[2px]"
                  >
                    <span className="truncate">
                      <span className="mr-1 opacity-80">{icon}</span>
                      {CARD_DEFINITIONS[eq.kind].name}
                      {slot === "treasure" && player.woodenOxCount > 0
                        ? ` (${player.woodenOxCount})`
                        : ""}
                    </span>
                    <span
                      className={`ml-1 shrink-0 font-bold ${
                        isRed ? "text-red-400" : "text-stone-300"
                      }`}
                    >
                      {formatSuitSymbol(eq.suit)}
                      {formatRank(eq.rank)}
                    </span>
                  </div>
                );
              })}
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
    </div>
  );
}
