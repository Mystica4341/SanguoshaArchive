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
import { buildCloudinarySizedUrl } from "@/lib/server-image-watermark";
import { loadFullStudioSnapshot } from "@/lib/game-studio/store";
import {
  isValidCropBox,
  type DualCropConfig,
  type PortraitCropBox,
  type StoredCropEntry,
} from "@/lib/portrait-crop-layout";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export type { DualCropConfig, PortraitCropBox, StoredCropEntry };

export interface CropperSourceImage {
  id: string;
  url: string;
  label?: string;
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
  sourceImages: CropperSourceImage[];
  hasCropped: boolean;
  croppedUrl: string | null;
  hasGzCropped: boolean;
  gzCroppedUrl: string | null;
  savedCrop: PortraitCropBox | null;
  savedCardDual: DualCropConfig | null;
  savedGzCrop: PortraitCropBox | null;
  savedGzDual: DualCropConfig | null;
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

function readSavedCrops(): Record<string, StoredCropEntry> {
  try {
    const filePath = path.join(
      process.cwd(),
      "src",
      "data",
      "portrait-crops.json"
    );
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      crops?: Record<string, StoredCropEntry>;
    };
    return parsed.crops ?? {};
  } catch {
    return {};
  }
}

function getCroppedFileInfo(
  generalId: string,
  variant: "card" | "gz" = "card",
  savedEntry?: StoredCropEntry | null
): {
  exists: boolean;
  url: string | null;
} {
  const fileName = variant === "gz" ? `${generalId}-gz.webp` : `${generalId}.webp`;
  const filePath = path.join(
    process.cwd(),
    "public",
    "game-assets",
    "portraits",
    fileName
  );
  if (fs.existsSync(filePath)) {
    const mtime = Math.floor(fs.statSync(filePath).mtimeMs);
    return {
      exists: true,
      url: `${gameAssetUrl(`portraits/${fileName}`)}?v=${mtime}`,
    };
  }
  const baseUrl = process.env.NEXT_PUBLIC_GAME_ASSETS_BASE_URL ?? "";
  if (
    (baseUrl.startsWith("http://") || baseUrl.startsWith("https://")) &&
    savedEntry
  ) {
    if (variant === "gz" && (savedEntry.gz || savedEntry.gzDual)) {
      const v = savedEntry.gzDual?.updatedAt ?? savedEntry.gz?.updatedAt ?? savedEntry.updatedAt ?? 1;
      return { exists: true, url: `${gameAssetUrl(`portraits/${fileName}`)}?v=${v}` };
    }
    if (
      variant === "card" &&
      (typeof savedEntry.leftPct === "number" || Boolean(savedEntry.cardDual))
    ) {
      const v = savedEntry.cardDual?.updatedAt ?? savedEntry.updatedAt ?? 1;
      return { exists: true, url: `${gameAssetUrl(`portraits/${fileName}`)}?v=${v}` };
    }
  }
  return { exists: false, url: null };
}

interface ArchiveCardRow {
  id: string;
  name: string;
  title: string | null;
  hp: number | null;
  images: Array<{ id: string; url: string; label?: string; is_primary?: boolean }> | null;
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

  // Merge Studio generals (including newly added custom generals!) with built-in 24
  let inGameGenerals = DEFAULT_OFFICIAL_GENERALS.map((g) => ({
    id: g.id,
    name: g.name,
    title: g.title ?? null,
    faction: g.faction,
    hp: g.hp,
    packName: g.packName ?? null,
    imageUrl: g.imageUrl ?? null,
  }));
  try {
    const studio = await loadFullStudioSnapshot();
    if (studio.generals.length > 0) {
      inGameGenerals = studio.generals.map((g) => ({
        id: g.id,
        name: g.name,
        title: g.title,
        faction: g.faction,
        hp: g.hp,
        packName: g.packName,
        imageUrl: g.imageUrl,
      }));
    }
  } catch {
    // fallback to DEFAULT_OFFICIAL_GENERALS
  }

