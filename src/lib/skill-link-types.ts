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
