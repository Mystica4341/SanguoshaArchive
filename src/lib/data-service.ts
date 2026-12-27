import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "./supabase/server";
import { isSupabaseConfigured } from "./supabase/config";
import {
  DEMO_CARDS,
  DEMO_CHANGELOGS,
  DEMO_COMMENTS,
  DEMO_FACTIONS,
  DEMO_PACKS,
} from "./demo-data";
import {
  getEffectiveGameMode,
  naturalCompare,
  normalizeName,
  SKILL_FREQUENCY_OPTIONS,
  SKILL_TAG_DEFAULT_COLORS,
  SKILL_TAG_OPTIONS,
  SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS,
  SPECIAL_KEYWORD_DEFAULTS,
} from "./utils";
import { MAX_CARD_CHANGELOGS } from "./changelog-retention";
import { buildCardErrorsMap } from "./card-errors";
import {
  extractFallbackCompanionNames,
  pickBestCompanionMatch,
} from "./companion-links";
import type {
  CardChangelog,
  CardComment,
  CardEditProposal,
  CardImage,
  CardSkill,
  CardWithRelations,
  Faction,
  ImageProposalNote,
  Pack,
  Profile,
  SkillTaxonomyItem,
} from "@/types/database";
import type { CardErrorItem } from "./card-error-types";
import type { SkillCandidateCard } from "./skill-links";

export const CARD_RELATIONS_SELECT = `
  *,
  faction:factions!cards_faction_id_fkey(*),
  secondary_faction:factions!cards_secondary_faction_id_fkey(*),
  pack:packs!cards_pack_id_fkey(*)
`;

export const CARD_DETAIL_RELATIONS_SELECT = `
  ${CARD_RELATIONS_SELECT},
  creator:profiles!cards_created_by_fkey(id, display_name, avatar_url, role),
  updater:profiles!cards_updated_by_fkey(id, display_name, avatar_url, role)
`;

/**
 * Rewrite every card image URL to the server-side proxy endpoint.
 * - Admins receive `?original=1` (verified server-side per request, never publicly cached)
 *   so Admins view & save clean original images everywhere.
 * - Guests & Members receive the public watermarked endpoint (permanently baked via Sharp).
 */
function protectCardImages(
  card: CardWithRelations,
  isAdmin = false
): CardWithRelations {
  const suffix = isAdmin ? "?original=1" : "";
  const safeImages: CardImage[] = (card.images ?? []).map((img) => ({
    ...img,
    url: `/api/card-image/${card.id}/${encodeURIComponent(img.id)}${suffix}`,
    public_id: null,
  }));
  return {
    ...card,
    images: safeImages,
  };
}

/**
 * Scrub raw image URLs from changelog snapshots before sending to the client.
 */
function sanitizeChangelogs(logs: CardChangelog[]): CardChangelog[] {
  return logs.map((log) => ({
    ...log,
    snapshot_before: log.snapshot_before
      ? { ...log.snapshot_before, images: [] }
      : null,
    snapshot_after: log.snapshot_after
      ? { ...log.snapshot_after, images: [] }
      : {},
  }));
}

export function getDefaultSkillTaxonomy(): SkillTaxonomyItem[] {
  const tags: SkillTaxonomyItem[] = SKILL_TAG_OPTIONS.map((name, idx) => ({
    id: `default-tag-${idx}`,
    kind: "tag",
    name,
    color_hex: SKILL_TAG_DEFAULT_COLORS[name] ?? null,
    description: SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[name] ?? null,
    sort_order: idx + 1,
  }));
  const freqs: SkillTaxonomyItem[] = SKILL_FREQUENCY_OPTIONS.map(
    (name, idx) => ({
      id: `default-freq-${idx}`,
      kind: "frequency",
      name,
      color_hex: "#10b981",
      description: SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[name] ?? null,
      sort_order: idx + 1,
    })
  );
  const keywords: SkillTaxonomyItem[] = SPECIAL_KEYWORD_DEFAULTS.map(
    (kw, idx) => ({
      id: `default-kw-${idx}`,
      kind: "keyword",
      name: kw.name,
      color_hex: kw.color_hex,
      description: kw.description,
      sort_order: idx + 1,
    })
  );
  return [...tags, ...freqs, ...keywords];
}

