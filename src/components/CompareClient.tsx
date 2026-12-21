"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ExternalLink,
  GitCompare,
  Heart,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import type { CardWithRelations, SkillTaxonomyItem } from "@/types/database";
import {
  formatHp,
  getPrimaryImage,
  SKILL_TAG_DEFAULT_COLORS,
  SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS,
} from "@/lib/utils";
import { FactionBadge } from "./FactionBadge";
import { ImageZoomLightbox } from "./ImageZoomLightbox";
import { ProgressiveCardImage } from "./ProgressiveCardImage";
import { SkillTagBadge } from "./SkillTagBadge";

interface CompareClientProps {
  cards: CardWithRelations[];
  skillTaxonomy?: SkillTaxonomyItem[];
  initialLeftSlug?: string;
  initialRightSlug?: string;
  isAdmin?: boolean;
}

export function CompareClient({
  cards,
  skillTaxonomy = [],
  initialLeftSlug,
  initialRightSlug,
  isAdmin = false,
}: CompareClientProps) {
  const tagItemMap = useMemo(
    () =>
      new Map(
        skillTaxonomy.filter((t) => t.kind === "tag").map((t) => [t.name, t])
      ),
    [skillTaxonomy]
  );
  const freqItemMap = useMemo(
    () =>
      new Map(
        skillTaxonomy
          .filter((t) => t.kind === "frequency")
          .map((t) => [t.name, t])
      ),
    [skillTaxonomy]
  );
  // Default to first two variants of the same general if available (e.g. Tào Tháo Tiêu Chuẩn vs Giới Hạn)
  const defaultPair = useMemo(() => {
    const byName = new Map<string, CardWithRelations[]>();
    for (const c of cards) {
      const list = byName.get(c.name_normalized) ?? [];
      list.push(c);
      byName.set(c.name_normalized, list);
    }
    for (const group of byName.values()) {
      if (group.length >= 2) {
        return [group[0].slug, group[1].slug] as const;
      }
    }
    return [cards[0]?.slug ?? "", cards[1]?.slug ?? ""] as const;
  }, [cards]);

  const [leftSlug, setLeftSlug] = useState(initialLeftSlug || defaultPair[0]);
  const [rightSlug, setRightSlug] = useState(initialRightSlug || defaultPair[1]);
  const [sameNameOnly, setSameNameOnly] = useState(false);
  const [zoomCard, setZoomCard] = useState<CardWithRelations | null>(null);

  const leftCard = useMemo(
    () => cards.find((c) => c.slug === leftSlug) ?? null,
    [cards, leftSlug]
  );
  const rightCard = useMemo(
    () => cards.find((c) => c.slug === rightSlug) ?? null,
    [cards, rightSlug]
  );

  // Quick list of generals that have 2+ variants
  const variantGroups = useMemo(() => {
    const map = new Map<string, CardWithRelations[]>();
    for (const c of cards) {
      const arr = map.get(c.name_normalized) ?? [];
      arr.push(c);
      map.set(c.name_normalized, arr);
    }
    return Array.from(map.values()).filter((g) => g.length >= 2);
  }, [cards]);

  const rightOptions = useMemo(() => {
    if (sameNameOnly && leftCard) {
      return cards.filter(
        (c) =>
          c.name_normalized === leftCard.name_normalized &&
          c.slug !== leftCard.slug
      );
    }
    return cards;
  }, [cards, leftCard, sameNameOnly]);

  const swapCards = () => {
    setLeftSlug(rightSlug);
    setRightSlug(leftSlug);
  };

  const renderCardColumn = (
    card: CardWithRelations | null,
    other: CardWithRelations | null
  ) => {
    if (!card) {
      return (
        <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">
          Chọn một lá bài ở trên để bắt đầu so sánh.
        </div>
      );
    }

    const img = getPrimaryImage(card.images);
    const hpDiff =
      other &&
      (other.hp !== card.hp ||
        other.hp_max !== card.hp_max ||
        (other.extra_metadata?.hp_mode ?? "standard") !==
          (card.extra_metadata?.hp_mode ?? "standard"));
    const factionDiff = other && other.faction_id !== card.faction_id;

    return (
      <div className="surface-card overflow-hidden rounded-2xl flex flex-col">
        <div
          className="h-1.5 w-full"
          style={{
            background: card.secondary_faction
              ? `linear-gradient(90deg, ${card.faction.color_hex} 50%, ${card.secondary_faction.color_hex} 50%)`
              : card.faction.color_hex,
          }}
        />
        <div className="p-5 space-y-4 flex-1">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg border gold-border bg-[var(--bg-elevated)] flex items-center justify-center">
                {img ? (
                  <button
                    type="button"
                    onClick={() => setZoomCard(card)}
                    title={`Phóng to ảnh ${card.name}`}
                    className="group relative h-full w-full cursor-zoom-in"
                  >
                    <ProgressiveCardImage
                      src={img.url}
                      alt={card.name}
                      targetWidth={480}
                      lazy={false}
                      compactError
                      accentColor={card.faction.color_hex}
                      className="h-full w-full"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ZoomIn className="h-4 w-4 text-[#bb86fc]" />
                    </span>
                  </button>
                ) : (
                  <span
                    className="font-serif-title text-2xl font-bold opacity-50"
                    style={{ color: card.faction.color_hex }}
                  >
                    {card.faction.name_zh || card.name[0]}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-gold)]">
                    {card.pack?.name}
                  </span>
                  {card.is_diy && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[var(--accent-secondary-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-secondary)]">
                      <Sparkles className="h-3 w-3" />
                      DIY
                    </span>
                  )}
                </div>
                <h2 className="font-serif-title mt-1 text-xl font-bold truncate">
                  {card.name}
                </h2>
                {card.title && (
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {card.title}
                  </p>
                )}
              </div>
            </div>

            <Link
              href={`/cards/${card.slug}`}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1.5 text-xs hover:bg-[var(--bg-elevated)]"
              title="Mở trang chi tiết"
            >
              Chi tiết
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          {/* Stats comparison */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div
              className={`rounded-lg p-2.5 border ${
                factionDiff
                  ? "border-amber-500/50 bg-amber-500/10"
                  : "gold-border bg-[var(--bg-canvas)]"
              }`}
            >
              <span className="text-[10px] uppercase text-[var(--text-secondary)] block mb-1">
                Thế lực
              </span>
              <FactionBadge
                faction={card.faction}
                secondaryFaction={card.secondary_faction}
              />
            </div>

            <div
              className={`rounded-lg p-2.5 border ${
                hpDiff
                  ? "border-amber-500/50 bg-amber-500/10"
                  : "gold-border bg-[var(--bg-canvas)]"
              }`}
            >
              <span className="text-[10px] uppercase text-[var(--text-secondary)] block mb-1">
                Thể lực (Máu)
              </span>
              <span className="inline-flex items-center gap-1 text-sm font-bold text-rose-400">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500 shrink-0" />
                {formatHp(
                  card.hp,
                  card.hp_max,
                  card.extra_metadata?.hp_mode ?? "standard"
                )}
              </span>
            </div>

            <div className="rounded-lg border gold-border bg-[var(--bg-canvas)] p-2.5">
              <span className="text-[10px] uppercase text-[var(--text-secondary)] block mb-1">
                Mã / STT
              </span>
              <span className="font-mono font-semibold">
                {card.card_code || (card.pack_number ? `#${card.pack_number}` : "—")}
              </span>
            </div>
          </div>

          {/* Skills Comparison */}
          <div className="space-y-2.5 pt-2 border-t gold-border">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">
              Kỹ năng ({card.skills?.length ?? 0})
            </h3>
            {(card.skills ?? []).map((sk) => {
              const otherSameSkill = other?.skills?.find(
                (os) => os.name.toLowerCase() === sk.name.toLowerCase()
              );
              const status = !other
                ? "neutral"
                : !otherSameSkill
                ? "unique"
                : otherSameSkill.description.trim() !== sk.description.trim()
                ? "modified"
                : "same";

              return (
                <div
                  key={sk.id}
                  className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                    status === "unique"
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : status === "modified"
                      ? "border-amber-500/40 bg-amber-500/5"
                      : "gold-border bg-[var(--bg-canvas)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-bold text-sm ${
                          sk.tags?.includes("Diễn Sinh Kỹ")
                            ? "rounded border border-amber-400/60 bg-neutral-950 px-1.5 py-0.5 text-amber-300"
                            : "text-[var(--accent-gold)]"
                        }`}
                      >
                        【{sk.name}】
                      </span>
                      {sk.frequency &&
                        (() => {
                          const fItem = freqItemMap.get(sk.frequency);
                          const fDesc =
                            fItem && fItem.description !== undefined
                              ? fItem.description
                              : SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[
                                  sk.frequency
                                ] ?? null;
                          return (
                            <SkillTagBadge
                              name={sk.frequency}
                              kind="frequency"
                              colorHex={fItem?.color_hex ?? "#10b981"}
                              description={fDesc}
                              size="xs"
                            />
                          );
                        })()}
                      {sk.tags?.map((t) => {
                        const tItem = tagItemMap.get(t);
                        const tColor =
                          tItem?.color_hex ??
                          SKILL_TAG_DEFAULT_COLORS[t] ??
                          null;
                        const tDesc =
                          tItem && tItem.description !== undefined
                            ? tItem.description
                            : SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[t] ?? null;
                        return (
                          <SkillTagBadge
                            key={t}
                            name={t}
                            kind="tag"
                            colorHex={tColor}
                            description={tDesc}
                            size="xs"
                          />
                        );
                      })}
                    </div>
                    {status === "unique" && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                        Kỹ năng riêng
                      </span>
                    )}
                    {status === "modified" && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                        Đã thay đổi hiệu ứng
                      </span>
                    )}
                  </div>
                  <p className="leading-relaxed whitespace-pre-line">
                    {sk.description}
                  </p>
                </div>
              );
            })}
          </div>

          {card.companion && (
            <div className="text-xs text-[var(--text-secondary)]">
              <strong>Châu Liên:</strong> {card.companion}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <section className="surface-card rounded-2xl p-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-gold)]/30 bg-[var(--accent-gold-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-gold)]">
          <GitCompare className="h-3.5 w-3.5" />
          Đối chiếu Biến thể &amp; Kỹ năng
        </div>
        <h1 className="font-serif-title mt-2 text-2xl sm:text-3xl font-bold">
          So Sánh Biến Thể Tướng
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Đặt 2 phiên bản cạnh nhau (vd: Tiêu Chuẩn vs Giới Hạn Đột Phá vs Quốc Chiến vs DIY) để tự động làm nổi bật điểm khác biệt về Máu, Thế lực và Kỹ năng.
        </p>

        {/* Quick Variant Groups */}
        {variantGroups.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Biến thể có sẵn:
            </span>
            {variantGroups.map((group) => (
              <button
                key={group[0].name_normalized}
                type="button"
                onClick={() => {
                  setLeftSlug(group[0].slug);
                  setRightSlug(group[1].slug);
                }}
                className="rounded-full border gold-border bg-[var(--bg-canvas)] px-3 py-1 text-xs font-medium hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] cursor-pointer transition-colors"
              >
                {group[0].name} ({group.length} bản)
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Selectors */}
      <section className="surface-card rounded-2xl p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-11 items-end">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Lá bài bên trái
            </label>
            <select
              value={leftSlug}
              onChange={(e) => setLeftSlug(e.target.value)}
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            >
              {cards.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name} — {c.pack?.name} {c.is_diy ? "[DIY]" : ""}{" "}
                  {c.card_code ? `(${c.card_code})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={swapCards}
              className="flex h-10 w-10 items-center justify-center rounded-lg border gold-border hover:bg-[var(--accent-gold-soft)] cursor-pointer"
              title="Đổi vị trí 2 lá bài"
            >
              <ArrowLeftRight className="h-4 w-4 text-[var(--accent-gold)]" />
            </button>
          </div>

          <div className="md:col-span-5">
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Lá bài bên phải
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--accent-gold)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sameNameOnly}
                  onChange={(e) => setSameNameOnly(e.target.checked)}
                />
                Chỉ lọc biến thể cùng tên
              </label>
            </div>
            <select
              value={rightSlug}
              onChange={(e) => setRightSlug(e.target.value)}
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            >
              <option value="">-- Chọn lá bài --</option>
              {rightOptions.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name} — {c.pack?.name} {c.is_diy ? "[DIY]" : ""}{" "}
                  {c.card_code ? `(${c.card_code})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Side-by-side comparison grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {renderCardColumn(leftCard, rightCard)}
        {renderCardColumn(rightCard, leftCard)}
      </div>

      {/* Interactive Zoom Lightbox */}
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
        isAdmin={isAdmin}
        onClose={() => setZoomCard(null)}
      />
    </div>
  );
}
