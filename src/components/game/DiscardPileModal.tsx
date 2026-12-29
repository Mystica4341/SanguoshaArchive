"use client";

import { useMemo, useState } from "react";
import { Archive, Search, X } from "lucide-react";
import type { CardCategory, CardInstance } from "@/game-engine";
import { CARD_DEFINITIONS } from "@/game-engine";
import { PlayingCard } from "./PlayingCard";

interface DiscardPileModalProps {
  open: boolean;
  onClose: () => void;
  discardPile: CardInstance[];
}

const FILTER_TABS: Array<{ id: "all" | CardCategory; label: string }> = [
  { id: "all", label: "Tất cả" },
  { id: "basic", label: "Cơ bản" },
  { id: "scroll", label: "Cẩm nang" },
  { id: "equipment", label: "Trang bị" },
];

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function DiscardPileModal({
  open,
  onClose,
  discardPile,
}: DiscardPileModalProps) {
  const [filter, setFilter] = useState<"all" | CardCategory>("all");
  const [search, setSearch] = useState("");

  // Show newest discarded cards first (top of discard pile = #1)
  const ordered = useMemo(() => {
    const q = normalizeText(search);
    return [...discardPile]
      .reverse()
      .map((card, idx) => ({ card, orderFromTop: idx + 1 }))
      .filter(({ card }) => {
        const def = CARD_DEFINITIONS[card.kind];
        if (filter !== "all" && def.category !== filter) return false;
        if (q && !normalizeText(def.name).includes(q)) return false;
        return true;
      });
  }, [discardPile, filter, search]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-[#1a140f] text-amber-50 shadow-[0_24px_80px_rgba(0,0,0,0.9)]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 bg-[#140f0b] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Archive className="h-5 w-5 text-amber-300" />
            <h2 className="font-serif-title text-lg font-black tracking-wide text-amber-200">
              CHỒNG BÀI BỎ ({discardPile.length} LÁ)
            </h2>
            <span className="text-[11px] text-stone-400">
              Xếp từ lá mới bỏ nhất xuống cũ nhất
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-600 bg-stone-800 px-3 py-1.5 text-xs font-bold text-stone-100 hover:border-amber-400"
          >
            <X className="h-3.5 w-3.5" />
            Đóng
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/15 px-5 py-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`rounded-md border px-3 py-1 text-xs font-bold transition-colors ${
                  filter === t.id
                    ? "border-amber-400 bg-amber-500/20 text-amber-200"
                    : "border-stone-700 bg-stone-900/70 text-stone-300 hover:border-amber-500/50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên lá bài bỏ..."
              className="w-full rounded-lg border border-amber-500/25 bg-[#120e0a] py-1.5 pl-8 pr-3 text-xs text-amber-50 placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Cards Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {discardPile.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-stone-700 text-xs text-stone-400">
              Chồng bài bỏ hiện đang trống.
            </div>
          ) : ordered.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-stone-700 text-xs text-stone-400">
              Không tìm thấy lá bài bỏ nào phù hợp bộ lọc.
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {ordered.map(({ card, orderFromTop }) => (
                <div key={card.instanceId} className="flex flex-col items-center">
                  <PlayingCard
                    card={card}
                    size="md"
                    playable={false}
                    badgeText={`#${orderFromTop}`}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
