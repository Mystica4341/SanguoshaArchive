import { NextResponse } from "next/server";
import sharp from "sharp";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_CARDS } from "@/lib/demo-data";
import { buildCloudinarySizedUrl } from "@/lib/server-image-watermark";
import type { CardImage } from "@/types/database";

export const runtime = "nodejs";

/**
 * Serves a tightly cropped, watermark-free character portrait for the in-game
 * seat frames and draft modal. Because only the upper character illustration
 * window is extracted (excluding the card frame, skill box, and full card layout),
 * the Archive's full-card watermark protection remains intact.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ cardId: string; imageId: string }> }
) {
  const { cardId, imageId } = await context.params;

  let cardSlug = "sanguosha-portrait";
  let images: CardImage[] = [];

  if (!isSupabaseConfigured()) {
    const demo = DEMO_CARDS.find((c) => c.id === cardId);
    if (!demo) {
      return NextResponse.json({ error: "Không tìm thấy tướng." }, { status: 404 });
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
      return NextResponse.json({ error: "Không tìm thấy tướng." }, { status: 404 });
    }
    cardSlug = (data.slug as string) || "sanguosha-portrait";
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

  try {
    // Fetch a medium-sized upstream image (fast & sharp enough for portrait crop)
    const upstreamUrl = buildCloudinarySizedUrl(targetImage.url, 800, {
      format: "auto",
      quality: "good",
    });
    const upstream = await fetch(upstreamUrl, { cache: "force-cache" });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Không thể tải hình ảnh nguồn." },
        { status: 502 }
      );
    }

    const rawBuffer = Buffer.from(await upstream.arrayBuffer());
    const rotated = sharp(rawBuffer).rotate();
    const meta = await rotated.metadata();
    const width = meta.width ?? 700;
    const height = meta.height ?? 980;
    const aspect = height / Math.max(1, width);

    // Full Sanguosha general cards have portrait aspect (~1.35..1.55):
    // - Left ~17%: faction crest + vertical general name rail
    // - Top ~7%: HP magatama & top border
    // - Right ~6%: right border
    // - Bottom ~47% (from y=53% downwards): skill text box
    let extractBox: { left: number; top: number; width: number; height: number };
    if (aspect >= 1.18) {
      const left = Math.round(width * 0.175);
      const top = Math.round(height * 0.075);
      const cropW = Math.max(32, Math.min(width - left, Math.round(width * 0.765)));
      const cropH = Math.max(32, Math.min(height - top, Math.round(height * 0.455)));
      extractBox = { left, top, width: cropW, height: cropH };
    } else {
      // Already a cropped or square/landscape artwork — light edge trim only
      const left = Math.round(width * 0.04);
      const top = Math.round(height * 0.04);
      const cropW = Math.max(32, Math.min(width - left, Math.round(width * 0.92)));
      const cropH = Math.max(32, Math.min(height - top, Math.round(height * 0.92)));
      extractBox = { left, top, width: cropW, height: cropH };
    }

    const portraitBuffer = await rotated
      .extract(extractBox)
      .resize(380, undefined, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86, effort: 4 })
      .toBuffer();

    const safeFilename = cardSlug.replace(/[^a-zA-Z0-9_-]/g, "_");
    return new NextResponse(new Uint8Array(portraitBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Disposition": `inline; filename="${safeFilename}-portrait.webp"`,
        "Cache-Control":
          "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Cắt ảnh chân dung thất bại.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
