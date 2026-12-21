import { NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";
import sharp from "sharp";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_CARDS } from "@/lib/demo-data";
import type { CardImage } from "@/types/database";

export const runtime = "nodejs";

let cachedWatermarkRaw: Buffer | null = null;
const watermarkByBoxCache = new Map<string, Buffer>();

async function getWatermarkRaw(): Promise<Buffer> {
  if (cachedWatermarkRaw) return cachedWatermarkRaw;
  const wmPath = path.join(process.cwd(), "public", "watermark.png");
  cachedWatermarkRaw = await fs.readFile(wmPath);
  return cachedWatermarkRaw;
}

/**
 * Bucket requested width into fixed sizes so CDN & watermark buffers achieve
 * maximum cache hit rates and prevent arbitrary cache-busting widths.
 */
function normalizeTargetWidth(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  if (parsed <= 48) return 32; // Ultra-tiny ~1KB Blur-Up LQIP placeholder
  if (parsed <= 520) return 480;
  if (parsed <= 1100) return 1000;
  if (parsed <= 1700) return 1600;
  return null;
}

/**
 * If the image is hosted on Cloudinary, inject an on-the-fly resize transform
 * (`f_auto,q_auto:best,w_<w>,c_limit`, or `q_auto:low` for 32px LQIP) so our
 * server downloads a tiny payload instead of a multi-megabyte original.
 */
function buildCloudinarySizedUrl(url: string, width: number | null): string {
  if (!width) return url;
  if (!url.includes("res.cloudinary.com/") || !url.includes("/image/upload/")) {
    return url;
  }
  const q = width <= 48 ? "q_auto:low" : "q_auto:best";
  return url.replace(
    "/image/upload/",
    `/image/upload/f_auto,${q},w_${width},c_limit/`
  );
}

/**
 * Cache semi-transparent resized watermark PNGs per bounding box so Sharp
 * never repeats pixel-by-pixel alpha manipulation on subsequent requests.
 */
