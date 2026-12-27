import type { SupabaseClient } from "@supabase/supabase-js";
import type { CardExtraMetadata, PackGameMode } from "@/types/database";
import { normalizeName } from "@/lib/utils";
import {
  extractFallbackCompanionNames,
  isStrictCompanionPromoteMatch,
  pickBestCompanionMatch,
  type CompanionRankableCard,
} from "@/lib/companion-links";

interface DbCandidateRow extends CompanionRankableCard {
  companion?: string | null;
  extra_metadata?: CardExtraMetadata | null;
}

const RECONCILE_SELECT = `
  id, name, name_normalized, is_diy, faction_id, secondary_faction_id, pack_number, companion, extra_metadata,
  pack:packs!cards_pack_id_fkey(game_mode, sort_order)
`;

/**
 * Resolves any `companion_fallback_names` on a card being saved/updated into concrete
 * `companion_ids` when a strict match (same Mode + same Official/DIY) already exists in DB.
 */
export async function resolveOwnFallbackCompanions(
  supabase: SupabaseClient,
  source: CompanionRankableCard,
  extraMetadata: CardExtraMetadata
): Promise<CardExtraMetadata> {
  const fallbacks = extractFallbackCompanionNames({
    extra_metadata: extraMetadata,
  });
  if (fallbacks.length === 0) return extraMetadata;

  const normMap = new Map<string, string>();
  for (const name of fallbacks) {
    const norm = normalizeName(name);
    if (norm && !normMap.has(norm)) normMap.set(norm, name);
  }
  const targetNorms = Array.from(normMap.keys());
  if (targetNorms.length === 0) return extraMetadata;

  const { data } = await supabase
    .from("cards")
    .select(RECONCILE_SELECT)
    .in("name_normalized", targetNorms)
    .eq("is_diy", source.is_diy);

  const rows = (data as unknown as DbCandidateRow[] | null) ?? [];
  if (rows.length === 0) return extraMetadata;

  const byNorm = new Map<string, DbCandidateRow[]>();
  for (const row of rows) {
    if (!isStrictCompanionPromoteMatch(source, row)) continue;
    const norm = row.name_normalized || normalizeName(row.name);
    const list = byNorm.get(norm) ?? [];
    list.push(row);
    byNorm.set(norm, list);
  }

  const nextIds = new Set<string>(
    (extraMetadata.companion_ids ?? []).filter(
      (cid) => typeof cid === "string" && cid !== source.id
    )
  );
  const remainingFallbacks: string[] = [];
  let changed = false;

  for (const fname of fallbacks) {
    const norm = normalizeName(fname);
    const group = byNorm.get(norm) ?? [];
    const best = pickBestCompanionMatch(source, group);
    if (best) {
      nextIds.add(best.id);
      changed = true;
    } else {
      remainingFallbacks.push(fname);
    }
  }

  if (!changed) return extraMetadata;

  return {
    ...extraMetadata,
    companion_ids: Array.from(nextIds),
    companion_fallback_names: remainingFallbacks,
  };
}

/**
 * When a new card is created, scans existing cards that listed its name as a fallback
 * companion (same Mode + same Official/DIY) and upgrades their `companion_fallback_names`
 * into concrete `companion_ids` in DB. Silently skips cards blocked by RLS.
 */
export async function promoteExistingFallbacksForNewCard(
  supabase: SupabaseClient,
  newCard: {
    id: string;
    name: string;
    name_normalized: string;
    is_diy: boolean;
    faction_id: string;
    secondary_faction_id?: string | null;
    pack_number?: string | null;
    pack?: { game_mode?: PackGameMode | string | null; sort_order?: number | null } | null;
  }
): Promise<number> {
  const targetNorm = newCard.name_normalized || normalizeName(newCard.name);
  if (!targetNorm) return 0;

  // Fetch cards in the same Official/DIY tier that have any companion string set
  const { data } = await supabase
    .from("cards")
    .select(RECONCILE_SELECT)
    .eq("is_diy", newCard.is_diy)
    .neq("id", newCard.id)
    .not("companion", "is", null)
    .limit(500);

  const candidates = (data as unknown as DbCandidateRow[] | null) ?? [];
  let promotedCount = 0;

  for (const other of candidates) {
    if (!isStrictCompanionPromoteMatch(other, newCard)) continue;

    const fallbacks = extractFallbackCompanionNames(other);
    if (fallbacks.length === 0) continue;

    const hasMatch = fallbacks.some((fn) => normalizeName(fn) === targetNorm);
    if (!hasMatch) continue;

    const existingIds = Array.isArray(other.extra_metadata?.companion_ids)
      ? other.extra_metadata.companion_ids
      : [];
    const nextIds = Array.from(new Set([...existingIds, newCard.id]));
    const nextFallbacks = fallbacks.filter(
      (fn) => normalizeName(fn) !== targetNorm
    );

    const nextMeta: CardExtraMetadata = {
      ...(other.extra_metadata ?? {}),
      companion_ids: nextIds,
      companion_fallback_names: nextFallbacks,
    };

    try {
      const { error } = await supabase
        .from("cards")
        .update({ extra_metadata: nextMeta })
        .eq("id", other.id);
      if (!error) {
        promotedCount += 1;
      }
    } catch {
      // Ignore RLS restrictions on cards owned by other users; live detail view still links them.
    }
  }

  return promotedCount;
}
