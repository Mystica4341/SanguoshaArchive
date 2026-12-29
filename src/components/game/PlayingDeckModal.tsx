"use client";

import { useMemo, useState } from "react";
import { Eye, Layers, Search, X } from "lucide-react";
import type {
  CardDefinition,
  CardKind,
  ClientGameView,
  Suit,
} from "@/game-engine";
import {
  CARD_DEFINITIONS,
  DECK_BLUEPRINT,
  formatRank,
  formatSuitSymbol,
  getCardColor,
} from "@/game-engine";

interface PlayingDeckModalProps {
  open: boolean;
  onClose: () => void;
  /** Optional live match state: enables card-tracker dimming for publicly revealed cards */
  gameView?: ClientGameView | null;
}

type DeckCategoryTab =
  | "all"
  | "basic"
  | "scroll"
  | "delayed_scroll"
  | "weapon"
  | "armor"
  | "horse"
  | "treasure";

const CATEGORY_TABS: Array<{ id: DeckCategoryTab; label: string }> = [
  { id: "all", label: "Tất cả" },
  { id: "basic", label: "Cơ bản" },
  { id: "scroll", label: "Cẩm nang" },
  { id: "delayed_scroll", label: "Trì hoãn" },
  { id: "weapon", label: "Vũ khí" },
  { id: "armor", label: "Phòng cụ" },
  { id: "horse", label: "Tọa kỵ" },
  { id: "treasure", label: "Bảo vật" },
];

const SUIT_ORDER: Record<Suit, number> = {
  spade: 0,
  club: 1,
  heart: 2,
  diamond: 3,
};

function matchesTab(def: CardDefinition, tab: DeckCategoryTab): boolean {
  if (tab === "all") return true;
  if (tab === "basic") return def.category === "basic";
  if (tab === "scroll") return def.category === "scroll" && !def.isDelayedScroll;
  if (tab === "delayed_scroll")
    return def.category === "scroll" && Boolean(def.isDelayedScroll);
  if (tab === "weapon") return def.equipSlot === "weapon";
  if (tab === "armor") return def.equipSlot === "armor";
  if (tab === "horse")
    return def.equipSlot === "horse_minus" || def.equipSlot === "horse_plus";
  if (tab === "treasure") return def.equipSlot === "treasure";
  return true;
}

function getTypeDisplayLabel(def: CardDefinition): string {
  if (def.category === "basic") return "Lá cơ bản";
  if (def.category === "scroll") {
    return def.isDelayedScroll ? "Cẩm nang trì hoãn" : "Cẩm nang tức thời";
  }
  if (def.equipSlot === "weapon") {
    return `Trang bị · Vũ khí (Tầm ${def.weaponRange ?? 1})`;
  }
  if (def.equipSlot === "armor") return "Trang bị · Phòng cụ";
  if (def.equipSlot === "horse_minus") return "Trang bị · Tọa kỵ (-1)";
  if (def.equipSlot === "horse_plus") return "Trang bị · Tọa kỵ (+1)";
  if (def.equipSlot === "treasure") return "Trang bị · Bảo vật";
  return "Trang bị";
}

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function CardArtworkPreview({
  def,
  className = "",
}: {
  def: CardDefinition;
  className?: string;
}) {
  if (def.imagePath) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={def.imagePath}
        alt={def.name}
        draggable={false}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  // Vintage parchment art for Horses without custom PNG yet
  const isMinus = def.equipSlot === "horse_minus";
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-between bg-gradient-to-b from-[#efe5cd] via-[#e2d2b0] to-[#c9b288] p-2 text-center text-stone-900">
      <div className="pointer-events-none absolute inset-1 rounded border border-[#2e6b4e]/45" />
      <p className="relative z-10 mt-1 font-serif-title text-sm font-black leading-tight text-[#2b180e]">
        {def.name}
      </p>
      <div className="relative z-10 flex flex-col items-center leading-none">
        <span
          className={`font-serif-title text-3xl font-black ${
            isMinus ? "text-red-800" : "text-emerald-900"
          }`}
        >
          {isMinus ? "-1" : "+1"}
        </span>
        <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-stone-700">
          {isMinus ? "Tấn công" : "Phòng thủ"}
        </span>
      </div>
      <span className="relative z-10 w-full rounded bg-[#2d1b11]/88 px-1 py-0.5 text-[9px] font-bold text-amber-200">
        Tọa kỵ
      </span>
    </div>
  );
}

