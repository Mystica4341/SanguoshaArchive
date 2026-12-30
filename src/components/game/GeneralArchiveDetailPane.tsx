"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BadgeCheck,
  ExternalLink,
  Heart,
  Link2,
  Sparkles,
  Volume2,
  Wrench,
} from "lucide-react";
import type { GeneralVariant } from "@/game-engine";
import {
  CLASSIC_COMPANION_PAIRS,
  FACTION_COLORS,
  FACTION_LABELS,
} from "@/game-engine";
import type { SkillTaxonomyItem } from "@/types/database";
import {
  formatCardCode,
  formatHp,
  formatPackNumber,
  GENDER_LABELS,
  SKILL_TAG_DEFAULT_COLORS,
  SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS,
} from "@/lib/utils";
import {
  normalizeSkillRefKey,
  type ResolvedSkillRef,
} from "@/lib/skill-link-types";
import { SkillTagBadge } from "@/components/SkillTagBadge";
import { SkillDescriptionRenderer } from "@/components/card-detail/SkillDescriptionRenderer";
import { gameAudio } from "@/lib/game-audio";

interface GeneralArchiveDetailPaneProps {
  general: GeneralVariant;
  allGenerals?: GeneralVariant[];
  skillTaxonomy?: SkillTaxonomyItem[];
  isAdmin?: boolean;
  /** Show Game voice preview buttons (always Game-only, never shown on Archive pages) */
  showVoicePreview?: boolean;
  onSelectGeneralName?: (name: string) => void;
  onCodeSkill?: (skill: {
    name: string;
    description: string;
    tags?: string[];
  }) => void;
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
  if (gen.companionNames !== undefined) {
    return Array.from(new Set(gen.companionNames.filter(Boolean)));
  }
  const set = new Set<string>();
  const normSelf = normalizeText(gen.name);
  for (const [a, b] of CLASSIC_COMPANION_PAIRS) {
    if (normalizeText(a) === normSelf) set.add(b);
    if (normalizeText(b) === normSelf) set.add(a);
  }
  return Array.from(set);
}

