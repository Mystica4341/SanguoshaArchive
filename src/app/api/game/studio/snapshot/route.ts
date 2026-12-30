import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireGameStudioAdmin } from "@/lib/game-studio/api-helpers";
import { loadFullStudioSnapshot } from "@/lib/game-studio/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  const snapshot = await loadFullStudioSnapshot();

  // Also fetch lightweight Archive generals list for 1-click "Import từ Archive"
  let archiveGenerals: Array<{
    id: string;
    name: string;
    title: string | null;
    hp: number | null;
    gender: string | null;
    factionSlug: string | null;
    secondaryFactionSlug: string | null;
    packName: string | null;
    companion: string | null;
    imageUrl: string | null;
    skills: Array<{
      name: string;
      description: string;
      tags?: string[];
      frequency?: string | null;
    }>;
  }> = [];

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { data } = await supabase
          .from("cards")
          .select(
            `
            id, name, title, hp, gender, companion, images, skills,
            faction:factions!cards_faction_id_fkey(slug, name),
            secondary_faction:factions!cards_secondary_faction_id_fkey(slug, name),
            pack:packs!cards_pack_id_fkey(name, game_mode)
          `
          )
          .eq("card_type", "general")
          .order("name", { ascending: true })
          .limit(400);

        if (data) {
          archiveGenerals = (data as unknown as Array<Record<string, unknown>>).map(
            (row) => {
              const images = Array.isArray(row.images)
                ? (row.images as Array<{ url?: string; is_primary?: boolean }>)
                : [];
              const primary =
                images.find((im) => im.is_primary) ?? images[0];
              const faction = row.faction as { slug?: string } | null;
              const secFaction = row.secondary_faction as { slug?: string } | null;
              const pack = row.pack as { name?: string } | null;
              const skills = Array.isArray(row.skills)
                ? (row.skills as Array<{
                    name: string;
                    description: string;
                    tags?: string[];
                    frequency?: string | null;
                  }>)
                : [];
              return {
                id: String(row.id),
                name: String(row.name ?? ""),
                title: row.title ? String(row.title) : null,
                hp: row.hp !== null && row.hp !== undefined ? Number(row.hp) : null,
                gender: row.gender ? String(row.gender) : null,
                factionSlug: faction?.slug ?? null,
                secondaryFactionSlug: secFaction?.slug ?? null,
                packName: pack?.name ?? null,
                companion: row.companion ? String(row.companion) : null,
                imageUrl: primary?.url ?? null,
                skills,
              };
            }
          );
        }
      }
    } catch {
      // ignore archive lookup error
    }
  }

  return NextResponse.json({
    ...snapshot,
    archiveGenerals,
  });
}
