import type { CardExtraMetadata, PackGameMode } from "@/types/database";
import { getEffectiveGameMode, normalizeName } from "@/lib/utils";

export interface CompanionRankableCard {
  id: string;
  name: string;
  name_normalized?: string | null;
  is_diy: boolean;
  faction_id: string;
  secondary_faction_id?: string | null;
  pack_number?: string | null;
  pack?: {
    game_mode?: PackGameMode | string | null;
    sort_order?: number | null;
  } | null;
}

/**
 * Extracts normalized-deduplicated fallback companion names from a card's
 * `extra_metadata.companion_fallback_names` (or legacy comma-separated `companion`
 * text when no `companion_ids` / `companion_fallback_names` were saved).
 */
export function extractFallbackCompanionNames(card: {
  companion?: string | null;
  extra_metadata?: CardExtraMetadata | null;
}): string[] {
  const raw: string[] = [];
  const metaFallbacks = card.extra_metadata?.companion_fallback_names;
  if (Array.isArray(metaFallbacks) && metaFallbacks.length > 0) {
    raw.push(...metaFallbacks);
  } else if (
    card.companion &&
    (!card.extra_metadata?.companion_ids ||
      card.extra_metadata.companion_ids.length === 0)
  ) {
    raw.push(...card.companion.split(","));
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const trimmed = typeof item === "string" ? item.trim() : "";
    if (!trimmed) continue;
    const norm = normalizeName(trimmed);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(trimmed);
  }
  return out;
}

export function hasSameEffectiveMode(
  modeA?: PackGameMode | string | null,
  modeB?: PackGameMode | string | null
): boolean {
  if (modeA === "mixed" || modeB === "mixed") return true;
  return getEffectiveGameMode(modeA) === getEffectiveGameMode(modeB);
}

export function hasMatchingFaction(
  a: { faction_id: string; secondary_faction_id?: string | null },
  b: { faction_id: string; secondary_faction_id?: string | null }
): boolean {
  const aSet = new Set(
    [a.faction_id, a.secondary_faction_id].filter((x): x is string => Boolean(x))
  );
  if (aSet.has(b.faction_id)) return true;
  if (b.secondary_faction_id && aSet.has(b.secondary_faction_id)) return true;
  return false;
}

/**
 * Strict compatibility for permanent DB auto-promotion (`fallback_name` -> `companion_ids`):
 * requires same effective game mode AND same Official/DIY flag so a Guozhan Official card
 * is never permanently locked onto a Standard or DIY variant while waiting for its exact match.
 */
export function isStrictCompanionPromoteMatch(
  source: CompanionRankableCard,
  candidate: CompanionRankableCard
): boolean {
  if (source.id && candidate.id === source.id) return false;
  if (source.is_diy !== candidate.is_diy) return false;
  return hasSameEffectiveMode(source.pack?.game_mode, candidate.pack?.game_mode);
}

/**
 * Picks the single best matching companion card among same-name candidates using priority:
 * 1. Same effective game mode (Guozhan / Standard; "mixed" matches both)
 * 2. Same Official / DIY status
 * 3. Overlapping faction (primary or secondary)
 * 4. Lowest pack sort_order (official core packs first)
 * 5. Deterministic tie-break by pack_number / id
 */
export function pickBestCompanionMatch<T extends CompanionRankableCard>(
  source: CompanionRankableCard,
  candidates: T[]
): T | null {
  const filtered = candidates.filter((c) => !source.id || c.id !== source.id);
  if (filtered.length === 0) return null;

  const sorted = [...filtered].sort((a, b) => {
    const aMode = hasSameEffectiveMode(
      source.pack?.game_mode,
      a.pack?.game_mode
    )
      ? 0
      : 1;
    const bMode = hasSameEffectiveMode(
      source.pack?.game_mode,
      b.pack?.game_mode
    )
      ? 0
      : 1;
    if (aMode !== bMode) return aMode - bMode;

    const aDiy = a.is_diy === source.is_diy ? 0 : 1;
    const bDiy = b.is_diy === source.is_diy ? 0 : 1;
    if (aDiy !== bDiy) return aDiy - bDiy;

    const aFac = hasMatchingFaction(source, a) ? 0 : 1;
    const bFac = hasMatchingFaction(source, b) ? 0 : 1;
    if (aFac !== bFac) return aFac - bFac;

    const aSort = a.pack?.sort_order ?? 999;
    const bSort = b.pack?.sort_order ?? 999;
    if (aSort !== bSort) return aSort - bSort;

    const aNum = a.pack_number ?? "";
    const bNum = b.pack_number ?? "";
    const numCmp = aNum.localeCompare(bNum, undefined, { numeric: true });
    if (numCmp !== 0) return numCmp;

    return a.id.localeCompare(b.id);
  });

  return sorted[0] ?? null;
}
