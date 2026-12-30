"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Eye, GripVertical } from "lucide-react";
import type { CardInstance } from "@/game-engine";
import { PlayingCard } from "./PlayingCard";

interface ScryModalProps {
  message: string;
  cards: CardInstance[];
  onSubmit: (topCardIds: string[], bottomCardIds: string[]) => void;
}

type ZoneKey = "top" | "bottom";

export function ScryModal({ message, cards, onSubmit }: ScryModalProps) {
  const [topIds, setTopIds] = useState<string[]>(() =>
    cards.map((c) => c.instanceId)
  );
  const [bottomIds, setBottomIds] = useState<string[]>([]);
  const [dragging, setDragging] = useState<{
    id: string;
    from: ZoneKey;
  } | null>(null);
  const [dragOverZone, setDragOverZone] = useState<ZoneKey | null>(null);

  const byId = new Map(cards.map((c) => [c.instanceId, c]));

  const placeCard = (
    cardId: string,
    targetZone: ZoneKey,
    targetIndex?: number
  ) => {
    const cleanTop = topIds.filter((x) => x !== cardId);
    const cleanBottom = bottomIds.filter((x) => x !== cardId);

    if (targetZone === "top") {
      const idx =
        targetIndex !== undefined
          ? Math.max(0, Math.min(cleanTop.length, targetIndex))
          : cleanTop.length;
      cleanTop.splice(idx, 0, cardId);
      setTopIds(cleanTop);
      setBottomIds(cleanBottom);
    } else {
      const idx =
        targetIndex !== undefined
          ? Math.max(0, Math.min(cleanBottom.length, targetIndex))
          : cleanBottom.length;
      cleanBottom.splice(idx, 0, cardId);
      setTopIds(cleanTop);
      setBottomIds(cleanBottom);
    }
  };

  const shiftInZone = (zone: ZoneKey, idx: number, delta: number) => {
    const list = zone === "top" ? [...topIds] : [...bottomIds];
    const target = idx + delta;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(idx, 1);
    list.splice(target, 0, item);
    if (zone === "top") setTopIds(list);
    else setBottomIds(list);
  };

  const renderRow = (
    zone: ZoneKey,
    ids: string[],
    title: string,
    subtitle: string,
    emptyText: string,
    accentClass: string
  ) => (
    <div className="mt-4">
      <div className="mb-1.5 flex items-center justify-between">
        <p className={`text-xs font-black ${accentClass}`}>{title}</p>
        <span className="text-[11px] text-stone-400">{subtitle}</span>
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverZone(zone);
        }}
        onDragLeave={() => {
          if (dragOverZone === zone) setDragOverZone(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const cardId = e.dataTransfer.getData("text/plain") || dragging?.id;
          if (cardId) placeCard(cardId, zone);
          setDragging(null);
          setDragOverZone(null);
        }}
        className={`flex min-h-[164px] flex-wrap items-center gap-3 rounded-xl border-2 border-dashed p-3.5 transition-colors ${
          dragOverZone === zone
            ? "border-amber-400 bg-amber-500/15"
            : "border-amber-500/25 bg-black/45"
        }`}
      >
        {ids.length === 0 ? (
          <span className="mx-auto text-xs italic text-stone-500">
            {emptyText}
          </span>
        ) : (
          ids.map((id, idx) => {
            const c = byId.get(id);
            if (!c) return null;
            const isBeingDragged = dragging?.id === id;
            return (
              <div
                key={id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", id);
                  e.dataTransfer.effectAllowed = "move";
                  setDragging({ id, from: zone });
                }}
                onDragEnd={() => {
                  setDragging(null);
                  setDragOverZone(null);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverZone(zone);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const cardId =
                    e.dataTransfer.getData("text/plain") || dragging?.id;
                  if (cardId && cardId !== id) {
                    placeCard(cardId, zone, idx);
                  }
                  setDragging(null);
                  setDragOverZone(null);
                }}
                className={`group flex flex-col items-center gap-1.5 rounded-lg p-1 transition-all cursor-grab active:cursor-grabbing ${
                  isBeingDragged
                    ? "opacity-40 scale-95"
                    : "hover:bg-amber-400/10"
                }`}
              >
                <div className="flex items-center gap-1 text-[10px] font-bold text-stone-400">
                  <GripVertical className="h-3 w-3 text-amber-400/70" />
                  <span>#{idx + 1}</span>
                </div>
                <PlayingCard card={c} size="md" playable={false} />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftInZone(zone, idx, -1)}
                    disabled={idx === 0}
                    className="rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 text-[10px] font-bold text-stone-200 hover:border-amber-400 disabled:opacity-30"
                    title="Đẩy sang trái"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      placeCard(id, zone === "top" ? "bottom" : "top")
                    }
                    className="inline-flex items-center gap-0.5 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30"
                    title={zone === "top" ? "Chuyển xuống đáy" : "Đưa lên đầu"}
                  >
                    {zone === "top" ? (
                      <>
                        <ArrowDown className="h-3 w-3" /> Đáy
                      </>
                    ) : (
                      <>
                        <ArrowUp className="h-3 w-3" /> Đầu
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftInZone(zone, idx, 1)}
                    disabled={idx === ids.length - 1}
                    className="rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 text-[10px] font-bold text-stone-200 hover:border-amber-400 disabled:opacity-30"
                    title="Đẩy sang phải"
                  >
                    →
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-2xl border border-amber-400/60 bg-[#1a130d] p-5 text-stone-100 shadow-[0_24px_70px_rgba(0,0,0,0.9)]">
        <div className="flex items-start justify-between gap-3 border-b border-amber-500/25 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Eye className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif-title text-lg font-black text-amber-200">
                [Quan Tinh] — Xếp Chồng Bài Rút
              </h2>
              <p className="text-xs text-stone-300">{message}</p>
            </div>
          </div>
          <span className="rounded-lg border border-amber-400/30 bg-black/50 px-2.5 py-1 text-[11px] font-bold text-amber-200">
            Kéo thả trực tiếp lá bài giữa 2 hàng
          </span>
        </div>

        {renderRow(
          "top",
          topIds,
          `⬆ HÀNG 1 — ĐẦU CHỒNG BÀI RÚT (${topIds.length} lá)`,
          "Lá #1 bên trái sẽ được rút TRƯỚC",
          "Kéo lá bài lên đây để đặt lên đầu chồng bài rút",
          "text-emerald-300"
        )}

        {renderRow(
          "bottom",
          bottomIds,
          `⬇ HÀNG 2 — ĐÁY CHỒNG BÀI RÚT (${bottomIds.length} lá)`,
          "Kéo đổi thứ tự hoặc kéo ngược lên Hàng 1",
          "Kéo lá bài xuống đây để xếp xuống đáy chồng bài rút",
          "text-sky-300"
        )}

        <div className="mt-5 flex justify-end border-t border-amber-500/20 pt-3">
          <button
            type="button"
            onClick={() => onSubmit(topIds, bottomIds)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 px-6 py-2 text-xs font-black tracking-wide text-stone-950 shadow-lg hover:from-amber-300 hover:to-amber-500"
          >
            <Check className="h-4 w-4" />
            XÁC NHẬN XẾP BÀI
          </button>
        </div>
      </div>
    </div>
  );
}
