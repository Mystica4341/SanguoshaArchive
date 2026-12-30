import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireGameStudioAdmin } from "@/lib/game-studio/api-helpers";
import {
  buildStudioRuntimeBundle,
  loadFullStudioSnapshot,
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

export interface ArchivePackOption {
  id: string;
  name: string;
  slug: string;
  gameMode: string;
  isDiy: boolean;
}

export interface ArchiveFactionOption {
  id: string;
  slug: string;
  name: string;
  colorHex: string;
}

export async function GET() {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  const [snapshot, bundle, overrides] = await Promise.all([
    loadFullStudioSnapshot(),
    buildStudioRuntimeBundle(),
    loadStudioOverrides(),
  ]);

  const codedSkillIds = new Set(bundle.registry.list().map((s) => s.id));
  const codedByName = new Map(
    bundle.registry.list().map((s) => [normalizeViKey(s.name), s.id])
  );
  const explicitStudioGeneralIds = new Set(Object.keys(overrides.generals));

  let archiveGenerals: Array<{
    id: string;
    slug: string;
    isDiy: boolean;
    cardCode: string | null;
    packNumber: string | null;
    name: string;
    nameZh: string | null;
    title: string | null;
    titleZh: string | null;
    hp: number | null;
    hpMax: number | null;
    gender: string | null;
    factionSlug: string | null;
    secondaryFactionSlug: string | null;
    packId: string | null;
    packName: string | null;
    companion: string | null;
    faqNotes: string | null;
    isVerified: boolean;
    imageUrl: string | null;
    skills: Array<{
      name: string;
      name_zh?: string | null;
      description: string;
      description_zh?: string | null;
      tags?: string[];
      frequency?: string | null;
    }>;
  }> = [];

  let skillTaxonomy: SkillTaxonomyItem[] = [];
  let archivePacks: ArchivePackOption[] = [];
  let archiveFactions: ArchiveFactionOption[] = [];
  let syncedGenerals = snapshot.generals;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const [{ rows, taxonomy }, packsRes, factionsRes] = await Promise.all([
          fetchArchiveGeneralsAndTaxonomy(supabase),
          supabase
            .from("packs")
            .select("id, name, slug, game_mode, is_diy, sort_order")
            .order("sort_order", { ascending: true }),
          supabase
            .from("factions")
            .select("id, slug, name, color_hex, sort_order")
            .order("sort_order", { ascending: true }),
        ]);

        skillTaxonomy = taxonomy;

        archivePacks = (
          (packsRes.data as Array<Record<string, unknown>> | null) ?? []
        ).map((p) => ({
          id: String(p.id),
          name: String(p.name ?? ""),
          slug: String(p.slug ?? ""),
          gameMode: String(p.game_mode ?? "guozhan"),
          isDiy: Boolean(p.is_diy),
        }));

        archiveFactions = (
          (factionsRes.data as Array<Record<string, unknown>> | null) ?? []
        ).map((f) => ({
          id: String(f.id),
          slug: String(f.slug ?? ""),
          name: String(f.name ?? ""),
          colorHex: String(f.color_hex ?? "#6b7280"),
        }));

        const rowsById = new Map<string, ArchiveCardSyncRow>();
        const rowsByName = new Map<string, ArchiveCardSyncRow[]>();
        for (const row of rows) {
          rowsById.set(row.id, row);
          const norm = normalizeViKey(row.name);
          const list = rowsByName.get(norm) ?? [];
          list.push(row);
          rowsByName.set(norm, list);
        }

        archiveGenerals = rows
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name, "vi"))
          .map((row) => {
            const images = Array.isArray(row.images) ? row.images : [];
            const primary = images.find((im) => im.is_primary) ?? images[0];
            return {
              id: row.id,
              slug: row.slug,
              isDiy: Boolean(row.is_diy),
              cardCode: row.card_code,
              packNumber: row.pack_number,
              name: row.name,
              nameZh: row.name_zh,
              title: row.title,
              titleZh: row.title_zh,
              hp: row.hp !== null && row.hp !== undefined ? Number(row.hp) : null,
              hpMax:
                row.hp_max !== null && row.hp_max !== undefined
                  ? Number(row.hp_max)
                  : null,
              gender: row.gender,
              factionSlug: row.faction?.slug ?? null,
              secondaryFactionSlug: row.secondary_faction?.slug ?? null,
              packId: row.pack?.id ?? null,
              packName: row.pack?.name ?? null,
              companion: row.companion,
              faqNotes: row.faq_notes,
              isVerified: Boolean(row.extra_metadata?.is_verified),
              imageUrl: primary?.url ?? null,
              skills: Array.isArray(row.skills) ? row.skills : [],
            };
          });

        // Live-enrich Studio generals with matched Archive metadata (Archive as Source of Truth)
        syncedGenerals = snapshot.generals.map((g) => {
          const match = findBestArchiveMatch(
            { archiveCardId: g.archiveCardId ?? undefined, name: g.name },
            rowsById,
            rowsByName
          );
          if (!match) {
            return {
              ...g,
              hasUncodedSkills: g.skillIds.some((sid) => !codedSkillIds.has(sid)),
            };
          }
          const merged = mergeGeneralWithArchive(
            {
              id: g.id,
              archiveCardId: g.archiveCardId ?? undefined,
              name: g.name,
              title: g.title,
              packName: g.packName,
              faction: g.faction,
              secondaryFaction: g.secondaryFaction,
              hp: g.hp,
              gender: g.gender,
              imageUrl: g.imageUrl,
              skillIds: g.skillIds,
              skillsMeta: [],
              companionNames: g.companionNames,
              allowIncompletePlay: g.allowIncompletePlay,
            },
            match,
            bundle.registry,
            codedByName,
            explicitStudioGeneralIds.has(g.id)
          );
          return {
            ...g,
            archiveCardId: merged.archiveCardId ?? g.archiveCardId,
            archiveSlug: merged.archiveSlug ?? null,
            cardCode: merged.cardCode ?? null,
            packNumber: merged.packNumber ?? null,
            nameZh: merged.nameZh ?? null,
            title: merged.title ?? g.title,
            titleZh: merged.titleZh ?? null,
            packName: merged.packName ?? g.packName,
            faction: merged.faction,
            secondaryFaction: merged.secondaryFaction ?? null,
            hp: merged.hp,
            hpMax: merged.hpMax ?? null,
            gender: merged.gender,
            companionNames: merged.companionNames ?? g.companionNames,
            faqNotes: merged.faqNotes ?? null,
            isVerified: merged.isVerified,
            isDiy: merged.isDiy,
            hasUncodedSkills: merged.hasUncodedSkills,
          };
        });
      }
    } catch {
      // ignore archive lookup error
    }
  }

  return NextResponse.json({
    ...snapshot,
    generals: syncedGenerals,
    archiveGenerals,
    skillTaxonomy,
    archivePacks,
    archiveFactions,
  });
}
