import type { SkillTaxonomyItem } from "@/types/database";
import { SPECIAL_KEYWORD_DEFAULTS } from "./utils";

export interface ResolvedSkillRef {
  /** Exact name written inside »...« */
  refName: string;
  /** Normalized lookup key (lowercase, accent-stripped) */
  normalizedKey: string;
  /** True when the skill lives on the current card itself (e.g. Diễn Sinh Kỹ) */
  isSelf: boolean;
  /** Matched skill details for Hover Tooltip */
  skillName: string;
  skillNameZh?: string | null;
  skillTags: string[];
  skillFrequency?: string | null;
  skillDescription: string;
  /** Target card info for Click Redirect */
  targetCardId: string;
  targetCardSlug: string;
  targetCardName: string;
  targetPackName?: string | null;
  targetFactionName?: string | null;
  targetFactionColor?: string | null;
  targetIsDiy: boolean;
  /** True when manually pinned via `extra_metadata.skill_links` */
  isPinned: boolean;
}

export interface SpecialKeywordTooltip {
  /** Display label stored in Admin, e.g. "Trọng Chú" or "»Tung Hoành«" */
  name: string;
  /** Bracket style: "plain" for unbracketed words (e.g. Trọng Chú), "square" for `[...]`, or "guillemet" for `»...«` / `>>...<<` */
  bracket: "plain" | "square" | "guillemet";
  /** Clean text without brackets (used for plain regex matching) */
  innerText: string;
  /** Inner normalized lookup key (accent-stripped lowercase) */
  innerKey: string;
  colorHex: string;
  description: string;
}

export const SKILL_REF_REGEX = /»([^«\n]{1,32})«/g;

export function normalizeSkillRefKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function extractSkillRefNames(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const re = new RegExp(SKILL_REF_REGEX.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[1].trim();
    if (!raw) continue;
    const key = normalizeSkillRefKey(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(raw);
  }
  return out;
}

/**
 * Parses a special keyword definition name such as "Trọng Chú", "[Marker]", "»Tung Hoành«",
 * or ">>Bối Thủy<<" into its bracket kind + normalized inner key.
 */
export function parseSpecialKeywordName(
  rawName: string
): { bracket: "plain" | "square" | "guillemet"; innerText: string; innerKey: string } {
  const trimmed = rawName.trim();
  const sq = trimmed.match(/^\[([^\]\n]+)\]$/);
  if (sq) {
    const innerText = sq[1].trim();
    return {
      bracket: "square",
      innerText,
      innerKey: normalizeSkillRefKey(innerText),
    };
  }
  const gu = trimmed.match(/^(?:»|>>)\s*([^«<\n]+?)\s*(?:«|<<)$/);
  if (gu) {
    const innerText = gu[1].trim();
    return {
      bracket: "guillemet",
      innerText,
      innerKey: normalizeSkillRefKey(innerText),
    };
  }
  return {
    bracket: "plain",
    innerText: trimmed,
    innerKey: normalizeSkillRefKey(trimmed),
  };
}

/**
 * Builds lookup maps for special inline keyword tooltips from `skillTaxonomy`
 * (falling back to the 4 built-in defaults if DB has no keyword rows yet).
 */
export function buildSpecialKeywordLookup(
  skillTaxonomy: SkillTaxonomyItem[] = []
): {
  squareMap: Map<string, SpecialKeywordTooltip>;
  guillemetMap: Map<string, SpecialKeywordTooltip>;
  plainList: SpecialKeywordTooltip[];
} {
  const dbKeywords = skillTaxonomy.filter((t) => t.kind === "keyword");
  const source: Array<{
    name: string;
    color_hex: string | null;
    description?: string | null;
  }> =
    dbKeywords.length > 0
      ? dbKeywords
      : SPECIAL_KEYWORD_DEFAULTS;

  const squareMap = new Map<string, SpecialKeywordTooltip>();
  const guillemetMap = new Map<string, SpecialKeywordTooltip>();
  const plainMap = new Map<string, SpecialKeywordTooltip>();

  for (const item of source) {
    if (!item.name?.trim()) continue;
    const parsed = parseSpecialKeywordName(item.name);
    if (!parsed.innerKey) continue;
    const entry: SpecialKeywordTooltip = {
      name: item.name.trim(),
      bracket: parsed.bracket,
      innerText: parsed.innerText,
      innerKey: parsed.innerKey,
      colorHex:
        item.color_hex ||
        (parsed.bracket === "guillemet" ? "#f59e0b" : "#22d3ee"),
      description: item.description?.trim() || "",
    };
    if (parsed.bracket === "square") {
      squareMap.set(parsed.innerKey, entry);
    } else if (parsed.bracket === "guillemet") {
      guillemetMap.set(parsed.innerKey, entry);
    } else {
      plainMap.set(parsed.innerKey, entry);
    }
  }

  const plainList = Array.from(plainMap.values()).sort(
    (a, b) => b.innerText.length - a.innerText.length
  );

  return { squareMap, guillemetMap, plainList };
}
