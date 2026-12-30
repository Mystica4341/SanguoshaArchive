import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  FactionCode,
  GeneralSkillMeta,
  GeneralVariant,
  SkillRegistry,
} from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";
import type { SkillTaxonomyItem } from "@/types/database";

export interface ArchiveCardSyncRow {
  id: string;
  slug: string;
  is_diy: boolean;
  name: string;
  name_zh: string | null;
  title: string | null;
  title_zh: string | null;
  card_code: string | null;
  pack_number: string | null;
  hp: number | null;
  hp_max: number | null;
  gender: string | null;
  companion: string | null;
  faq_notes: string | null;
  extra_metadata: {
    companion_fallback_names?: string[];
    is_verified?: boolean;
  } | null;
  images: Array<{ id?: string; url: string; label?: string; is_primary?: boolean }> | null;
  skills: Array<{
    id?: string;
    name: string;
    name_zh?: string | null;
    description: string;
    description_zh?: string | null;
    tags?: string[];
    frequency?: string | null;
  }> | null;
  faction: { id?: string; slug?: string; name?: string } | null;
  secondary_faction: { id?: string; slug?: string; name?: string } | null;
  pack: { id?: string; name?: string; slug?: string; game_mode?: string; sort_order?: number } | null;
}

export function normalizeViKey(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifySkillName(name: string): string {
  return normalizeViKey(name)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function mapArchiveFactionSlug(
  slug?: string | null
): Exclude<FactionCode, "hidden" | "careerist"> | null {
  if (!slug) return null;
  const s = normalizeViKey(slug);
  if (s.includes("wei") || s.includes("nguy")) return "wei";
  if (s.includes("shu") || s.includes("thuc")) return "shu";
  if (s.includes("wu") || s.includes("ngo")) return "wu";
  if (s.includes("qun") || s.includes("quan")) return "qun";
  return null;
}

export function resolvePreCroppedPortrait(
  generalId: string,
  variant: "card" | "gz" = "card"
): string | null {
  const fileName = variant === "gz" ? `${generalId}-gz.webp` : `${generalId}.webp`;
  const localFile = path.join(
    process.cwd(),
    "public",
    "game-assets",
    "portraits",
    fileName
  );
  if (fs.existsSync(localFile)) {
    const mtime = Math.floor(fs.statSync(localFile).mtimeMs);
    return `${gameAssetUrl(`portraits/${fileName}`)}?v=${mtime}`;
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
          crops?: Record<
            string,
            {
              leftPct?: number;
              updatedAt?: number;
              cardDual?: { updatedAt?: number } | null;
              gz?: { updatedAt?: number } | null;
              gzDual?: { updatedAt?: number } | null;
            }
          >;
        };
        const entry = parsed.crops?.[generalId];
        if (variant === "gz" && (entry?.gz || entry?.gzDual)) {
          return `${gameAssetUrl(`portraits/${fileName}`)}?v=${entry.gzDual?.updatedAt ?? entry.gz?.updatedAt ?? entry.updatedAt ?? 1}`;
        }
        if (
          variant === "card" &&
          entry &&
          (typeof entry.leftPct === "number" || Boolean(entry.cardDual))
        ) {
          return `${gameAssetUrl(`portraits/${fileName}`)}?v=${entry.cardDual?.updatedAt ?? entry.updatedAt ?? 1}`;
        }
      }
    } catch {
      // ignore metadata read errors
    }
  }
  return null;
}

export async function fetchArchiveGeneralsAndTaxonomy(
  supabase: SupabaseClient
): Promise<{
  rows: ArchiveCardSyncRow[];
  taxonomy: SkillTaxonomyItem[];
}> {
  const [cardsRes, taxRes] = await Promise.all([
    supabase
      .from("cards")
      .select(
        `
        id, slug, is_diy, name, name_zh, title, title_zh, card_code, pack_number,
        hp, hp_max, gender, companion, faq_notes, extra_metadata, images, skills,
        faction:factions!cards_faction_id_fkey(id, slug, name),
        secondary_faction:factions!cards_secondary_faction_id_fkey(id, slug, name),
        pack:packs!cards_pack_id_fkey(id, name, slug, game_mode, sort_order)
      `
      )
      .eq("card_type", "general")
      .limit(500),
    supabase
      .from("skill_taxonomy")
      .select("id, kind, name, color_hex, description, sort_order")
      .order("sort_order", { ascending: true }),
  ]);

  return {
    rows: (cardsRes.data as unknown as ArchiveCardSyncRow[] | null) ?? [],
    taxonomy: (taxRes.data as SkillTaxonomyItem[] | null) ?? [],
  };
}

