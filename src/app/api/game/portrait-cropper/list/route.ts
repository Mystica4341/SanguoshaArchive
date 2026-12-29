import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  DEFAULT_OFFICIAL_GENERALS,
  type FactionCode,
} from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export interface PortraitCropBox {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  updatedAt?: number;
}

export interface CropperGeneralItem {
  id: string;
  name: string;
  title: string | null;
  faction: Exclude<FactionCode, "hidden" | "careerist">;
  hp: number;
  inGame: boolean;
  packName: string | null;
  archiveCardId: string | null;
  archiveImageId: string | null;
  sourceUrl: string | null;
  hasCropped: boolean;
  croppedUrl: string | null;
  savedCrop: PortraitCropBox | null;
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

function toSafeGeneralId(name: string): string {
  return (
    "gz_" +
    normalizeVietnamese(name)
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
  );
}

function mapFactionSlug(
  slug?: string | null
): Exclude<FactionCode, "hidden" | "careerist"> {
  const s = normalizeVietnamese(slug ?? "");
  if (s.includes("wei") || s.includes("nguy")) return "wei";
  if (s.includes("shu") || s.includes("thuc")) return "shu";
  if (s.includes("wu") || s.includes("ngo")) return "wu";
  return "qun";
}

function readSavedCrops(): Record<string, PortraitCropBox> {
  try {
    const filePath = path.join(
      process.cwd(),
      "src",
      "data",
      "portrait-crops.json"
    );
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      crops?: Record<string, PortraitCropBox>;
    };
    return parsed.crops ?? {};
  } catch {
    return {};
  }
}

function getCroppedFileInfo(generalId: string): {
  exists: boolean;
  url: string | null;
} {
  const filePath = path.join(
    process.cwd(),
    "public",
    "game-assets",
    "portraits",
    `${generalId}.webp`
  );
  if (!fs.existsSync(filePath)) {
    return { exists: false, url: null };
  }
  const mtime = Math.floor(fs.statSync(filePath).mtimeMs);
  return {
    exists: true,
    url: `${gameAssetUrl(`portraits/${generalId}.webp`)}?v=${mtime}`,
  };
}

interface ArchiveCardRow {
  id: string;
  name: string;
  title: string | null;
  hp: number | null;
  images: Array<{ id: string; url: string; is_primary?: boolean }> | null;
  faction: { slug?: string; name?: string } | null;
  pack: { name?: string; game_mode?: string; sort_order?: number } | null;
}

export async function GET() {
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền truy cập công cụ cắt ảnh tướng." },
      { status: 403 }
    );
  }

  const savedCrops = readSavedCrops();
  let archiveRows: ArchiveCardRow[] = [];

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { data } = await supabase
          .from("cards")
          .select(
            `
            id, name, title, hp, images,
            faction:factions!cards_faction_id_fkey(slug, name),
            pack:packs!cards_pack_id_fkey(name, game_mode, sort_order)
          `
          )
          .eq("card_type", "general")
          .eq("is_diy", false)
          .limit(500);
        if (data) {
          archiveRows = data as unknown as ArchiveCardRow[];
        }
      }
    } catch {
      // Fallback to in-game catalog without archive source URLs
    }
  }

  const rowsByName = new Map<string, ArchiveCardRow[]>();
  for (const row of archiveRows) {
    const key = normalizeVietnamese(row.name);
    const list = rowsByName.get(key) ?? [];
    list.push(row);
    rowsByName.set(key, list);
  }

  const pickBestRow = (rows: ArchiveCardRow[]): ArchiveCardRow | undefined => {
    const sorted = [...rows].sort((a, b) => {
      const aImg = (a.images?.length ?? 0) > 0 ? 0 : 1;
      const bImg = (b.images?.length ?? 0) > 0 ? 0 : 1;
      if (aImg !== bImg) return aImg - bImg;
      const aGz = a.pack?.game_mode === "guozhan" ? 0 : 1;
      const bGz = b.pack?.game_mode === "guozhan" ? 0 : 1;
      if (aGz !== bGz) return aGz - bGz;
      return (a.pack?.sort_order ?? 999) - (b.pack?.sort_order ?? 999);
    });
    return sorted[0];
  };

  const items: CropperGeneralItem[] = [];
  const coveredNames = new Set<string>();

  // 1. All 24 in-game Official Generals first
  for (const base of DEFAULT_OFFICIAL_GENERALS) {
    const norm = normalizeVietnamese(base.name);
    coveredNames.add(norm);
    const best = pickBestRow(rowsByName.get(norm) ?? []);
    const primaryImg =
      best?.images?.find((img) => img.is_primary) ?? best?.images?.[0];
    const cropped = getCroppedFileInfo(base.id);

    items.push({
      id: base.id,
      name: base.name,
      title: best?.title ?? base.title ?? null,
      faction: base.faction,
      hp: base.hp,
      inGame: true,
      packName: best?.pack?.name ?? base.packName ?? null,
      archiveCardId: best?.id ?? null,
      archiveImageId: primaryImg?.id ?? null,
      sourceUrl:
        best && primaryImg
          ? `/api/card-image/${best.id}/${encodeURIComponent(primaryImg.id)}?original=1&w=1000`
          : null,
      hasCropped: cropped.exists,
      croppedUrl: cropped.url,
      savedCrop: savedCrops[base.id] ?? null,
    });
  }

  // 2. Remaining Archive Official Generals (with images) for optional future pre-cropping
  for (const [norm, rows] of rowsByName.entries()) {
    if (coveredNames.has(norm)) continue;
    const best = pickBestRow(rows);
    if (!best) continue;
    const primaryImg =
      best.images?.find((img) => img.is_primary) ?? best.images?.[0];
    if (!primaryImg) continue;
    const genId = toSafeGeneralId(best.name);
    const cropped = getCroppedFileInfo(genId);

    items.push({
      id: genId,
      name: best.name,
      title: best.title,
      faction: mapFactionSlug(best.faction?.slug ?? best.faction?.name),
      hp: best.hp ?? 2,
      inGame: false,
      packName: best.pack?.name ?? null,
      archiveCardId: best.id,
      archiveImageId: primaryImg.id,
      sourceUrl: `/api/card-image/${best.id}/${encodeURIComponent(primaryImg.id)}?original=1&w=1000`,
      hasCropped: cropped.exists,
      croppedUrl: cropped.url,
      savedCrop: savedCrops[genId] ?? null,
    });
  }

  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "no-store" } }
  );
}