export async function getSkillTaxonomy(): Promise<SkillTaxonomyItem[]> {
  if (!isSupabaseConfigured()) {
    return getDefaultSkillTaxonomy();
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return getDefaultSkillTaxonomy();

  const { data, error } = await supabase
    .from("skill_taxonomy")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error || !data || data.length === 0) {
    return getDefaultSkillTaxonomy();
  }
  const rows = data as SkillTaxonomyItem[];
  // If migration 008 hasn't seeded `keyword` rows yet, expose the 4 built-in defaults so tooltips work immediately
  if (!rows.some((r) => r.kind === "keyword")) {
    const defaultKeywords: SkillTaxonomyItem[] = SPECIAL_KEYWORD_DEFAULTS.map(
      (kw, idx) => ({
        id: `default-kw-${idx}`,
        kind: "keyword",
        name: kw.name,
        color_hex: kw.color_hex,
        description: kw.description,
        sort_order: idx + 1,
      })
    );
    return [...rows, ...defaultKeywords];
  }
  return rows;
}

export async function getPendingImageReportsByCard(): Promise<
  Record<string, ImageProposalNote[]>
> {
  if (!isSupabaseConfigured()) {
    return {};
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return {};

  const { data, error } = await supabase
    .from("card_edit_proposals")
    .select("card_id, proposed_data")
    .eq("status", "pending")
    .limit(500);

  if (error || !data) return {};

  const map: Record<string, ImageProposalNote[]> = {};
  for (const row of data as Array<{
    card_id: string;
    proposed_data?: { image_notes?: ImageProposalNote[] } | null;
  }>) {
    const notes = row.proposed_data?.image_notes;
    if (!Array.isArray(notes) || notes.length === 0) continue;
    const validNotes = notes.filter(
      (n) => n && typeof n.note === "string" && n.note.trim().length > 0
    );
    if (validNotes.length === 0) continue;
    if (!map[row.card_id]) map[row.card_id] = [];
    map[row.card_id].push(...validNotes);
  }
  return map;
}

/**
 * Lightweight list of all distinct skill names in the archive (used to enhance OCR »Skill« wrapping).
 */
export async function getAllKnownSkillNames(): Promise<string[]> {
  const names = new Set<string>();
  const collect = (rows: Array<{ skills?: CardSkill[] | null }>) => {
    for (const row of rows) {
      for (const sk of row.skills ?? []) {
        const clean = sk?.name?.trim();
        if (clean && clean.length >= 2) names.add(clean);
      }
    }
  };

  if (!isSupabaseConfigured()) {
    collect(DEMO_CARDS);
    return Array.from(names);
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    collect(DEMO_CARDS);
    return Array.from(names);
  }

  const { data, error } = await supabase
    .from("cards")
    .select("skills")
    .limit(1000);

  if (error || !data) return [];
  collect(data as Array<{ skills?: CardSkill[] | null }>);
  return Array.from(names);
}

/**
 * Lightweight list of cards with their skills, pack, and faction for resolving »Skill« references.
 */
export async function getSkillCandidateCards(): Promise<SkillCandidateCard[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_CARDS.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      is_diy: c.is_diy,
      pack_id: c.pack_id,
      pack_number: c.pack_number,
      skills: c.skills ?? [],
      pack: c.pack
        ? {
            name: c.pack.name,
            game_mode: c.pack.game_mode,
            sort_order: c.pack.sort_order,
          }
        : null,
      faction: c.faction
        ? { name: c.faction.name, color_hex: c.faction.color_hex }
        : null,
    }));
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("cards")
    .select(
      `
      id, slug, name, is_diy, pack_id, pack_number, skills,
      pack:packs!cards_pack_id_fkey(name, game_mode, sort_order),
      faction:factions!cards_faction_id_fkey(name, color_hex)
    `
    )
    .limit(1000);

  if (error || !data) return [];
  return data as unknown as SkillCandidateCard[];
}