export function GeneralArchiveDetailPane({
  general,
  allGenerals = [],
  skillTaxonomy = [],
  isAdmin = false,
  showVoicePreview = true,
  onSelectGeneralName,
  onCodeSkill,
}: GeneralArchiveDetailPaneProps) {
  const skillRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);

  const { tagItemMap, freqItemMap } = useMemo(() => {
    const tMap = new Map<string, SkillTaxonomyItem>();
    const fMap = new Map<string, SkillTaxonomyItem>();
    for (const item of skillTaxonomy) {
      if (item.kind === "tag") tMap.set(item.name, item);
      else if (item.kind === "frequency") fMap.set(item.name, item);
    }
    return { tagItemMap: tMap, freqItemMap: fMap };
  }, [skillTaxonomy]);

  // Build self-skill lookup map so »Skill« references jump smoothly inside this general
  const selfSkillRefsMap = useMemo<Record<string, ResolvedSkillRef>>(() => {
    const map: Record<string, ResolvedSkillRef> = {};
    for (const sk of general.skillsMeta) {
      const k = normalizeSkillRefKey(sk.name);
      if (!k) continue;
      map[k] = {
        refName: sk.name,
        normalizedKey: k,
        isSelf: true,
        skillName: sk.name,
        skillNameZh: sk.nameZh ?? null,
        skillTags: sk.tags ?? [],
        skillFrequency: sk.frequency ?? null,
        skillDescription: sk.description,
        targetCardId: general.archiveCardId ?? general.id,
        targetCardSlug: general.archiveSlug ?? "",
        targetCardName: general.name,
        targetPackName: general.packName ?? null,
        targetFactionName: FACTION_LABELS[general.faction],
        targetFactionColor: FACTION_COLORS[general.faction],
        targetIsDiy: Boolean(general.isDiy),
        isPinned: false,
      };
    }
    return map;
  }, [general]);

  const focusSkillByKey = (normKey: string) => {
    const el = skillRefs.current.get(normKey);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedKey(normKey);
    window.setTimeout(() => setHighlightedKey(null), 2600);
  };

  const companions = useMemo(
    () => getCompanionsForGeneral(general),
    [general]
  );
  const fColor = FACTION_COLORS[general.faction];
  const secColor = general.secondaryFaction
    ? FACTION_COLORS[general.secondaryFaction]
    : null;
  const uncodedCount = general.skillsMeta.filter(
    (s) => s.isCoded === false
  ).length;

  return (
    <div className="space-y-4">
      {/* Top Archive-style Metadata Badges */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold text-white shadow-sm"
          style={{
            background: secColor
              ? `linear-gradient(90deg, ${fColor} 0%, ${fColor} 48%, ${secColor} 52%, ${secColor} 100%)`
              : fColor,
          }}
        >
          {FACTION_LABELS[general.faction]}
          {general.secondaryFaction
            ? ` / ${FACTION_LABELS[general.secondaryFaction]}`
            : ""}
        </span>

        {general.packName && (
          <span className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
            Pack: {general.packName}
          </span>
        )}

        {general.isDiy && (
          <span className="inline-flex items-center gap-1 rounded-md border border-fuchsia-400/45 bg-fuchsia-500/15 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-200">
            <Sparkles className="h-3 w-3" />
            DIY
          </span>
        )}

        {general.cardCode && (
          <span className="rounded-md border border-amber-500/35 bg-black/40 px-2 py-0.5 font-mono text-[11px] text-amber-100">
            {formatCardCode(general.cardCode)}
          </span>
        )}

        {general.packNumber && (
          <span className="rounded-md border border-amber-500/30 bg-black/35 px-2 py-0.5 font-mono text-[11px] text-stone-300">
            STT #{formatPackNumber(general.packNumber)}
          </span>
        )}

        {general.isVerified && (
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
            <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
            Verified
          </span>
        )}

        {uncodedCount > 0 && (
          <span
            className="inline-flex items-center gap-1 rounded-md border border-amber-400/65 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200"
            title={
              general.allowIncompletePlay
                ? "Tướng có kỹ năng chưa code nhưng đang bật cho chơi thử"
                : "Tướng có kỹ năng chưa code bên Game — tạm ẩn khỏi chia tướng vào trận"
            }
          >
            <AlertTriangle className="h-3 w-3 shrink-0" />
            {uncodedCount} kỹ năng chưa code
          </span>
        )}
      </div>

      {/* Portrait + Name / Title (Archive style) */}
      <div className="flex items-start gap-3.5">
        <div
          className="relative h-[156px] w-[116px] shrink-0 overflow-hidden rounded-xl border-2 border-amber-300/55 shadow-lg"
          style={{
            background: `linear-gradient(155deg, ${fColor}55 0%, #1d1512 70%, #0c0908 100%)`,
          }}
        >
          {general.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={general.imageUrl}
              alt={general.name}
              className="h-full w-full object-cover object-[50%_20%]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-serif-title text-4xl font-black text-amber-100/75">
              {general.name.slice(0, 1)}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h3 className="font-serif-title text-2xl font-bold leading-tight tracking-tight text-amber-50">
              {general.name}
              {general.nameZh && (
                <span className="ml-2 text-sm font-normal text-stone-400">
                  {general.nameZh}
                </span>
              )}
            </h3>
            {(general.title || general.titleZh) && (
              <p className="mt-0.5 text-sm font-medium text-amber-300">
                {general.title}
                {general.titleZh && (
                  <span className="ml-1.5 text-xs text-stone-400">
                    ({general.titleZh})
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Quick Stats Row (matches Archive CardInfoPanel 2-col cards) */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-amber-500/20 bg-black/40 px-2.5 py-1.5">
              <span className="block text-[10px] text-stone-400">
                Sinh lực (Máu)
              </span>
              <span className="mt-0.5 inline-flex items-center gap-1 text-sm font-bold text-rose-400">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500 shrink-0" />
                {formatHp(general.hp, general.hpMax ?? general.hp, "standard")}
              </span>
            </div>
            <div className="rounded-lg border border-amber-500/20 bg-black/40 px-2.5 py-1.5">
              <span className="block text-[10px] text-stone-400">
                Giới tính
              </span>
              <span className="mt-0.5 block text-sm font-semibold text-stone-100">
                {GENDER_LABELS[general.gender] ?? "Không rõ"}
              </span>
            </div>
          </div>

          {/* Action Links: Voice Preview (Game-only) + Open on Archive */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {showVoicePreview && (
              <button
                type="button"
                onClick={() => {
                  gameAudio.unlock();
                  gameAudio.playDeath(general.id);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-stone-600/80 bg-stone-900/90 px-2 py-1 text-[11px] font-bold text-stone-200 transition-colors hover:border-amber-400 hover:text-amber-200"
              >
                <Volume2 className="h-3 w-3 text-amber-300" />
                Lời tử trận
              </button>
            )}
            {general.archiveSlug && (
              <Link
                href={`/cards/${general.archiveSlug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-sky-400/45 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-200 transition-colors hover:bg-sky-500/25"
              >
                <ExternalLink className="h-3 w-3" />
                Xem trên Archive
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Skills List (Archive CardInfoPanel layout + SkillTagBadge + SkillDescriptionRenderer Tooltips!) */}
      <div className="space-y-2.5 border-t border-amber-500/20 pt-3.5">
        <h4 className="font-serif-title text-base font-bold text-amber-300">
          Kỹ năng ({general.skillsMeta.length})
        </h4>
        {general.skillsMeta.length === 0 ? (
          <p className="text-xs text-stone-400">Chưa có thông tin kỹ năng.</p>
        ) : (
          <div className="space-y-2.5">
            {general.skillsMeta.map((sk) => {
              const skNormKey = normalizeSkillRefKey(sk.name);
              const isHighlighted =
                Boolean(skNormKey) && highlightedKey === skNormKey;
              const uncoded = sk.isCoded === false;
              const isDeriv = sk.tags?.includes("Diễn Sinh Kỹ");

              return (
                <div
                  key={`${sk.id}_${sk.name}`}
                  ref={(node) => {
                    if (!skNormKey) return;
                    if (node) skillRefs.current.set(skNormKey, node);
                    else skillRefs.current.delete(skNormKey);
                  }}
                  className={`rounded-xl border p-3.5 space-y-2 transition-all duration-300 ${
                    isHighlighted
                      ? "border-rose-400 bg-rose-500/15 ring-2 ring-rose-400/60"
                      : uncoded
                        ? "border-amber-500/45 bg-amber-950/20"
                        : "border-amber-500/25 bg-black/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-serif-title text-sm font-bold ${
                          isDeriv
                            ? "rounded-md border border-amber-400/60 bg-neutral-950 px-1.5 py-0.5 text-amber-300"
                            : "text-amber-300"
                        }`}
                      >
                        【{sk.name}】
                      </span>
                      {sk.nameZh && (
                        <span className="text-[11px] text-stone-400">
                          {sk.nameZh}
                        </span>
                      )}

                      {/* Archive Frequency Badge with Tooltip */}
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
                            />
                          );
                        })()}

                      {/* Archive Tag Badges with Exact Taxonomy Colors & Tooltips */}
                      {sk.tags?.map((tag) => {
                        const tItem = tagItemMap.get(tag);
                        const tColor =
                          tItem?.color_hex ??
                          SKILL_TAG_DEFAULT_COLORS[tag] ??
                          null;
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

                      {/* Game-Only Warning Badge when Skill is NOT yet coded in Engine */}
                      {uncoded && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-amber-400/75 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-bold text-amber-200"
                          title="Kỹ năng này đã đồng bộ từ Archive nhưng chưa được code logic trong Game Engine"
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          Chưa code
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {uncoded && isAdmin && (
                        onCodeSkill ? (
                          <button
                            type="button"
                            onClick={() =>
                              onCodeSkill({
                                name: sk.name,
                                description: sk.description,
                                tags: sk.tags,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                          >
                            <Wrench className="h-3 w-3" />
                            Code ngay
                          </button>
                        ) : (
                          <Link
                            href="/play/studio"
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                          >
                            <Wrench className="h-3 w-3" />
                            Mở Studio
                          </Link>
                        )
                      )}
                      {showVoicePreview && !uncoded && (
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.unlock();
                            gameAudio.playSkill(sk.id);
                          }}
                          title={`Nghe thử lồng tiếng kỹ năng ${sk.name}`}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-200 transition-colors hover:bg-amber-400 hover:text-black"
                        >
                          <Volume2 className="h-3 w-3" />
                          Nghe
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs sm:text-[13px] leading-relaxed text-stone-100 whitespace-pre-line">
                    <SkillDescriptionRenderer
                      description={sk.description}
                      skillRefsMap={selfSkillRefsMap}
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

      {/* Châu Liên (Quốc Chiến) — placed below skills just like Archive */}
      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          Châu Liên (Quốc Chiến)
        </span>
        {companions.length === 0 ? (
          <span className="mt-1 block text-xs font-semibold text-stone-400">
            —
          </span>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {companions.map((comp) => {
              const found = allGenerals.find(
                (g) => normalizeText(g.name) === normalizeText(comp)
              );
              return (
                <button
                  key={comp}
                  type="button"
                  disabled={!found || !onSelectGeneralName}
                  onClick={() => {
                    if (found && onSelectGeneralName) {
                      onSelectGeneralName(found.name);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                    found && onSelectGeneralName
                      ? "border-amber-400/55 bg-black/50 text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                      : "border-stone-700 bg-black/30 text-stone-400 cursor-default"
                  }`}
                >
                  {found?.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={found.imageUrl}
                      alt={comp}
                      className="h-5 w-5 rounded-md object-cover object-top"
                    />
                  )}
                  {comp}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Ghi chú / FAQ (from Archive) */}
      {general.faqNotes && general.faqNotes.trim().length > 0 && (
        <div className="rounded-xl border border-stone-700/80 bg-black/35 p-3.5 space-y-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">
            Ghi chú &amp; FAQ (Archive)
          </h4>
          <p className="text-xs leading-relaxed text-stone-200 whitespace-pre-line">
            {general.faqNotes}
          </p>
        </div>
      )}
    </div>
  );
}
