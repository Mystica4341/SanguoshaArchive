import { createClient } from "@supabase/supabase-js";
import {
  CARD_DEFINITIONS,
  DEFAULT_OFFICIAL_GENERALS,
  buildDeckV1,
  clearCustomCardEffects,
  compileDeclarativeSkill,
  compileFlowCardEffectV2,
  compileFlowSkillV2,
  createDefaultSkillRegistry,
  registerCustomCardEffect,
  type CardDefinition,
  type CardInstance,
  type DeclarativeSkillSpec,
  type FactionCode,
  type FlowCardEffectSpecV2,
  type FlowSkillSpecV2,
  type GeneralSkillMeta,
  type GeneralVariant,
  type SkillRegistry,
  type Suit,
} from "../../src/game-engine";
import portraitCropsJson from "../../src/data/portrait-crops.json";
import type { WorkerEnv } from "./cf-types";

interface StoredCropMeta {
  leftPct?: number;
  updatedAt?: number;
  cardDual?: { updatedAt?: number } | null;
  gz?: { updatedAt?: number } | null;
  gzDual?: { updatedAt?: number } | null;
}

interface ArchiveGeneralRow {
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
  images: Array<{ url: string; is_primary?: boolean }> | null;
  skills: Array<{
    name: string;
    name_zh?: string | null;
    description: string;
    description_zh?: string | null;
    tags?: string[];
    frequency?: string | null;
  }> | null;
  faction: { slug?: string; name?: string } | null;
  secondary_faction: { slug?: string; name?: string } | null;
  pack: { name?: string; game_mode?: string; sort_order?: number } | null;
}

export interface EdgeRuntimeBundle {
  generals: GeneralVariant[];
  registry: SkillRegistry;
  deck: CardInstance[];
  warnings: string[];
  loadedAt: number;
}

const PORTRAIT_CROPS: Record<string, StoredCropMeta> =
  ((portraitCropsJson as { crops?: Record<string, StoredCropMeta> }).crops ?? {});