export function PlayingDeckModal({
  open,
  onClose,
  gameView = null,
}: PlayingDeckModalProps) {
  const [search, setSearch] = useState("");
  const [selectedPack, setSelectedPack] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<DeckCategoryTab>("all");
  const [selectedKind, setSelectedKind] = useState<CardKind>("slash_normal");

  // Group all cards from DECK_BLUEPRINT by CardKind
  const groupedDeck = useMemo(() => {
    const byKind = new Map<
      CardKind,
      Array<{ instanceId: string; suit: Suit; rank: number }>
    >();

    DECK_BLUEPRINT.forEach((spec, idx) => {
      const id = `c_${String(idx + 1).padStart(3, "0")}`;
      const list = byKind.get(spec.kind) ?? [];
      list.push({ instanceId: id, suit: spec.suit, rank: spec.rank });
      byKind.set(spec.kind, list);
    });

    const orderedKinds = Object.keys(CARD_DEFINITIONS) as CardKind[];
    return orderedKinds
      .filter((k) => byKind.has(k))
      .map((kind) => {
        const copies = [...(byKind.get(kind) ?? [])].sort((a, b) => {
          const sDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
          return sDiff !== 0 ? sDiff : a.rank - b.rank;
        });
        return {
          kind,
          def: CARD_DEFINITIONS[kind],
          copies,
        };
      });
  }, []);

  // Build set of publicly known card instanceIds when opened inside a live match
  const revealedCardIds = useMemo(() => {
    const set = new Set<string>();
    if (!gameView) return set;

    for (const c of gameView.discardPile) set.add(c.instanceId);
    for (const e of gameView.limbo) set.add(e.card.instanceId);
    for (const p of gameView.players) {
      if (p.equip.weapon) set.add(p.equip.weapon.instanceId);
      if (p.equip.armor) set.add(p.equip.armor.instanceId);
      if (p.equip.horse_plus) set.add(p.equip.horse_plus.instanceId);
      if (p.equip.horse_minus) set.add(p.equip.horse_minus.instanceId);
      if (p.equip.treasure) set.add(p.equip.treasure.instanceId);
      for (const j of p.judge) set.add(j.instanceId);
      // Include own visible hand & Wooden Ox cards (or bot hands if debug showBotHands is on)
      for (const h of p.hand) set.add(h.instanceId);
      for (const ox of p.specialPiles.wooden_ox ?? []) set.add(ox.instanceId);
    }
    return set;
  }, [gameView]);

  const packOptions = useMemo(() => {
    const set = new Set<string>();
    for (const g of groupedDeck) set.add(g.def.packLabel);
    return Array.from(set);
  }, [groupedDeck]);

  const filteredCards = useMemo(() => {
    const q = normalizeText(search);
    return groupedDeck.filter(({ def }) => {
      if (!matchesTab(def, activeTab)) return false;
      if (selectedPack !== "all" && def.packLabel !== selectedPack) return false;
      if (q) {
        const hay = normalizeText(
          `${def.name} ${def.description} ${def.packLabel}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [groupedDeck, activeTab, selectedPack, search]);

  const activeEntry =
    groupedDeck.find((g) => g.kind === selectedKind) ??
    filteredCards[0] ??
    groupedDeck[0];

  if (!open) return null;

  const totalDeckCount = DECK_BLUEPRINT.length;
  const activeSeenCount = activeEntry
    ? activeEntry.copies.filter((c) => revealedCardIds.has(c.instanceId)).length
    : 0;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88vh] w-full max-w-[1260px] flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-[#1a140f] text-amber-50 shadow-[0_28px_90px_rgba(0,0,0,0.92)]"
      >
        {/* Top Header Bar (Ref: KHO BÀI ĐÁNH + Bài N badge + Đóng) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 bg-[#140f0b] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-serif-title text-lg sm:text-xl font-black tracking-wider text-amber-300">
              KHO BÀI ĐÁNH
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/60 bg-gradient-to-b from-[#6e562f] to-[#46361b] px-3 py-1 text-xs font-black text-amber-100 shadow">
              <Layers className="h-3.5 w-3.5 text-amber-300" />
              Bài {totalDeckCount} ({groupedDeck.length} loại)
            </span>
            {gameView && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-950/60 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                <Eye className="h-3.5 w-3.5" />
                Đếm bài live: đã lộ {revealedCardIds.size}/{totalDeckCount} lá
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-500/70 bg-stone-800/90 px-4 py-1.5 text-xs font-bold text-stone-100 hover:border-amber-400 hover:bg-stone-700 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            Đóng
          </button>
        </div>

        {/* Main 2-Column Content */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_370px]">
          {/* LEFT: Filters + Card Grid */}
          <div className="flex min-h-0 flex-col border-b border-amber-500/20 lg:border-b-0 lg:border-r">
            {/* Search & Pack Dropdown */}
            <div className="grid grid-cols-1 gap-2.5 px-5 pt-4 sm:grid-cols-[1fr_240px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tên lá bài..."
                  className="w-full rounded-lg border border-amber-500/30 bg-[#120e0a] py-2 pl-9 pr-3 text-xs font-medium text-amber-50 placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <select
                value={selectedPack}
                onChange={(e) => setSelectedPack(e.target.value)}
                className="rounded-lg border border-amber-500/30 bg-[#120e0a] px-3 py-2 text-xs font-semibold text-amber-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="all">Tất cả gói</option>
                {packOptions.map((pack) => (
                  <option key={pack} value={pack}>
                    {pack}
                  </option>
                ))}
              </select>
            </div>

            {/* 8 Category Tabs */}
            <div className="flex flex-wrap gap-1.5 px-5 py-3">
              {CATEGORY_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md border px-3 py-1 text-xs font-bold transition-all ${
                      isActive
                        ? "border-amber-400 bg-amber-500/20 text-amber-200 shadow-sm"
                        : "border-stone-700/80 bg-[#14100c] text-stone-300 hover:border-amber-500/50 hover:text-amber-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Card Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
              {filteredCards.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-stone-700 text-xs text-stone-400">
                  Không có lá bài nào trong nhóm lọc này.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6">
                  {filteredCards.map(({ kind, def, copies }) => {
                    const isSelected = activeEntry?.kind === kind;
                    const seenCount = gameView
                      ? copies.filter((c) => revealedCardIds.has(c.instanceId))
                          .length
                      : 0;
                    const remaining = copies.length - seenCount;

                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setSelectedKind(kind)}
                        className="group flex flex-col items-center text-center focus:outline-none"
                      >
                        <div
                          className={`relative aspect-[2/2.8] w-full overflow-hidden rounded-lg border-2 transition-all ${
                            isSelected
                              ? "border-amber-300 ring-2 ring-amber-400/75 shadow-[0_0_18px_rgba(251,191,36,0.4)] -translate-y-0.5"
                              : "border-amber-200/25 group-hover:border-amber-300/80 group-hover:-translate-y-0.5"
                          }`}
                        >
                          <CardArtworkPreview def={def} />
                          {gameView && remaining === 0 && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                              <span className="rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-black text-stone-300">
                                Đã lộ hết
                              </span>
                            </div>
                          )}
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] font-bold ${
                            isSelected ? "text-amber-300" : "text-stone-300"
                          }`}
                        >
                          {copies.length} lá
                          {gameView && (
                            <span className="ml-1 text-[10px] font-semibold text-emerald-300/85">
                              (còn {remaining})
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Detailed Inspector (Card Preview + Mô tả + Chất và điểm số) */}
          {activeEntry && (
            <div className="flex min-h-0 flex-col overflow-y-auto bg-[#15100c] p-5 space-y-5">
              {/* Top Card Preview + Core Metadata */}
              <div className="flex items-start gap-4">
                <div className="relative h-[160px] w-[116px] shrink-0 overflow-hidden rounded-xl border-2 border-amber-300/55 shadow-lg">
                  <CardArtworkPreview def={activeEntry.def} />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <h3 className="font-serif-title text-lg font-black uppercase tracking-wide text-amber-200 leading-tight">
                    {activeEntry.def.name}
                  </h3>
                  <div className="space-y-1 text-xs">
                    <div>
                      <span className="text-[11px] text-stone-400">Loại</span>
                      <p className="font-bold text-amber-50">
                        {getTypeDisplayLabel(activeEntry.def)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-stone-400">Số lá</span>
                      <p className="font-bold text-amber-50">
                        {activeEntry.copies.length}
                        {gameView && (
                          <span className="ml-1.5 text-[11px] font-semibold text-emerald-300">
                            (đã lộ {activeSeenCount} · ẩn{" "}
                            {activeEntry.copies.length - activeSeenCount})
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-stone-400">Gói</span>
                      <p className="font-semibold text-stone-200">
                        {activeEntry.def.packLabel}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* MÔ TẢ */}
              <div className="border-t border-amber-500/20 pt-4 space-y-2">
                <h4 className="text-xs font-black uppercase tracking-widest text-amber-300/90">
                  MÔ TẢ
                </h4>
                <div className="space-y-1.5 text-xs leading-relaxed text-stone-200">
                  <p>
                    <span className="font-bold text-amber-200">Thời điểm: </span>
                    {activeEntry.def.timingLabel}
                  </p>
                  <p>
                    <span className="font-bold text-amber-200">Mục tiêu: </span>
                    {activeEntry.def.targetLabel}
                  </p>
                  <p>
                    <span className="font-bold text-amber-200">Hiệu quả: </span>
                    {activeEntry.def.effectLabel}
                  </p>
                </div>
              </div>

              {/* CHẤT VÀ ĐIỂM SỐ (Parchment Badges Grid + In-Match Dimming) */}
              <div className="border-t border-amber-500/20 pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-widest text-amber-300/90">
                    CHẤT VÀ ĐIỂM SỐ
                  </h4>
                  {gameView && (
                    <span className="text-[10px] text-stone-400">
                      Lá mờ = đã lộ mặt
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">
                  {activeEntry.copies.map((copy) => {
                    const isRed = getCardColor(copy.suit) === "red";
                    const isRevealed = revealedCardIds.has(copy.instanceId);
                    return (
                      <div
                        key={copy.instanceId}
                        title={
                          gameView
                            ? isRevealed
                              ? `${formatSuitSymbol(copy.suit)}${formatRank(copy.rank)} — Đã lộ mặt`
                              : `${formatSuitSymbol(copy.suit)}${formatRank(copy.rank)} — Chưa lộ / còn trong chồng rút hoặc tay đối thủ`
                            : `${activeEntry.def.name} ${formatSuitSymbol(copy.suit)}${formatRank(copy.rank)}`
                        }
                        className={`flex items-center justify-center rounded border py-1 text-xs font-black shadow-sm transition-opacity ${
                          isRed
                            ? "border-amber-200/70 bg-[#f6eedb] text-red-600"
                            : "border-amber-200/70 bg-[#f6eedb] text-stone-950"
                        } ${
                          gameView && isRevealed
                            ? "opacity-30 line-through grayscale-[35%]"
                            : "opacity-100"
                        }`}
                      >
                        <span>{formatSuitSymbol(copy.suit)}</span>
                        <span className="ml-0.5">{formatRank(copy.rank)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
