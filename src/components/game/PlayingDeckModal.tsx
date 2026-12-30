"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  Heart,
  Layers,
  Link2,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Users,
  Volume2,
  X,
} from "lucide-react";
import type {
  CardDefinition,
  CardKind,
  ClientGameView,
  FactionCode,
  GeneralVariant,
  Suit,
} from "@/game-engine";
import {
  CARD_DEFINITIONS,
  CLASSIC_COMPANION_PAIRS,
  DECK_BLUEPRINT,
  DEFAULT_OFFICIAL_GENERALS,
  FACTION_COLORS,
  FACTION_LABELS,
  formatRank,
  formatSuitSymbol,
  getCardColor,
} from "@/game-engine";
import {
  resetCardTitleLayout,
  saveCardTitleLayoutToFile,
  updateCardTitleLayoutSpec,
  useCardTitleLayouts,
  type CardTitleLayoutSpec,
} from "@/lib/card-title-layout";
import { gameAudio } from "@/lib/game-audio";
import { CardCalligraphyTitle } from "./PlayingCard";

interface PlayingDeckModalProps {
  open: boolean;
  onClose: () => void;
  /** Optional live match state: enables card-tracker dimming & live general portraits */
  gameView?: ClientGameView | null;
  initialTab?: "generals" | "cards";
  /** Only Admins can see & use the UVN But Long 2 live title calibrator */
  isAdmin?: boolean;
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

type GeneralFactionTab = "all" | "wei" | "shu" | "wu" | "qun";

const CATEGORY_TABS: Array<{ id: DeckCategoryTab; label: string }> = [
  { id: "all", label: "Tất cả" },
  { id: "basic", label: "Cơ bản" },
  { id: "scroll", label: "Cẩm nang" },
  { id: "delayed_scroll", label: "Thời gian" },
  { id: "weapon", label: "Vũ khí" },
  { id: "armor", label: "Phòng cụ" },
  { id: "horse", label: "Tọa kỵ" },
  { id: "treasure", label: "Bảo vật" },
];

const FACTION_TABS: Array<{ id: GeneralFactionTab; label: string }> = [
  { id: "all", label: "Tất cả" },
  { id: "wei", label: "Ngụy" },
  { id: "shu", label: "Thục" },
  { id: "wu", label: "Ngô" },
  { id: "qun", label: "Quần" },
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
    return def.isDelayedScroll ? "Cẩm nang Thời gian" : "Cẩm nang tức thời";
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

function getCompanionsForGeneral(gen: GeneralVariant): string[] {
  const set = new Set<string>(gen.companionNames ?? []);
  const normSelf = normalizeText(gen.name);
  for (const [a, b] of CLASSIC_COMPANION_PAIRS) {
    if (normalizeText(a) === normSelf) set.add(b);
    if (normalizeText(b) === normSelf) set.add(a);
  }
  return Array.from(set);
}

function CardArtworkPreview({
  def,
  titleSpec,
  showSampleBadge = false,
  className = "",
}: {
  def: CardDefinition;
  titleSpec?: CardTitleLayoutSpec;
  showSampleBadge?: boolean;
  className?: string;
}) {
  return (
    <div
      style={{ containerType: "inline-size" }}
      className={`relative h-full w-full overflow-hidden ${className}`}
    >
      {def.imagePath ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={def.imagePath}
          alt={def.name}
          draggable={false}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="relative flex h-full w-full flex-col items-center justify-between bg-gradient-to-b from-[#efe5cd] via-[#e2d2b0] to-[#c9b288] p-2 text-center text-stone-900">
          <div className="pointer-events-none absolute inset-1 rounded border border-[#2e6b4e]/45" />
          <p className="relative z-10 mt-1 font-serif-title text-sm font-black leading-tight text-[#2b180e]">
            {def.name}
          </p>
          <div className="relative z-10 flex flex-col items-center leading-none">
            <span
              className={`font-serif-title text-3xl font-black ${
                def.equipSlot === "horse_minus"
                  ? "text-red-800"
                  : "text-emerald-900"
              }`}
            >
              {def.equipSlot === "horse_minus" ? "-1" : "+1"}
            </span>
            <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-stone-700">
              {def.equipSlot === "horse_minus" ? "Tấn công" : "Phòng thủ"}
            </span>
          </div>
          <span className="relative z-10 w-full rounded bg-[#2d1b11]/88 px-1 py-0.5 text-[9px] font-bold text-amber-200">
            Tọa kỵ
          </span>
        </div>
      )}

      {/* UVN But Long 2 Dynamic Web Title */}
      {titleSpec && <CardCalligraphyTitle spec={titleSpec} />}

      {/* Optional Sample Suit & Rank Badge for Live Calibration Verification */}
      {showSampleBadge && (
        <div
          className="pointer-events-none absolute left-1 top-1 z-20 flex flex-col items-center leading-none rounded-md bg-[#f3ead6]/90 px-1 py-0.5 text-stone-950 backdrop-blur-[1px]"
          style={{ textShadow: "0 1px 0 rgba(255,255,255,0.85)" }}
        >
          <span className="font-black tracking-tighter text-[17px]">10</span>
          <span className="-mt-0.5 leading-none text-[16px]">♠</span>
        </div>
      )}
    </div>
  );
}

export function PlayingDeckModal({
  open,
  onClose,
  gameView = null,
  initialTab = "cards",
  isAdmin = false,
}: PlayingDeckModalProps) {
  const [mainTab, setMainTab] = useState<"generals" | "cards">(initialTab);

  // Cards tab state
  const [search, setSearch] = useState("");
  const [selectedPack, setSelectedPack] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<DeckCategoryTab>("all");
  const [selectedKind, setSelectedKind] = useState<CardKind>("slash_normal");
  const [calibratorOpen, setCalibratorOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const titleLayouts = useCardTitleLayouts();

  // Generals tab state
  const [fetchedGenerals, setFetchedGenerals] = useState<GeneralVariant[] | null>(
    null
  );
  const [generalSearch, setGeneralSearch] = useState("");
  const [generalFaction, setGeneralFaction] =
    useState<GeneralFactionTab>("all");
  const [selectedGeneralName, setSelectedGeneralName] = useState<string>(
    DEFAULT_OFFICIAL_GENERALS[0]?.name ?? "Tào Tháo"
  );

  // Deduplicate unique generals by name (prefers live enriched catalog from gameView or /api/game/generals)
  useEffect(() => {
    if (!open || gameView?.generalCatalog?.length || fetchedGenerals) return;
    let active = true;
    fetch("/api/game/generals")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { generals?: GeneralVariant[] } | null) => {
        if (active && data?.generals?.length) {
          setFetchedGenerals(data.generals);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, gameView?.generalCatalog, fetchedGenerals]);

  const uniqueGenerals = useMemo<GeneralVariant[]>(() => {
    const raw =
      gameView?.generalCatalog && gameView.generalCatalog.length > 0
        ? gameView.generalCatalog
        : fetchedGenerals ?? DEFAULT_OFFICIAL_GENERALS;
    const seen = new Map<string, GeneralVariant>();
    for (const g of raw) {
      const key = normalizeText(g.name);
      const existing = seen.get(key);
      if (!existing || (!existing.imageUrl && g.imageUrl)) {
        seen.set(key, g);
      }
    }
    const factionOrder: Record<string, number> = {
      wei: 0,
      shu: 1,
      wu: 2,
      qun: 3,
    };
    return Array.from(seen.values()).sort((a, b) => {
      const fDiff = (factionOrder[a.faction] ?? 9) - (factionOrder[b.faction] ?? 9);
      if (fDiff !== 0) return fDiff;
      return a.name.localeCompare(b.name, "vi");
    });
  }, [gameView?.generalCatalog, fetchedGenerals]);

  const filteredGenerals = useMemo(() => {
    const q = normalizeText(generalSearch);
    return uniqueGenerals.filter((g) => {
      if (
        generalFaction !== "all" &&
        g.faction !== generalFaction &&
        g.secondaryFaction !== generalFaction
      ) {
        return false;
      }
      if (q) {
        const hay = normalizeText(
          `${g.name} ${g.title ?? ""} ${g.skillsMeta.map((s) => `${s.name} ${s.description}`).join(" ")}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [uniqueGenerals, generalFaction, generalSearch]);

  const activeGeneral =
    uniqueGenerals.find((g) => g.name === selectedGeneralName) ??
    filteredGenerals[0] ??
    uniqueGenerals[0];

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

  // Live revealed cards for Card Tracker when inside a match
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
  const activeTitleSpec =
    activeEntry && titleLayouts.enabled
      ? titleLayouts.cards[activeEntry.kind]
      : undefined;

  const handleSaveToFile = async () => {
    setSaveFeedback("Đang lưu...");
    const result = await saveCardTitleLayoutToFile();
    setSaveFeedback(result.message);
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const handleCopyJson = () => {
    navigator.clipboard?.writeText(JSON.stringify(titleLayouts, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[89vh] w-full max-w-[1280px] flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-[#1a140f] text-amber-50 shadow-[0_28px_90px_rgba(0,0,0,0.92)]"
      >
        {/* Top Header Bar: KHO TƯỚNG VÀ BÀI + [Tướng N] [Bài N] + Đóng */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 bg-[#140f0b] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <h2 className="font-serif-title text-lg sm:text-xl font-black tracking-wider text-amber-300">
              KHO TƯỚNG VÀ BÀI
            </h2>

            {/* Main Mode Switcher Tabs (Ref Style!) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMainTab("generals")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-black transition-all ${
                  mainTab === "generals"
                    ? "border-amber-300/80 bg-gradient-to-b from-[#7a5f32] to-[#4f3c1e] text-amber-50 shadow"
                    : "border-stone-600/70 bg-stone-800/80 text-stone-300 hover:border-amber-400/60 hover:text-amber-100"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Tướng {uniqueGenerals.length}
              </button>

              <button
                type="button"
                onClick={() => setMainTab("cards")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-black transition-all ${
                  mainTab === "cards"
                    ? "border-amber-300/80 bg-gradient-to-b from-[#7a5f32] to-[#4f3c1e] text-amber-50 shadow"
                    : "border-stone-600/70 bg-stone-800/80 text-stone-300 hover:border-amber-400/60 hover:text-amber-100"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Bài {totalDeckCount}
              </button>
            </div>

            {mainTab === "cards" && gameView && (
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

        {/* ===================== TAB 1: TƯỚNG ===================== */}
        {mainTab === "generals" && (
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_390px]">
            {/* Left: Faction Filter + General Portrait Grid */}
            <div className="flex min-h-0 flex-col border-b border-amber-500/20 lg:border-b-0 lg:border-r">
              <div className="flex flex-wrap items-center gap-2.5 px-5 pt-4">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    value={generalSearch}
                    onChange={(e) => setGeneralSearch(e.target.value)}
                    placeholder="Tìm tên tướng hoặc kỹ năng..."
                    className="w-full rounded-lg border border-amber-500/30 bg-[#120e0a] py-2 pl-9 pr-3 text-xs font-medium text-amber-50 placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FACTION_TABS.map((tab) => {
                    const active = generalFaction === tab.id;
                    const color =
                      tab.id !== "all"
                        ? FACTION_COLORS[tab.id as FactionCode]
                        : undefined;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setGeneralFaction(tab.id)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-bold transition-all ${
                          active
                            ? "border-amber-400 bg-amber-500/20 text-amber-200 shadow-sm"
                            : "border-stone-700/80 bg-[#14100c] text-stone-300 hover:border-amber-500/50"
                        }`}
                      >
                        {color && (
                          <span
                            className="mr-1.5 inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        )}
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {filteredGenerals.length === 0 ? (
                  <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-stone-700 text-xs text-stone-400">
                    Không tìm thấy võ tướng phù hợp.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6">
                    {filteredGenerals.map((gen) => {
                      const isSel = activeGeneral?.name === gen.name;
                      const fColor = FACTION_COLORS[gen.faction];
                      return (
                        <button
                          key={gen.id}
                          type="button"
                          onClick={() => setSelectedGeneralName(gen.name)}
                          className={`group relative flex h-[176px] flex-col overflow-hidden rounded-xl border-2 text-left transition-all ${
                            isSel
                              ? "border-amber-300 ring-2 ring-amber-400/75 shadow-[0_0_18px_rgba(251,191,36,0.4)] -translate-y-0.5"
                              : "border-amber-200/20 hover:border-amber-300/75 hover:-translate-y-0.5"
                          }`}
                        >
                          <div
                            className="pointer-events-none absolute inset-0 flex items-center justify-center"
                            style={{
                              background: `linear-gradient(155deg, ${fColor}55 0%, #1d1512 65%, #0c0908 100%)`,
                            }}
                          >
                            <span className="font-serif-title text-3xl font-black text-amber-100/80">
                              {gen.name.slice(0, 1)}
                            </span>
                          </div>
                          {gen.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={gen.imageUrl}
                              alt={gen.name}
                              draggable={false}
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                              className="relative h-full w-full object-cover object-[50%_20%]"
                            />
                          )}
                          <span
                            className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                            style={{ backgroundColor: `${fColor}dd` }}
                          >
                            {FACTION_LABELS[gen.faction]}
                          </span>
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-2 pb-1.5 pt-4">
                            <div className="flex items-end justify-between gap-1">
                              <span className="truncate text-xs font-bold text-amber-50">
                                {gen.name}
                              </span>
                              <span className="shrink-0 text-[10px] font-bold text-emerald-300">
                                {gen.hp}♥
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: General Details + Châu Liên + Skills with Voice Preview */}
            {activeGeneral && (
              <div className="flex min-h-0 flex-col overflow-y-auto bg-[#15100c] p-5 space-y-5">
                <div className="flex items-start gap-4">
                  <div
                    className="relative h-[168px] w-[124px] shrink-0 overflow-hidden rounded-xl border-2 border-amber-300/55 shadow-lg"
                    style={{
                      background: `linear-gradient(155deg, ${FACTION_COLORS[activeGeneral.faction]}55 0%, #1d1512 70%, #0c0908 100%)`,
                    }}
                  >
                    {activeGeneral.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeGeneral.imageUrl}
                        alt={activeGeneral.name}
                        className="h-full w-full object-cover object-[50%_20%]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-serif-title text-4xl font-black text-amber-100/75">
                        {activeGeneral.name.slice(0, 1)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <p className="text-[11px] font-semibold text-amber-300/80">
                        {activeGeneral.title ?? "Danh Tướng Quốc Chiến"}
                      </p>
                      <h3 className="font-serif-title text-xl font-black tracking-wide text-amber-100">
                        {activeGeneral.name}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span
                        className="rounded px-2 py-0.5 font-bold text-white"
                        style={{
                          backgroundColor: FACTION_COLORS[activeGeneral.faction],
                        }}
                      >
                        {FACTION_LABELS[activeGeneral.faction]}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 font-bold text-emerald-300">
                        <Heart className="h-3 w-3 fill-current" />
                        {activeGeneral.hp} Sinh lực
                      </span>
                      <span className="rounded border border-stone-700 bg-stone-900 px-2 py-0.5 text-[11px] text-stone-300">
                        {activeGeneral.gender === "female" ? "Nữ" : "Nam"}
                      </span>
                    </div>

                    <p className="text-[11px] text-stone-400">
                      Gói: <span className="text-stone-200">{activeGeneral.packName ?? "Quốc Chiến – Tiêu Chuẩn"}</span>
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.unlock();
                        gameAudio.playDeath(activeGeneral.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-stone-600/80 bg-stone-900/90 px-2.5 py-1 text-[11px] font-bold text-stone-200 hover:border-amber-400 hover:text-amber-200 transition-colors"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                      Nghe lời tử trận
                    </button>
                  </div>
                </div>

                {/* Châu Liên Hợp Bích Companions */}
                {(() => {
                  const companions = getCompanionsForGeneral(activeGeneral);
                  if (companions.length === 0) return null;
                  return (
                    <div className="border-t border-amber-500/20 pt-4 space-y-2">
                      <h4 className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-amber-300/90">
                        <Link2 className="h-3.5 w-3.5" />
                        CHÂU LIÊN HỢP BÍCH
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {companions.map((comp) => {
                          const existsInRoster = uniqueGenerals.some(
                            (g) => normalizeText(g.name) === normalizeText(comp)
                          );
                          return (
                            <button
                              key={comp}
                              type="button"
                              disabled={!existsInRoster}
                              onClick={() => {
                                const found = uniqueGenerals.find(
                                  (g) => normalizeText(g.name) === normalizeText(comp)
                                );
                                if (found) setSelectedGeneralName(found.name);
                              }}
                              className={`rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                                existsInRoster
                                  ? "border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                                  : "border-stone-700 bg-stone-900/60 text-stone-400 cursor-default"
                              }`}
                            >
                              {comp}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Skills with Voice Preview */}
                <div className="border-t border-amber-500/20 pt-4 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-widest text-amber-300/90">
                    KỸ NĂNG ({activeGeneral.skillsMeta.length})
                  </h4>
                  <div className="space-y-3">
                    {activeGeneral.skillsMeta.map((sk) => (
                      <div
                        key={sk.id}
                        className="rounded-xl border border-amber-500/20 bg-black/35 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-amber-300">
                              【{sk.name}】
                            </span>
                            {sk.tags?.map((t) => (
                              <span
                                key={t}
                                className="rounded bg-amber-500/15 border border-amber-400/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              gameAudio.unlock();
                              gameAudio.playSkill(sk.id);
                            }}
                            title={`Nghe thử lồng tiếng kỹ năng ${sk.name}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-400 hover:text-black transition-colors"
                          >
                            <Volume2 className="h-3 w-3" />
                            Nghe
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed text-stone-200">
                          {sk.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 2: BÀI ĐÁNH ===================== */}
        {mainTab === "cards" && (
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_390px]">
            {/* LEFT: Filters + Card Grid */}
            <div className="flex min-h-0 flex-col border-b border-amber-500/20 lg:border-b-0 lg:border-r">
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
                      const spec = titleLayouts.enabled
                        ? titleLayouts.cards[kind]
                        : undefined;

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
                            <CardArtworkPreview
                              def={def}
                              titleSpec={spec}
                              showSampleBadge={calibratorOpen && isSelected}
                            />
                            {gameView && remaining === 0 && (
                              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55">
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

            {/* RIGHT: Detailed Inspector + Live UVN But Long 2 Title Calibrator */}
            {activeEntry && (
              <div className="flex min-h-0 flex-col overflow-y-auto bg-[#15100c] p-5 space-y-4">
                {/* Top Card Preview + Core Metadata */}
                <div className="flex items-start gap-4">
                  <div className="relative h-[168px] w-[120px] shrink-0 overflow-hidden rounded-xl border-2 border-amber-300/55 shadow-lg">
                    <CardArtworkPreview
                      def={activeEntry.def}
                      titleSpec={activeTitleSpec}
                      showSampleBadge={calibratorOpen}
                    />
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

                    {/* Toggle Live Calibrator (Admin-only) for non-basic/non-horse cards */}
                    {isAdmin && activeTitleSpec && (
                      <button
                        type="button"
                        onClick={() => setCalibratorOpen((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          calibratorOpen
                            ? "border-amber-300 bg-amber-400 text-black"
                            : "border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30"
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        {calibratorOpen
                          ? "Ẩn chỉnh tay chữ"
                          : "Chỉnh tay chữ (Admin)"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Live UVN But Long 2 Title Calibration Drawer (Admin-only) */}
                {isAdmin && calibratorOpen && activeTitleSpec && (
                  <div className="rounded-xl border border-amber-400/45 bg-black/45 p-3.5 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-amber-300">
                        Chỉnh tay chữ · UVN Bút Lông 2
                      </span>
                      <span className="text-[10px] text-stone-400">
                        Đang hiện ♠10 mẫu để canh
                      </span>
                    </div>

                    {/* Multi-line text editor */}
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-stone-300">
                        Ngắt dòng (mỗi hàng 1 dòng):
                      </span>
                      <textarea
                        rows={2}
                        value={activeTitleSpec.lines.join("\n")}
                        onChange={(e) =>
                          updateCardTitleLayoutSpec(activeEntry.kind, {
                            lines: e.target.value.split("\n"),
                          })
                        }
                        className="w-full rounded-lg border border-amber-500/35 bg-[#120e0a] px-2.5 py-1.5 text-xs font-bold text-amber-100 focus:border-amber-300 focus:outline-none"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-stone-300">Trên/Dưới (Y)</span>
                          <span className="font-mono text-amber-300">
                            {activeTitleSpec.topPct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={32}
                          step={0.5}
                          value={activeTitleSpec.topPct}
                          onChange={(e) =>
                            updateCardTitleLayoutSpec(activeEntry.kind, {
                              topPct: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-400"
                        />
                      </label>

                      <label className="block">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-stone-300">Trái/Phải (X)</span>
                          <span className="font-mono text-amber-300">
                            {activeTitleSpec.leftPct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={45}
                          step={0.5}
                          value={activeTitleSpec.leftPct}
                          onChange={(e) =>
                            updateCardTitleLayoutSpec(activeEntry.kind, {
                              leftPct: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-400"
                        />
                      </label>

                      <label className="block">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-stone-300">Cỡ chữ</span>
                          <span className="font-mono text-amber-300">
                            {activeTitleSpec.fontSizeCqw}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={28}
                          step={0.5}
                          value={activeTitleSpec.fontSizeCqw}
                          onChange={(e) =>
                            updateCardTitleLayoutSpec(activeEntry.kind, {
                              fontSizeCqw: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-400"
                        />
                      </label>

                      <label className="block">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-stone-300">Giãn dòng</span>
                          <span className="font-mono text-amber-300">
                            {activeTitleSpec.lineHeight}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.85}
                          max={1.45}
                          step={0.02}
                          value={activeTitleSpec.lineHeight}
                          onChange={(e) =>
                            updateCardTitleLayoutSpec(activeEntry.kind, {
                              lineHeight: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-400"
                        />
                      </label>

                      <label className="block">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-stone-300">Độ rộng khung</span>
                          <span className="font-mono text-amber-300">
                            {activeTitleSpec.widthPct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={45}
                          max={100}
                          step={1}
                          value={activeTitleSpec.widthPct}
                          onChange={(e) =>
                            updateCardTitleLayoutSpec(activeEntry.kind, {
                              widthPct: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-400"
                        />
                      </label>

                      <div className="flex flex-col justify-between">
                        <span className="text-[10.5px] text-stone-300">Căn lề</span>
                        <div className="flex gap-1">
                          {(["left", "center", "right"] as const).map((al) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() =>
                                updateCardTitleLayoutSpec(activeEntry.kind, {
                                  align: al,
                                })
                              }
                              className={`flex-1 rounded py-1 text-[10px] font-bold ${
                                activeTitleSpec.align === al
                                  ? "bg-amber-400 text-black"
                                  : "bg-stone-800 text-stone-300 hover:bg-stone-700"
                              }`}
                            >
                              {al === "left"
                                ? "Trái"
                                : al === "center"
                                  ? "Giữa"
                                  : "Phải"}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleSaveToFile}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1.5 text-[11px] font-black text-stone-950 hover:bg-emerald-400"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Lưu vào file
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyJson}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-stone-900 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-stone-800"
                      >
                        {copiedJson ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedJson ? "Đã copy" : "Copy JSON"}
                      </button>
                      <button
                        type="button"
                        onClick={() => resetCardTitleLayout(activeEntry.kind)}
                        className="inline-flex items-center gap-1 rounded-md border border-stone-600 bg-stone-900 px-2 py-1.5 text-[11px] font-bold text-stone-300 hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Đặt lại
                      </button>
                    </div>
                    {saveFeedback && (
                      <p className="text-[11px] font-semibold text-emerald-300">
                        {saveFeedback}
                      </p>
                    )}
                  </div>
                )}

                {/* MÔ TẢ */}
                <div className="border-t border-amber-500/20 pt-3.5 space-y-2">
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

                {/* CHẤT VÀ ĐIỂM SỐ */}
                <div className="border-t border-amber-500/20 pt-3.5 space-y-2.5">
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
                                : `${formatSuitSymbol(copy.suit)}${formatRank(copy.rank)} — Chưa lộ`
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
        )}
      </div>
    </div>
  );
}
