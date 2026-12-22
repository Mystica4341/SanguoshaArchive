"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Crown,
  Download,
  Plus,
  ScanText,
  Sparkles,
  Swords,
} from "lucide-react";
import type {
  CardWithRelations,
  Faction,
  Pack,
  Profile,
} from "@/types/database";
import {
  getActiveCardErrors,
  type CardErrorItem,
} from "@/lib/card-error-types";
import {
  getEffectiveGameMode,
  naturalCompare,
  normalizeName,
} from "@/lib/utils";
import { ImageZoomLightbox } from "./ImageZoomLightbox";
import { ArchiveFilterBar } from "./archive/ArchiveFilterBar";
import { ArchiveCardGrid } from "./archive/ArchiveCardGrid";
import { ArchiveCardTable } from "./archive/ArchiveCardTable";
import { PackEditorModal } from "./archive/PackEditorModal";

interface ArchiveBrowserProps {
  mode: "guozhan" | "standard" | "diy";
  initialCards: CardWithRelations[];
  factions: Faction[];
  initialPacks: Pack[];
  profile: Profile | null;
  cardErrorsMap?: Record<string, CardErrorItem[]>;
}

export function ArchiveBrowser({
  mode,
  initialCards,
  factions,
  initialPacks,
  profile,
  cardErrorsMap = {},
}: ArchiveBrowserProps) {
  const router = useRouter();
  const [packs, setPacks] = useState<Pack[]>(initialPacks);
  const [errorsMap, setErrorsMap] =
    useState<Record<string, CardErrorItem[]>>(cardErrorsMap);

  useEffect(() => {
    setErrorsMap(cardErrorsMap);
  }, [cardErrorsMap]);

  const handleToggleCardError = useCallback(
    async (
      cardId: string,
      action: "ignore" | "restore" | "restore_all",
      errorKey?: string
    ): Promise<boolean> => {
      const previous = errorsMap[cardId] ?? [];
      setErrorsMap((prev) => {
        const list = prev[cardId] ?? [];
        const updated = list.map((item) => {
          if (action === "restore_all") {
            return { ...item, ignored: false };
          }
          if (item.key === errorKey && item.dismissible) {
            return { ...item, ignored: action === "ignore" };
          }
          return item;
        });
        return { ...prev, [cardId]: updated };
      });

      try {
        const res = await fetch(`/api/cards/${cardId}/ignored-errors`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, errorKey }),
        });
        if (!res.ok) {
          setErrorsMap((prev) => ({ ...prev, [cardId]: previous }));
          return false;
        }
        router.refresh();
        return true;
      } catch {
        setErrorsMap((prev) => ({ ...prev, [cardId]: previous }));
        return false;
      }
    },
    [errorsMap, router]
  );

  const [diyFilter, setDiyFilter] = useState<"all" | "official" | "diy">("all");
  const [diyModeFilter, setDiyModeFilter] = useState<
    "all" | "guozhan" | "standard"
  >("all");
  const [verifiedFilter, setVerifiedFilter] = useState<
    "all" | "verified" | "unverified"
  >("all");
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [selectedFactionId, setSelectedFactionId] = useState<string>("all");
  const [selectedPackId, setSelectedPackId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"pack_number" | "name" | "updated_at">(
    "pack_number"
  );
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [zoomCard, setZoomCard] = useState<CardWithRelations | null>(null);

  const [packModalOpen, setPackModalOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<Pack | null>(null);
  const [modalDefaultIsDiy, setModalDefaultIsDiy] = useState(mode === "diy");

  const isDiyTab = mode === "diy";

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

  const packCardCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of initialCards) {
      counts[c.pack_id] = (counts[c.pack_id] ?? 0) + 1;
    }
    return counts;
  }, [initialCards]);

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

  const verifiedCounts = useMemo(() => {
    let verified = 0;
    let unverified = 0;
    for (const c of scopedCards) {
      if (c.extra_metadata?.is_verified) verified += 1;
      else unverified += 1;
    }
    return { verified, unverified };
  }, [scopedCards]);

  const errorCardsCount = useMemo(() => {
    let count = 0;
    for (const c of scopedCards) {
      if (getActiveCardErrors(errorsMap[c.id] ?? []).length > 0) count += 1;
    }
    return count;
  }, [scopedCards, errorsMap]);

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
      if (onlyErrors && getActiveCardErrors(errorsMap[card.id] ?? []).length === 0) {
        return false;
      }
      if (profile?.role === "admin") {
        if (verifiedFilter === "verified" && !card.extra_metadata?.is_verified) {
          return false;
        }
        if (
          verifiedFilter === "unverified" &&
          card.extra_metadata?.is_verified
        ) {
          return false;
        }
      }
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
        const rawHay =
          `${card.name_zh ?? ""} ${card.title_zh ?? ""} ${card.card_code ?? ""}`.toLowerCase();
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
  }, [
    scopedCards,
    onlyErrors,
    errorsMap,
    profile?.role,
    verifiedFilter,
    selectedFactionId,
    selectedPackId,
    search,
    sortBy,
  ]);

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
    setModalDefaultIsDiy(
      typeof forceIsDiy === "boolean"
        ? forceIsDiy
        : isDiyTab || diyFilter === "diy"
    );
    setPackModalOpen(true);
  };

  const openEditPackModal = (pack: Pack) => {
    setEditingPack(pack);
    setModalDefaultIsDiy(pack.is_diy);
    setPackModalOpen(true);
  };

  const heroMeta = {
    guozhan: {
      icon: Swords,
      title: "Quốc Chiến",
      newCardHref: "/cards/new?mode=guozhan",
      newCardLabel: "Thêm tướng",
    },
    standard: {
      icon: Crown,
      title: "Vương Triều",
      newCardHref: "/cards/new?mode=standard",
      newCardLabel: "Thêm tướng",
    },
    diy: {
      icon: Sparkles,
      title: "DIY",
      newCardHref: "/cards/new?diy=1",
      newCardLabel: "Thêm bài",
    },
  }[mode];

  const HeroIcon = heroMeta.icon;
  const modalDefaultMode: "guozhan" | "standard" =
    mode === "standard"
      ? "standard"
      : mode === "diy" && diyModeFilter === "standard"
      ? "standard"
      : "guozhan";

  return (
    <div className="space-y-6">
      {/* Minimal Header */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl surface-card px-5 py-4">
        <div className="flex items-center gap-2.5">
          <HeroIcon className="h-5 w-5 text-[var(--accent-gold)] shrink-0" />
          <h1 className="font-serif-title text-xl sm:text-2xl font-bold tracking-tight">
            {heroMeta.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={heroMeta.newCardHref}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 transition-opacity"
          >
            <Plus className="h-4 w-4" />
            {heroMeta.newCardLabel}
          </Link>
          <Link
            href="/ocr"
            className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-2 text-xs font-medium hover:bg-[var(--accent-gold-soft)] transition-colors"
          >
            <ScanText className="h-4 w-4 text-[var(--accent-gold)]" />
            OCR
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
      </section>

      <ArchiveFilterBar
        mode={mode}
        initialCards={initialCards}
        scopedCards={scopedCards}
        factions={factions}
        factionCounts={factionCounts}
        officialPacks={officialPacks}
        diyPacks={diyPacks}
        packCardCounts={packCardCounts}
        selectedPackObj={selectedPackObj}
        canEditSelectedPack={canEditSelectedPack}
        diyFilter={diyFilter}
        setDiyFilter={setDiyFilter}
        diyModeFilter={diyModeFilter}
        setDiyModeFilter={setDiyModeFilter}
        verifiedFilter={verifiedFilter}
        setVerifiedFilter={setVerifiedFilter}
        verifiedCounts={verifiedCounts}
        onlyErrors={onlyErrors}
        setOnlyErrors={setOnlyErrors}
        errorCardsCount={errorCardsCount}
        selectedFactionId={selectedFactionId}
        setSelectedFactionId={setSelectedFactionId}
        selectedPackId={selectedPackId}
        setSelectedPackId={setSelectedPackId}
        search={search}
        setSearch={setSearch}
        sortBy={sortBy}
        setSortBy={setSortBy}
        viewMode={viewMode}
        setViewMode={setViewMode}
        profile={profile}
        onOpenCreatePack={openCreatePackModal}
        onOpenEditPack={openEditPackModal}
      />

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
          verifiedFilter !== "all" ||
          onlyErrors ||
          search) && (
          <button
            type="button"
            onClick={() => {
              setSelectedFactionId("all");
              setSelectedPackId("all");
              setDiyFilter("all");
              setDiyModeFilter("all");
              setVerifiedFilter("all");
              setOnlyErrors(false);
              setSearch("");
            }}
            className="text-[var(--accent-gold)] hover:underline cursor-pointer"
          >
            Xóa bộ lọc
          </button>
        )}
      </div>

      {/* Results View */}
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
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)]"
          >
            <Plus className="h-4 w-4" />
            {heroMeta.newCardLabel}
          </Link>
        </div>
      ) : viewMode === "grid" ? (
        <ArchiveCardGrid
          cards={filteredCards}
          onZoomCard={setZoomCard}
          cardErrorsMap={errorsMap}
          profile={profile}
          onToggleCardError={handleToggleCardError}
        />
      ) : (
        <ArchiveCardTable
          cards={filteredCards}
          cardErrorsMap={errorsMap}
        />
      )}

      <PackEditorModal
        open={packModalOpen}
        editingPack={editingPack}
        defaultMode={modalDefaultMode}
        defaultIsDiy={modalDefaultIsDiy}
        onClose={() => setPackModalOpen(false)}
        onSaved={(saved, isNew) => {
          if (isNew) {
            setPacks((prev) => [...prev, saved]);
            setSelectedPackId(saved.id);
          } else {
            setPacks((prev) =>
              prev.map((p) => (p.id === saved.id ? saved : p))
            );
          }
          router.refresh();
        }}
      />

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
