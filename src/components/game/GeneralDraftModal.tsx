"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, Info, RotateCcw, Check } from "lucide-react";
import type { GameMode, GeneralVariant } from "@/game-engine";
import {
  FACTION_COLORS,
  FACTION_LABELS,
  canPairInGuoZhan,
} from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";

interface GeneralDraftModalProps {
  mode: GameMode;
  pool: GeneralVariant[];
  allCatalog: GeneralVariant[];
  debugMode: boolean;
  secondsLeft: number;
  alreadySubmitted: boolean;
  onSubmit: (primaryId: string, deputyId: string | null) => void;
}

interface GroupedGeneral {
  name: string;
  variants: GeneralVariant[];
}

export function GeneralDraftModal({
  mode,
  pool,
  allCatalog,
  debugMode,
  secondsLeft,
  alreadySubmitted,
  onSubmit,
}: GeneralDraftModalProps) {
  // In debug mode, allow browsing the entire official catalog as well as the dealt pool
  const [showAllInDebug, setShowAllInDebug] = useState(false);
  const sourceList = debugMode && showAllInDebug ? allCatalog : pool;

  // Group variants by general name so ⇄ switches official versions cleanly (Ref Image 1!)
  const grouped = useMemo<GroupedGeneral[]>(() => {
    const map = new Map<string, GeneralVariant[]>();
    // Include any matching variants from full catalog for every name present in sourceList
    const allowedNames = new Set(sourceList.map((g) => g.name));
    for (const g of allCatalog) {
      if (!allowedNames.has(g.name)) continue;
      const list = map.get(g.name) ?? [];
      if (!list.some((x) => x.id === g.id)) list.push(g);
      map.set(g.name, list);
    }
    return Array.from(map.entries()).map(([name, variants]) => ({
      name,
      variants,
    }));
  }, [sourceList, allCatalog]);

  const [variantIndexByName, setVariantIndexByName] = useState<
    Record<string, number>
  >({});
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [deputyId, setDeputyId] = useState<string | null>(null);
  const [inspected, setInspected] = useState<GeneralVariant | null>(null);

  const activeVariants = useMemo(
    () =>
      grouped.map((g) => {
        const idx = (variantIndexByName[g.name] ?? 0) % g.variants.length;
        return {
          group: g,
          current: g.variants[idx],
          variantCount: g.variants.length,
        };
      }),
    [grouped, variantIndexByName]
  );

  const primary = allCatalog.find((g) => g.id === primaryId) ?? null;
  const deputy = allCatalog.find((g) => g.id === deputyId) ?? null;

  const canConfirm =
    !alreadySubmitted &&
    Boolean(primary) &&
    (mode === "identity" || Boolean(deputy));

  const handleCardClick = (variant: GeneralVariant) => {
    if (alreadySubmitted) return;

    if (primaryId === variant.id) {
      setPrimaryId(null);
      setDeputyId(null);
      return;
    }
    if (deputyId === variant.id) {
      setDeputyId(null);
      return;
    }

    if (!primary) {
      setPrimaryId(variant.id);
      return;
    }

    if (mode === "identity") {
      setPrimaryId(variant.id);
      return;
    }

    if (canPairInGuoZhan(primary, variant)) {
      setDeputyId(variant.id);
    }
  };

  const cycleVariant = (name: string, variantCount: number) => {
    setVariantIndexByName((prev) => {
      const nextIdx = ((prev[name] ?? 0) + 1) % variantCount;
      return { ...prev, [name]: nextIdx };
    });
  };

  const rawCombinedHp = primary
    ? mode === "guozhan"
      ? primary.hp + (deputy?.hp ?? 0)
      : primary.hp <= 2.5
        ? Math.round(primary.hp * 2)
        : Math.floor(primary.hp)
    : 0;
  const effectiveHp = Math.max(1, Math.floor(rawCombinedHp));
  const hasHalf = mode === "guozhan" && primary && deputy && !Number.isInteger(rawCombinedHp);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-[#1a130e] text-amber-50 shadow-[0_24px_80px_rgba(0,0,0,0.9)]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-amber-500/20 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-300/75">
              {mode === "guozhan" ? "Quốc Chiến · Chọn tướng" : "Vương Triều · Chọn tướng"}
            </p>
            <h2 className="mt-0.5 text-xl font-black tracking-wide text-amber-200">
              {mode === "guozhan"
                ? "CHỌN CHỦ TƯỚNG VÀ PHÓ TƯỚNG"
                : "CHỌN VÕ TƯỚNG XUẤT CHIẾN"}
            </h2>
            <p className="mt-1 text-xs text-stone-300">
              {mode === "guozhan"
                ? "Chọn chủ tướng, rồi chọn một phó tướng còn sáng cùng thế lực. Bấm lại vào tướng để bỏ chọn. Nút ⇄ đổi sang bản khác của cùng tướng."
                : "Chọn 1 võ tướng để bắt đầu trận đấu."}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {debugMode && (
              <button
                type="button"
                onClick={() => setShowAllInDebug((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  showAllInDebug
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                    : "border-amber-500/30 bg-stone-900 text-amber-200 hover:border-amber-400"
                }`}
              >
                {showAllInDebug ? "Test: Đang mở toàn bộ kho" : "Test: Mở tự do kho tướng"}
              </button>
            )}
            <div className="rounded-lg border border-amber-400/40 bg-black/50 px-3 py-1 text-lg font-black text-amber-300">
              {secondsLeft < 0 ? "∞" : `${Math.max(0, secondsLeft)}S`}
            </div>
          </div>
        </div>

        {/* Main Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-6 lg:grid-cols-[1fr_290px]">
          {/* Left: General Pool Grid */}
          <div className="rounded-xl border border-amber-500/20 bg-black/30 p-4">
            <div className="mb-3 flex items-center justify-between text-xs text-stone-300">
              <span className="font-bold text-amber-100">Danh sách tướng được cấp</span>
              <span>{activeVariants.length} lựa chọn</span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {activeVariants.map(({ group, current, variantCount }) => {
                const isPrimary = primaryId === current.id;
                const isDeputy = deputyId === current.id;
                const isCompatible =
                  mode === "identity" ||
                  !primary ||
                  isPrimary ||
                  canPairInGuoZhan(primary, current);
                const factionColor = FACTION_COLORS[current.faction];

                return (
                  <div
                    key={group.name}
                    onClick={() => isCompatible && handleCardClick(current)}
                    className={`group relative flex h-[196px] flex-col overflow-hidden rounded-xl border transition-all ${
                      isPrimary
                        ? "border-amber-300 ring-2 ring-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.45)] cursor-pointer"
                        : isDeputy
                          ? "border-sky-300 ring-2 ring-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.45)] cursor-pointer"
                          : isCompatible
                            ? "border-amber-500/30 hover:border-amber-300/80 hover:-translate-y-0.5 cursor-pointer"
                            : "border-stone-800 opacity-30 grayscale cursor-not-allowed"
                    }`}
                  >
                    {/* Faction gradient fallback always visible behind portrait while loading */}
                    <div
                      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
                      style={{
                        background: `linear-gradient(155deg, ${factionColor}55 0%, #1d1512 65%, #0c0908 100%)`,
                      }}
                    >
                      <span className="font-serif-title text-3xl font-black text-amber-100/80">
                        {current.name.slice(0, 1)}
                      </span>
                    </div>

                    {/* Smart-cropped portrait */}
                    {current.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={current.imageUrl}
                        alt={current.name}
                        draggable={false}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                        className="relative h-full w-full object-cover object-[50%_20%]"
                      />
                    )}

                    {/* Top-Left Faction Pill (supports Dual Faction!) */}
                    <div
                      className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                      style={{ backgroundColor: `${factionColor}dd` }}
                    >
                      {FACTION_LABELS[current.faction]}
                      {current.secondaryFaction
                        ? ` · ${FACTION_LABELS[current.secondaryFaction]}`
                        : ""}
                    </div>

                    {/* Top-Right (i) & ⇄ Buttons */}
                    <div className="absolute right-1.5 top-1.5 flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspected(current);
                        }}
                        title="Xem kỹ năng tướng"
                        className="flex h-6 w-6 items-center justify-center rounded border border-amber-300/60 bg-black/75 text-amber-100 hover:bg-amber-300 hover:text-black"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                      {variantCount > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cycleVariant(group.name, variantCount);
                          }}
                          title="Đổi sang phiên bản khác của cùng tướng"
                          className="flex h-6 w-6 items-center justify-center rounded border border-sky-300/60 bg-black/75 text-sky-200 hover:bg-sky-300 hover:text-black"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Selected Ribbon */}
                    {(isPrimary || isDeputy) && (
                      <div
                        className={`absolute left-1.5 bottom-9 rounded px-1.5 py-0.5 text-[10px] font-black shadow ${
                          isPrimary
                            ? "bg-amber-400 text-black"
                            : "bg-sky-400 text-black"
                        }`}
                      >
                        {isPrimary ? "CHỦ TƯỚNG" : "PHÓ TƯỚNG"}
                      </div>
                    )}

                    {/* Bottom Name + HP */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-2 pb-1.5 pt-4">
                      <div className="flex items-end justify-between gap-1">
                        <span className="truncate text-xs font-bold text-amber-50">
                          {current.name}
                        </span>
                        <span className="shrink-0 text-[10px] font-bold text-emerald-300">
                          {current.hp}♥
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Chosen Pair Summary */}
          <div className="flex flex-col justify-between rounded-xl border border-amber-500/20 bg-black/35 p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-100">Cặp đã chọn</span>
                <span className="text-stone-400">theo đúng thứ tự</span>
              </div>

              {/* CHỦ Slot */}
              <div className="flex items-center gap-3 rounded-xl border border-amber-500/25 bg-stone-950/75 p-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs font-black text-amber-300">
                  CHỦ
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-stone-400">Chủ tướng</p>
                  <p className="truncate text-sm font-bold text-amber-50">
                    {primary ? `${primary.name} (${primary.hp}♥)` : "Chưa chọn"}
                  </p>
                </div>
              </div>

              {/* PHÓ Slot (GuoZhan) */}
              {mode === "guozhan" && (
                <div className="flex items-center gap-3 rounded-xl border border-amber-500/25 bg-stone-950/75 p-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-xs font-black text-sky-300">
                    PHÓ
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-stone-400">Phó tướng</p>
                    <p className="truncate text-sm font-bold text-amber-50">
                      {deputy ? `${deputy.name} (${deputy.hp}♥)` : "Chưa chọn"}
                    </p>
                  </div>
                </div>
              )}

              {/* Combined Stats Preview */}
              {primary && (mode === "identity" || deputy) ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-100">
                  <p className="font-bold">
                    Sinh lực vào trận:{" "}
                    <span className="text-emerald-300">{effectiveHp} HP</span>
                    {hasHalf && (
                      <span className="ml-1 text-[11px] font-normal text-stone-300">
                        ({rawCombinedHp} làm tròn xuống)
                      </span>
                    )}
                  </p>
                  {hasHalf && (
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={gameAssetUrl("hp-half.webp")}
                        alt="0.5"
                        className="h-4 w-4 object-contain"
                      />
                      Phần lẻ 0.5 chuyển thành <strong>1 [Âm Dương Ngư]</strong>!
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-stone-400">
                  Chọn đủ cặp tướng để xác định thế lực và sinh lực khởi đầu.
                </p>
              )}

              {/* Inspected General Skill Preview */}
              {inspected && (
                <div className="rounded-xl border border-amber-400/30 bg-[#241a13] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-200">
                      {inspected.name} ({FACTION_LABELS[inspected.faction]})
                    </span>
                    <span className="text-[10px] text-stone-400">
                      {inspected.packName}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {inspected.skillsMeta.map((s) => (
                      <div key={s.id}>
                        <span className="font-bold text-amber-300">【{s.name}】</span>{" "}
                        <span className="text-stone-200">{s.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {alreadySubmitted && (
              <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-center text-xs font-semibold text-emerald-200">
                Đã khóa tướng! Đang chờ các ghế khác...
              </div>
            )}
          </div>
        </div>

        {/* Footer Progress & Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-amber-500/20 bg-black/40 px-6 py-3.5">
          <div className="flex-1 min-w-[200px]">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-amber-300 transition-all duration-1000"
                style={{ width: `${Math.min(100, (secondsLeft / 60) * 100)}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-stone-400">
              Hết giờ, hệ thống sẽ tự chọn cặp tướng hợp lệ.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={alreadySubmitted}
              onClick={() => {
                setPrimaryId(null);
                setDeputyId(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-600 bg-stone-800 px-4 py-2 text-xs font-bold text-stone-200 hover:bg-stone-700 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Chọn lại
            </button>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => {
                if (primary) onSubmit(primary.id, deputy?.id ?? null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/70 bg-gradient-to-b from-amber-500 to-amber-700 px-5 py-2 text-xs font-black text-stone-950 shadow hover:from-amber-400 hover:to-amber-600 disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              Xác nhận tướng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