export async function getFactions(): Promise<Faction[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_FACTIONS;
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return DEMO_FACTIONS;

  const { data, error } = await supabase
    .from("factions")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error || !data) return DEMO_FACTIONS;
  return data as Faction[];
}

export async function getPacks(options?: {
  isDiy?: boolean;
  gameMode?: "guozhan" | "standard";
}): Promise<Pack[]> {
  let packs: Pack[] = [];

  if (!isSupabaseConfigured()) {
    packs = [...DEMO_PACKS];
  } else {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      packs = [...DEMO_PACKS];
    } else {
      let query = supabase
        .from("packs")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (typeof options?.isDiy === "boolean") {
        query = query.eq("is_diy", options.isDiy);
      }

      const { data, error } = await query;
      if (error || !data) return [];
      packs = data as Pack[];
    }
  }

  if (typeof options?.isDiy === "boolean" && !isSupabaseConfigured()) {
    packs = packs.filter((p) => p.is_diy === options.isDiy);
  }
  if (options?.gameMode) {
    packs = packs.filter(
      (p) =>
        p.game_mode === "mixed" ||
        getEffectiveGameMode(p.game_mode) === options.gameMode
    );
  }
  return packs;
}

export interface CardFilterOptions {
  isDiy?: boolean;
  gameMode?: "guozhan" | "standard";
  factionId?: string;
  packId?: string;
  search?: string;
  sortBy?: "pack_number" | "name" | "updated_at";
}

export async function getCards(
  options: CardFilterOptions = {}
): Promise<CardWithRelations[]> {
  let cards: CardWithRelations[] = [];

  if (!isSupabaseConfigured()) {
    cards = [...DEMO_CARDS];
  } else {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      cards = [...DEMO_CARDS];
    } else {
      let query = supabase.from("cards").select(CARD_RELATIONS_SELECT);

      if (typeof options.isDiy === "boolean") {
        query = query.eq("is_diy", options.isDiy);
      }
      if (options.packId) {
        query = query.eq("pack_id", options.packId);
      }
      if (options.factionId) {
        query = query.or(
          `faction_id.eq.${options.factionId},secondary_faction_id.eq.${options.factionId}`
        );
      }

      const { data, error } = await query;
      if (error || !data) {
        cards = [];
      } else {
        cards = data as unknown as CardWithRelations[];
      }
    }
  }

  // Client/in-memory filters (for demo mode or full-text search across skills/title/code)
  if (!isSupabaseConfigured()) {
    if (typeof options.isDiy === "boolean") {
      cards = cards.filter((c) => c.is_diy === options.isDiy);
    }
    if (options.packId) {
      cards = cards.filter((c) => c.pack_id === options.packId);
    }
    if (options.factionId) {
      cards = cards.filter(
        (c) =>
          c.faction_id === options.factionId ||
          c.secondary_faction_id === options.factionId
      );
    }
  }

  if (options.gameMode) {
    cards = cards.filter(
      (c) =>
        c.pack?.game_mode === "mixed" ||
        getEffectiveGameMode(c.pack?.game_mode) === options.gameMode
    );
  }

  if (options.search?.trim()) {
    const q = normalizeName(options.search);
    const rawLower = options.search.trim().toLowerCase();
    cards = cards.filter((c) => {
      const skillText = (c.skills ?? [])
        .map((s) => `${s.name} ${s.name_zh ?? ""} ${s.description}`)
        .join(" ");
      const haystack = normalizeName(
        `${c.name} ${c.title ?? ""} ${c.card_code ?? ""} ${c.pack_number ?? ""} ${c.companion ?? ""} ${skillText}`
      );
      const rawHaystack = `${c.name_zh ?? ""} ${c.title_zh ?? ""} ${c.card_code ?? ""}`.toLowerCase();
      return haystack.includes(q) || rawHaystack.includes(rawLower);
    });
  }

  // Natural sorting
  const sortBy = options.sortBy ?? "pack_number";
  cards.sort((a, b) => {
    if (sortBy === "updated_at") {
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    }
    if (sortBy === "name") {
      return a.name.localeCompare(b.name, "vi");
    }
    // Default: sort by Pack order -> natural pack_number -> card_code -> name
    const packOrderDiff = (a.pack?.sort_order ?? 999) - (b.pack?.sort_order ?? 999);
    if (packOrderDiff !== 0) return packOrderDiff;
    const numDiff = naturalCompare(a.pack_number, b.pack_number);
    if (numDiff !== 0) return numDiff;
    const codeDiff = naturalCompare(a.card_code, b.card_code);
    if (codeDiff !== 0) return codeDiff;
    return a.name.localeCompare(b.name, "vi");
  });

  const { profile } = await getCurrentUserWithProfile();
  const isAdmin = profile?.role === "admin";
  return cards.map((c) => protectCardImages(c, isAdmin));
}

