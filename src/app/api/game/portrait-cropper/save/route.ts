import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import sharp from "sharp";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { buildCloudinarySizedUrl } from "@/lib/server-image-watermark";
import { gameAssetUrl } from "@/lib/game-assets";
import {
  deleteGameAssetFiles,
  persistGameAssetBuffer,
} from "@/lib/game-assets-storage";
import { notifyGameServerReload } from "@/lib/game-studio/api-helpers";
import {
  getDualPanelGeometry,
  isValidCropBox,
  PORTRAIT_DIMS,
  type DualCropConfig,
  type PortraitCropBox,
  type PortraitVariant,
  type StoredCropEntry,
} from "@/lib/portrait-crop-layout";
import type { CardImage } from "@/types/database";

export const runtime = "nodejs";

const CROPS_JSON_PATH = path.join(
  process.cwd(),
  "src",
  "data",
  "portrait-crops.json"
);

// In-memory LRU source image buffer cache so re-cropping or saving never re-downloads from Cloudinary
const SOURCE_BUFFER_CACHE = new Map<string, Buffer>();
const MAX_CACHE_ENTRIES = 30;

function getCachedSource(key: string): Buffer | null {
  const hit = SOURCE_BUFFER_CACHE.get(key);
  if (!hit) return null;
  SOURCE_BUFFER_CACHE.delete(key);
  SOURCE_BUFFER_CACHE.set(key, hit);
  return hit;
}

function setCachedSource(key: string, buf: Buffer): void {
  SOURCE_BUFFER_CACHE.set(key, buf);
  if (SOURCE_BUFFER_CACHE.size > MAX_CACHE_ENTRIES) {
    const oldest = SOURCE_BUFFER_CACHE.keys().next().value;
    if (oldest) SOURCE_BUFFER_CACHE.delete(oldest);
  }
}

function sanitizeGeneralId(raw: string): string | null {
  const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!clean || clean.length > 64) return null;
  return clean;
}

function roundBox(box: PortraitCropBox, now: number): PortraitCropBox {
  return {
    leftPct: Number(box.leftPct.toFixed(4)),
    topPct: Number(box.topPct.toFixed(4)),
    widthPct: Number(box.widthPct.toFixed(4)),
    heightPct: Number(box.heightPct.toFixed(4)),
    updatedAt: now,
  };
}

function isValidDualConfig(cfg: unknown): cfg is DualCropConfig {
  if (!cfg || typeof cfg !== "object") return false;
  const c = cfg as Record<string, unknown>;
  return (
    (c.layout === "top_bottom" || c.layout === "left_right") &&
    (c.divider === "diagonal" || c.divider === "straight") &&
    isValidCropBox(c.box1) &&
    isValidCropBox(c.box2)
  );
}

async function readCropsFile(): Promise<{
  crops: Record<string, StoredCropEntry>;
}> {
  try {
    const raw = await fs.readFile(CROPS_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw) as { crops?: Record<string, StoredCropEntry> };
    return { crops: parsed.crops ?? {} };
  } catch {
    return { crops: {} };
  }
}

async function loadSourceBuffer(opts: {
  customImageDataUrl?: string | null;
  archiveCardId?: string | null;
  archiveImageId?: string | null;
}): Promise<{ buffer: Buffer | null; error?: string; status?: number }> {
  if (
    opts.customImageDataUrl &&
    opts.customImageDataUrl.startsWith("data:image/")
  ) {
    const commaIdx = opts.customImageDataUrl.indexOf(",");
    if (commaIdx === -1) {
      return { buffer: null, error: "Ảnh tải lên không hợp lệ.", status: 400 };
    }
    return {
      buffer: Buffer.from(opts.customImageDataUrl.slice(commaIdx + 1), "base64"),
    };
  }

  if (opts.archiveCardId && isSupabaseConfigured()) {
    const cacheKey = `${opts.archiveCardId}:${opts.archiveImageId ?? "primary"}`;
    const cached = getCachedSource(cacheKey);
    if (cached) return { buffer: cached };

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return { buffer: null, error: "Supabase chưa sẵn sàng.", status: 503 };
    }
    const { data } = await supabase
      .from("cards")
      .select("images")
      .eq("id", opts.archiveCardId)
      .maybeSingle();

    const images = (data?.images as CardImage[] | null) ?? [];
    const targetImage =
      images.find((img) => img.id === opts.archiveImageId) ??
      images.find((img) => img.is_primary) ??
      images[0];

    if (!targetImage?.url) {
      return {
        buffer: null,
        error: "Không tìm thấy ảnh gốc trong Archive DB.",
        status: 404,
      };
    }

    const upstreamUrl = buildCloudinarySizedUrl(targetImage.url, 1400, {
      format: "auto",
      quality: "good",
    });
    const upstream = await fetch(upstreamUrl, { cache: "force-cache" });
    if (!upstream.ok) {
      return {
        buffer: null,
        error: "Không thể tải ảnh gốc từ Cloudinary.",
        status: 502,
      };
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    setCachedSource(cacheKey, buf);
    return { buffer: buf };
  }

  return { buffer: null };
}