/**
 * Picks the best Archive card matching a Game general:
 * 1) Exact archiveCardId match if present.
 * 2) Name match preferring: Official (non-DIY) -> has image -> GuoZhan mode -> lowest pack sort_order.
 */
export function findBestArchiveMatch(
  base: Pick<GeneralVariant, "archiveCardId" | "name">,
  rowsById: Map<string, ArchiveCardSyncRow>,
  rowsByName: Map<string, ArchiveCardSyncRow[]>
): ArchiveCardSyncRow | null {
  if (base.archiveCardId) {
    const exact = rowsById.get(base.archiveCardId);
    if (exact) return exact;
  }
  const candidates = rowsByName.get(normalizeViKey(base.name));
  if (!candidates || candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    const aDiy = a.is_diy ? 1 : 0;
    const bDiy = b.is_diy ? 1 : 0;
    if (aDiy !== bDiy) return aDiy - bDiy;
    const aImg = (a.images?.length ?? 0) > 0 ? 0 : 1;
    const bImg = (b.images?.length ?? 0) > 0 ? 0 : 1;
    if (aImg !== bImg) return aImg - bImg;
    const aGz = a.pack?.game_mode === "guozhan" ? 0 : 1;
    const bGz = b.pack?.game_mode === "guozhan" ? 0 : 1;
    if (aGz !== bGz) return aGz - bGz;
    return (a.pack?.sort_order ?? 999) - (b.pack?.sort_order ?? 999);
  });
  return sorted[0] ?? null;
}

/**
 * Merges a Game general with its authoritative Archive card (Archive as Source of Truth for metadata/skills/tooltips),
 * while preserving Game portrait crops & mapping every skill against the Game Engine's SkillRegistry to flag uncoded skills.
 */