async function getPreparedWatermark(
  targetW: number,
  targetH: number
): Promise<Buffer> {
  // Quantize to 20px steps to keep cache tiny while matching aspect ratios cleanly
  const qW = Math.max(120, Math.round(targetW / 20) * 20);
  const qH = Math.max(120, Math.round(targetH / 20) * 20);
  const key = `${qW}x${qH}`;

  const cached = watermarkByBoxCache.get(key);
  if (cached) return cached;

  const wmRaw = await getWatermarkRaw();
  const wmResized = await sharp(wmRaw)
    .resize(qW, qH, {
      fit: "inside",
      withoutEnlargement: false,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const wmPixels = wmResized.data;
  const opacity = 0.55;
  for (let i = 3; i < wmPixels.length; i += 4) {
    wmPixels[i] = Math.round(wmPixels[i] * opacity);
  }

  const wmSemiTransparent = await sharp(wmPixels, {
    raw: {
      width: wmResized.info.width,
      height: wmResized.info.height,
      channels: 4,
    },
  })
    .png({ compressionLevel: 6 })
    .toBuffer();

  if (watermarkByBoxCache.size >= 32) {
    const oldestKey = watermarkByBoxCache.keys().next().value;
    if (oldestKey) watermarkByBoxCache.delete(oldestKey);
  }
  watermarkByBoxCache.set(key, wmSemiTransparent);
  return wmSemiTransparent;
}

/**
 * Resize (if non-Cloudinary) and bake watermark.png across the center of the card image
 * at 55% opacity. Outputs ultra-crisp WebP for web viewing, or high-quality JPEG for downloads.
 */
async function bakeWatermarkIntoImage(
  sourceBuffer: Buffer,
  options: { targetWidth: number | null; forDownload: boolean }
): Promise<{ buffer: Buffer; contentType: string; ext: string }> {
  let pipeline = sharp(sourceBuffer).rotate();
  const meta = await pipeline.metadata();
  let width = meta.width ?? 1200;
  let height = meta.height ?? 1640;

  if (options.targetWidth && width > options.targetWidth) {
    const scale = options.targetWidth / width;
    width = options.targetWidth;
    height = Math.max(1, Math.round(height * scale));
    pipeline = pipeline.resize(width, height, {
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  const wmBuffer = await getPreparedWatermark(
    Math.round(width * 0.92),
    Math.round(height * 0.92)
  );

  const composited = pipeline.composite([
    {
      input: wmBuffer,
      gravity: "center",
    },
  ]);

  if (options.forDownload) {
    const buffer = await composited
      .jpeg({ quality: 92, mozjpeg: true })
      .toBuffer();
    return {
      buffer,
      contentType: "image/jpeg",
      ext: "jpg",
    };
  }

  const buffer = await composited
    .webp({ quality: 88, effort: 4 })
    .toBuffer();
  return {
    buffer,
    contentType: "image/webp",
    ext: "webp",
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ cardId: string; imageId: string }> }
) {
  const { cardId, imageId } = await context.params;
  const { searchParams } = new URL(request.url);
  const wantOriginal = searchParams.get("original") === "1";
  const wantDownload = searchParams.get("download") === "1";
  const targetWidth = wantDownload
    ? null
    : normalizeTargetWidth(searchParams.get("w"));

  // 1. Strict server-side Admin check for unwatermarked original viewing/download
  if (wantOriginal) {
    const { profile } = await getCurrentUserWithProfile();
    if (!profile || profile.role !== "admin") {
      return NextResponse.json(
        { error: "Chỉ Admin mới có quyền xem/tải hình gốc không watermark." },
        { status: 403 }
      );
    }
  }

  // 2. Resolve real Cloudinary / source URL from database (never exposed publicly)
  let cardSlug = "sanguosha-card";
  let images: CardImage[] = [];

  if (!isSupabaseConfigured()) {
    const demo = DEMO_CARDS.find((c) => c.id === cardId);
    if (!demo) {
      return NextResponse.json({ error: "Không tìm thấy lá bài." }, { status: 404 });
    }
    cardSlug = demo.slug;
    images = demo.images ?? [];
  } else {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
    }
    const { data, error } = await supabase
      .from("cards")
      .select("slug, images")
      .eq("id", cardId)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: "Không tìm thấy lá bài." }, { status: 404 });
    }
    cardSlug = (data.slug as string) || "sanguosha-card";
    images = (data.images as CardImage[] | null) ?? [];
  }

  const decodedId = decodeURIComponent(imageId);
  const targetImage =
    images.find((img) => img.id === decodedId) ??
    images[Number(decodedId)] ??
    images[0];

  if (!targetImage?.url) {
    return NextResponse.json({ error: "Không tìm thấy hình ảnh." }, { status: 404 });
  }

  // 3. Fetch optimally sized image bytes from Cloudinary/source server-side
  try {
    const upstreamUrl = buildCloudinarySizedUrl(targetImage.url, targetWidth);
    const upstream = await fetch(upstreamUrl, { cache: "force-cache" });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Không thể tải hình gốc từ kho lưu trữ." },
        { status: 502 }
      );
    }
    const arrayBuf = await upstream.arrayBuffer();
    const rawBuffer = Buffer.from(arrayBuf);
    const safeFilename = cardSlug.replace(/[^a-zA-Z0-9_-]/g, "_");

    // 4.0 Ultra-tiny Blur-Up LQIP placeholder (w=32, ~1KB WebP, safe & instant)
    if (targetWidth === 32 && !wantDownload) {
      const lqipBuffer = await sharp(rawBuffer)
        .rotate()
        .resize(32, undefined, { withoutEnlargement: true })
        .blur(1.2)
        .webp({ quality: 35, effort: 2 })
        .toBuffer();

      return new NextResponse(new Uint8Array(lqipBuffer), {
        status: 200,
        headers: {
          "Content-Type": "image/webp",
          "Content-Disposition": `inline; filename="${safeFilename}-lqip.webp"`,
          "Cache-Control":
            "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=2592000",
        },
      });
    }

    // 4A. Admin requesting clean original (browser-private cache for instant reload, never public CDN cached)
    if (wantOriginal) {
      let outBuffer: Buffer = rawBuffer;
      let contentType = upstream.headers.get("content-type") || "image/jpeg";

      // If non-Cloudinary image & preview width requested, resize via Sharp to WebP
      if (
        targetWidth &&
        !targetImage.url.includes("res.cloudinary.com/")
      ) {
        outBuffer = await sharp(rawBuffer)
          .rotate()
          .resize(targetWidth, undefined, { withoutEnlargement: true })
          .webp({ quality: 90, effort: 4 })
          .toBuffer();
        contentType = "image/webp";
      }

      const ext = contentType.includes("webp")
        ? "webp"
        : contentType.includes("png")
        ? "png"
        : "jpg";

      return new NextResponse(new Uint8Array(outBuffer), {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `${
            wantDownload ? "attachment" : "inline"
          }; filename="${safeFilename}-original.${ext}"`,
          "Cache-Control": wantDownload
            ? "private, no-store"
            : "private, max-age=3600",
        },
      });
    }

    // 4B. Everyone else (viewing, Save As, Download): bake watermark permanently into pixels
    const watermarked = await bakeWatermarkIntoImage(rawBuffer, {
      targetWidth,
      forDownload: wantDownload,
    });

    return new NextResponse(new Uint8Array(watermarked.buffer), {
      status: 200,
      headers: {
        "Content-Type": watermarked.contentType,
        "Content-Disposition": `${
          wantDownload ? "attachment" : "inline"
        }; filename="${safeFilename}.${watermarked.ext}"`,
        "Cache-Control":
          "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Xử lý hình ảnh watermark thất bại.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