  // 1. All in-game Generals first (using direct Cloudinary CDN w_900 preview for instant loading!)
  for (const base of inGameGenerals) {
    const norm = normalizeVietnamese(base.name);
    coveredNames.add(norm);
    const best = pickBestRow(rowsByName.get(norm) ?? []);
    const primaryImg =
      best?.images?.find((img) => img.is_primary) ?? best?.images?.[0];
    const savedEntry = savedCrops[base.id] ?? null;
    const cropped = getCroppedFileInfo(base.id, "card", savedEntry);
    const croppedGz = getCroppedFileInfo(base.id, "gz", savedEntry);

    const directCdnUrl = primaryImg?.url
      ? buildCloudinarySizedUrl(primaryImg.url, 900, {
          format: "auto",
          quality: "good",
        })
      : base.imageUrl && !base.imageUrl.includes("/portraits/")
        ? base.imageUrl
        : null;

    const sourceImages: CropperSourceImage[] = (best?.images ?? [])
      .filter((img) => Boolean(img?.url))
      .map((img, idx) => ({
        id: img.id,
        url: buildCloudinarySizedUrl(img.url, 900, {
          format: "auto",
          quality: "good",
        }),
        label: img.label || (img.is_primary ? "Ảnh chính" : `Ảnh #${idx + 1}`),
      }));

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
      sourceUrl: directCdnUrl,
      sourceImages,
      hasCropped: cropped.exists,
      croppedUrl: cropped.url,
      hasGzCropped: croppedGz.exists,
      gzCroppedUrl: croppedGz.url,
      savedCrop:
        savedEntry && isValidCropBox(savedEntry)
          ? {
              leftPct: savedEntry.leftPct,
              topPct: savedEntry.topPct,
              widthPct: savedEntry.widthPct,
              heightPct: savedEntry.heightPct,
              updatedAt: savedEntry.updatedAt,
            }
          : null,
      savedCardDual: savedEntry?.cardDual ?? null,
      savedGzCrop:
        savedEntry?.gz && isValidCropBox(savedEntry.gz) ? savedEntry.gz : null,
      savedGzDual: savedEntry?.gzDual ?? null,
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
    const savedEntry = savedCrops[genId] ?? null;
    const cropped = getCroppedFileInfo(genId, "card", savedEntry);
    const croppedGz = getCroppedFileInfo(genId, "gz", savedEntry);
    const sourceImages: CropperSourceImage[] = (best.images ?? [])
      .filter((img) => Boolean(img?.url))
      .map((img, idx) => ({
        id: img.id,
        url: buildCloudinarySizedUrl(img.url, 900, {
          format: "auto",
          quality: "good",
        }),
        label: img.label || (img.is_primary ? "Ảnh chính" : `Ảnh #${idx + 1}`),
      }));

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
      sourceUrl: buildCloudinarySizedUrl(primaryImg.url, 900, {
        format: "auto",
        quality: "good",
      }),
      sourceImages,
      hasCropped: cropped.exists,
      croppedUrl: cropped.url,
      hasGzCropped: croppedGz.exists,
      gzCroppedUrl: croppedGz.url,
      savedCrop:
        savedEntry && isValidCropBox(savedEntry)
          ? {
              leftPct: savedEntry.leftPct,
              topPct: savedEntry.topPct,
              widthPct: savedEntry.widthPct,
              heightPct: savedEntry.heightPct,
              updatedAt: savedEntry.updatedAt,
            }
          : null,
      savedCardDual: savedEntry?.cardDual ?? null,
      savedGzCrop:
        savedEntry?.gz && isValidCropBox(savedEntry.gz) ? savedEntry.gz : null,
      savedGzDual: savedEntry?.gzDual ?? null,
    });
  }

  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "no-store" } }
  );
}
