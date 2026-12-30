import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  CARD_DEFINITIONS,
  DEFAULT_OFFICIAL_GENERALS,
  OFFICIAL_DSL_SKILLS,
  buildDeckV1,
  compileDeclarativeSkill,
  compileFlowCardEffectV2,
  compileFlowSkillV2,
  convertLegacyDslToFlowV2,
  createDefaultSkillRegistry,
  type CardDefinition,
  type CardInstance,
  type FlowCardEffectSpecV2,
  type FlowSkillSpecV2,
  type GeneralVariant,
  type SkillRegistry,
} from "@/game-engine";
import {
  clearCustomCardEffects,
  compileDeclarativeCardEffect,
  compileSandboxCardEffect,
  compileSandboxSkill,
  registerCustomCardEffect,
} from "@/game-engine/skills/sandbox-compiler";
import type {
  StudioCardRecord,
  StudioDeckCopySpec,
  StudioGeneralRecord,
  StudioSkillRecord,
  StudioSnapshotPayload,
} from "./types";

const LOCAL_STORE_PATH = path.join(
  process.cwd(),
  "src",
  "data",
  "game-studio-local.json"
);

interface LocalStoreFile {
  skills: Record<string, StudioSkillRecord>;
  generals: Record<string, StudioGeneralRecord>;
  cards: Record<string, StudioCardRecord>;
  updatedAt: string;
}

function readLocalStore(): LocalStoreFile {
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(LOCAL_STORE_PATH, "utf8")
      ) as Partial<LocalStoreFile>;
      return {
        skills: parsed.skills ?? {},
        generals: parsed.generals ?? {},
        cards: parsed.cards ?? {},
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt local file
  }
  return {
    skills: {},
    generals: {},
    cards: {},
    updatedAt: new Date().toISOString(),
  };
}

