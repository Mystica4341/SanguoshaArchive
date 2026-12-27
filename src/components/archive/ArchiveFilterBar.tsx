"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buildLoginHref } from "@/lib/auth-redirect";
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  ChevronDown,
  Edit3,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  Table as TableIcon,
  X,
} from "lucide-react";
import type {
  CardWithRelations,
  Faction,
  Pack,
  Profile,
} from "@/types/database";
import {
  GAME_MODE_LABELS,
  getEffectiveGameMode,
  normalizeName,
} from "@/lib/utils";

interface ArchiveFilterBarProps {
  mode: "guozhan" | "standard" | "diy";
  initialCards: CardWithRelations[];
  scopedCards: CardWithRelations[];
  factions: Faction[];
  factionCounts: Record<string, number>;
  officialPacks: Pack[];
  diyPacks: Pack[];
  packCardCounts: Record<string, number>;
  selectedPackObj: Pack | null;
  canEditSelectedPack: boolean;
  diyFilter: "all" | "official" | "diy";
  setDiyFilter: (v: "all" | "official" | "diy") => void;
  diyModeFilter: "all" | "guozhan" | "standard";
  setDiyModeFilter: (v: "all" | "guozhan" | "standard") => void;
  verifiedFilter: "all" | "verified" | "unverified";
  setVerifiedFilter: (v: "all" | "verified" | "unverified") => void;
  verifiedCounts: { verified: number; unverified: number };
  onlyErrors: boolean;
  setOnlyErrors: (v: boolean) => void;
  errorCardsCount: number;
  selectedFactionId: string;
  setSelectedFactionId: (v: string) => void;
  selectedPackId: string;
  setSelectedPackId: (v: string) => void;
  search: string;
  setSearch: (v: string) => void;
  sortBy: "pack_number" | "name" | "updated_at";
  setSortBy: (v: "pack_number" | "name" | "updated_at") => void;
  viewMode: "grid" | "table";
  setViewMode: (v: "grid" | "table") => void;
  profile: Profile | null;
  onOpenCreatePack: (forceIsDiy?: boolean) => void;
  onOpenEditPack: (pack: Pack) => void;
}