export function mergeGeneralWithArchive(
  base: GeneralVariant,
  row: ArchiveCardSyncRow | null,
  registry: SkillRegistry,
  codedByNameMap?: Map<string, string>,
  preserveExplicitCompanions = false
): GeneralVariant {
  const nameToCodedId =
    codedByNameMap ??
    new Map(registry.list().map((s) => [normalizeViKey(s.name), s.id]));

  const preCropped = resolvePreCroppedPortrait(base.id, "card");
  const preCroppedGz = resolvePreCroppedPortrait(base.id, "gz");

  if (!row) {
    // No Archive link: evaluate coded status purely from base.skillIds
    const skillsMeta: GeneralSkillMeta[] =
      base.skillsMeta.length > 0
        ? base.skillsMeta.map((m) => ({
            ...m,
            isCoded: Boolean(registry.get(m.id)),
          }))
        : base.skillIds.map((sid) => {
            const reg = registry.get(sid);
            return {
              id: sid,
              name: reg?.name ?? sid,
              description: reg?.description ?? "",
              tags: reg?.tags ? [...reg.tags] : [],
              frequency: reg?.frequency ?? null,
              isCoded: Boolean(reg),
            };
          });
    return {
      ...base,
      imageUrl: preCropped ?? base.imageUrl ?? null,
      gzImageUrl: preCroppedGz ?? preCropped ?? base.imageUrl ?? null,
      skillsMeta,
      hasUncodedSkills: skillsMeta.some((s) => s.isCoded === false),
    };
  }

  const primaryImg =
    row.images?.find((i) => i.is_primary)?.url ?? row.images?.[0]?.url ?? null;
  const imageUrl = preCropped ?? base.imageUrl ?? primaryImg;
  const gzImageUrl = preCroppedGz ?? imageUrl;

  const primaryFaction =
    mapArchiveFactionSlug(row.faction?.slug ?? row.faction?.name) ??
    base.faction;
  const secondaryFaction =
    mapArchiveFactionSlug(
      row.secondary_faction?.slug ?? row.secondary_faction?.name
    ) ?? null;

  // Build authoritative skills list from Archive, binding each skill to Game Engine coded ID when available!
  const archiveSkills = Array.isArray(row.skills) ? row.skills : [];
  const baseSkillMetaByName = new Map(
    base.skillsMeta.map((m) => [normalizeViKey(m.name), m.id])
  );
  const usedSkillIds = new Set<string>();
  const resolvedSkillIds: string[] = [];
  const resolvedSkillsMeta: GeneralSkillMeta[] = [];

  if (archiveSkills.length > 0) {
    for (let idx = 0; idx < archiveSkills.length; idx += 1) {
      const ask = archiveSkills[idx];
      const normName = normalizeViKey(ask.name);
      const slugId = slugifySkillName(ask.name);

      // Priority order to find matching coded skill ID in Game Engine:
      // 1. Existing base.skillIds entry whose runtime name matches Archive skill name
      // 2. Existing base.skillsMeta entry with same normalized name
      // 3. Registry exact skill ID (slugId)
      // 4. Registry skill with same normalized name
      // 5. Fallback positional base.skillIds[idx] ONLY if total skill counts match & not yet used
      let matchedId: string | null = null;
      const byBaseRuntimeName = base.skillIds.find((sid) => {
        if (usedSkillIds.has(sid)) return false;
        const r = registry.get(sid);
        return r && normalizeViKey(r.name) === normName;
      });
      if (byBaseRuntimeName) {
        matchedId = byBaseRuntimeName;
      } else if (
        baseSkillMetaByName.has(normName) &&
        !usedSkillIds.has(baseSkillMetaByName.get(normName)!)
      ) {
        matchedId = baseSkillMetaByName.get(normName)!;
      } else if (registry.get(slugId) && !usedSkillIds.has(slugId)) {
        matchedId = slugId;
      } else if (
        nameToCodedId.has(normName) &&
        !usedSkillIds.has(nameToCodedId.get(normName)!)
      ) {
        matchedId = nameToCodedId.get(normName)!;
      } else if (
        archiveSkills.length === base.skillIds.length &&
        base.skillIds[idx] &&
        !usedSkillIds.has(base.skillIds[idx]) &&
        registry.get(base.skillIds[idx])
      ) {
        matchedId = base.skillIds[idx];
      }

      const finalId = matchedId ?? slugId;
      const isCoded = Boolean(matchedId && registry.get(matchedId));
      usedSkillIds.add(finalId);
      if (isCoded) {
        resolvedSkillIds.push(finalId);
      }

      resolvedSkillsMeta.push({
        id: finalId,
        name: ask.name,
        nameZh: ask.name_zh ?? null,
        description: ask.description,
        descriptionZh: ask.description_zh ?? null,
        tags: Array.isArray(ask.tags) ? [...ask.tags] : [],
        frequency: ask.frequency ?? null,
        isCoded,
      });
    }
  } else {
    // Archive card has no skills array -> keep base skills
    for (const sid of base.skillIds) {
      const reg = registry.get(sid);
      const baseMeta = base.skillsMeta.find((m) => m.id === sid);
      if (reg) resolvedSkillIds.push(sid);
      resolvedSkillsMeta.push({
        id: sid,
        name: baseMeta?.name ?? reg?.name ?? sid,
        description: baseMeta?.description ?? reg?.description ?? "",
        tags: baseMeta?.tags ?? reg?.tags ?? [],
        frequency: baseMeta?.frequency ?? reg?.frequency ?? null,
        isCoded: Boolean(reg),
      });
    }
  }

  // Respect explicit Studio companion override; otherwise sync live from Archive (Archive as truth)
  const archiveCompanions = Array.from(
    new Set(
      [
        ...(row.companion
          ? row.companion.split(/[,;/|]+/).map((s) => s.trim())
          : []),
        ...(row.extra_metadata?.companion_fallback_names ?? []),
      ].filter(Boolean)
    )
  );
  const companions = preserveExplicitCompanions
    ? [...(base.companionNames ?? [])]
    : archiveCompanions.length > 0
      ? archiveCompanions
      : [...(base.companionNames ?? [])];

  const gender: GeneralVariant["gender"] =
    row.gender === "female" || row.gender === "unknown"
      ? row.gender
      : row.gender === "male"
        ? "male"
        : base.gender;

  return {
    ...base,
    archiveCardId: row.id,
    archiveSlug: row.slug,
    cardCode: row.card_code,
    packNumber: row.pack_number,
    name: row.name,
    nameZh: row.name_zh,
    title: row.title ?? base.title ?? null,
    titleZh: row.title_zh,
    packName: row.pack?.name ?? base.packName ?? null,
    faction: primaryFaction,
    secondaryFaction,
    hp:
      row.hp !== null && row.hp !== undefined && Number.isFinite(Number(row.hp))
        ? Number(row.hp)
        : base.hp,
    hpMax: row.hp_max ?? null,
    gender,
    imageUrl,
    gzImageUrl,
    skillIds: resolvedSkillIds,
    skillsMeta: resolvedSkillsMeta,
    companionNames: companions,
    faqNotes: row.faq_notes,
    isVerified: Boolean(row.extra_metadata?.is_verified),
    isDiy: Boolean(row.is_diy),
    hasUncodedSkills: resolvedSkillsMeta.some((s) => s.isCoded === false),
  };
}
