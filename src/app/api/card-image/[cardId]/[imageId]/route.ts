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

let cachedWatermarkBuffer: Buffer | null = null;

async function getWatermarkBuffer(): Promise<Buffer> {
  if (cachedWatermarkBuffer) return cachedWatermarkBuffer;
  const wmPath = path.join(process.cwd(), "public", "watermark.png");
  cachedWatermarkBuffer = await fs.readFile(wmPath);
  return cachedWatermarkBuffer;
}

/**
 * Resize watermark.png to fit nicely across the center of the card image
 * and apply ~55% opacity so it cannot be cropped/removed while keeping card text legible.
 */
async function bakeWatermarkIntoImage(
  originalBuffer: Buffer
): Promise<{ buffer: Buffer; contentType: string; ext: string }> {
  const base = sharp(originalBuffer).rotate();
  const meta = await base.metadata();
  const width = meta.width ?? 1200;
  const height = meta.height ?? 1640;

  const wmRaw = await getWatermarkBuffer();
  const targetW = Math.max(120, Math.round(width * 0.92));
  const targetH = Math.max(120, Math.round(height * 0.92));

  // Resize watermark and reduce its alpha channel to 55% opacity
  const wmResized = await sharp(wmRaw)
    .resize(targetW, targetH, {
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
    .png()
    .toBuffer();

  const composited = await base
    .composite([
      {
        input: wmSemiTransparent,
        gravity: "center",
      },
    ])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();

  return {
    buffer: composited,
    contentType: "image/jpeg",
    ext: "jpg",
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

  // 1. Strict server-side Admin check for unwatermarked original download
  if (wantOriginal) {
    const { profile } = await getCurrentUserWithProfile();
    if (!profile || profile.role !== "admin") {
      return NextResponse.json(
        { error: "Chỉ Admin mới có quyền tải hình gốc không watermark." },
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

  // 3. Fetch original image bytes server-side
  try {
    const upstream = await fetch(targetImage.url, { cache: "force-cache" });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Không thể tải hình gốc từ kho lưu trữ." },
        { status: 502 }
      );
    }
    const arrayBuf = await upstream.arrayBuffer();
    const rawBuffer = Buffer.from(arrayBuf);
    const safeFilename = cardSlug.replace(/[^a-zA-Z0-9_-]/g, "_");

    // 4A. Admin requesting clean original
    if (wantOriginal) {
      const contentType =
        upstream.headers.get("content-type") || "image/jpeg";
      const ext = contentType.includes("png")
        ? "png"
        : contentType.includes("webp")
        ? "webp"
        : "jpg";

      return new NextResponse(new Uint8Array(rawBuffer), {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `${
            wantDownload ? "attachment" : "inline"
          }; filename="${safeFilename}-original.${ext}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    // 4B. Everyone else (viewing, Save As, Download): bake watermark permanently into image pixels
    const watermarked = await bakeWatermarkIntoImage(rawBuffer);

    return new NextResponse(new Uint8Array(watermarked.buffer), {
      status: 200,
      headers: {
        "Content-Type": watermarked.contentType,
        "Content-Disposition": `${
          wantDownload ? "attachment" : "inline"
        }; filename="${safeFilename}.${watermarked.ext}"`,
        "Cache-Control":
          "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Xử lý hình ảnh watermark thất bại.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