export function ArchiveFilterBar({
  mode,
  initialCards,
  scopedCards,
  factions,
  factionCounts,
  officialPacks,
  diyPacks,
  packCardCounts,
  selectedPackObj,
  canEditSelectedPack,
  diyFilter,
  setDiyFilter,
  diyModeFilter,
  setDiyModeFilter,
  verifiedFilter,
  setVerifiedFilter,
  verifiedCounts,
  onlyErrors,
  setOnlyErrors,
  errorCardsCount,
  selectedFactionId,
  setSelectedFactionId,
  selectedPackId,
  setSelectedPackId,
  search,
  setSearch,
  sortBy,
  setSortBy,
  viewMode,
  setViewMode,
  profile,
  onOpenCreatePack,
  onOpenEditPack,
}: ArchiveFilterBarProps) {
  const isDiyTab = mode === "diy";
  const pathname = usePathname();
  const loginHref = buildLoginHref(pathname);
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

  const filteredDiyPacks = useMemo(() => {
    const q = normalizeName(diyPackSearch);
    if (!q) return diyPacks;
    return diyPacks.filter((p) =>
      normalizeName(
        `${p.name} ${p.code_prefix ?? ""} ${p.description ?? ""}`
      ).includes(q)
    );
  }, [diyPacks, diyPackSearch]);

  return (
    <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Level 1: Official vs DIY OR Quốc Chiến vs Vương Triều */}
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
                    ? "diy-solid"
                    : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
            {errorCardsCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyErrors(!onlyErrors)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  onlyErrors
                    ? "bg-rose-600 text-white shadow-sm"
                    : "border border-rose-500/50 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                }`}
                title="Chỉ hiển thị những lá bài đang bị phát hiện lỗi"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Có lỗi ({errorCardsCount})
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
              Phân loại:
            </span>
            {(
              [
                { key: "all", label: `Tất cả (${initialCards.length})` },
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
                      ? "diy-solid"
                      : "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                    : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
            {errorCardsCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyErrors(!onlyErrors)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  onlyErrors
                    ? "bg-rose-600 text-white shadow-sm"
                    : "border border-rose-500/50 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                }`}
                title="Chỉ hiển thị những lá bài đang bị phát hiện lỗi"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Có lỗi ({errorCardsCount})
              </button>
            )}
          </div>
        )}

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
            href="/standard"
            className={`rounded-md px-2.5 py-1 font-medium ${
              mode === "standard"
                ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Vương Triều
          </Link>
        </div>
      </div>

      {/* Admin-only Verification Filter */}
      {profile?.role === "admin" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-emerald-400 mr-1">
            <BadgeCheck className="h-3.5 w-3.5" />
            Verify (Admin):
          </span>
          {(
            [
              {
                key: "all",
                label: `Tất cả (${scopedCards.length})`,
              },
              {
                key: "verified",
                label: `Verified (${verifiedCounts.verified})`,
              },
              {
                key: "unverified",
                label: `Unverified (${verifiedCounts.unverified})`,
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setVerifiedFilter(opt.key)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                verifiedFilter === opt.key
                  ? opt.key === "verified"
                    ? "bg-emerald-500 text-neutral-950"
                    : opt.key === "unverified"
                    ? "bg-rose-400 text-neutral-950"
                    : "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Level 2: Factions Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
          Thế lực:
        </span>
        <button
          type="button"
          onClick={() => setSelectedFactionId("all")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
            selectedFactionId === "all"
              ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] shadow-sm"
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

      {/* Search + DIY Pack Popover + Sort + View Toggle */}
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

        {/* Dedicated Searchable DIY Pack Popover */}
        <div className="md:col-span-3 relative" ref={diyPopoverRef}>
          {isDiyTab || diyFilter !== "official" ? (
            <>
              <button
                type="button"
                onClick={() => setDiyPopoverOpen((v) => !v)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedPackObj?.is_diy
                    ? "diy-soft"
                    : "border-[var(--accent-secondary)]/35 bg-[var(--bg-canvas)] text-[var(--accent-secondary)] hover:border-[var(--accent-secondary)]"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-secondary)]" />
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
                <div className="absolute left-0 right-0 sm:w-80 z-30 mt-2 rounded-xl surface-card shadow-2xl border border-[var(--accent-secondary)]/40 overflow-hidden">
                  <div className="p-2.5 border-b gold-border bg-[var(--bg-elevated)]/60">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <input
                        type="text"
                        value={diyPackSearch}
                        onChange={(e) => setDiyPackSearch(e.target.value)}
                        placeholder="Tìm Pack DIY theo tên, mã..."
                        className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs focus:border-[var(--accent-secondary)] focus:outline-none"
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
                          ? "bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)] font-semibold"
                          : "hover:bg-[var(--bg-elevated)]"
                      }`}
                    >
                      <span>Tất cả Pack DIY ({diyPacks.length})</span>
                      {selectedPackId === "all" && (
                        <Check className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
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
                                ? "bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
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
                                  <Sparkles className="h-3 w-3 shrink-0 text-[var(--accent-secondary)]" />
                                  <span className="font-semibold truncate">
                                    {p.name}
                                  </span>
                                </div>
                                {p.code_prefix && (
                                  <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                                    [{p.code_prefix}] •{" "}
                                    {
                                      GAME_MODE_LABELS[
                                        getEffectiveGameMode(p.game_mode)
                                      ]
                                    }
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
                                  onOpenEditPack(p);
                                }}
                                className="shrink-0 rounded p-1 text-[var(--text-secondary)] hover:text-[var(--accent-secondary)] cursor-pointer"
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
                        onClick={() => {
                          setDiyPopoverOpen(false);
                          onOpenCreatePack(true);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg diy-solid py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Thêm Pack DIY mới
                      </button>
                    ) : (
                      <Link
                        href={loginHref}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border gold-border py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--accent-secondary)]"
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
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold"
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
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <TableIcon className="h-3.5 w-3.5" />
            Bảng
          </button>
        </div>
      </div>

      {/* Level 3: Official Pack Chips */}
      {!isDiyTab && diyFilter !== "diy" && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] shrink-0 mr-1">
            Pack chính thức:
          </span>
          <button
            type="button"
            onClick={() => setSelectedPackId("all")}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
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
                className={`inline-flex items-center gap-1 shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold"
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
                onClick={() => onOpenCreatePack(false)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--accent-gold)]/60 bg-[var(--accent-gold-soft)]/50 px-3 py-1 text-xs font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm Pack
              </button>
              {canEditSelectedPack &&
                selectedPackObj &&
                !selectedPackObj.is_diy && (
                  <button
                    type="button"
                    onClick={() => onOpenEditPack(selectedPackObj)}
                    className="inline-flex items-center gap-1 rounded-full border gold-border px-3 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                    title="Chỉnh sửa Pack do bạn tạo"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Sửa Pack này
                  </button>
                )}
            </div>
          ) : (
            <Link
              href={loginHref}
              className="ml-1 inline-flex items-center gap-1 rounded-full border border-dashed gold-border px-3 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Đăng nhập để thêm Pack
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
