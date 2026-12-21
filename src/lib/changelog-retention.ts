import type { SupabaseClient } from "@supabase/supabase-js";

export const MAX_CARD_CHANGELOGS = 3;

/**
 * Keep only the most recent `limit` changelog versions for a given card,
 * automatically deleting older excess versions.
 * (Paired with DB trigger in 006_changelog_retention_limit.sql for non-admin DIY edits.)
 */
export async function pruneCardChangelogs(
  supabase: SupabaseClient,
  cardId: string,
  limit = MAX_CARD_CHANGELOGS
): Promise<void> {
  try {
    const { data: rows } = await supabase
      .from("card_changelogs")
      .select("id")
      .eq("card_id", cardId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (!rows || rows.length <= limit) return;

    const excessIds = rows.slice(limit).map((r) => r.id);
    if (excessIds.length > 0) {
      await supabase.from("card_changelogs").delete().in("id", excessIds);
    }
  } catch {
    // Non-blocking cleanup (DB trigger also enforces retention)
  }
}