function sanitizeProposals(proposals: CardEditProposal[]): CardEditProposal[] {
  return proposals.map((p) => ({
    ...p,
    proposed_data: p.proposed_data
      ? {
          ...p.proposed_data,
          images: (p.proposed_data.images ?? []).map((img) => ({
            ...img,
            url: "",
            public_id: null,
          })),
        }
      : {},
  }));
}

export async function getCardDetailBySlug(slug: string): Promise<{
  card: CardWithRelations | null;
  variants: CardWithRelations[];
  companionCards: CardWithRelations[];
  changelogs: CardChangelog[];
  comments: CardComment[];
  proposals: CardEditProposal[];
}> {
  const { profile } = await getCurrentUserWithProfile();
  const isAdmin = profile?.role === "admin";

  if (!isSupabaseConfigured()) {
    const card = DEMO_CARDS.find((c) => c.slug === slug) ?? null;
    if (!card) {
      return {
        card: null,
        variants: [],
        companionCards: [],
        changelogs: [],
        comments: [],
        proposals: [],
      };
    }
    const variants = DEMO_CARDS.filter(
      (c) => c.name_normalized === card.name_normalized && c.id !== card.id
    );
    const directIds = new Set(card.extra_metadata?.companion_ids ?? []);
    const demoCompanionMap = new Map<string, CardWithRelations>();
    for (const c of DEMO_CARDS) {
      if (
        c.id !== card.id &&
        (directIds.has(c.id) ||
          (c.extra_metadata?.companion_ids ?? []).includes(card.id))
      ) {
        demoCompanionMap.set(c.id, c);
      }
    }
    // Live forward fallback match
    const demoResolvedNorms = new Set(
      Array.from(demoCompanionMap.values()).map((c) => normalizeName(c.name))
    );
    for (const fname of extractFallbackCompanionNames(card)) {
      const fnorm = normalizeName(fname);
      if (!fnorm || demoResolvedNorms.has(fnorm)) continue;
      const matches = DEMO_CARDS.filter(
        (c) => c.id !== card.id && normalizeName(c.name) === fnorm
      );
      const best = pickBestCompanionMatch(card, matches);
      if (best) {
        demoCompanionMap.set(best.id, best);
        demoResolvedNorms.add(fnorm);
      }
    }
    // Live 2-way reverse fallback match
    const demoSelfPool = [card, ...variants];
    for (const other of DEMO_CARDS) {
      if (other.id === card.id || demoCompanionMap.has(other.id)) continue;
      const otherFallbacks = extractFallbackCompanionNames(other);
      if (
        otherFallbacks.some((fn) => normalizeName(fn) === card.name_normalized)
      ) {
        const bestForOther = pickBestCompanionMatch(other, demoSelfPool);
        if (bestForOther?.id === card.id) {
          demoCompanionMap.set(other.id, other);
        }
      }
    }
    const companionCards = Array.from(demoCompanionMap.values());
    const changelogs = DEMO_CHANGELOGS.filter((l) => l.card_id === card.id).slice(
      0,
      MAX_CARD_CHANGELOGS
    );
    const comments = DEMO_COMMENTS.filter((c) => c.card_id === card.id);
    return {
      card: protectCardImages(card, isAdmin),
      variants: variants.map((v) => protectCardImages(v, isAdmin)),
      companionCards: companionCards.map((c) => protectCardImages(c, isAdmin)),
      changelogs: sanitizeChangelogs(changelogs),
      comments,
      proposals: [],
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      card: null,
      variants: [],
      companionCards: [],
      changelogs: [],
      comments: [],
      proposals: [],
    };
  }

  const { data: cardData, error } = await supabase
    .from("cards")
    .select(CARD_DETAIL_RELATIONS_SELECT)
    .eq("slug", slug)
    .maybeSingle();

  if (error || !cardData) {
    return {
      card: null,
      variants: [],
      companionCards: [],
      changelogs: [],
      comments: [],
      proposals: [],
    };
  }

  const card = cardData as unknown as CardWithRelations;
  const directCompanionIds = (card.extra_metadata?.companion_ids ?? []).filter(
    (cid) => typeof cid === "string" && cid !== card.id
  );
  const cardFallbackNames = extractFallbackCompanionNames(card);
  const cardFallbackNorms = Array.from(
    new Set(cardFallbackNames.map((n) => normalizeName(n)).filter(Boolean))
  );

  const companionSelect = CARD_RELATIONS_SELECT;

  const [
    variantsRes,
    directCompRes,
    reverseCompRes,
    forwardFallbackRes,
    reverseFallbackRes,
    logsRes,
    commentsRes,
    proposalsRes,
  ] = await Promise.all([
    supabase
      .from("cards")
      .select(companionSelect)
      .eq("name_normalized", card.name_normalized)
      .neq("id", card.id),
    directCompanionIds.length > 0
      ? supabase
          .from("cards")
          .select(companionSelect)
          .in("id", directCompanionIds)
      : Promise.resolve({ data: [] }),
    supabase
      .from("cards")
      .select(companionSelect)
      .contains("extra_metadata", { companion_ids: [card.id] })
      .neq("id", card.id),
    cardFallbackNorms.length > 0
      ? supabase
          .from("cards")
          .select(companionSelect)
          .in("name_normalized", cardFallbackNorms)
          .neq("id", card.id)
      : Promise.resolve({ data: [] }),
    supabase
      .from("cards")
      .select(companionSelect)
      .neq("id", card.id)
      .not("companion", "is", null)
      .limit(400),
    supabase
      .from("card_changelogs")
      .select("*")
      .eq("card_id", card.id)
      .order("created_at", { ascending: false })
      .limit(MAX_CARD_CHANGELOGS),
    supabase
      .from("card_comments")
      .select(
        `
          *,
          author:profiles!card_comments_user_id_fkey(id, display_name, avatar_url, role)
        `
      )
      .eq("card_id", card.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("card_edit_proposals")
      .select(
        `
          *,
          proposer:profiles!card_edit_proposals_proposer_id_fkey(id, display_name, avatar_url, role),
          reviewer:profiles!card_edit_proposals_reviewer_id_fkey(id, display_name, avatar_url, role)
        `
      )
      .eq("card_id", card.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const variants = (variantsRes.data as unknown as CardWithRelations[]) ?? [];

  // 1. Deduplicate direct + bidirectional reverse companion_ids
  const companionMap = new Map<string, CardWithRelations>();
  for (const c of [
    ...((directCompRes.data as unknown as CardWithRelations[]) ?? []),
    ...((reverseCompRes.data as unknown as CardWithRelations[]) ?? []),
  ]) {
    if (c && c.id !== card.id) {
      companionMap.set(c.id, c);
    }
  }

  // 2. Live forward fallback name resolution (prioritizing same Mode -> Official/DIY -> Faction -> Pack)
  const resolvedNorms = new Set(
    Array.from(companionMap.values()).map((c) => normalizeName(c.name))
  );
  const forwardCandidates =
    (forwardFallbackRes.data as unknown as CardWithRelations[]) ?? [];
  if (forwardCandidates.length > 0 && cardFallbackNorms.length > 0) {
    const byNorm = new Map<string, CardWithRelations[]>();
    for (const c of forwardCandidates) {
      const n = c.name_normalized || normalizeName(c.name);
      const list = byNorm.get(n) ?? [];
      list.push(c);
      byNorm.set(n, list);
    }
    for (const fnorm of cardFallbackNorms) {
      if (resolvedNorms.has(fnorm)) continue;
      const best = pickBestCompanionMatch(card, byNorm.get(fnorm) ?? []);
      if (best) {
        companionMap.set(best.id, best);
        resolvedNorms.add(fnorm);
      }
    }
  }

  // 3. Live 2-way reverse fallback resolution (if another card listed this card's name as fallback
  //    and this card is the #1 best variant match for that source card)
  const selfVariantPool = [card, ...variants];
  const cardNorm = card.name_normalized || normalizeName(card.name);
  const reverseFallbackCandidates =
    (reverseFallbackRes.data as unknown as CardWithRelations[]) ?? [];
  for (const other of reverseFallbackCandidates) {
    if (!other || other.id === card.id || companionMap.has(other.id)) continue;
    const otherFallbacks = extractFallbackCompanionNames(other);
    if (otherFallbacks.length === 0) continue;
    if (!otherFallbacks.some((fn) => normalizeName(fn) === cardNorm)) continue;

    // Skip if `other` already explicitly pinned a specific card of the same name via companion_ids
    const otherIds = other.extra_metadata?.companion_ids ?? [];
    if (otherIds.some((cid) => selfVariantPool.some((v) => v.id === cid))) {
      continue;
    }

    const bestForOther = pickBestCompanionMatch(other, selfVariantPool);
    if (bestForOther?.id === card.id) {
      companionMap.set(other.id, other);
    }
  }

  return {
    card: protectCardImages(card, isAdmin),
    variants: variants.map((v) => protectCardImages(v, isAdmin)),
    companionCards: Array.from(companionMap.values()).map((c) =>
      protectCardImages(c, isAdmin)
    ),
    changelogs: sanitizeChangelogs((logsRes.data as CardChangelog[]) ?? []),
    comments: (commentsRes.data as unknown as CardComment[]) ?? [],
    proposals: sanitizeProposals(
      (proposalsRes.error ? [] : (proposalsRes.data as unknown as CardEditProposal[])) ?? []
    ),
  };
}

/**
 * Loads raw card data (with real source image URLs) for server-only Open Graph image
 * rendering where the watermark is baked before output. Never expose directly to client.
 */
export async function getRawCardBySlugForOg(
  slug: string
): Promise<CardWithRelations | null> {
  if (!isSupabaseConfigured()) {
    return DEMO_CARDS.find((c) => c.slug === slug) ?? null;
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("cards")
    .select(CARD_RELATIONS_SELECT)
    .eq("slug", slug)
    .maybeSingle();

  if (error || !data) return null;
  return data as unknown as CardWithRelations;
}

/**
 * Unified server loader shared by Quốc Chiến (`/`), Vương Triều (`/standard`), and DIY (`/diy`).
 */
export async function loadArchivePageData(
  mode: "guozhan" | "standard" | "diy"
): Promise<{
  factions: Faction[];
  packs: Pack[];
  cards: CardWithRelations[];
  profile: Profile | null;
  cardErrorsMap: Record<string, CardErrorItem[]>;
}> {
  const filterOpts =
    mode === "diy" ? { isDiy: true } : { gameMode: mode };

  const [
    factions,
    packs,
    cards,
    skillTaxonomy,
    pendingImageReports,
    { profile },
  ] = await Promise.all([
    getFactions(),
    getPacks(filterOpts),
    getCards(filterOpts),
    getSkillTaxonomy(),
    getPendingImageReportsByCard(),
    getCurrentUserWithProfile(),
  ]);

  const cardErrorsMap = buildCardErrorsMap(
    cards,
    skillTaxonomy,
    pendingImageReports
  );

  return { factions, packs, cards, profile, cardErrorsMap };
}
