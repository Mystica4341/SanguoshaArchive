"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BadgeCheck, Heart, Link2, Sparkles } from "lucide-react";
import type { CardWithRelations, SkillTaxonomyItem } from "@/types/database";
import {
  normalizeSkillRefKey,
  type ResolvedSkillRef,
} from "@/lib/skill-link-types";
import {
  formatCardCode,
  formatDateVi,
  formatHp,
  formatPackNumber,
  GENDER_LABELS,
  getPrimaryImage,
  normalizeName,
  SKILL_TAG_DEFAULT_COLORS,
  SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS,
} from "@/lib/utils";
import { FactionBadge } from "../FactionBadge";
import { UserAvatar } from "../UserAvatar";
import { SkillTagBadge } from "../SkillTagBadge";
import { SkillDescriptionRenderer } from "./SkillDescriptionRenderer";

interface CardInfoPanelProps {
  card: CardWithRelations;
  companionCards: CardWithRelations[];
  skillTaxonomy: SkillTaxonomyItem[];
  skillRefsMap?: Record<string, ResolvedSkillRef>;
  highlightedSkillParam?: string | null;
  isVerified?: boolean;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
}

export function CardInfoPanel({
  card,
  companionCards,
  skillTaxonomy,
  skillRefsMap = {},
  highlightedSkillParam = null,
  isVerified,
  verifiedByName,
  verifiedAt,
}: CardInfoPanelProps) {
  const skillCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [highlightedSkillKey, setHighlightedSkillKey] = useState<string | null>(
    null
  );
  const highlightTimerRef = useRef<number | null>(null);

  const focusSkillByKey = (normKey: string) => {
    const el = skillCardRefs.current.get(normKey);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    setHighlightedSkillKey(normKey);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSkillKey(null);
    }, 3200);
  };

  useEffect(() => {
    if (!highlightedSkillParam) return;
    const targetKey = normalizeSkillRefKey(highlightedSkillParam);
    if (!targetKey) return;
    const timer = window.setTimeout(() => focusSkillByKey(targetKey), 140);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightedSkillParam, card.id]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);
  const effectiveVerified =
    isVerified !== undefined
      ? isVerified
      : Boolean(card.extra_metadata?.is_verified);
  const effectiveVerifiedByName =
    verifiedByName !== undefined
      ? verifiedByName
      : card.extra_metadata?.verified_by_name ?? null;
  const effectiveVerifiedAt =
    verifiedAt !== undefined
      ? verifiedAt
      : card.extra_metadata?.verified_at ?? null;
  const tagItemMap = new Map(
    skillTaxonomy.filter((t) => t.kind === "tag").map((t) => [t.name, t])
  );
  const freqItemMap = new Map(
    skillTaxonomy.filter((t) => t.kind === "frequency").map((t) => [t.name, t])
  );

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
      {/* Badges */}
      <div className="flex flex-wrap items-center gap-2">
        <FactionBadge
          faction={card.faction}
          secondaryFaction={card.secondary_faction}
          size="md"
        />
        <span className="rounded-md bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/30 px-2.5 py-1 text-xs font-semibold text-[var(--accent-gold)]">
          Pack: {card.pack?.name}
        </span>
        {card.is_diy && (
          <span className="inline-flex items-center gap-1 rounded-md diy-soft border px-2.5 py-1 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            DIY
          </span>
        )}
        {card.card_code && (
          <span className="rounded-md border gold-border px-2.5 py-1 font-mono text-xs">
            {formatCardCode(card.card_code)}
          </span>
        )}
        {card.pack_number && (
          <span className="rounded-md border gold-border px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)]">
            STT #{formatPackNumber(card.pack_number)}
          </span>
        )}
        {effectiveVerified && (
          <span
            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-400"
            title={
              effectiveVerifiedByName
                ? `Verified bởi Admin ${effectiveVerifiedByName}${
                    effectiveVerifiedAt
                      ? ` (${formatDateVi(effectiveVerifiedAt)})`
                      : ""
                  }`
                : "Verified bởi Admin"
            }
          >
            <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
            Verified
          </span>
        )}
      </div>

      {/* Name & Title */}
      <div>
        <h1 className="font-serif-title text-3xl sm:text-4xl font-bold tracking-tight">
          {card.name}
          {card.name_zh && (
            <span className="ml-2.5 text-xl font-normal text-[var(--text-secondary)]">
              {card.name_zh}
            </span>
          )}
        </h1>
        {(card.title || card.title_zh) && (
          <p className="mt-1 text-base text-[var(--accent-gold)] font-medium">
            {card.title}
            {card.title_zh && (
              <span className="ml-2 text-sm text-[var(--text-secondary)]">
                ({card.title_zh})
              </span>
            )}
          </p>
        )}
      </div>

      {/* Quick Stats Row */}
      <div className="grid grid-cols-2 gap-3 pt-2 border-t gold-border text-xs">
        <div className="rounded-xl surface-elevated p-3">
          <span className="text-[var(--text-secondary)] block">
            {card.extra_metadata?.hp_mode === "position"
              ? "Sinh lực (Chủ / Phó)"
              : "Sinh lực (Máu)"}
          </span>
          <span className="mt-1 inline-flex items-center gap-1 text-base font-bold text-rose-400">
            <Heart className="h-4 w-4 fill-rose-500 text-rose-500 shrink-0" />
            {formatHp(
              card.hp,
              card.hp_max,
              card.extra_metadata?.hp_mode ?? "standard"
            )}
          </span>
        </div>
        <div className="rounded-xl surface-elevated p-3">
          <span className="text-[var(--text-secondary)] block">Giới tính</span>
          <span className="mt-1 block text-sm font-semibold">
            {GENDER_LABELS[card.gender] ?? "Không rõ"}
          </span>
        </div>
      </div>

      {/* Skills List */}
      <div className="space-y-3 pt-2">
        <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
          Kỹ năng ({card.skills?.length ?? 0})
        </h2>
        {!card.skills || card.skills.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Chưa có thông tin kỹ năng.
          </p>
        ) : (
          <div className="space-y-3">
            {card.skills.map((sk) => {
              const skNormKey = normalizeSkillRefKey(sk.name ?? "");
              const isHighlighted =
                Boolean(skNormKey) && highlightedSkillKey === skNormKey;
              return (
              <div
                key={sk.id}
                ref={(node) => {
                  if (!skNormKey) return;
                  if (node) skillCardRefs.current.set(skNormKey, node);
                  else skillCardRefs.current.delete(skNormKey);
                }}
                className={`rounded-xl border p-4 space-y-2 transition-all duration-500 ${
                  isHighlighted
                    ? "border-rose-400 bg-rose-500/[0.12] ring-2 ring-rose-400/70 shadow-lg"
                    : "gold-border bg-[var(--bg-canvas)]"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-serif-title text-base font-bold ${
                      sk.tags?.includes("Diễn Sinh Kỹ")
                        ? "rounded-md border border-amber-400/60 bg-neutral-950 px-2 py-0.5 text-amber-300"
                        : "text-[var(--accent-gold)]"
                    }`}
                  >
                    【{sk.name}】
                  </span>
                  {sk.name_zh && (
                    <span className="text-xs text-[var(--text-secondary)]">
                      {sk.name_zh}
                    </span>
                  )}
                  {sk.frequency &&
                    (() => {
                      const fItem = freqItemMap.get(sk.frequency);
                      const isMissingFreq = freqItemMap.size > 0 && !fItem;
                      if (isMissingFreq) {
                        return (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border border-rose-500/70 bg-rose-500/20 px-2.5 py-0.5 text-xs sm:text-sm font-bold text-rose-300"
                            title={`Tần suất "${sk.frequency}" không còn tồn tại trong Admin — hãy bấm Sửa để chọn lại!`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            MISSING: {sk.frequency}
                          </span>
                        );
                      }
                      const fDesc =
                        fItem && fItem.description !== undefined
                          ? fItem.description
                          : SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[sk.frequency] ??
                            null;
                      return (
                        <SkillTagBadge
                          name={sk.frequency}
                          kind="frequency"
                          colorHex={fItem?.color_hex ?? "#10b981"}
                          description={fDesc}
                        />
                      );
                    })()}
                  {sk.tags?.map((tag) => {
                    const tItem = tagItemMap.get(tag);
                    const isMissingTag = tagItemMap.size > 0 && !tItem;
                    if (isMissingTag) {
                      return (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-500/70 bg-rose-500/20 px-2.5 py-0.5 text-xs sm:text-sm font-bold text-rose-300"
                          title={`Tag "${tag}" không còn tồn tại trong Admin — hãy bấm Sửa để cập nhật!`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          MISSING: {tag}
                        </span>
                      );
                    }
                    const tColor =
                      tItem?.color_hex ?? SKILL_TAG_DEFAULT_COLORS[tag] ?? null;
                    const tDesc =
                      tItem && tItem.description !== undefined
                        ? tItem.description
                        : SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[tag] ?? null;
                    return (
                      <SkillTagBadge
                        key={tag}
                        name={tag}
                        kind="tag"
                        colorHex={tColor}
                        description={tDesc}
                      />
                    );
                  })}
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-line">
                  <SkillDescriptionRenderer
                    description={sk.description}
                    skillRefsMap={skillRefsMap}
                    skillTaxonomy={skillTaxonomy}
                    onJumpToSelfSkill={focusSkillByKey}
                  />
                </p>
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Châu Liên (Quốc Chiến) — placed below skills */}
      <div className="rounded-xl border border-[var(--accent-secondary)]/50 bg-[var(--accent-secondary-soft)]/50 p-4 ring-1 ring-[var(--accent-secondary)]/15">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-secondary)]">
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          Châu Liên (Quốc Chiến)
        </span>
        {(() => {
          const linkedNamesNorm = new Set(
            companionCards.map((c) => normalizeName(c.name))
          );
          const fallbackList = (
            card.extra_metadata?.companion_fallback_names?.length
              ? card.extra_metadata.companion_fallback_names
              : companionCards.length === 0 && card.companion
              ? card.companion
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : []
          ).filter((n) => !linkedNamesNorm.has(normalizeName(n)));

          if (companionCards.length === 0 && fallbackList.length === 0) {
            return (
              <span className="mt-1.5 block text-sm font-semibold text-[var(--text-secondary)]">
                —
              </span>
            );
          }

          return (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {companionCards.map((comp) => {
                const cImg = getPrimaryImage(comp.images);
                return (
                  <Link
                    key={comp.id}
                    href={`/cards/${comp.slug}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-secondary)]/55 bg-[var(--bg-surface)] pl-1.5 pr-3 py-1 text-sm font-bold shadow-sm hover:border-[var(--accent-secondary)] hover:bg-[var(--accent-secondary-soft)] transition-colors"
                    title={`${comp.name} — ${comp.pack?.name} (${comp.faction?.name})`}
                  >
                    {cImg ? (
                      <img
                        src={cImg.url}
                        alt={comp.name}
                        className="h-6 w-5 rounded object-cover"
                      />
                    ) : (
                      <span
                        className="ml-1 h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: comp.faction?.color_hex }}
                      />
                    )}
                    <span className="text-[var(--accent-secondary)]">
                      {comp.name}
                    </span>
                    <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                      ({comp.pack?.name})
                    </span>
                  </Link>
                );
              })}
              {fallbackList.map((fname) => (
                <span
                  key={fname}
                  className="inline-flex items-center rounded-xl border border-dashed border-[var(--accent-secondary)]/55 bg-[var(--bg-surface)] px-3 py-1 text-sm font-semibold"
                >
                  {fname}
                </span>
              ))}
            </div>
          );
        })()}
      </div>

      {/* FAQ / Notes */}
      {card.faq_notes && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-sky-400">
            Ghi chú / FAQ Luật chơi
          </h3>
          <p className="text-sm text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
            {card.faq_notes}
          </p>
        </div>
      )}

      <div className="pt-2 border-t gold-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <span>Cập nhật lần cuối: {formatDateVi(card.updated_at)}</span>
        {card.updater && (
          <span className="inline-flex items-center gap-1.5">
            <span>Bởi:</span>
            <UserAvatar
              name={card.updater.display_name}
              avatarUrl={card.updater.avatar_url}
              size="xs"
            />
            <span className="font-medium text-[var(--text-primary)]">
              {card.updater.display_name}
            </span>
          </span>
        )}
      </div>
    </section>
  );
}
