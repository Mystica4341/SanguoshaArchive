"use client";

import { useMemo, useState } from "react";
import { Loader2, Plus, Save, X } from "lucide-react";
import type { Suit } from "@/game-engine/core/types";
import type {
  StudioCardRecord,
  StudioDeckCopySpec,
} from "@/lib/game-studio/types";

interface DeckTabProps {
  cards: StudioCardRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const SUIT_META: Record<Suit, { symbol: string; color: string }> = {
  spade: { symbol: "♠", color: "text-stone-100" },
  club: { symbol: "♣", color: "text-stone-100" },
  heart: { symbol: "♥", color: "text-red-400" },
  diamond: { symbol: "♦", color: "text-red-400" },
};

function formatRank(r: number): string {
  if (r === 1) return "A";
  if (r === 11) return "J";
  if (r === 12) return "Q";
  if (r === 13) return "K";
  return String(r);
}

export function DeckTab({ cards, onRefresh, onToast }: DeckTabProps) {
  const [localCopies, setLocalCopies] = useState<
    Record<string, StudioDeckCopySpec[]>
  >(() => {
    const map: Record<string, StudioDeckCopySpec[]> = {};
    for (const c of cards) {
      map[c.kind] = [...(c.deckCopies ?? [])];
    }
    return map;
  });

  const [addSuit, setAddSuit] = useState<Record<string, Suit>>({});
  const [addRank, setAddRank] = useState<Record<string, number>>({});
  const [savingKind, setSavingKind] = useState<string | null>(null);

  const stats = useMemo(() => {
    let total = 0;
    let basic = 0;
    let scroll = 0;
    let equipment = 0;
    for (const c of cards) {
      if (!c.enabled) continue;
      const count = (localCopies[c.kind] ?? c.deckCopies ?? []).length;
      total += count;
      if (c.category === "basic") basic += count;
      else if (c.category === "scroll") scroll += count;
      else equipment += count;
    }
    return { total, basic, scroll, equipment };
  }, [cards, localCopies]);

  const handleAddCopy = (kind: string) => {
    const suit = addSuit[kind] ?? "spade";
    const rank = addRank[kind] ?? 7;
    setLocalCopies((prev) => ({
      ...prev,
      [kind]: [...(prev[kind] ?? []), { suit, rank }],
    }));
  };

  const handleRemoveCopy = (kind: string, idx: number) => {
    setLocalCopies((prev) => ({
      ...prev,
      [kind]: (prev[kind] ?? []).filter((_, i) => i !== idx),
    }));
  };

  const handleSaveCardDeck = async (card: StudioCardRecord) => {
    setSavingKind(card.kind);
    try {
      const copies = localCopies[card.kind] ?? [];
      const res = await fetch("/api/game/studio/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...card,
          deckCopies: copies,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        hotReloaded?: boolean;
      };
      if (!res.ok || !data.ok) {
        onToast(`Lỗi lưu bộ bài: ${data.error ?? "Thất bại"}`);
        return;
      }
      await onRefresh();
      onToast(
        `Đã lưu ${copies.length} lá [${card.name}] vào bộ bài (${data.hotReloaded ? "Hot-reload OK" : "Đã lưu"})!`
      );
    } finally {
      setSavingKind(null);
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#0e0b09] p-5">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-[#15110d] p-4">
          <div>
            <h2 className="font-serif-title text-base font-black text-amber-200">
              CẤU HÌNH BỘ BÀI VÁN ĐẤU (DECK SETUP)
            </h2>
            <p className="text-xs text-stone-400">
              Thêm / bớt từng bản sao (Chất &amp; Điểm) cho mọi lá bài — lưu xong sẽ áp dụng ngay cho các ván đấu mới.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1 text-amber-200">
              Tổng: {stats.total} lá
            </span>
            <span className="rounded-lg bg-stone-900 px-2.5 py-1 text-stone-300">
              Cơ bản: {stats.basic}
            </span>
            <span className="rounded-lg bg-stone-900 px-2.5 py-1 text-stone-300">
              Cẩm nang: {stats.scroll}
            </span>
            <span className="rounded-lg bg-stone-900 px-2.5 py-1 text-stone-300">
              Trang bị: {stats.equipment}
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          {cards.map((card) => {
            const copies = localCopies[card.kind] ?? card.deckCopies ?? [];
            const isSaving = savingKind === card.kind;
            return (
              <div
                key={card.kind}
                className="rounded-xl border border-stone-800 bg-[#15110d] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-amber-100">
                      {card.name}
                    </span>
                    <span className="font-mono text-[10.5px] text-stone-400">
                      {card.kind}
                    </span>
                    <span className="rounded bg-stone-900 px-2 py-0.5 text-[10.5px] font-bold text-amber-300">
                      {copies.length} lá
                    </span>
                    {!card.enabled && (
                      <span className="rounded bg-red-950/70 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                        Đang tắt
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <select
                      value={addSuit[card.kind] ?? "spade"}
                      onChange={(e) =>
                        setAddSuit((prev) => ({
                          ...prev,
                          [card.kind]: e.target.value as Suit,
                        }))
                      }
                      className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                    >
                      <option value="spade">♠ Bích</option>
                      <option value="heart">♥ Cơ</option>
                      <option value="club">♣ Tép</option>
                      <option value="diamond">♦ Rô</option>
                    </select>
                    <select
                      value={addRank[card.kind] ?? 7}
                      onChange={(e) =>
                        setAddRank((prev) => ({
                          ...prev,
                          [card.kind]: Number(e.target.value),
                        }))
                      }
                      className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((r) => (
                        <option key={r} value={r}>
                          {formatRank(r)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleAddCopy(card.kind)}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <Plus className="h-3 w-3" />
                      Thêm
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveCardDeck(card)}
                      className="inline-flex items-center gap-1 rounded bg-amber-500 px-3 py-1 text-[11px] font-black text-black hover:bg-amber-400 disabled:opacity-40"
                    >
                      {isSaving ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      Lưu
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {copies.length === 0 ? (
                    <span className="text-[11px] italic text-stone-500">
                      Chưa có bản sao nào trong bộ bài.
                    </span>
                  ) : (
                    copies.map((cp, idx) => {
                      const sm = SUIT_META[cp.suit];
                      return (
                        <span
                          key={`${cp.suit}_${cp.rank}_${idx}`}
                          className="inline-flex items-center gap-1 rounded border border-stone-700 bg-black/55 px-2 py-0.5 font-mono text-xs font-bold"
                        >
                          <span className={sm.color}>
                            {sm.symbol}
                            {formatRank(cp.rank)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCopy(card.kind, idx)}
                            className="text-stone-500 hover:text-red-400"
                            title="Xóa lá này"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
