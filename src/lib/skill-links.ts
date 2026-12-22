import type { CardSkill, CardWithRelations } from "@/types/database";
import { getEffectiveGameMode } from "./utils";
import {
  extractSkillRefNames,
  normalizeSkillRefKey,
  type ResolvedSkillRef,
} from "./skill-link-types";

export type { ResolvedSkillRef } from "./skill-link-types";
export {
  extractSkillRefNames,
  normalizeSkillRefKey,
  SKILL_REF_REGEX,
} from "./skill-link-types";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * DB-aware OCR post-processor:
 * 1) Snaps slightly mis-accented `»Phi Anh«` → `»Phi Ảnh«` when an accent-stripped
 *    exact match exists in `knownSkillNames`.
 * 2) Wraps unwrapped known skill names that appear right after Sanguosha skill-reference
 *    contexts (`kỹ năng ...`, `nhận ...`, `có ...`, `mất ...`, `hưởng ứng ...`,
 *    or chained `»Skill A« và/hoặc Skill B`) into `»Skill Name«`.
 * Never double-wraps anything already inside `»...«` or `[...]`.
 */
export function wrapKnownSkillNamesInDescription(
  description: string,
  knownSkillNames: string[]
): string {
  if (!description || knownSkillNames.length === 0) return description;

  // Deduplicate & build lookup maps (canonical spelling by normalized key)
  const canonicalByNorm = new Map<string, string>();
  for (const raw of knownSkillNames) {
    const clean = raw.trim();
    if (clean.length < 2) continue;
    const key = normalizeSkillRefKey(clean);
    if (!key) continue;
    if (!canonicalByNorm.has(key)) {
      canonicalByNorm.set(key, clean);
    }
  }
  if (canonicalByNorm.size === 0) return description;

  // Step 1: Snap slightly mis-accented existing »...« spans to exact canonical spelling
  let out = description.replace(/»([^«\n]{2,32})«/g, (full, inner: string) => {
    const norm = normalizeSkillRefKey(inner);
    const canon = canonicalByNorm.get(norm);
    return canon ? `»${canon}«` : full;
  });

  // Sort longer skill names first to avoid partial matches
  const sortedSkills = Array.from(canonicalByNorm.values()).sort(
    (a, b) => b.length - a.length
  );

  // Build accent-tolerant regex pattern for each known skill name
  const buildSkillRegex = (skillName: string): RegExp => {
    // Allow exact spelling OR common OCR dropped-accent variant
    return new RegExp(escapeRegExp(skillName), "i");
  };

  // Context prefixes that introduce a referenced skill name
  const contextRe =
    /(?:(?:kỹ\s*năng|nhận\s+kỹ\s*năng|có\s+kỹ\s*năng|mất\s+kỹ\s*năng|hưởng\s+ứng|từ)\s*[-–—"'“]?\s*|»[^«\n]{2,28}«\s*(?:và|hoặc|\/|,)\s*[-–—"'“]?\s*)/gi;

  // Protect existing »...« and [...] spans
  const isInsideProtected = (text: string, idx: number): boolean => {
    const before = text.slice(0, idx);
    const lastOpenG = before.lastIndexOf("»");
    const lastCloseG = before.lastIndexOf("«");
    if (lastOpenG > lastCloseG) return true;
    const lastOpenB = before.lastIndexOf("[");
    const lastCloseB = before.lastIndexOf("]");
    if (lastOpenB > lastCloseB) return true;
    return false;
  };

  // Run up to 3 passes so chained references like "kỹ năng Anh Tư và Anh Hồn" wrap both!
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    contextRe.lastIndex = 0;
    let m: RegExpExecArray | null;

    while ((m = contextRe.exec(out)) !== null) {
      const afterIdx = m.index + m[0].length;
      if (afterIdx >= out.length) break;
      if (out[afterIdx] === "»" || out[afterIdx] === "[") continue;
      if (isInsideProtected(out, afterIdx)) continue;

      const slice = out.slice(afterIdx, afterIdx + 40);
      let matchedCanon: string | null = null;
      let matchedLen = 0;

      // 1) Try exact-case-insensitive match at start of slice
      for (const canon of sortedSkills) {
        if (slice.length < canon.length) continue;
        const head = slice.slice(0, canon.length);
        if (head.toLowerCase() === canon.toLowerCase()) {
          const nextCh = slice[canon.length] ?? "";
          if (!nextCh || /[\s.,;:!?)}\]"”«\-/]/.test(nextCh)) {
            matchedCanon = canon;
            matchedLen = canon.length;
            break;
          }
        }
      }

      // 2) Fallback: accent-insensitive word-count match (e.g. "Anh Tu" -> "Anh Tư")
      if (!matchedCanon) {
        const wordRe = /^([A-Za-zÀ-Ỹà-ỹ]+(?:\s+[A-Za-zÀ-Ỹà-ỹ]+){0,3})/;
        const wm = slice.match(wordRe);
        if (wm) {
          const words = wm[1].split(/\s+/);
          for (let take = Math.min(4, words.length); take >= 1; take--) {
            const cand = words.slice(0, take).join(" ");
            const canon = canonicalByNorm.get(normalizeSkillRefKey(cand));
            if (canon) {
              // Ensure we match the exact span length in `slice`
              const candRe = new RegExp(
                "^" + words.slice(0, take).map(escapeRegExp).join("\\s+")
              );
              const cm = slice.match(candRe);
              if (cm) {
                matchedCanon = canon;
                matchedLen = cm[0].length;
                break;
              }
            }
          }
        }
      }

      if (matchedCanon && matchedLen > 0) {
        // Strip stray leading `- ` or quote captured at end of context prefix
        let prefixEnd = afterIdx;
        let stripBack = 0;
        const prefixText = out.slice(m.index, afterIdx);
        const trailingNoise = prefixText.match(/([-–—"'“]\s*)$/);
        if (trailingNoise) {
          stripBack = trailingNoise[1].length;
          prefixEnd -= stripBack;
        }
        // Strip stray trailing closing quote or `-` right after the matched skill
        let endIdx = afterIdx + matchedLen;
        if (
          endIdx < out.length &&
          (out[endIdx] === '"' || out[endIdx] === "”" || out[endIdx] === "-")
        ) {
          endIdx += 1;
        }

        const replacement = `»${matchedCanon}«`;
        out = out.slice(0, prefixEnd) + replacement + out.slice(endIdx);
        changed = true;
        break; // Restart pass cleanly with updated indices
      }
    }

    if (!changed) break;
  }

  // Silence unused helper warning
  void buildSkillRegex;
  return out;
}

export interface SkillCandidateCard {
  id: string;
  slug: string;
  name: string;
  is_diy: boolean;
  pack_id: string;
  pack_number: string | null;
  skills: CardSkill[];
  pack?: { name: string; game_mode?: string; sort_order?: number } | null;
  faction?: { name: string; color_hex: string } | null;
}

function findMatchingSkillOnCard(
  skills: CardSkill[],
  normalizedRef: string
): CardSkill | null {
  let fallback: CardSkill | null = null;
  for (const sk of skills ?? []) {
    if (!sk.name?.trim()) continue;
    if (normalizeSkillRefKey(sk.name) === normalizedRef) {
      return sk;
    }
    if (!fallback && normalizeSkillRefKey(sk.name).includes(normalizedRef)) {
      // Only exact normalized match should win; keep strict to avoid false links
    }
  }
  return fallback;
}

/**
 * Smart resolver for every »Skill Name« referenced across `card.skills`.
 * Priority:
 *   1. Manual pin in `card.extra_metadata.skill_links[normalizedKey]`
 *   2. Skill defined on the current card itself (`isSelf: true`)
 *   3. Smart cross-card match: same game_mode > same pack / official-before-DIY > exact spelling > pack sort_order
 */
export function resolveSkillReferencesForCard(
  card: CardWithRelations,
  candidateCards: SkillCandidateCard[]
): Record<string, ResolvedSkillRef> {
  const allRefNames: string[] = [];
  const seenKeys = new Set<string>();
  for (const sk of card.skills ?? []) {
    for (const refName of extractSkillRefNames(sk.description ?? "")) {
      const key = normalizeSkillRefKey(refName);
      if (key && !seenKeys.has(key)) {
        seenKeys.add(key);
        allRefNames.push(refName);
      }
    }
  }

  if (allRefNames.length === 0) return {};

  const pinnedMap = (card.extra_metadata?.skill_links ?? {}) as Record<
    string,
    string
  >;
  const currentMode = getEffectiveGameMode(card.pack?.game_mode);
  const byId = new Map(candidateCards.map((c) => [c.id, c]));

  const resolved: Record<string, ResolvedSkillRef> = {};

  for (const refName of allRefNames) {
    const normKey = normalizeSkillRefKey(refName);

    // 1. Check manual pin first (stored by normalized key or exact refName)
    const pinnedCardId = pinnedMap[normKey] ?? pinnedMap[refName];
    if (pinnedCardId) {
      const target =
        pinnedCardId === card.id ? card : byId.get(pinnedCardId) ?? null;
      if (target) {
        const sk = findMatchingSkillOnCard(target.skills ?? [], normKey);
        if (sk) {
          resolved[normKey] = {
            refName,
            normalizedKey: normKey,
            isSelf: target.id === card.id,
            skillName: sk.name,
            skillNameZh: sk.name_zh ?? null,
            skillTags: sk.tags ?? [],
            skillFrequency: sk.frequency ?? null,
            skillDescription: sk.description ?? "",
            targetCardId: target.id,
            targetCardSlug: target.slug,
            targetCardName: target.name,
            targetPackName: target.pack?.name ?? null,
            targetFactionName: target.faction?.name ?? null,
            targetFactionColor: target.faction?.color_hex ?? null,
            targetIsDiy: target.is_diy,
            isPinned: true,
          };
          continue;
        }
      }
    }

    // 2. Check current card's own skills (e.g. Diễn Sinh Kỹ like »Khảng Khái«, »Phi Ảnh«)
    const selfSkill = findMatchingSkillOnCard(card.skills ?? [], normKey);
    if (selfSkill) {
      resolved[normKey] = {
        refName,
        normalizedKey: normKey,
        isSelf: true,
        skillName: selfSkill.name,
        skillNameZh: selfSkill.name_zh ?? null,
        skillTags: selfSkill.tags ?? [],
        skillFrequency: selfSkill.frequency ?? null,
        skillDescription: selfSkill.description ?? "",
        targetCardId: card.id,
        targetCardSlug: card.slug,
        targetCardName: card.name,
        targetPackName: card.pack?.name ?? null,
        targetFactionName: card.faction?.name ?? null,
        targetFactionColor: card.faction?.color_hex ?? null,
        targetIsDiy: card.is_diy,
        isPinned: false,
      };
      continue;
    }

    // 3. Smart cross-card search across archive
    let best: { card: SkillCandidateCard; skill: CardSkill; score: number } | null =
      null;

    for (const cand of candidateCards) {
      if (cand.id === card.id) continue;
      const sk = findMatchingSkillOnCard(cand.skills ?? [], normKey);
      if (!sk) continue;

      let score = 0;
      const candMode = getEffectiveGameMode(
        cand.pack?.game_mode as "guozhan" | "standard" | "mixed" | "diy" | undefined
      );
      if (cand.pack?.game_mode === "mixed" || candMode === currentMode) {
        score += 100;
      }
      if (cand.pack_id === card.pack_id) {
        score += 45;
      }
      if (!cand.is_diy) {
        score += card.is_diy ? 20 : 40;
      }
      if (sk.name.trim().toLowerCase() === refName.trim().toLowerCase()) {
        score += 20;
      }
      // Slight preference for earlier pack sort_order
      const orderPenalty = Math.min(15, (cand.pack?.sort_order ?? 15) * 0.5);
      score -= orderPenalty;

      if (!best || score > best.score) {
        best = { card: cand, skill: sk, score };
      }
    }

    if (best) {
      resolved[normKey] = {
        refName,
        normalizedKey: normKey,
        isSelf: false,
        skillName: best.skill.name,
        skillNameZh: best.skill.name_zh ?? null,
        skillTags: best.skill.tags ?? [],
        skillFrequency: best.skill.frequency ?? null,
        skillDescription: best.skill.description ?? "",
        targetCardId: best.card.id,
        targetCardSlug: best.card.slug,
        targetCardName: best.card.name,
        targetPackName: best.card.pack?.name ?? null,
        targetFactionName: best.card.faction?.name ?? null,
        targetFactionColor: best.card.faction?.color_hex ?? null,
        targetIsDiy: best.card.is_diy,
        isPinned: false,
      };
    }
  }

  return resolved;
}
