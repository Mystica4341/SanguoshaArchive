"use client";

import { useState } from "react";
import { Eye, EyeOff, ShieldAlert, Wheat } from "lucide-react";
import type {
  CardInstance,
  FactionCode,
  SanitizedPlayerView,
} from "@/game-engine";
import { FACTION_COLORS, FACTION_LABELS } from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";
import { PlayingCard } from "./PlayingCard";

export interface AmazingGraceCardEntry {
  card: CardInstance;
  takenBySeat?: number;
  takenByName?: string;
}

interface AmazingGraceModalProps {
  entries: AmazingGraceCardEntry[];
  pickerPlayer: SanitizedPlayerView | null;
  isMyPick: boolean;
  isNullifyWindow: boolean;
  isMyNullify: boolean;
  secondsLeft: number;
  onPickCard: (cardId: string) => void;
}

const FACTION_ICON_MAP: Partial<Record<FactionCode, string>> = {
  wei: gameAssetUrl("factions/wei.webp"),
  shu: gameAssetUrl("factions/shu.webp"),
  wu: gameAssetUrl("factions/wu.webp"),
  qun: gameAssetUrl("factions/qun.webp"),
  careerist: gameAssetUrl("factions/careerist.webp"),
};

export function AmazingGraceModal({
  entries,
  pickerPlayer,
  isMyPick,
  isNullifyWindow,
  isMyNullify,
  secondsLeft,
  onPickCard,
}: AmazingGraceModalProps) {
  const [collapsed, setCollapsed] = useState(false);

  const remainingCount = entries.filter((e) => e.takenBySeat === undefined).length;
  const pickerPortrait =
    pickerPlayer?.primary?.revealed && pickerPlayer.primary.imageUrl
      ? pickerPlayer.primary.imageUrl
      : pickerPlayer?.deputy?.revealed && pickerPlayer.deputy.imageUrl
        ? pickerPlayer.deputy.imageUrl
        : null;
  const pickerGeneralName =
    pickerPlayer?.primary?.revealed
      ? pickerPlayer.primary.name
      : pickerPlayer?.deputy?.revealed
        ? pickerPlayer.deputy.name
        : null;
  const pickerFaction = pickerPlayer?.faction ?? "hidden";
  const factionColor = FACTION_COLORS[pickerFaction];
  const factionIcon = FACTION_ICON_MAP[pickerFaction];

  if (collapsed) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-center">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-amber-300/80 bg-[#1a130d]/95 px-4 py-1.5 text-xs font-black text-amber-200 shadow-[0_8px_24px_rgba(0,0,0,0.8)] hover:bg-amber-500/20"
        >
          <Wheat className="h-4 w-4 text-amber-300" />
          <span>
            Ngũ Cốc Phong Đăng (còn {remainingCount} lá ·{" "}
            {pickerPlayer?.displayName ?? "Đang chọn"})
          </span>
          <Eye className="h-3.5 w-3.5 text-emerald-300" />
          <span className="text-emerald-300">Hiện bảng</span>
        </button>
      </div>
    );
  }

  return (
    /* Positioned strictly ABOVE the bottom hand dock so players can click [Vô Giải Khả Kích] freely! */
    <div className="pointer-events-none fixed inset-x-0 top-12 bottom-[198px] z-40 flex items-center justify-center px-4">
      <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-amber-400/65 bg-[#19120c]/96 p-4 text-stone-100 shadow-[0_24px_70px_rgba(0,0,0,0.88)] backdrop-blur-md">
        {/* Header + Mini Player Frame of Current Picker */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 pb-3">
          <div>
            <h2 className="font-serif-title flex items-center gap-2 text-base font-black text-amber-200">
              <Wheat className="h-4 w-4 text-amber-300" />
              [Ngũ Cốc Phong Đăng] — Chọn 1 lá bài thu lấy
            </h2>
            <p className="mt-0.5 text-[11px] text-stone-300">
              {isNullifyWindow
                ? isMyNullify
                  ? "Bạn có thể chọn [Vô Giải Khả Kích] ở tay bài phía dưới để chặn lượt lấy này!"
                  : `Đang mở cửa sổ [Vô Giải Khả Kích] trước lượt lấy của ${pickerPlayer?.displayName ?? "người chơi"}...`
                : isMyPick
                  ? "Đến lượt bạn! Bấm trực tiếp vào 1 lá bài bên dưới để thu lấy."
                  : `Đang chờ ${pickerPlayer?.displayName ?? "người chơi"} chọn lấy 1 lá...`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-amber-400/35 bg-black/50 px-2 py-1 text-[11px] font-black text-amber-300">
              ⏱ {secondsLeft}s
            </span>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Thu gọn bảng để quan sát bàn hoặc dùng Vô Giải Khả Kích"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-600 bg-stone-900/90 px-2.5 py-1 text-[11px] font-bold text-stone-200 hover:border-amber-400 hover:text-amber-200"
            >
              <EyeOff className="h-3.5 w-3.5" />
              Ẩn tạm
            </button>
          </div>
        </div>

        {/* Mini PlayerFrame Banner of Who is About to Pick */}
        {pickerPlayer && (
          <div
            className="mt-3 flex items-center justify-between gap-3 rounded-xl border px-3 py-2"
            style={{
              borderColor: `${factionColor}88`,
              background: `linear-gradient(90deg, ${factionColor}25 0%, rgba(16,12,9,0.85) 100%)`,
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {factionIcon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={factionIcon}
                  alt={FACTION_LABELS[pickerFaction]}
                  className="h-8 w-8 shrink-0 object-contain"
                />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-red-500/80 bg-black text-[10px] font-black text-white">
                  Ẩn
                </div>
              )}
              {pickerPortrait && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={pickerPortrait}
                  alt={pickerGeneralName ?? pickerPlayer.displayName}
                  className="h-10 w-10 shrink-0 rounded-lg border border-amber-300/60 object-cover object-top"
                />
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-amber-100">
                  <span className="mr-1 text-amber-300">
                    Ghế {pickerPlayer.seatIndex + 1}
                  </span>
                  {pickerPlayer.displayName}
                  {pickerGeneralName ? ` (${pickerGeneralName})` : ""}
                </p>
                <p className="text-[10.5px] text-stone-300">
                  Thế lực: <b>{FACTION_LABELS[pickerFaction]}</b> · ♥{" "}
                  {pickerPlayer.hp}/{pickerPlayer.hpMax} · 🃏{" "}
                  {pickerPlayer.handCount} lá
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-black ${
                isNullifyWindow
                  ? "bg-sky-500/25 text-sky-200 border border-sky-400/50"
                  : isMyPick
                    ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/50"
                    : "bg-amber-500/20 text-amber-200 border border-amber-400/40"
              }`}
            >
              {isNullifyWindow ? (
                <span className="inline-flex items-center gap-1">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Đang chuẩn bị lấy (Có thể Vô Giải)
                </span>
              ) : isMyPick ? (
                "★ Lượt bạn chọn"
              ) : (
                "Đang chọn bài..."
              )}
            </span>
          </div>
        )}

        {/* Cards Grid */}
        <div className="mt-3.5 rounded-xl border border-amber-500/20 bg-black/45 p-3.5">
          <div className="flex flex-wrap items-center justify-center gap-3">
            {entries.map((entry) => {
              const isTaken = entry.takenBySeat !== undefined;
              const canClick = isMyPick && !isNullifyWindow && !isTaken;
              return (
                <div
                  key={entry.card.instanceId}
                  className="relative flex flex-col items-center gap-1"
                >
                  <PlayingCard
                    card={entry.card}
                    size="md"
                    playable={canClick}
                    dimmed={isTaken}
                    onClick={
                      canClick
                        ? () => onPickCard(entry.card.instanceId)
                        : undefined
                    }
                  />
                  {isTaken && (
                    <span className="pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 rounded bg-black/88 px-1.5 py-0.5 text-center text-[10px] font-black text-emerald-300 shadow border border-emerald-400/40">
                      ✓ {entry.takenByName ?? "Đã lấy"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