interface PreparedSource {
  buf: Buffer;
  w: number;
  h: number;
}

async function prepareSource(raw: Buffer): Promise<PreparedSource> {
  const buf = await sharp(raw).rotate().toBuffer();
  const meta = await sharp(buf).metadata();
  return {
    buf,
    w: meta.width ?? 1000,
    h: meta.height ?? 1400,
  };
}

function toPixelRect(box: PortraitCropBox, imgW: number, imgH: number) {
  const left = Math.max(0, Math.min(imgW - 16, Math.round(box.leftPct * imgW)));
  const top = Math.max(0, Math.min(imgH - 16, Math.round(box.topPct * imgH)));
  const width = Math.max(
    16,
    Math.min(imgW - left, Math.round(box.widthPct * imgW))
  );
  const height = Math.max(
    16,
    Math.min(imgH - top, Math.round(box.heightPct * imgH))
  );
  return { left, top, width, height };
}

async function renderMaskedHalf(
  src: PreparedSource,
  box: PortraitCropBox,
  panelW: number,
  panelH: number,
  localPoly: Array<[number, number]>
): Promise<Buffer> {
  const rect = toPixelRect(box, src.w, src.h);
  const cropped = await sharp(src.buf)
    .extract(rect)
    .resize(panelW, panelH, { fit: "cover", position: "center" })
    .ensureAlpha()
    .toBuffer();

  const pointsAttr = localPoly.map(([x, y]) => `${x},${y}`).join(" ");
  const maskSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${panelW}" height="${panelH}"><polygon points="${pointsAttr}" fill="#ffffff"/></svg>`
  );

  return sharp(cropped)
    .composite([{ input: maskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function renderVariantWebp(
  variant: PortraitVariant,
  src1: PreparedSource,
  src2: PreparedSource,
  singleBox: PortraitCropBox | null,
  dualCfg: DualCropConfig | null
): Promise<Buffer> {
  const { w: targetW, h: targetH } = PORTRAIT_DIMS[variant];

  if (dualCfg) {
    const geom = getDualPanelGeometry(variant, dualCfg.layout, dualCfg.divider);
    const [half1, half2] = await Promise.all([
      renderMaskedHalf(
        src1,
        dualCfg.box1,
        geom.panel1.w,
        geom.panel1.h,
        geom.panel1.localPoly
      ),
      renderMaskedHalf(
        src2,
        dualCfg.box2,
        geom.panel2.w,
        geom.panel2.h,
        geom.panel2.localPoly
      ),
    ]);

    const { x1, y1, x2, y2 } = geom.seamLine;
    const seamSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}">
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(12,9,6,0.85)" stroke-width="5" stroke-linecap="square"/>
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(251,191,36,0.72)" stroke-width="1.6" stroke-linecap="square"/>
      </svg>`
    );

    return sharp({
      create: {
        width: targetW,
        height: targetH,
        channels: 4,
        background: { r: 14, g: 11, b: 9, alpha: 1 },
      },
    })
      .composite([
        { input: half1, left: geom.panel1.x, top: geom.panel1.y },
        { input: half2, left: geom.panel2.x, top: geom.panel2.y },
        { input: seamSvg, left: 0, top: 0 },
      ])
      .webp({ quality: 86, effort: 3 })
      .toBuffer();
  }

  if (!singleBox) {
    throw new Error("Thiếu tọa độ vùng cắt.");
  }

  const rect = toPixelRect(singleBox, src1.w, src1.h);
  return sharp(src1.buf)
    .extract(rect)
    .resize(targetW, targetH, { fit: "cover", position: "center" })
    .webp({ quality: 86, effort: 3 })
    .toBuffer();
}

export async function POST(request: Request) {
  // 1. Strict server-side Admin check
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền cắt và lưu ảnh chân dung tướng." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      generalId?: string;
      saveTarget?: "card" | "gz" | "both";
      archiveCardId?: string | null;
      archiveImageId?: string | null;
      customImageDataUrl?: string | null;
      secondArchiveImageId?: string | null;
      secondCustomImageDataUrl?: string | null;
      crop?: PortraitCropBox | null;
      cardDual?: DualCropConfig | null;
      gzCrop?: PortraitCropBox | null;
      gzDual?: DualCropConfig | null;
    };

    const generalId = sanitizeGeneralId(body.generalId ?? "");
    if (!generalId) {
      return NextResponse.json(
        { error: "Mã tướng (generalId) không hợp lệ." },
        { status: 400 }
      );
    }

    const saveTarget: "card" | "gz" | "both" =
      body.saveTarget === "card" || body.saveTarget === "gz" || body.saveTarget === "both"
        ? body.saveTarget
        : body.crop || body.cardDual
          ? body.gzCrop || body.gzDual
            ? "both"
            : "card"
          : "gz";

    const wantCard = saveTarget === "card" || saveTarget === "both";
    const wantGz = saveTarget === "gz" || saveTarget === "both";

    const validCardDual = isValidDualConfig(body.cardDual) ? body.cardDual : null;
    const validCardSingle = isValidCropBox(body.crop) ? body.crop : null;
    const validGzDual = isValidDualConfig(body.gzDual) ? body.gzDual : null;
    const validGzSingle = isValidCropBox(body.gzCrop) ? body.gzCrop : null;

    if (wantCard && !validCardDual && !validCardSingle) {
      return NextResponse.json(
        { error: "Tọa độ vùng cắt Thẻ 3:4 không hợp lệ." },
        { status: 400 }
      );
    }
    if (wantGz && !validGzDual && !validGzSingle) {
      return NextResponse.json(
        { error: "Tọa độ vùng cắt Dọc 2:5 không hợp lệ." },
        { status: 400 }
      );
    }

    // 2. Load raw unwatermarked source bytes for primary source (and optional 2nd source for dual mode)
    const primaryLoad = await loadSourceBuffer({
      customImageDataUrl: body.customImageDataUrl,
      archiveCardId: body.archiveCardId,
      archiveImageId: body.archiveImageId,
    });
    if (!primaryLoad.buffer) {
      return NextResponse.json(
        {
          error:
            primaryLoad.error ??
            "Thiếu ảnh nguồn (hãy chọn ảnh từ DB hoặc tải file từ máy).",
        },
        { status: primaryLoad.status ?? 400 }
      );
    }

    const src1 = await prepareSource(primaryLoad.buffer);
    let src2 = src1;

    const hasSecondSource =
      Boolean(body.secondCustomImageDataUrl) ||
      (Boolean(body.secondArchiveImageId) &&
        body.secondArchiveImageId !== body.archiveImageId);

    if (hasSecondSource && (validCardDual || validGzDual)) {
      const secondLoad = await loadSourceBuffer({
        customImageDataUrl: body.secondCustomImageDataUrl,
        archiveCardId: body.archiveCardId,
        archiveImageId: body.secondArchiveImageId,
      });
      if (secondLoad.buffer) {
        src2 = await prepareSource(secondLoad.buffer);
      }
    }

    // 3. Render requested target(s) independently & persist to local disk + Supabase Storage (when online)
    const now = Date.now();

    let cardOutBuffer: Buffer | null = null;
    let gzOutBuffer: Buffer | null = null;

    if (wantCard) {
      cardOutBuffer = await renderVariantWebp(
        "card",
        src1,
        src2,
        validCardSingle,
        validCardDual
      );
      await persistGameAssetBuffer(
        `portraits/${generalId}.webp`,
        cardOutBuffer,
        "image/webp"
      );
    }

    if (wantGz) {
      gzOutBuffer = await renderVariantWebp(
        "gz",
        src1,
        src2,
        validGzSingle,
        validGzDual
      );
      await persistGameAssetBuffer(
        `portraits/${generalId}-gz.webp`,
        gzOutBuffer,
        "image/webp"
      );
    }

    // 4. Persist crop coordinates in src/data/portrait-crops.json WITHOUT clobbering the other target!
    let savedCardBox: PortraitCropBox | null = null;
    let savedCardDual: DualCropConfig | null = null;
    let savedGzBox: PortraitCropBox | null = null;
    let savedGzDual: DualCropConfig | null = null;

    try {
      const data = await readCropsFile();
      const prev: StoredCropEntry = data.crops[generalId] ?? {};
      const next: StoredCropEntry = { ...prev };

      if (wantCard) {
        if (validCardDual) {
          savedCardDual = {
            layout: validCardDual.layout,
            divider: validCardDual.divider,
            box1: roundBox(validCardDual.box1, now),
            box2: roundBox(validCardDual.box2, now),
            updatedAt: now,
          };
          next.cardDual = savedCardDual;
          // Also keep box1 as fallback card rect for legacy readers
          const b1 = roundBox(validCardDual.box1, now);
          next.leftPct = b1.leftPct;
          next.topPct = b1.topPct;
          next.widthPct = b1.widthPct;
          next.heightPct = b1.heightPct;
          next.updatedAt = now;
        } else if (validCardSingle) {
          savedCardBox = roundBox(validCardSingle, now);
          next.leftPct = savedCardBox.leftPct;
          next.topPct = savedCardBox.topPct;
          next.widthPct = savedCardBox.widthPct;
          next.heightPct = savedCardBox.heightPct;
          next.updatedAt = now;
          delete next.cardDual;
        }
      } else {
        savedCardBox = isValidCropBox(prev)
          ? {
              leftPct: prev.leftPct,
              topPct: prev.topPct,
              widthPct: prev.widthPct,
              heightPct: prev.heightPct,
              updatedAt: prev.updatedAt,
            }
          : null;
        savedCardDual = prev.cardDual ?? null;
      }

      if (wantGz) {
        if (validGzDual) {
          savedGzDual = {
            layout: validGzDual.layout,
            divider: validGzDual.divider,
            box1: roundBox(validGzDual.box1, now),
            box2: roundBox(validGzDual.box2, now),
            updatedAt: now,
          };
          next.gzDual = savedGzDual;
          delete next.gz;
        } else if (validGzSingle) {
          savedGzBox = roundBox(validGzSingle, now);
          next.gz = savedGzBox;
          delete next.gzDual;
        }
      } else {
        savedGzBox = prev.gz && isValidCropBox(prev.gz) ? prev.gz : null;
        savedGzDual = prev.gzDual ?? null;
      }

      data.crops[generalId] = next;
      await fs.writeFile(
        CROPS_JSON_PATH,
        JSON.stringify(data, null, 2) + "\n",
        "utf8"
      );
    } catch {
      // Non-fatal if metadata file is read-only
    }

    void notifyGameServerReload();

    return NextResponse.json({
      ok: true,
      generalId,
      saveTarget,
      sizeKb: cardOutBuffer
        ? Number((cardOutBuffer.byteLength / 1024).toFixed(1))
        : undefined,
      gzSizeKb: gzOutBuffer
        ? Number((gzOutBuffer.byteLength / 1024).toFixed(1))
        : undefined,
      croppedUrl: cardOutBuffer
        ? `${gameAssetUrl(`portraits/${generalId}.webp`)}?v=${now}`
        : undefined,
      gzCroppedUrl: gzOutBuffer
        ? `${gameAssetUrl(`portraits/${generalId}-gz.webp`)}?v=${now}`
        : undefined,
      savedCrop: savedCardBox,
      savedCardDual,
      savedGzCrop: savedGzBox,
      savedGzDual,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Cắt và lưu ảnh thất bại.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xóa ảnh đã cắt." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const generalId = sanitizeGeneralId(searchParams.get("id") ?? "");
  const rawTarget = searchParams.get("target");
  const target: "card" | "gz" | "both" =
    rawTarget === "card" || rawTarget === "gz" ? rawTarget : "both";

  if (!generalId) {
    return NextResponse.json({ error: "Thiếu mã tướng." }, { status: 400 });
  }

  try {
    const toRemove: string[] = [];
    if (target === "card" || target === "both") {
      toRemove.push(`portraits/${generalId}.webp`);
    }
    if (target === "gz" || target === "both") {
      toRemove.push(`portraits/${generalId}-gz.webp`);
    }
    await deleteGameAssetFiles(toRemove);

    try {
      const data = await readCropsFile();
      const prev = data.crops[generalId];
      if (prev) {
        if (target === "both") {
          delete data.crops[generalId];
        } else if (target === "card") {
          delete prev.leftPct;
          delete prev.topPct;
          delete prev.widthPct;
          delete prev.heightPct;
          delete prev.updatedAt;
          delete prev.cardDual;
          if (!prev.gz && !prev.gzDual) {
            delete data.crops[generalId];
          }
        } else if (target === "gz") {
          delete prev.gz;
          delete prev.gzDual;
          if (typeof prev.leftPct !== "number" && !prev.cardDual) {
            delete data.crops[generalId];
          }
        }
        await fs.writeFile(
          CROPS_JSON_PATH,
          JSON.stringify(data, null, 2) + "\n",
          "utf8"
        );
      }
    } catch {
      // Non-fatal on Vercel read-only filesystem
    }

    void notifyGameServerReload();
    return NextResponse.json({ ok: true, target });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Xóa ảnh thất bại." },
      { status: 500 }
    );
  }
}
