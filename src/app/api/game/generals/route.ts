import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  DEFAULT_OFFICIAL_GENERALS,
  createDefaultSkillRegistry,
  type GeneralVariant,
} from "@/game-engine";
import {
  buildStudioRuntimeBundle,
  loadStudioOverrides,
} from "@/lib/game-studio/store";
import {
  fetchArchiveGeneralsAndTaxonomy,
  findBestArchiveMatch,
  mergeGeneralWithArchive,
  normalizeViKey,
  type ArchiveCardSyncRow,
} from "@/lib/game-studio/archive-sync";
import type { SkillTaxonomyItem } from "@/types/database";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Returns the full Game General catalog live-synced with Archive DB (Archive as Source of Truth)
 * + Archive skill_taxonomy for authentic tag colors & hover tooltips in "Kho Tướng & Bài" (/play).
 */
export async function GET() {
  let baseGenerals: GeneralVariant[] = DEFAULT_OFFICIAL_GENERALS;
  let registry = createDefaultSkillRegistry();
  let explicitStudioGeneralIds = new Set<string>();

  try {
    const [bundle, overrides] = await Promise.all([
      buildStudioRuntimeBundle(),
      loadStudioOverrides(),
    ]);
    registry = bundle.registry;
    if (bundle.studioGenerals.length > 0) {
      baseGenerals = bundle.studioGenerals;
    }
    explicitStudioGeneralIds = new Set(Object.keys(overrides.generals));
  } catch {
    // Fallback to built-in generals & default skill registry
  }

  const codedByName = new Map(
    registry.list().map((s) => [normalizeViKey(s.name), s.id])
  );

  if (!isSupabaseConfigured()) {
    const generals = baseGenerals.map((g) =>
      mergeGeneralWithArchive(g, null, registry, codedByName)
    );
    return NextResponse.json(
      { generals, skillTaxonomy: [] as SkillTaxonomyItem[] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      const generals = baseGenerals.map((g) =>
        mergeGeneralWithArchive(g, null, registry, codedByName)
      );
      return NextResponse.json({ generals, skillTaxonomy: [] });
    }

    const { rows, taxonomy } = await fetchArchiveGeneralsAndTaxonomy(supabase);
    const rowsById = new Map<string, ArchiveCardSyncRow>();
    const rowsByName = new Map<string, ArchiveCardSyncRow[]>();
    for (const row of rows) {
      rowsById.set(row.id, row);
      const norm = normalizeViKey(row.name);
      const list = rowsByName.get(norm) ?? [];
      list.push(row);
      rowsByName.set(norm, list);
    }

    const generals = baseGenerals.map((base) => {
      const match = findBestArchiveMatch(base, rowsById, rowsByName);
      return mergeGeneralWithArchive(
        base,
        match,
        registry,
        codedByName,
        explicitStudioGeneralIds.has(base.id)
      );
    });

    return NextResponse.json(
      { generals, skillTaxonomy: taxonomy },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    const generals = baseGenerals.map((g) =>
      mergeGeneralWithArchive(g, null, registry, codedByName)
    );
    return NextResponse.json({ generals, skillTaxonomy: [] });
  }
}