function writeLocalStore(data: LocalStoreFile): void {
  data.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

function loadEnvLocalIfNeeded(): void {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) return;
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

function getServiceOrAnonClient(preferService = false): SupabaseClient | null {
  loadEnvLocalIfNeeded();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const isValid = (k?: string) =>
    Boolean(k && k.length > 20 && !k.includes("your-"));
  const key = preferService
    ? isValid(serviceKey)
      ? serviceKey
      : isValid(anonKey)
        ? anonKey
        : undefined
    : isValid(anonKey)
      ? anonKey
      : isValid(serviceKey)
        ? serviceKey
        : undefined;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  return (
    msg.includes("42p01") ||
    msg.includes("pgrst205") ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

export function getBuiltInSkillsList(): StudioSkillRecord[] {
  const reg = createDefaultSkillRegistry();
  const dslById = new Map(OFFICIAL_DSL_SKILLS.map((s) => [s.id, s]));
  return reg.list().map((sk) => {
    const dsl = dslById.get(sk.id) ?? null;
    const flowSpec =
      (sk.flowSpec as FlowSkillSpecV2 | undefined) ??
      (dsl ? convertLegacyDslToFlowV2(dsl) : null);
    return {
      id: sk.id,
      name: sk.name,
      description: sk.description,
      tags: [...(sk.tags ?? [])],
      frequency: sk.frequency ?? null,
      compulsory: sk.compulsory,
      authorMode: flowSpec ? "dsl" : "code",
      dslSpec: dsl,
      flowSpec,
      codeSource: flowSpec
        ? null
        : `// Kỹ năng core tích hợp sẵn (${sk.id}).\n// Bạn có thể ghi đè bằng code mới hoặc chuyển sang Visual Flow Builder.`,
      enabled: true,
      isBuiltIn: true,
    };
  });
}

export function getBuiltInGeneralsList(): StudioGeneralRecord[] {
  return DEFAULT_OFFICIAL_GENERALS.map((g) => ({
    id: g.id,
    archiveCardId: g.archiveCardId ?? null,
    name: g.name,
    title: g.title ?? null,
    packName: g.packName ?? null,
    faction: g.faction,
    secondaryFaction: g.secondaryFaction ?? null,
    hp: g.hp,
    gender: g.gender,
    imageUrl: g.imageUrl ?? null,
    skillIds: [...g.skillIds],
    companionNames: [...(g.companionNames ?? [])],
    enabled: true,
    isBuiltIn: true,
  }));
}

export function getBuiltInCardsList(): StudioCardRecord[] {
  const baseDeck = buildDeckV1();
  const copiesByKind = new Map<string, StudioDeckCopySpec[]>();
  for (const inst of baseDeck) {
    const arr = copiesByKind.get(inst.kind) ?? [];
    arr.push({ suit: inst.suit, rank: inst.rank });
    copiesByKind.set(inst.kind, arr);
  }

  return Object.values(CARD_DEFINITIONS).map((def) => ({
    kind: def.kind,
    name: def.name,
    shortSubTitle: def.shortSubTitle ?? null,
    category: def.category,
    isDelayedScroll: Boolean(def.isDelayedScroll),
    packLabel: def.packLabel,
    timingLabel: def.timingLabel,
    targetLabel: def.targetLabel,
    effectLabel: def.effectLabel,
    description: def.description,
    element: def.element ?? null,
    equipSlot: def.equipSlot ?? null,
    weaponRange: def.weaponRange ?? null,
    imagePath: def.imagePath ?? null,
    isSlash: Boolean(def.isSlash),
    isAoeScroll: Boolean(def.isAoeScroll),
    effectMode: "builtin",
    effectDsl: null,
    effectCode: null,
    deckCopies: copiesByKind.get(def.kind) ?? [],
    enabled: true,
    isBuiltIn: true,
  }));
}

function mapSkillRow(row: Record<string, unknown>): StudioSkillRecord {
  const rawDsl = row.dsl_spec as Record<string, unknown> | null;
  const isV2 = Boolean(rawDsl && rawDsl.version === 2);
  return {
    id: String(row.id),
    name: String(row.name ?? row.id),
    description: String(row.description ?? ""),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    frequency: row.frequency ? String(row.frequency) : null,
    compulsory: Boolean(row.compulsory),
    authorMode: row.author_mode === "code" ? "code" : "dsl",
    dslSpec: isV2 ? null : ((rawDsl as StudioSkillRecord["dslSpec"]) ?? null),
    flowSpec: isV2
      ? (rawDsl as unknown as FlowSkillSpecV2)
      : rawDsl
        ? convertLegacyDslToFlowV2(rawDsl as NonNullable<StudioSkillRecord["dslSpec"]>)
        : null,
    codeSource: row.code_source ? String(row.code_source) : null,
    enabled: row.enabled !== false,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapGeneralRow(row: Record<string, unknown>): StudioGeneralRecord {
  return {
    id: String(row.id),
    archiveCardId: row.archive_card_id ? String(row.archive_card_id) : null,
    name: String(row.name ?? row.id),
    title: row.title ? String(row.title) : null,
    packName: row.pack_name ? String(row.pack_name) : null,
    faction: (row.faction as StudioGeneralRecord["faction"]) ?? "qun",
    secondaryFaction:
      (row.secondary_faction as StudioGeneralRecord["secondaryFaction"]) ?? null,
    hp: Number(row.hp ?? 2),
    gender: (row.gender as StudioGeneralRecord["gender"]) ?? "male",
    imageUrl: row.image_url ? String(row.image_url) : null,
    skillIds: Array.isArray(row.skill_ids) ? (row.skill_ids as string[]) : [],
    companionNames: Array.isArray(row.companion_names)
      ? (row.companion_names as string[])
      : [],
    enabled: row.enabled !== false,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapCardRow(row: Record<string, unknown>): StudioCardRecord {
  const rawEff = row.effect_dsl as Record<string, unknown> | null;
  const isV2 = Boolean(rawEff && rawEff.version === 2);
  return {
    kind: String(row.kind),
    name: String(row.name ?? row.kind),
    shortSubTitle: row.short_sub_title ? String(row.short_sub_title) : null,
    category: (row.category as StudioCardRecord["category"]) ?? "scroll",
    isDelayedScroll: Boolean(row.is_delayed_scroll),
    packLabel: String(row.pack_label ?? "Tùy chỉnh · Studio"),
    timingLabel: String(row.timing_label ?? "Giai đoạn hành động"),
    targetLabel: String(row.target_label ?? "1 người chơi khác"),
    effectLabel: String(row.effect_label ?? ""),
    description: String(row.description ?? ""),
    element: (row.element as StudioCardRecord["element"]) ?? null,
    equipSlot: (row.equip_slot as StudioCardRecord["equipSlot"]) ?? null,
    weaponRange:
      row.weapon_range !== null && row.weapon_range !== undefined
        ? Number(row.weapon_range)
        : null,
    imagePath: row.image_path ? String(row.image_path) : null,
    isSlash: Boolean(row.is_slash),
    isAoeScroll: Boolean(row.is_aoe_scroll),
    effectMode:
      row.effect_mode === "code"
        ? "code"
        : row.effect_mode === "dsl"
          ? "dsl"
          : "builtin",
    effectDsl: isV2 ? null : ((rawEff as StudioCardRecord["effectDsl"]) ?? null),
    effectFlow: isV2 ? (rawEff as unknown as FlowCardEffectSpecV2) : null,
    effectCode: row.effect_code ? String(row.effect_code) : null,
    deckCopies: Array.isArray(row.deck_copies)
      ? (row.deck_copies as StudioDeckCopySpec[])
      : null,
    enabled: row.enabled !== false,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function loadStudioOverrides(): Promise<{
  backend: "supabase" | "local_fallback";
  migrationNeeded: boolean;
  skills: Record<string, StudioSkillRecord>;
  generals: Record<string, StudioGeneralRecord>;
  cards: Record<string, StudioCardRecord>;
}> {
  const client = getServiceOrAnonClient(false);
  if (client) {
    const [skRes, genRes, cardRes] = await Promise.all([
      client.from("game_studio_skills").select("*"),
      client.from("game_studio_generals").select("*"),
      client.from("game_studio_cards").select("*"),
    ]);

    if (
      !isMissingTableError(skRes.error) &&
      !isMissingTableError(genRes.error) &&
      !isMissingTableError(cardRes.error) &&
      !skRes.error &&
      !genRes.error &&
      !cardRes.error
    ) {
      const skills: Record<string, StudioSkillRecord> = {};
      for (const row of (skRes.data ?? []) as Record<string, unknown>[]) {
        const mapped = mapSkillRow(row);
        skills[mapped.id] = mapped;
      }
      const generals: Record<string, StudioGeneralRecord> = {};
      for (const row of (genRes.data ?? []) as Record<string, unknown>[]) {
        const mapped = mapGeneralRow(row);
        generals[mapped.id] = mapped;
      }
      const cards: Record<string, StudioCardRecord> = {};
      for (const row of (cardRes.data ?? []) as Record<string, unknown>[]) {
        const mapped = mapCardRow(row);
        cards[mapped.kind] = mapped;
      }
      return {
        backend: "supabase",
        migrationNeeded: false,
        skills,
        generals,
        cards,
      };
    }
  }

  const local = readLocalStore();
  return {
    backend: "local_fallback",
    migrationNeeded: Boolean(client),
    skills: local.skills,
    generals: local.generals,
    cards: local.cards,
  };
}

export async function loadFullStudioSnapshot(): Promise<StudioSnapshotPayload> {
  const overrides = await loadStudioOverrides();

  const skillMap = new Map<string, StudioSkillRecord>();
  for (const s of getBuiltInSkillsList()) skillMap.set(s.id, s);
  for (const [id, ov] of Object.entries(overrides.skills)) {
    const existing = skillMap.get(id);
    skillMap.set(id, { ...ov, isBuiltIn: Boolean(existing?.isBuiltIn) });
  }

  const genMap = new Map<string, StudioGeneralRecord>();
  for (const g of getBuiltInGeneralsList()) genMap.set(g.id, g);
  for (const [id, ov] of Object.entries(overrides.generals)) {
    const existing = genMap.get(id);
    genMap.set(id, { ...ov, isBuiltIn: Boolean(existing?.isBuiltIn) });
  }

  const cardMap = new Map<string, StudioCardRecord>();
  for (const c of getBuiltInCardsList()) cardMap.set(c.kind, c);
  for (const [kind, ov] of Object.entries(overrides.cards)) {
    const existing = cardMap.get(kind);
    cardMap.set(kind, {
      ...ov,
      deckCopies: ov.deckCopies ?? existing?.deckCopies ?? [],
      isBuiltIn: Boolean(existing?.isBuiltIn),
    });
  }

  return {
    backend: overrides.backend,
    migrationNeeded: overrides.migrationNeeded,
    skills: Array.from(skillMap.values()),
    generals: Array.from(genMap.values()),
    cards: Array.from(cardMap.values()),
  };
}

export async function upsertStudioSkill(
  record: StudioSkillRecord,
  supabaseAdmin?: SupabaseClient | null
): Promise<{ backend: "supabase" | "local_fallback" }> {
  const client = supabaseAdmin ?? getServiceOrAnonClient(true);
  if (client) {
    const { error } = await client.from("game_studio_skills").upsert({
      id: record.id,
      name: record.name,
      description: record.description,
      tags: record.tags,
      frequency: record.frequency,
      compulsory: record.compulsory,
      author_mode: record.authorMode,
      dsl_spec: record.flowSpec ?? record.dslSpec,
      code_source: record.codeSource,
      enabled: record.enabled,
      updated_at: new Date().toISOString(),
    });
    if (!error) return { backend: "supabase" };
    if (!isMissingTableError(error)) {
      throw new Error(error.message);
    }
  }
  const local = readLocalStore();
  local.skills[record.id] = { ...record, updatedAt: new Date().toISOString() };
  writeLocalStore(local);
  return { backend: "local_fallback" };
}

export async function deleteStudioSkill(
  id: string,
  supabaseAdmin?: SupabaseClient | null
): Promise<{ backend: "supabase" | "local_fallback" }> {
  const client = supabaseAdmin ?? getServiceOrAnonClient(true);
  if (client) {
    const { error } = await client
      .from("game_studio_skills")
      .delete()
      .eq("id", id);
    if (!error) return { backend: "supabase" };
    if (!isMissingTableError(error)) throw new Error(error.message);
  }
  const local = readLocalStore();
  delete local.skills[id];
  writeLocalStore(local);
  return { backend: "local_fallback" };
}

export async function upsertStudioGeneral(
  record: StudioGeneralRecord,
  supabaseAdmin?: SupabaseClient | null
): Promise<{ backend: "supabase" | "local_fallback" }> {
  const client = supabaseAdmin ?? getServiceOrAnonClient(true);
  if (client) {
    const { error } = await client.from("game_studio_generals").upsert({
      id: record.id,
      archive_card_id: record.archiveCardId || null,
      name: record.name,
      title: record.title,
      pack_name: record.packName,
      faction: record.faction,
      secondary_faction: record.secondaryFaction,
      hp: record.hp,
      gender: record.gender,
      image_url: record.imageUrl,
      skill_ids: record.skillIds,
      companion_names: record.companionNames,
      enabled: record.enabled,
      updated_at: new Date().toISOString(),
    });
    if (!error) return { backend: "supabase" };
    if (!isMissingTableError(error)) throw new Error(error.message);
  }
  const local = readLocalStore();
  local.generals[record.id] = { ...record, updatedAt: new Date().toISOString() };
  writeLocalStore(local);
  return { backend: "local_fallback" };
}

export async function deleteStudioGeneral(
  id: string,
  supabaseAdmin?: SupabaseClient | null
): Promise<{ backend: "supabase" | "local_fallback" }> {
  const client = supabaseAdmin ?? getServiceOrAnonClient(true);
  if (client) {
    const { error } = await client
      .from("game_studio_generals")
      .delete()
      .eq("id", id);
    if (!error) return { backend: "supabase" };
    if (!isMissingTableError(error)) throw new Error(error.message);
  }
  const local = readLocalStore();
  delete local.generals[id];
  writeLocalStore(local);
  return { backend: "local_fallback" };
}

export async function upsertStudioCard(
  record: StudioCardRecord,
  supabaseAdmin?: SupabaseClient | null
): Promise<{ backend: "supabase" | "local_fallback" }> {
  const client = supabaseAdmin ?? getServiceOrAnonClient(true);
  if (client) {
    const { error } = await client.from("game_studio_cards").upsert({
      kind: record.kind,
      name: record.name,
      short_sub_title: record.shortSubTitle,
      category: record.category,
      is_delayed_scroll: record.isDelayedScroll,
      pack_label: record.packLabel,
      timing_label: record.timingLabel,
      target_label: record.targetLabel,
      effect_label: record.effectLabel,
      description: record.description,
      element: record.element,
      equip_slot: record.equipSlot,
      weapon_range: record.weaponRange,
      image_path: record.imagePath,
      is_slash: record.isSlash,
      is_aoe_scroll: record.isAoeScroll,
      effect_mode: record.effectMode,
      effect_dsl: record.effectFlow ?? record.effectDsl,
      effect_code: record.effectCode,
      deck_copies: record.deckCopies,
      enabled: record.enabled,
      updated_at: new Date().toISOString(),
    });
    if (!error) return { backend: "supabase" };
    if (!isMissingTableError(error)) throw new Error(error.message);
  }
  const local = readLocalStore();
  local.cards[record.kind] = { ...record, updatedAt: new Date().toISOString() };
  writeLocalStore(local);
  return { backend: "local_fallback" };
}

export async function deleteStudioCard(
  kind: string,
  supabaseAdmin?: SupabaseClient | null
): Promise<{ backend: "supabase" | "local_fallback" }> {
  const client = supabaseAdmin ?? getServiceOrAnonClient(true);
  if (client) {
    const { error } = await client
      .from("game_studio_cards")
      .delete()
      .eq("kind", kind);
    if (!error) return { backend: "supabase" };
    if (!isMissingTableError(error)) throw new Error(error.message);
  }
  const local = readLocalStore();
  delete local.cards[kind];
  writeLocalStore(local);
  return { backend: "local_fallback" };
}

/**
 * Builds the merged live SkillRegistry, CardDefinitions, Custom Card Effects,
 * Custom Deck, and Studio Generals for hot-reload inside `game-server`!
 */
export async function buildStudioRuntimeBundle(): Promise<{
  registry: SkillRegistry;
  studioGenerals: GeneralVariant[];
  deck: CardInstance[];
  cardDefinitions: Record<string, CardDefinition>;
  compileWarnings: string[];
}> {
  const snapshot = await loadFullStudioSnapshot();
  const registry = createDefaultSkillRegistry();
  const compileWarnings: string[] = [];

  // 1. Apply Studio Skills (DSL + Sandbox Code)
  for (const sk of snapshot.skills) {
    if (!sk.enabled) continue;
    // Skip untouched built-ins that still have placeholder code comment
    if (
      sk.isBuiltIn &&
      sk.authorMode === "code" &&
      (!sk.codeSource || sk.codeSource.includes("Kỹ năng core tích hợp sẵn"))
    ) {
      continue;
    }
    try {
      if (sk.authorMode === "dsl" && sk.flowSpec) {
        const compiled = compileFlowSkillV2({
          ...sk.flowSpec,
          version: 2,
          id: sk.id,
          name: sk.name,
          description: sk.description,
          tags: sk.tags,
          frequency: sk.frequency,
          compulsory: sk.compulsory,
        });
        registry.register(compiled);
      } else if (sk.authorMode === "dsl" && sk.dslSpec) {
        const compiled = compileDeclarativeSkill({
          ...sk.dslSpec,
          id: sk.id,
          name: sk.name,
          description: sk.description,
          tags: sk.tags,
          frequency: sk.frequency,
          compulsory: sk.compulsory,
        });
        registry.register(compiled);
      } else if (sk.authorMode === "code" && sk.codeSource?.trim()) {
        const compiled = compileSandboxSkill({
          id: sk.id,
          name: sk.name,
          description: sk.description,
          tags: sk.tags,
          frequency: sk.frequency,
          compulsory: sk.compulsory,
          codeSource: sk.codeSource,
        });
        registry.register(compiled);
      }
    } catch (err) {
      compileWarnings.push(
        `Skill [${sk.id}]: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // 2. Apply Studio Cards (metadata + custom effects + custom deck)
  clearCustomCardEffects();
  const deck: CardInstance[] = [];
  let seq = 1;
  for (const card of snapshot.cards) {
    const def: CardDefinition = {
      kind: card.kind,
      name: card.name,
      shortSubTitle: card.shortSubTitle ?? undefined,
      category: card.category,
      isDelayedScroll: card.isDelayedScroll || undefined,
      packLabel: card.packLabel,
      timingLabel: card.timingLabel,
      targetLabel: card.targetLabel,
      effectLabel: card.effectLabel,
      description: card.description,
      element: card.element ?? undefined,
      equipSlot: card.equipSlot ?? undefined,
      weaponRange: card.weaponRange ?? undefined,
      imagePath: card.imagePath,
      isSlash: card.isSlash || undefined,
      isAoeScroll: card.isAoeScroll || undefined,
    };
    CARD_DEFINITIONS[card.kind] = def;

    if (card.enabled) {
      try {
        if (card.effectMode === "dsl" && card.effectFlow) {
          registerCustomCardEffect(
            compileFlowCardEffectV2(card.kind, card.effectFlow)
          );
        } else if (card.effectMode === "dsl" && card.effectDsl) {
          registerCustomCardEffect(
            compileDeclarativeCardEffect(card.kind, card.effectDsl)
          );
        } else if (card.effectMode === "code" && card.effectCode?.trim()) {
          registerCustomCardEffect(
            compileSandboxCardEffect(card.kind, card.effectCode)
          );
        }
      } catch (err) {
        compileWarnings.push(
          `Card [${card.kind}]: ${err instanceof Error ? err.message : String(err)}`
        );
      }

      const copies = card.deckCopies ?? [];
      for (const cp of copies) {
        deck.push({
          instanceId: `c_${seq}_${card.kind}`,
          kind: card.kind,
          suit: cp.suit,
          rank: cp.rank,
        });
        seq += 1;
      }
    }
  }

  // 3. Build Studio Generals list (enabled only)
  const studioGenerals: GeneralVariant[] = snapshot.generals
    .filter((g) => g.enabled)
    .map((g) => ({
      id: g.id,
      archiveCardId: g.archiveCardId ?? undefined,
      archiveSlug: g.archiveSlug ?? null,
      cardCode: g.cardCode ?? null,
      packNumber: g.packNumber ?? null,
      name: g.name,
      nameZh: g.nameZh ?? null,
      title: g.title,
      titleZh: g.titleZh ?? null,
      packName: g.packName,
      faction: g.faction,
      secondaryFaction: g.secondaryFaction,
      hp: g.hp,
      hpMax: g.hpMax ?? null,
      gender: g.gender,
      imageUrl: g.imageUrl,
      skillIds: [...g.skillIds],
      skillsMeta: g.skillIds.map((sid) => {
        const regSk = registry.get(sid);
        return {
          id: sid,
          name: regSk?.name ?? sid,
          description: regSk?.description ?? "",
          tags: regSk?.tags ?? [],
          frequency: regSk?.frequency ?? null,
          isCoded: Boolean(regSk),
        };
      }),
      companionNames: g.companionNames,
      faqNotes: g.faqNotes ?? null,
      isVerified: g.isVerified,
      isDiy: g.isDiy,
      allowIncompletePlay: g.allowIncompletePlay,
    }));

  return {
    registry,
    studioGenerals,
    deck: deck.length > 0 ? deck : buildDeckV1(),
    cardDefinitions: CARD_DEFINITIONS,
    compileWarnings,
  };
}
