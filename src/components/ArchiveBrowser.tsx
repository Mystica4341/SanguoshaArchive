"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Crown,
  Download,
  Edit3,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Plus,
  ScanText,
  Search,
  Sparkles,
  Swords,
  Table as TableIcon,
  X,
  ZoomIn,
} from "lucide-react";
import type {
  CardWithRelations,
  Faction,
  Pack,
  Profile,
} from "@/types/database";
import {
  formatHp,
  GAME_MODE_LABELS,
  getEffectiveGameMode,
  getPrimaryImage,
  naturalCompare,
  normalizeName,
} from "@/lib/utils";
import { FactionBadge } from "./FactionBadge";
import { ImageZoomLightbox } from "./ImageZoomLightbox";
import { ProgressiveCardImage } from "./ProgressiveCardImage";

interface ArchiveBrowserProps {
  mode: "guozhan" | "vuong-trieu" | "diy";
  initialCards: CardWithRelations[];
  factions: Faction[];
  initialPacks: Pack[];
  profile: Profile | null;
}

export function ArchiveBrowser({
  mode,
  initialCards,
  factions,
  initialPacks,
  profile,
}: ArchiveBrowserProps) {
  const router = useRouter();
  const [packs, setPacks] = useState<Pack[]>(initialPacks);

  // Sub-category filter:
  // - Inside guozhan / vuong-trieu: default to "all" (Official + DIY cards; Official Packs in chip bar, DIY Packs in dedicated searchable popover)
  // - Inside diy: filter Quốc Chiến vs Vương Triều
  const [diyFilter, setDiyFilter] = useState<"all" | "official" | "diy">("all");
  const [diyModeFilter, setDiyModeFilter] = useState<
    "all" | "guozhan" | "standard"
  >("all");

  const [selectedFactionId, setSelectedFactionId] = useState<string>("all");
  const [selectedPackId, setSelectedPackId] = useState<string>("all");
  const [diyPopoverOpen, setDiyPopoverOpen] = useState(false);
  const [diyPackSearch, setDiyPackSearch] = useState("");
  const diyPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (
        diyPopoverRef.current &&
        !diyPopoverRef.current.contains(e.target as Node)
      ) {
        setDiyPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"pack_number" | "name" | "updated_at">(
    "pack_number"
  );
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [zoomCard, setZoomCard] = useState<CardWithRelations | null>(null);

  // Inline User Pack Create / Edit Modal
  const [packModalOpen, setPackModalOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<Pack | null>(null);
  const [packFormName, setPackFormName] = useState("");
  const [packFormPrefix, setPackFormPrefix] = useState("");
  const [packFormDesc, setPackFormDesc] = useState("");
  const [packFormMode, setPackFormMode] = useState<"guozhan" | "standard">(
    mode === "vuong-trieu" ? "standard" : "guozhan"
  );
  const [packFormIsDiy, setPackFormIsDiy] = useState<boolean>(mode === "diy");
  const [savingPack, setSavingPack] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);

  const isDiyTab = mode === "diy";

  // Split visible packs cleanly into Official Packs (horizontal chip bar) & DIY Packs (dedicated searchable popover)
  const officialPacks = useMemo(() => {
    if (isDiyTab) return [];
    const targetMode = mode === "guozhan" ? "guozhan" : "standard";
    return packs.filter(
      (p) =>
        !p.is_diy &&
        (p.game_mode === "mixed" ||
          getEffectiveGameMode(p.game_mode) === targetMode)
    );
  }, [packs, isDiyTab, mode]);

  const diyPacks = useMemo(() => {
    return packs.filter((p) => {
      if (!p.is_diy) return false;
      if (isDiyTab) {
        if (
          diyModeFilter !== "all" &&
          p.game_mode !== "mixed" &&
          getEffectiveGameMode(p.game_mode) !== diyModeFilter
        ) {
          return false;
        }
        return true;
      }
      const targetMode = mode === "guozhan" ? "guozhan" : "standard";
      return (
        p.game_mode === "mixed" ||
        getEffectiveGameMode(p.game_mode) === targetMode
      );
    });
  }, [packs, isDiyTab, mode, diyModeFilter]);

  const filteredDiyPacks = useMemo(() => {
    const q = normalizeName(diyPackSearch);
    if (!q) return diyPacks;
    return diyPacks.filter((p) =>
      normalizeName(`${p.name} ${p.code_prefix ?? ""} ${p.description ?? ""}`).includes(q)
    );
  }, [diyPacks, diyPackSearch]);

  const packCardCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of initialCards) {
      counts[c.pack_id] = (counts[c.pack_id] ?? 0) + 1;
    }
    return counts;
  }, [initialCards]);

  // Cards scoped by top-level sub-filter (before faction & pack selection)
  const scopedCards = useMemo(() => {
    return initialCards.filter((card) => {
      if (isDiyTab) {
        if (!card.is_diy) return false;
        if (
          diyModeFilter !== "all" &&
          card.pack?.game_mode !== "mixed" &&
          getEffectiveGameMode(card.pack?.game_mode) !== diyModeFilter
        ) {
          return false;
        }
        return true;
      }
      if (diyFilter === "official" && card.is_diy) return false;
      if (diyFilter === "diy" && !card.is_diy) return false;
      return true;
    });
  }, [initialCards, isDiyTab, diyFilter, diyModeFilter]);

  // Faction counts within current scope + pack
  const factionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of scopedCards) {
      if (selectedPackId !== "all" && c.pack_id !== selectedPackId) continue;
      counts[c.faction_id] = (counts[c.faction_id] ?? 0) + 1;
      if (c.secondary_faction_id) {
        counts[c.secondary_faction_id] =
          (counts[c.secondary_faction_id] ?? 0) + 1;
      }
    }
    return counts;
  }, [scopedCards, selectedPackId]);

  const filteredCards = useMemo(() => {
    const q = normalizeName(search);
    const rawLower = search.trim().toLowerCase();

    const list = scopedCards.filter((card) => {
      if (
        selectedFactionId !== "all" &&
        card.faction_id !== selectedFactionId &&
        card.secondary_faction_id !== selectedFactionId
      ) {
        return false;
      }
      if (selectedPackId !== "all" && card.pack_id !== selectedPackId) {
        return false;
      }
      if (q) {
        const skillText = (card.skills ?? [])
          .map(
            (s) =>
              `${s.name} ${s.name_zh ?? ""} ${s.tags?.join(" ")} ${s.description}`
          )
          .join(" ");
        const haystack = normalizeName(
          `${card.name} ${card.title ?? ""} ${card.card_code ?? ""} ${card.pack_number ?? ""} ${card.companion ?? ""} ${card.pack?.name ?? ""} ${skillText}`
        );
        const rawHay = `${card.name_zh ?? ""} ${card.title_zh ?? ""} ${card.card_code ?? ""}`.toLowerCase();
        if (!haystack.includes(q) && !rawHay.includes(rawLower)) {
          return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "updated_at") {
        return (
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      }
      if (sortBy === "name") {
        return a.name.localeCompare(b.name, "vi");
      }
      const pDiff = (a.pack?.sort_order ?? 999) - (b.pack?.sort_order ?? 999);
      if (pDiff !== 0) return pDiff;
      const nDiff = naturalCompare(a.pack_number, b.pack_number);
      if (nDiff !== 0) return nDiff;
      const cDiff = naturalCompare(a.card_code, b.card_code);
      if (cDiff !== 0) return cDiff;
      return a.name.localeCompare(b.name, "vi");
    });

    return list;
  }, [scopedCards, selectedFactionId, selectedPackId, search, sortBy]);

  const selectedPackObj = useMemo(
    () => packs.find((p) => p.id === selectedPackId) ?? null,
    [packs, selectedPackId]
  );

  const canEditSelectedPack = Boolean(
    selectedPackObj &&
      profile &&
      (profile.role === "admin" || selectedPackObj.created_by === profile.id)
  );

  const openCreatePackModal = (forceIsDiy?: boolean) => {
    setEditingPack(null);
    setPackFormName("");
    setPackFormPrefix("");
    setPackFormDesc("");
    setPackFormMode(
      mode === "vuong-trieu"
        ? "standard"
        : mode === "diy" && diyModeFilter === "standard"
        ? "standard"
        : "guozhan"
    );
    setPackFormIsDiy(
      typeof forceIsDiy === "boolean"
        ? forceIsDiy
        : isDiyTab || diyFilter === "diy"
    );
    setPackError(null);
    setDiyPopoverOpen(false);
    setPackModalOpen(true);
  };

  const openEditPackModal = (pack: Pack) => {
    setEditingPack(pack);
    setPackFormName(pack.name);
    setPackFormPrefix(pack.code_prefix ?? "");
    setPackFormDesc(pack.description ?? "");
    setPackFormMode(getEffectiveGameMode(pack.game_mode));
    setPackFormIsDiy(pack.is_diy);
    setPackError(null);
    setPackModalOpen(true);
  };

  const handleSavePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packFormName.trim()) return;
    setSavingPack(true);
    setPackError(null);
    try {
      const url = editingPack ? `/api/packs/${editingPack.id}` : "/api/packs";
      const method = editingPack ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: packFormName.trim(),
          code_prefix: packFormPrefix.trim() || null,
          description: packFormDesc.trim() || null,
          is_diy: packFormIsDiy,
          game_mode: packFormMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu Pack thất bại.");

      const saved = data.pack as Pack;
      if (editingPack) {
        setPacks((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      } else {
        setPacks((prev) => [...prev, saved]);
        setSelectedPackId(saved.id);
      }
      setPackModalOpen(false);
      router.refresh();
    } catch (err) {
      setPackError(err instanceof Error ? err.message : "Lưu Pack thất bại.");
    } finally {
      setSavingPack(false);
    }
  };

  const heroMeta = {
    guozhan: {
      badge: "Chế độ Quốc Chiến • Chính thức & DIY",
      icon: Swords,
      title: "Kho Tướng Quốc Chiến",
      desc: "Phân loại đầy đủ theo 5 Thế lực (hỗ trợ song thế lực), các Pack Quân Hình (Trận, Thế, Quyền, Biến, Tung Hoành...) và Pack DIY Quốc Chiến.",
      newCardHref: "/cards/new?mode=guozhan",
      newCardLabel: "Thêm tướng Quốc Chiến",
    },
    "vuong-trieu": {
      badge: "Chế độ Vương Triều • Chính thức & DIY",
      icon: Crown,
      title: "Kho Tướng Vương Triều",
      desc: "Tra cứu tướng bản Tiêu Chuẩn, Giới Hạn Đột Phá, Tam Phân Quy Tấn và các Pack DIY Vương Triều theo 5 Thế lực & số thứ tự.",
      newCardHref: "/cards/new?mode=standard",
      newCardLabel: "Thêm tướng Vương Triều",
    },
    diy: {
      badge: "Tổng hợp DIY Cộng Đồng • Quốc Chiến & Vương Triều",
      icon: Sparkles,
      title: "Kho Thẻ Bài DIY",
      desc: "Toàn bộ các lá bài tự thiết kế do cộng đồng đóng góp, phân tách theo Quốc Chiến / Vương Triều, 5 Thế lực mặc định và Pack DIY.",
      newCardHref: "/cards/new?diy=1",
      newCardLabel: "Thêm bài DIY",
    },
  }[mode];

  const HeroIcon = heroMeta.icon;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl surface-card p-6 sm:p-7">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-gold)]/30 bg-[var(--accent-gold-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-gold)]">
              <HeroIcon className="h-3.5 w-3.5" />
              {heroMeta.badge}
            </div>
            <h1 className="font-serif-title mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight">
              {heroMeta.title}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">
              {heroMeta.desc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={heroMeta.newCardHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-neutral-950 hover:opacity-90 transition-opacity"
            >
              <Plus className="h-4 w-4" />
              {heroMeta.newCardLabel}
            </Link>
            <Link
              href="/ocr"
              className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3.5 py-2 text-xs font-medium hover:bg-[var(--accent-gold-soft)] transition-colors"
            >
              <ScanText className="h-4 w-4 text-[var(--accent-gold)]" />
              Scan OCR
            </Link>
            <a
              href="/api/export"
              className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
              title="Xuất toàn bộ kho bài sang tệp JSON"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </a>
          </div>
        </div>
      </section>

      {/* Filter Bar — Hierarchical: Mode/Source -> 5 Factions -> Packs (+ Add Pack) */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        {/* Level 1: Official vs DIY (in Quốc Chiến / Vương Triều) OR Quốc Chiến vs Vương Triều (in DIY) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b gold-border">
          {isDiyTab ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
                Chế độ DIY:
              </span>
              {(
                [
                  { key: "all", label: "Tất cả DIY" },
                  { key: "guozhan", label: "Quốc Chiến" },
                  { key: "standard", label: "Vương Triều" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setDiyModeFilter(opt.key);
                    setSelectedPackId("all");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    diyModeFilter === opt.key
                      ? "bg-amber-500 text-neutral-950"
                      : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
                Phân loại:
              </span>
              {(
                [
                  {
                    key: "all",
                    label: `Tất cả (${initialCards.length})`,
                  },
                  {
                    key: "official",
                    label: `Chính thức (${initialCards.filter((c) => !c.is_diy).length})`,
                  },
                  {
                    key: "diy",
                    label: `✦ DIY (${initialCards.filter((c) => c.is_diy).length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setDiyFilter(opt.key);
                    setSelectedPackId("all");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    diyFilter === opt.key
                      ? opt.key === "diy"
                        ? "bg-amber-500 text-neutral-950"
                        : "bg-[var(--accent-gold)] text-neutral-950"
                      : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Mode Quick Switch Links */}
          <div className="hidden sm:flex items-center gap-1.5 text-xs">
            <Link
              href="/"
              className={`rounded-md px-2.5 py-1 font-medium ${
                mode === "guozhan"
                  ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Quốc Chiến
            </Link>
            <span className="text-[var(--text-secondary)]">/</span>
            <Link
              href="/vuong-trieu"
              className={`rounded-md px-2.5 py-1 font-medium ${
                mode === "vuong-trieu"
                  ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Vương Triều
            </Link>
          </div>
        </div>

        {/* Level 2: 5 Default Factions Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
            Thế lực:
          </span>
          <button
            type="button"
            onClick={() => setSelectedFactionId("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              selectedFactionId === "all"
                ? "bg-[var(--accent-gold)] text-neutral-950 shadow-sm"
                : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Tất cả (
            {
              scopedCards.filter(
                (c) => selectedPackId === "all" || c.pack_id === selectedPackId
              ).length
            }
            )
          </button>
          {factions.map((fac) => {
            const active = selectedFactionId === fac.id;
            const count = factionCounts[fac.id] ?? 0;
            return (
              <button
                key={fac.id}
                type="button"
                onClick={() => setSelectedFactionId(active ? "all" : fac.id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer border"
                style={{
                  backgroundColor: active ? fac.color_hex : "transparent",
                  borderColor: active ? fac.color_hex : `${fac.color_hex}55`,
                  color: active ? "#ffffff" : "var(--text-primary)",
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active ? "#ffffff" : fac.color_hex,
                  }}
                />
                {fac.name_zh && (
                  <span className="font-serif-title opacity-85">
                    {fac.name_zh}
                  </span>
                )}
                <span>{fac.name}</span>
                <span className="opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Search + Pack Select + Sort + View Toggle */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên tướng, xưng hào, kỹ năng, mã thẻ, Châu Liên..."
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] py-2 pl-9 pr-8 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Dedicated Searchable DIY Pack Popover (keeps Official Pack chip row completely clean!) */}
          <div className="md:col-span-3 relative" ref={diyPopoverRef}>
            {isDiyTab || diyFilter !== "official" ? (
              <>
                <button
                  type="button"
                  onClick={() => setDiyPopoverOpen((v) => !v)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    selectedPackObj?.is_diy
                      ? "border-amber-400 bg-amber-500/15 text-amber-300"
                      : "border-amber-500/35 bg-[var(--bg-canvas)] text-amber-300/90 hover:border-amber-400"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="truncate">
                      {selectedPackObj?.is_diy
                        ? `DIY: ${selectedPackObj.name}`
                        : `Pack DIY (${diyPacks.length})`}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    {selectedPackObj?.is_diy && (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPackId("all");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.stopPropagation();
                            setSelectedPackId("all");
                          }
                        }}
                        className="rounded p-0.5 hover:bg-black/30"
                        title="Bỏ lọc Pack DIY"
                      >
                        <X className="h-3 w-3" />
                      </span>
                    )}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        diyPopoverOpen ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                {diyPopoverOpen && (
                  <div className="absolute left-0 right-0 sm:w-80 z-30 mt-2 rounded-xl surface-card shadow-2xl border border-amber-500/40 overflow-hidden">
                    <div className="p-2.5 border-b gold-border bg-[var(--bg-elevated)]/60">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        <input
                          type="text"
                          value={diyPackSearch}
                          onChange={(e) => setDiyPackSearch(e.target.value)}
                          placeholder="Tìm Pack DIY theo tên, mã..."
                          className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPackId("all");
                          setDiyPopoverOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-xs cursor-pointer transition-colors ${
                          selectedPackId === "all"
                            ? "bg-amber-500/15 text-amber-300 font-semibold"
                            : "hover:bg-[var(--bg-elevated)]"
                        }`}
                      >
                        <span>Tất cả Pack DIY ({diyPacks.length})</span>
                        {selectedPackId === "all" && (
                          <Check className="h-3.5 w-3.5 text-amber-400" />
                        )}
                      </button>

                      {filteredDiyPacks.length === 0 ? (
                        <p className="p-4 text-center text-xs text-[var(--text-secondary)]">
                          Không tìm thấy Pack DIY nào.
                        </p>
                      ) : (
                        filteredDiyPacks.map((p) => {
                          const active = selectedPackId === p.id;
                          const canEdit =
                            profile &&
                            (profile.role === "admin" ||
                              p.created_by === profile.id);
                          return (
                            <div
                              key={p.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                                active
                                  ? "bg-amber-500/15 text-amber-300"
                                  : "hover:bg-[var(--bg-elevated)]"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPackId(active ? "all" : p.id);
                                  setDiyPopoverOpen(false);
                                }}
                                className="flex flex-1 items-center justify-between gap-2 text-left min-w-0 cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
                                    <span className="font-semibold truncate">
                                      {p.name}
                                    </span>
                                  </div>
                                  {p.code_prefix && (
                                    <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                                      [{p.code_prefix}] •{" "}
                                      {GAME_MODE_LABELS[getEffectiveGameMode(p.game_mode)]}
                                    </span>
                                  )}
                                </div>
                                <span className="shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                                  {packCardCounts[p.id] ?? 0} lá
                                </span>
                              </button>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDiyPopoverOpen(false);
                                    openEditPackModal(p);
                                  }}
                                  className="shrink-0 rounded p-1 text-[var(--text-secondary)] hover:text-amber-300 cursor-pointer"
                                  title="Sửa Pack DIY này"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="p-2 border-t gold-border bg-[var(--bg-elevated)]/60">
                      {profile ? (
                        <button
                          type="button"
                          onClick={() => openCreatePackModal(true)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-1.5 text-xs font-semibold text-neutral-950 hover:opacity-90 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Thêm Pack DIY mới
                        </button>
                      ) : (
                        <Link
                          href="/login"
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg border gold-border py-1.5 text-xs text-[var(--text-secondary)] hover:text-amber-300"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Đăng nhập để thêm Pack DIY
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <select
                value={selectedPackId}
                onChange={(e) => setSelectedPackId(e.target.value)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              >
                <option value="all">
                  Tất cả Pack Chính thức ({officialPacks.length})
                </option>
                {officialPacks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.code_prefix ? ` (${p.code_prefix})` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "pack_number" | "name" | "updated_at"
                )
              }
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            >
              <option value="pack_number">Theo Pack &amp; STT</option>
              <option value="name">Tên tướng (A–Z)</option>
              <option value="updated_at">Mới cập nhật</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-1 rounded-lg border gold-border bg-[var(--bg-canvas)] p-1">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === "grid"
                  ? "bg-[var(--accent-gold)] text-neutral-950 font-semibold"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Lưới
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === "table"
                  ? "bg-[var(--accent-gold)] text-neutral-950 font-semibold"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              Bảng
            </button>
          </div>
        </div>

        {/* Level 3: Official Pack Chips ONLY (keeps chip row clean & never cluttered by DIY packs!) */}
        {!isDiyTab && diyFilter !== "diy" && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] shrink-0 mr-1">
              Pack chính thức:
            </span>
            <button
              type="button"
              onClick={() => setSelectedPackId("all")}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                selectedPackId === "all"
                  ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--accent-gold)]/40"
                  : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Tất cả
            </button>
            {officialPacks.map((p) => {
              const active = selectedPackId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPackId(active ? "all" : p.id)}
                  className={`inline-flex items-center gap-1 shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--accent-gold)] text-neutral-950 font-semibold"
                      : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {p.name}
                </button>
              );
            })}

            {profile ? (
              <div className="inline-flex items-center gap-1.5 ml-1">
                <button
                  type="button"
                  onClick={() => openCreatePackModal(false)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--accent-gold)]/60 bg-[var(--accent-gold-soft)]/50 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Thêm Pack
                </button>
                {canEditSelectedPack &&
                  selectedPackObj &&
                  !selectedPackObj.is_diy && (
                    <button
                      type="button"
                      onClick={() => openEditPackModal(selectedPackObj)}
                      className="inline-flex items-center gap-1 rounded-full border gold-border px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                      title="Chỉnh sửa Pack do bạn tạo"
                    >
                      <Edit3 className="h-3 w-3" />
                      Sửa Pack này
                    </button>
                  )}
              </div>
            ) : (
              <Link
                href="/login"
                className="ml-1 inline-flex items-center gap-1 rounded-full border border-dashed gold-border px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
              >
                <Plus className="h-3 w-3" />
                Đăng nhập để thêm Pack
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
        <span>
          Hiển thị{" "}
          <strong className="text-[var(--text-primary)]">
            {filteredCards.length}
          </strong>{" "}
          lá bài
        </span>
        {(selectedFactionId !== "all" ||
          selectedPackId !== "all" ||
          diyFilter !== "all" ||
          diyModeFilter !== "all" ||
          search) && (
          <button
            type="button"
            onClick={() => {
              setSelectedFactionId("all");
              setSelectedPackId("all");
              setDiyFilter("all");
              setDiyModeFilter("all");
              setSearch("");
            }}
            className="text-[var(--accent-gold)] hover:underline cursor-pointer"
          >
            Xóa bộ lọc
          </button>
        )}
      </div>

      {/* Empty State */}
      {filteredCards.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center">
          <p className="font-serif-title text-lg font-semibold">
            Không tìm thấy lá bài phù hợp
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Thử đổi bộ lọc Thế lực / Pack hoặc thêm lá bài mới vào kho lưu trữ.
          </p>
          <Link
            href={heroMeta.newCardHref}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-neutral-950"
          >
            <Plus className="h-4 w-4" />
            {heroMeta.newCardLabel}
          </Link>
        </div>
      ) : viewMode === "grid" ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredCards.map((card) => {
            const primaryImg = getPrimaryImage(card.images);
            return (
              <Link
                key={card.id}
                href={`/cards/${card.slug}`}
                className={`group relative flex flex-col overflow-hidden rounded-xl surface-card transition-all hover:-translate-y-0.5 hover:shadow-xl ${
                  card.is_diy
                    ? "ring-1 ring-amber-500/45 hover:border-amber-400"
                    : "hover:border-[var(--accent-gold)]/60"
                }`}
              >
                {/* Faction top accent bar */}
                <div
                  className="h-1.5 w-full"
                  style={{
                    background: card.secondary_faction
                      ? `linear-gradient(90deg, ${card.faction.color_hex} 50%, ${card.secondary_faction.color_hex} 50%)`
                      : card.faction.color_hex,
                  }}
                />

                {/* Card Image Area */}
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[var(--bg-elevated)]">
                  {primaryImg ? (
                    <ProgressiveCardImage
                      src={primaryImg.url}
                      alt={card.name}
                      targetWidth={480}
                      lazy
                      accentColor={card.faction.color_hex}
                      className="h-full w-full"
                      imgClassName="group-hover:scale-105"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full flex-col items-center justify-center p-4 text-center"
                      style={{
                        background: `radial-gradient(circle at top, ${card.faction.color_hex}30, transparent 70%)`,
                      }}
                    >
                      <span
                        className="font-serif-title text-6xl font-bold opacity-20 select-none"
                        style={{ color: card.faction.color_hex }}
                      >
                        {card.faction.name_zh || card.name.slice(0, 1)}
                      </span>
                      <span className="mt-2 font-serif-title text-xl font-bold">
                        {card.name}
                      </span>
                      {card.title && (
                        <span className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {card.title}
                        </span>
                      )}
                      <span className="mt-3 inline-flex items-center gap-1 rounded-full border gold-border px-2.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        <ImageIcon className="h-3 w-3" />
                        Chưa có ảnh thẻ
                      </span>
                    </div>
                  )}

                  {/* Top-left: Faction badges */}
                  <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
                    <FactionBadge
                      faction={card.faction}
                      secondaryFaction={card.secondary_faction}
                    />
                  </div>

                  {/* Top-right: Manual Card Code / Pack Number + Quick Zoom button */}
                  <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1.5">
                    {(card.card_code || card.pack_number) && (
                      <span className="rounded-md bg-black/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300 backdrop-blur-sm">
                        {card.card_code || `#${card.pack_number}`}
                      </span>
                    )}
                    {primaryImg && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setZoomCard(card);
                        }}
                        title={`Phóng to ảnh ${card.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-black/70 text-white shadow-md backdrop-blur-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-amber-500 hover:text-neutral-950 hover:border-amber-400 transition-all cursor-zoom-in"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Bottom-left: PROMINENT DIY TAG ON CARD IMAGE! */}
                  {card.is_diy && (
                    <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md border border-amber-300/60 bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-neutral-950 shadow-lg">
                      <Sparkles className="h-3 w-3" />
                      DIY
                    </span>
                  )}

                  {/* Bottom-right: HP Overlay */}
                  {card.hp !== null && (
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-xs font-bold text-rose-400 backdrop-blur-sm">
                      <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
                      {formatHp(
                        card.hp,
                        card.hp_max,
                        card.extra_metadata?.hp_mode ?? "standard",
                        true
                      )}
                    </span>
                  )}
                </div>

                {/* Card Meta & Skill Preview */}
                <div className="flex flex-1 flex-col p-3.5">
                  <div className="min-w-0">
                    <h3 className="font-serif-title truncate text-base font-bold group-hover:text-[var(--accent-gold)] transition-colors">
                      {card.name}
                      {card.name_zh && (
                        <span className="ml-1.5 text-xs font-normal text-[var(--text-secondary)]">
                          {card.name_zh}
                        </span>
                      )}
                    </h3>
                    {card.title && (
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {card.title}
                      </p>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded bg-[var(--accent-gold-soft)] px-2 py-0.5 font-medium text-[var(--accent-gold)]">
                      {card.pack?.name}
                    </span>
                    <span className="rounded border gold-border px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)]}
                    </span>
                    {card.pack_number && (
                      <span className="rounded border gold-border px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        STT: {card.pack_number}
                      </span>
                    )}
                  </div>

                  {card.skills && card.skills.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1 border-t gold-border pt-2.5">
                      {card.skills.slice(0, 3).map((sk) => (
                        <span
                          key={sk.id}
                          className="rounded surface-elevated px-2 py-0.5 text-[11px] font-medium"
                        >
                          {sk.name}
                        </span>
                      ))}
                      {card.skills.length > 3 && (
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          +{card.skills.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="surface-card overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b gold-border bg-[var(--bg-elevated)] text-xs uppercase tracking-wider text-[var(--text-secondary)]">
                <th className="px-4 py-3">Pack / Chế độ</th>
                <th className="px-4 py-3">Mã / STT</th>
                <th className="px-4 py-3">Thế lực</th>
                <th className="px-4 py-3">Tướng &amp; Xưng hào</th>
                <th className="px-4 py-3 text-center">Máu</th>
                <th className="px-4 py-3">Kỹ năng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredCards.map((card) => (
                <tr
                  key={card.id}
                  className="hover:bg-[var(--accent-gold-soft)]/40 transition-colors"
                >
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--accent-gold)]">
                        {card.pack?.name}
                      </span>
                      {card.is_diy && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-neutral-950">
                          DIY
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)]}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                    <div>{card.card_code || "—"}</div>
                    {card.pack_number && (
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        STT: {card.pack_number}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <FactionBadge
                      faction={card.faction}
                      secondaryFaction={card.secondary_faction}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/cards/${card.slug}`}
                      className="font-serif-title font-bold hover:text-[var(--accent-gold)] transition-colors"
                    >
                      {card.name}
                      {card.name_zh && (
                        <span className="ml-1 text-xs font-normal text-[var(--text-secondary)]">
                          ({card.name_zh})
                        </span>
                      )}
                    </Link>
                    {card.title && (
                      <div className="text-xs text-[var(--text-secondary)]">
                        {card.title}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center font-semibold text-rose-400 whitespace-nowrap">
                    {formatHp(
                      card.hp,
                      card.hp_max,
                      card.extra_metadata?.hp_mode ?? "standard",
                      true
                    )}
                  </td>
                  <td className="px-4 py-3 max-w-md">
                    <div className="flex flex-wrap gap-1">
                      {(card.skills ?? []).map((s) => (
                        <span
                          key={s.id}
                          className="rounded surface-elevated px-2 py-0.5 text-xs font-medium"
                          title={s.description}
                        >
                          {s.name}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Pack Modal (available to all logged-in users!) */}
      {packModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
                {editingPack ? `Sửa Pack: ${editingPack.name}` : "Thêm Pack mới"}
              </h2>
              <button
                type="button"
                onClick={() => setPackModalOpen(false)}
                className="rounded-lg border gold-border p-1 hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {packError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{packError}</span>
              </div>
            )}

            <form onSubmit={handleSavePack} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Tên Pack *
                </label>
                <input
                  type="text"
                  required
                  value={packFormName}
                  onChange={(e) => setPackFormName(e.target.value)}
                  placeholder="vd: Âm, Lôi, Phong, Hỏa, DIY Tam Quốc..."
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Chế độ chính *
                  </label>
                  <select
                    value={packFormMode}
                    onChange={(e) =>
                      setPackFormMode(e.target.value as "guozhan" | "standard")
                    }
                    className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <option value="guozhan">Quốc Chiến</option>
                    <option value="standard">Vương Triều</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Loại bài *
                  </label>
                  <select
                    value={packFormIsDiy ? "diy" : "official"}
                    onChange={(e) => setPackFormIsDiy(e.target.value === "diy")}
                    className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <option value="official">Chính thức</option>
                    <option value="diy">DIY (Gắn tag DIY)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Mã tiền tố (tùy chọn — vd: ÂM, LÔI, DIY-GZ)
                </label>
                <input
                  type="text"
                  value={packFormPrefix}
                  onChange={(e) => setPackFormPrefix(e.target.value)}
                  placeholder="vd: LÔI"
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Mô tả ngắn (tùy chọn)
                </label>
                <textarea
                  rows={2}
                  value={packFormDesc}
                  onChange={(e) => setPackFormDesc(e.target.value)}
                  placeholder="Giới thiệu nhanh về Pack mở rộng này..."
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] p-2.5 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPackModalOpen(false)}
                  className="rounded-lg border gold-border px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingPack}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingPack && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingPack ? "Lưu thay đổi" : "Tạo Pack"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Quick Zoom Lightbox from Grid (Full Resolution) */}
      <ImageZoomLightbox
        open={Boolean(zoomCard && zoomCard.images && zoomCard.images.length > 0)}
        images={
          zoomCard?.images?.map((img) => ({
            id: img.id,
            url: img.url,
            label: img.label,
          })) ?? []
        }
        initialIndex={Math.max(
          0,
          zoomCard?.images?.findIndex((img) => img.is_primary) ?? 0
        )}
        title={zoomCard?.name ?? ""}
        subtitle={zoomCard?.title ?? null}
        cardId={zoomCard?.id}
        isAdmin={profile?.role === "admin"}
        onClose={() => setZoomCard(null)}
      />
    </div>
  );
}
