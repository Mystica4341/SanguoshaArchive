import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  DEFAULT_OFFICIAL_GENERALS,
  buildDeckV1,
  createDefaultSkillRegistry,
  type CardInstance,
  type GeneralVariant,
  type SkillRegistry,
} from "../src/game-engine";
import {
  buildStudioRuntimeBundle,
  loadStudioOverrides,
} from "../src/lib/game-studio/store";
import {
  fetchArchiveGeneralsAndTaxonomy,
  findBestArchiveMatch,
  mergeGeneralWithArchive,
  normalizeViKey,
  resolvePreCroppedPortrait,
  type ArchiveCardSyncRow,
} from "../src/lib/game-studio/archive-sync";

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

let cachedCatalog: GeneralVariant[] | null = null;
let cachedAt = 0;
let cachedSkillRegistry: SkillRegistry = createDefaultSkillRegistry();
let cachedCustomDeck: CardInstance[] = buildDeckV1();

export function getActiveSkillRegistry(): SkillRegistry {
  return cachedSkillRegistry;
}

export function getActiveCustomDeck(): CardInstance[] {
  return cachedCustomDeck;
}

export async function reloadStudioRuntime(): Promise<{
  generals: GeneralVariant[];
  skillCount: number;
  deckSize: number;
  warnings: string[];
}> {
  const bundle = await buildStudioRuntimeBundle();
  cachedSkillRegistry = bundle.registry;
  cachedCustomDeck = bundle.deck;
  const generals = await loadOfficialGeneralCatalog(true);
  if (bundle.compileWarnings.length > 0) {
    console.warn("[studio-runtime] Compile warnings:", bundle.compileWarnings);
  }
  console.log(
    `[studio-runtime] Hot-reloaded ${generals.length} generals, ${bundle.registry.list().length} skills, ${bundle.deck.length} deck cards.`
  );
  return {
    generals,
    skillCount: bundle.registry.list().length,
    deckSize: bundle.deck.length,
    warnings: bundle.compileWarnings,
  };
}

/**
 * Enriches Game Generals live from Archive DB (Archive as Source of Truth for metadata,
 * skill descriptions, tags, titles, codes, STT, FAQ) while preserving Game portrait crops & coded skill IDs.
 */
export async function loadOfficialGeneralCatalog(
  forceRefresh = false
): Promise<GeneralVariant[]> {
  if (!forceRefresh && cachedCatalog && Date.now() - cachedAt < 15 * 1000) {
    return cachedCatalog;
  }

  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const isValidKey = (k?: string) =>
    Boolean(k && k.length > 20 && !k.includes("your-"));
  const key = isValidKey(anonKey)
    ? anonKey
    : isValidKey(serviceKey)
      ? serviceKey
      : undefined;

  let baseGenerals: GeneralVariant[] = DEFAULT_OFFICIAL_GENERALS;
  let explicitStudioGeneralIds = new Set<string>();
  try {
    const [bundle, overrides] = await Promise.all([
      buildStudioRuntimeBundle(),
      loadStudioOverrides(),
    ]);
    cachedSkillRegistry = bundle.registry;
    cachedCustomDeck = bundle.deck;
    if (bundle.studioGenerals.length > 0) {
      baseGenerals = bundle.studioGenerals;
    }
    explicitStudioGeneralIds = new Set(Object.keys(overrides.generals));
  } catch (err) {
    console.warn("[archive-loader] Studio bundle load warning:", err);
  }

  const codedByName = new Map(
    cachedSkillRegistry.list().map((s) => [normalizeViKey(s.name), s.id])
  );

  if (!url || !key) {
    cachedCatalog = baseGenerals.map((g) => {
      const preCropped = resolvePreCroppedPortrait(g.id, "card");
      const preCroppedGz = resolvePreCroppedPortrait(g.id, "gz");
      return {
        ...mergeGeneralWithArchive(g, null, cachedSkillRegistry, codedByName),
        imageUrl: preCropped ?? g.imageUrl,
        gzImageUrl: preCroppedGz ?? preCropped ?? g.imageUrl,
      };
    });
    cachedAt = Date.now();
    return cachedCatalog;
  }

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false },
    });

    const { rows } = await fetchArchiveGeneralsAndTaxonomy(supabase);
    const rowsById = new Map<string, ArchiveCardSyncRow>();
    const rowsByName = new Map<string, ArchiveCardSyncRow[]>();
    for (const row of rows) {
      rowsById.set(row.id, row);
      const norm = normalizeViKey(row.name);
      const list = rowsByName.get(norm) ?? [];
      list.push(row);
      rowsByName.set(norm, list);
    }

    const enriched: GeneralVariant[] = baseGenerals.map((base) => {
      const match = findBestArchiveMatch(base, rowsById, rowsByName);
      return mergeGeneralWithArchive(
        base,
        match,
        cachedSkillRegistry,
        codedByName,
        explicitStudioGeneralIds.has(base.id)
      );
    });

    cachedCatalog = enriched;
    cachedAt = Date.now();
    console.log(
      `[archive-loader] Loaded ${enriched.length} generals live-synced from ${rows.length} Archive cards.`
    );
    return enriched;
  } catch (err) {
    console.warn("[archive-loader] Failed to query Supabase Archive:", err);
    cachedCatalog = baseGenerals;
    cachedAt = Date.now();
    return cachedCatalog;
  }
}
