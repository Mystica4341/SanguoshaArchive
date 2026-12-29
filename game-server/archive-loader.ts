import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  DEFAULT_OFFICIAL_GENERALS,
  type FactionCode,
  type GeneralVariant,
} from "../src/game-engine";
import { gameAssetUrl } from "../src/lib/game-assets";

function resolvePreCroppedPortraitUrl(generalId: string): string | null {
  const localFile = path.join(
    process.cwd(),
    "public",
    "game-assets",
    "portraits",
    `${generalId}.webp`
  );
  if (fs.existsSync(localFile)) {
    const mtime = Math.floor(fs.statSync(localFile).mtimeMs);
    return `${gameAssetUrl(`portraits/${generalId}.webp`)}?v=${mtime}`;
  }
  const baseUrl = process.env.NEXT_PUBLIC_GAME_ASSETS_BASE_URL ?? "";
  if (baseUrl.startsWith("http://") || baseUrl.startsWith("https://")) {
    try {
      const metaPath = path.join(
        process.cwd(),
        "src",
        "data",
        "portrait-crops.json"
      );
      if (fs.existsSync(metaPath)) {
        const parsed = JSON.parse(fs.readFileSync(metaPath, "utf8")) as {
          crops?: Record<string, { updatedAt?: number }>;
        };
        const entry = parsed.crops?.[generalId];
        if (entry) {
          return `${gameAssetUrl(`portraits/${generalId}.webp`)}?v=${entry.updatedAt ?? 1}`;
        }
      }
    } catch {
      // ignore metadata read errors
    }
  }
  return null;
}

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

function normalizeVietnamese(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function mapFactionSlug(
  slug?: string | null
): Exclude<FactionCode, "hidden" | "careerist"> | null {
  if (!slug) return null;
  const s = normalizeVietnamese(slug);
  if (s.includes("wei") || s.includes("nguy")) return "wei";
  if (s.includes("shu") || s.includes("thuc")) return "shu";
  if (s.includes("wu") || s.includes("ngo")) return "wu";
  if (s.includes("qun") || s.includes("quan")) return "qun";
  return null;
}

interface ArchiveCardRow {
  id: string;
  name: string;
  title: string | null;
  hp: number | null;
  gender: string | null;
  companion: string | null;
  extra_metadata: { companion_fallback_names?: string[] } | null;
  images: Array<{ id: string; url: string; is_primary?: boolean }> | null;
  skills: Array<{
    id?: string;
    name: string;
    description: string;
    tags?: string[];
    frequency?: string | null;
  }> | null;
  faction: { slug?: string; name?: string } | null;
  secondary_faction: { slug?: string; name?: string } | null;
  pack: { name?: string; game_mode?: string; sort_order?: number } | null;
}

let cachedCatalog: GeneralVariant[] | null = null;
let cachedAt = 0;

/**
 * Enriches the playable Official Generals with real Archive portraits & official variants
 * (so players see real card artwork AND can click ⇄ to switch between official versions of the same general!).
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

  if (!url || !key) {
    cachedCatalog = DEFAULT_OFFICIAL_GENERALS;
    cachedAt = Date.now();
    return cachedCatalog;
  }

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false },
    });

    const { data, error } = await supabase
      .from("cards")
      .select(
        `
        id, name, title, hp, gender, companion, extra_metadata, images, skills,
        faction:factions!cards_faction_id_fkey(slug, name),
        secondary_faction:factions!cards_secondary_faction_id_fkey(slug, name),
        pack:packs!cards_pack_id_fkey(name, game_mode, sort_order)
      `
      )
      .eq("card_type", "general")
      .eq("is_diy", false)
      .limit(500);

    if (error || !data) {
      console.warn("[archive-loader] Fallback to default catalog:", error?.message);
      cachedCatalog = DEFAULT_OFFICIAL_GENERALS;
      cachedAt = Date.now();
      return cachedCatalog;
    }

    const rows = data as unknown as ArchiveCardRow[];
    const rowsByName = new Map<string, ArchiveCardRow[]>();
    for (const row of rows) {
      const norm = normalizeVietnamese(row.name);
      const list = rowsByName.get(norm) ?? [];
      list.push(row);
      rowsByName.set(norm, list);
    }

    const enriched: GeneralVariant[] = [];

    for (const base of DEFAULT_OFFICIAL_GENERALS) {
      const matches = rowsByName.get(normalizeVietnamese(base.name)) ?? [];
      // Sort rows WITH images first, then GuoZhan packs first, then lowest sort_order
      matches.sort((a, b) => {
        const aImg = (a.images?.length ?? 0) > 0 ? 0 : 1;
        const bImg = (b.images?.length ?? 0) > 0 ? 0 : 1;
        if (aImg !== bImg) return aImg - bImg;
        const aGz = a.pack?.game_mode === "guozhan" ? 0 : 1;
        const bGz = b.pack?.game_mode === "guozhan" ? 0 : 1;
        if (aGz !== bGz) return aGz - bGz;
        return (a.pack?.sort_order ?? 999) - (b.pack?.sort_order ?? 999);
      });

      if (matches.length === 0) {
        const preCropped = resolvePreCroppedPortraitUrl(base.id);
        enriched.push(preCropped ? { ...base, imageUrl: preCropped } : base);
        continue;
      }

      // Keep primary match + additional variants that actually have images
      const distinctMatches = matches.filter(
        (row, idx) => idx === 0 || (row.images?.length ?? 0) > 0
      );

      distinctMatches.slice(0, 3).forEach((row, idx) => {
        const variantId = idx === 0 ? base.id : `${base.id}_v${idx + 1}`;
        const preCropped =
          idx === 0 ? resolvePreCroppedPortraitUrl(base.id) : null;
        const primaryImg =
          row.images?.find((img) => img.is_primary) ?? row.images?.[0];
        const imageUrl =
          preCropped ??
          (primaryImg
            ? `/api/game/portrait/${row.id}/${encodeURIComponent(primaryImg.id)}`
            : null);
        const secondaryFaction = mapFactionSlug(
          row.secondary_faction?.slug ?? row.secondary_faction?.name
        );

        const rawCompanions = [
          ...(row.companion
            ? row.companion.split(/[,;/|]+/).map((s) => s.trim())
            : []),
          ...(row.extra_metadata?.companion_fallback_names ?? []),
          ...(base.companionNames ?? []),
        ].filter(Boolean);

        enriched.push({
          ...base,
          id: variantId,
          archiveCardId: row.id,
          title: row.title ?? base.title,
          packName: row.pack?.name ?? base.packName,
          secondaryFaction: secondaryFaction ?? base.secondaryFaction ?? null,
          imageUrl,
          companionNames:
            rawCompanions.length > 0
              ? Array.from(new Set(rawCompanions))
              : undefined,
        });
      });
    }

    cachedCatalog = enriched;
    cachedAt = Date.now();
    console.log(
      `[archive-loader] Loaded ${enriched.length} official general variants (from ${rows.length} Archive cards).`
    );
    return enriched;
  } catch (err) {
    console.warn("[archive-loader] Error querying Archive:", err);
    cachedCatalog = DEFAULT_OFFICIAL_GENERALS;
    cachedAt = Date.now();
    return cachedCatalog;
  }
}
