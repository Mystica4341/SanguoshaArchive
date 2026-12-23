import { NextResponse } from "next/server";
import sharp from "sharp";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_CARDS } from "@/lib/demo-data";
import {
  bakeWatermarkIntoImage,
  buildCloudinarySizedUrl,
} from "@/lib/server-image-watermark";
import type { CardImage } from "@/types/database";

export const runtime = "nodejs";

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
