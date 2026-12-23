import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

let cachedWatermarkRaw: Buffer | null = null;
const watermarkByBoxCache = new Map<string, Buffer>();

async function getWatermarkRaw(): Promise<Buffer> {
  if (cachedWatermarkRaw) return cachedWatermarkRaw;
  cachedWatermarkRaw = await fs.readFile(
    path.join(process.cwd(), "public", "watermark.png")
  );
  return cachedWatermarkRaw;
}

/**
 * Injects an on-the-fly Cloudinary resize transform so our server fetches a compact
 * payload instead of a multi-megabyte original image.
 */
export function buildCloudinarySizedUrl(
  url: string,
  width: number | null,
  options?: { format?: "auto" | "jpg"; quality?: "low" | "good" | "best" }
): string {
  if (!width) return url;
  if (!url.includes("res.cloudinary.com/") || !url.includes("/image/upload/")) {
    return url;
  }
  const fmt = options?.format ?? "auto";
  const qual =
    options?.quality ?? (width <= 48 ? "low" : "best");
  return url.replace(
    "/image/upload/",
    `/image/upload/f_${fmt},q_auto:${qual},w_${width},c_limit/`
  );
}

/**
 * Caches semi-transparent resized `public/watermark.png` buffers per quantized
 * bounding box & opacity so Sharp never repeats pixel-level alpha work unnecessarily.
 */
export async function getPreparedWatermark(
  targetW: number,
  targetH: number,
  opacity = 0.55
): Promise<Buffer> {
  const qW = Math.max(110, Math.round(targetW / 20) * 20);
  const qH = Math.max(110, Math.round(targetH / 20) * 20);
  const opKey = Math.round(opacity * 100);
  const key = `${qW}x${qH}@${opKey}`;

  const cached = watermarkByBoxCache.get(key);
  if (cached) return cached;

  const wmRaw = await getWatermarkRaw();
  const wmResized = await sharp(wmRaw)
    .resize(qW, qH, { fit: "inside", withoutEnlargement: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const wmPixels = wmResized.data;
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

  if (watermarkByBoxCache.size >= 40) {
    const oldestKey = watermarkByBoxCache.keys().next().value;
    if (oldestKey) watermarkByBoxCache.delete(oldestKey);
  }
  watermarkByBoxCache.set(key, wmSemiTransparent);
  return wmSemiTransparent;
}

/**
 * Resizes (when needed) and bakes `public/watermark.png` centered onto an image buffer.
 * Outputs WebP for fast web viewing or high-quality JPEG for downloads / OG embeds.
 */
export async function bakeWatermarkIntoImage(
  sourceBuffer: Buffer,
  options: {
    targetWidth: number | null;
    forDownload?: boolean;
    format?: "webp" | "jpeg";
    quality?: number;
    watermarkScale?: number;
    watermarkOpacity?: number;
  }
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

  const wmScale = options.watermarkScale ?? 0.92;
  const wmOpacity = options.watermarkOpacity ?? 0.55;
  const wmBuffer = await getPreparedWatermark(
    Math.round(width * wmScale),
    Math.round(height * wmScale),
    wmOpacity
  );

  const composited = pipeline.composite([
    { input: wmBuffer, gravity: "center" },
  ]);

  const outFormat =
    options.format ?? (options.forDownload ? "jpeg" : "webp");

  if (outFormat === "jpeg") {
    const buffer = await composited
      .jpeg({ quality: options.quality ?? 92, mozjpeg: true })
      .toBuffer();
    return { buffer, contentType: "image/jpeg", ext: "jpg" };
  }

  const buffer = await composited
    .webp({ quality: options.quality ?? 88, effort: 4 })
    .toBuffer();
  return { buffer, contentType: "image/webp", ext: "webp" };
}

/**
 * Fetches a card artwork URL, bakes the public watermark via `bakeWatermarkIntoImage`,
 * and returns a base64 JPEG data URI safe to embed directly in Next.js `ImageResponse`.
 */
export async function fetchWatermarkedCardDataUri(
  rawUrl: string | null | undefined,
  targetWidth = 420
): Promise<string | null> {
  if (
    !rawUrl ||
    (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://"))
  ) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const sizedUrl = buildCloudinarySizedUrl(rawUrl, targetWidth, {
      format: "jpg",
      quality: "good",
    });
    const res = await fetch(sizedUrl, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const rawBuf = Buffer.from(await res.arrayBuffer());

    const { buffer } = await bakeWatermarkIntoImage(rawBuf, {
      targetWidth,
      format: "jpeg",
      quality: 84,
      watermarkScale: 0.72,
      watermarkOpacity: 0.5,
    });

    return `data:image/jpeg;base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
