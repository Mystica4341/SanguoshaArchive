import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  DEFAULT_OFFICIAL_GENERALS,
  type FactionCode,
  type GeneralVariant,
} from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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
      // ignore
    }
  }
  return null;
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

interface ArchiveGeneralRow {
  id: string;
  name: string;
  title: string | null;
  companion: string | null;
  extra_metadata: { companion_fallback_names?: string[] } | null;
  images: Array<{ id: string; url: string; is_primary?: boolean }> | null;
  secondary_faction: { slug?: string; name?: string } | null;
  pack: { name?: string; game_mode?: string; sort_order?: number } | null;
}

/**
 * Returns the 24 playable official generals enriched with clean server-cropped
 * portrait URLs (/api/game/portrait/...) & companion links so the Lobby (/play)
 * "Kho Tướng & Bài" modal displays real portraits identically to in-match views.
 */
export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { generals: DEFAULT_OFFICIAL_GENERALS },
      { headers: { "Cache-Control": "public, max-age=60" } }
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ generals: DEFAULT_OFFICIAL_GENERALS });
    }

    const { data, error } = await supabase
      .from("cards")
      .select(
        `
        id, name, title, companion, extra_metadata, images,
        secondary_faction:factions!cards_secondary_faction_id_fkey(slug, name),
        pack:packs!cards_pack_id_fkey(name, game_mode, sort_order)
      `
      )
      .eq("card_type", "general")
      .eq("is_diy", false)
      .limit(400);

    if (error || !data) {
      return NextResponse.json({ generals: DEFAULT_OFFICIAL_GENERALS });
    }

    const rows = data as unknown as ArchiveGeneralRow[];
    const rowsByName = new Map<string, ArchiveGeneralRow[]>();
    for (const row of rows) {
      const norm = normalizeVietnamese(row.name);
      const list = rowsByName.get(norm) ?? [];
      list.push(row);
      rowsByName.set(norm, list);
    }

    const enriched: GeneralVariant[] = DEFAULT_OFFICIAL_GENERALS.map((base) => {
      const matches = rowsByName.get(normalizeVietnamese(base.name)) ?? [];
      matches.sort((a, b) => {
        const aImg = (a.images?.length ?? 0) > 0 ? 0 : 1;
        const bImg = (b.images?.length ?? 0) > 0 ? 0 : 1;
        if (aImg !== bImg) return aImg - bImg;
        const aGz = a.pack?.game_mode === "guozhan" ? 0 : 1;
        const bGz = b.pack?.game_mode === "guozhan" ? 0 : 1;
        if (aGz !== bGz) return aGz - bGz;
        return (a.pack?.sort_order ?? 999) - (b.pack?.sort_order ?? 999);
      });

      const preCropped = resolvePreCroppedPortraitUrl(base.id);
      const primaryMatch = matches[0];
      if (!primaryMatch) {
        return preCropped ? { ...base, imageUrl: preCropped } : base;
      }

      const primaryImg =
        primaryMatch.images?.find((img) => img.is_primary) ??
        primaryMatch.images?.[0];
      const imageUrl =
        preCropped ??
        (primaryImg
          ? `/api/game/portrait/${primaryMatch.id}/${encodeURIComponent(primaryImg.id)}`
          : null);
      const secondaryFaction = mapFactionSlug(
        primaryMatch.secondary_faction?.slug ??
          primaryMatch.secondary_faction?.name
      );
      const rawCompanions = [
        ...(primaryMatch.companion
          ? primaryMatch.companion.split(/[,;/|]+/).map((s) => s.trim())
          : []),
        ...(primaryMatch.extra_metadata?.companion_fallback_names ?? []),
        ...(base.companionNames ?? []),
      ].filter(Boolean);

      return {
        ...base,
        archiveCardId: primaryMatch.id,
        title: primaryMatch.title ?? base.title,
        packName: primaryMatch.pack?.name ?? base.packName,
        secondaryFaction: secondaryFaction ?? base.secondaryFaction ?? null,
        imageUrl,
        companionNames:
          rawCompanions.length > 0
            ? Array.from(new Set(rawCompanions))
            : undefined,
      };
    });

    return NextResponse.json(
      { generals: enriched },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ generals: DEFAULT_OFFICIAL_GENERALS });
  }
}