function normalizeViKey(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function slugifySkillName(name: string): string {
  return normalizeViKey(name)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function mapFactionSlug(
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

function resolveRemotePortraitUrl(
  assetsBaseUrl: string,
  generalId: string,
  variant: "card" | "gz"
): string | null {
  const cleanBase = assetsBaseUrl.replace(/\/+$/, "");
  if (!cleanBase) return null;
  const entry = PORTRAIT_CROPS[generalId];
  if (!entry) return null;
  const fileName = variant === "gz" ? `${generalId}-gz.webp` : `${generalId}.webp`;
  if (variant === "gz" && (entry.gz || entry.gzDual)) {
    const v = entry.gzDual?.updatedAt ?? entry.gz?.updatedAt ?? entry.updatedAt ?? 1;
    return `${cleanBase}/portraits/${fileName}?v=${v}`;
  }
  if (
    variant === "card" &&
    (typeof entry.leftPct === "number" || Boolean(entry.cardDual))
  ) {
    const v = entry.cardDual?.updatedAt ?? entry.updatedAt ?? 1;
    return `${cleanBase}/portraits/${fileName}?v=${v}`;
  }
  return null;
}

function pickBestArchiveRow(
  base: Pick<GeneralVariant, "archiveCardId" | "name">,
  rowsById: Map<string, ArchiveGeneralRow>,
  rowsByName: Map<string, ArchiveGeneralRow[]>
): ArchiveGeneralRow | null {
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

function mergeEdgeGeneralWithArchive(
  base: GeneralVariant,
  row: ArchiveGeneralRow | null,
  registry: SkillRegistry,
  codedByName: Map<string, string>,
  assetsBaseUrl: string,
  preserveExplicitCompanions: boolean
): GeneralVariant {
  const preCropped = resolveRemotePortraitUrl(assetsBaseUrl, base.id, "card");
  const preCroppedGz = resolveRemotePortraitUrl(assetsBaseUrl, base.id, "gz");

  if (!row) {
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
    mapFactionSlug(row.faction?.slug ?? row.faction?.name) ?? base.faction;
  const secondaryFaction =
    mapFactionSlug(row.secondary_faction?.slug ?? row.secondary_faction?.name) ??
    null;

  const archiveSkills = Array.isArray(row.skills) ? row.skills : [];
  const baseSkillMetaByName = new Map(
    base.skillsMeta.map((m) => [normalizeViKey(m.name), m.id])
  );
  const usedIds = new Set<string>();
  const resolvedSkillIds: string[] = [];
  const resolvedSkillsMeta: GeneralSkillMeta[] = [];

  if (archiveSkills.length > 0) {
    for (let idx = 0; idx < archiveSkills.length; idx += 1) {
      const ask = archiveSkills[idx];
      const normName = normalizeViKey(ask.name);
      const slugId = slugifySkillName(ask.name);

      let matchedId: string | null = null;
      const byBaseRuntimeName = base.skillIds.find((sid) => {
        if (usedIds.has(sid)) return false;
        const r = registry.get(sid);
        return r && normalizeViKey(r.name) === normName;
      });
      if (byBaseRuntimeName) {
        matchedId = byBaseRuntimeName;
      } else if (
        baseSkillMetaByName.has(normName) &&
        !usedIds.has(baseSkillMetaByName.get(normName)!)
      ) {
        matchedId = baseSkillMetaByName.get(normName)!;
      } else if (registry.get(slugId) && !usedIds.has(slugId)) {
        matchedId = slugId;
      } else if (
        codedByName.has(normName) &&
        !usedIds.has(codedByName.get(normName)!)
      ) {
        matchedId = codedByName.get(normName)!;
      } else if (
        archiveSkills.length === base.skillIds.length &&
        base.skillIds[idx] &&
        !usedIds.has(base.skillIds[idx]) &&
        registry.get(base.skillIds[idx])
      ) {
        matchedId = base.skillIds[idx];
      }

      const finalId = matchedId ?? slugId;
      const isCoded = Boolean(matchedId && registry.get(matchedId));
      usedIds.add(finalId);
      if (isCoded) resolvedSkillIds.push(finalId);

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

/**
 * Edge-pure runtime loader for Cloudflare Workers:
 * - Zero node:fs, zero node:vm
 * - Loads Studio overrides (Flow DSL v2 + Legacy DSL) + Archive cards live from Supabase REST
 */
export async function loadEdgeRuntimeBundle(
  env: WorkerEnv
): Promise<EdgeRuntimeBundle> {
  const registry = createDefaultSkillRegistry();
  const warnings: string[] = [];
  const rawAssetsBase = (env.NEXT_PUBLIC_GAME_ASSETS_BASE_URL ?? "").trim();
  const assetsBaseUrl = /^https?:\/\//i.test(rawAssetsBase)
    ? rawAssetsBase
    : "";
  let deck = buildDeckV1();
  clearCustomCardEffects();

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    (env.SUPABASE_SERVICE_ROLE_KEY &&
    !env.SUPABASE_SERVICE_ROLE_KEY.includes("your-")
      ? env.SUPABASE_SERVICE_ROLE_KEY
      : undefined) ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    const codedByName = new Map(
      registry.list().map((s) => [normalizeViKey(s.name), s.id])
    );
    const generals = DEFAULT_OFFICIAL_GENERALS.map((g) =>
      mergeEdgeGeneralWithArchive(g, null, registry, codedByName, assetsBaseUrl, false)
    );
    return { generals, registry, deck, warnings, loadedAt: Date.now() };
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });

  // Fetch Studio tables + Archive general cards in parallel
  const [skRes, genRes, cardRes, archiveRes] = await Promise.all([
    supabase.from("game_studio_skills").select("*"),
    supabase.from("game_studio_generals").select("*"),
    supabase.from("game_studio_cards").select("*"),
    supabase
      .from("cards")
      .select(
        `
        id, slug, is_diy, name, name_zh, title, title_zh, card_code, pack_number,
        hp, hp_max, gender, companion, faq_notes, extra_metadata, images, skills,
        faction:factions!cards_faction_id_fkey(slug, name),
        secondary_faction:factions!cards_secondary_faction_id_fkey(slug, name),
        pack:packs!cards_pack_id_fkey(name, game_mode, sort_order)
      `
      )
      .eq("card_type", "general")
      .limit(500),
  ]);

  // 1. Apply Studio Skills (Flow v2 & Legacy DSL — Edge-safe, no node:vm!)
  if (!skRes.error && Array.isArray(skRes.data)) {
    for (const row of skRes.data as Array<Record<string, unknown>>) {
      if (row.enabled === false) continue;
      const id = String(row.id);
      const name = String(row.name ?? id);
      const description = String(row.description ?? "");
      const tags = Array.isArray(row.tags) ? (row.tags as string[]) : [];
      const frequency = row.frequency ? String(row.frequency) : null;
      const compulsory = Boolean(row.compulsory);
      const authorMode = row.author_mode === "code" ? "code" : "dsl";
      const rawDsl = row.dsl_spec as Record<string, unknown> | null;

      if (authorMode === "code") {
        warnings.push(
          `Skill [${id}] dùng JS Sandbox (không hỗ trợ trên Cloudflare Workers Edge — hãy dùng Flow v2 hoặc TypeScript preset).`
        );
        continue;
      }
      if (!rawDsl) continue;

      try {
        if (rawDsl.version === 2) {
          const spec = rawDsl as unknown as FlowSkillSpecV2;
          registry.register(
            compileFlowSkillV2({
              ...spec,
              version: 2,
              id,
              name,
              description,
              tags,
              frequency,
              compulsory,
            })
          );
        } else {
          const spec = rawDsl as unknown as DeclarativeSkillSpec;
          registry.register(
            compileDeclarativeSkill({
              ...spec,
              id,
              name,
              description,
              tags,
              frequency,
              compulsory,
            })
          );
        }
      } catch (err) {
        warnings.push(
          `Skill [${id}]: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  }

  // 2. Apply Studio Cards (Flow Card v2 + custom deck copies)
  if (!cardRes.error && Array.isArray(cardRes.data) && cardRes.data.length > 0) {
    const customDeck: CardInstance[] = [];
    let seq = 1;
    const overriddenKinds = new Set<string>();

    for (const row of cardRes.data as Array<Record<string, unknown>>) {
      const kind = String(row.kind);
      overriddenKinds.add(kind);
      const def: CardDefinition = {
        kind,
        name: String(row.name ?? kind),
        shortSubTitle: row.short_sub_title ? String(row.short_sub_title) : undefined,
        category: (row.category as CardDefinition["category"]) ?? "scroll",
        isDelayedScroll: Boolean(row.is_delayed_scroll) || undefined,
        packLabel: String(row.pack_label ?? "Tùy chỉnh · Studio"),
        timingLabel: String(row.timing_label ?? "Giai đoạn hành động"),
        targetLabel: String(row.target_label ?? "1 người chơi khác"),
        effectLabel: String(row.effect_label ?? ""),
        description: String(row.description ?? ""),
        element: (row.element as CardDefinition["element"]) ?? undefined,
        equipSlot: (row.equip_slot as CardDefinition["equipSlot"]) ?? undefined,
        weaponRange:
          row.weapon_range !== null && row.weapon_range !== undefined
            ? Number(row.weapon_range)
            : undefined,
        imagePath: row.image_path ? String(row.image_path) : null,
        isSlash: Boolean(row.is_slash) || undefined,
        isAoeScroll: Boolean(row.is_aoe_scroll) || undefined,
      };
      CARD_DEFINITIONS[kind] = def;

      if (row.enabled !== false) {
        const rawEff = row.effect_dsl as Record<string, unknown> | null;
        if (row.effect_mode === "dsl" && rawEff?.version === 2) {
          try {
            registerCustomCardEffect(
              compileFlowCardEffectV2(
                kind,
                rawEff as unknown as FlowCardEffectSpecV2
              )
            );
          } catch (err) {
            warnings.push(
              `Card [${kind}]: ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }
        if (Array.isArray(row.deck_copies)) {
          for (const cp of row.deck_copies as Array<{ suit: Suit; rank: number }>) {
            customDeck.push({
              instanceId: `c_${seq}_${kind}`,
              kind,
              suit: cp.suit,
              rank: cp.rank,
            });
            seq += 1;
          }
        }
      }
    }

    // Keep built-in cards that weren't overridden in game_studio_cards
    const builtInDeck = buildDeckV1();
    for (const c of builtInDeck) {
      if (!overriddenKinds.has(c.kind)) {
        customDeck.push({ ...c, instanceId: `c_${seq}_${c.kind}` });
        seq += 1;
      }
    }
    if (customDeck.length > 0) {
      deck = customDeck;
    }
  }

  // 3. Merge built-in generals + Studio general overrides
  const genMap = new Map<string, GeneralVariant>();
  for (const g of DEFAULT_OFFICIAL_GENERALS) {
    genMap.set(g.id, { ...g, skillIds: [...g.skillIds], skillsMeta: [...g.skillsMeta] });
  }
  const explicitStudioIds = new Set<string>();
  if (!genRes.error && Array.isArray(genRes.data)) {
    for (const row of genRes.data as Array<Record<string, unknown>>) {
      const id = String(row.id);
      if (row.enabled === false) {
        genMap.delete(id);
        continue;
      }
      explicitStudioIds.add(id);
      const skillIds = Array.isArray(row.skill_ids)
        ? (row.skill_ids as string[])
        : [];
      genMap.set(id, {
        id,
        archiveCardId: row.archive_card_id ? String(row.archive_card_id) : undefined,
        name: String(row.name ?? id),
        title: row.title ? String(row.title) : null,
        packName: row.pack_name ? String(row.pack_name) : null,
        faction:
          (row.faction as Exclude<FactionCode, "hidden" | "careerist">) ?? "qun",
        secondaryFaction:
          (row.secondary_faction as Exclude<FactionCode, "hidden" | "careerist"> | null) ??
          null,
        hp: Number(row.hp ?? 2),
        gender:
          row.gender === "female" || row.gender === "unknown"
            ? row.gender
            : "male",
        imageUrl: row.image_url ? String(row.image_url) : null,
        skillIds,
        skillsMeta: skillIds.map((sid) => {
          const r = registry.get(sid);
          return {
            id: sid,
            name: r?.name ?? sid,
            description: r?.description ?? "",
            tags: r?.tags ?? [],
            frequency: r?.frequency ?? null,
            isCoded: Boolean(r),
          };
        }),
        companionNames: Array.isArray(row.companion_names)
          ? (row.companion_names as string[])
          : [],
      });
    }
  }

  // 4. Live-sync Archive metadata (Archive as Source of Truth)
  const archiveRows =
    (archiveRes.data as unknown as ArchiveGeneralRow[] | null) ?? [];
  const rowsById = new Map<string, ArchiveGeneralRow>();
  const rowsByName = new Map<string, ArchiveGeneralRow[]>();
  for (const row of archiveRows) {
    rowsById.set(row.id, row);
    const norm = normalizeViKey(row.name);
    const list = rowsByName.get(norm) ?? [];
    list.push(row);
    rowsByName.set(norm, list);
  }

  const codedByName = new Map(
    registry.list().map((s) => [normalizeViKey(s.name), s.id])
  );

  const generals = Array.from(genMap.values()).map((base) => {
    const match = pickBestArchiveRow(base, rowsById, rowsByName);
    return mergeEdgeGeneralWithArchive(
      base,
      match,
      registry,
      codedByName,
      assetsBaseUrl,
      explicitStudioIds.has(base.id)
    );
  });

  return {
    generals,
    registry,
    deck,
    warnings,
    loadedAt: Date.now(),
  };
}
