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
import type { CardImage } from "@/types/database";

export const runtime = "nodejs";

const PORTRAITS_DIR = path.join(
  process.cwd(),
  "public",
  "game-assets",
  "portraits"
);
const CROPS_JSON_PATH = path.join(
  process.cwd(),
  "src",
  "data",
  "portrait-crops.json"
);

function sanitizeGeneralId(raw: string): string | null {
  const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!clean || clean.length > 64) return null;
  return clean;
}

async function readCropsFile(): Promise<{
  crops: Record<
    string,
    {
      leftPct: number;
      topPct: number;
      widthPct: number;
      heightPct: number;
      updatedAt: number;
    }
  >;
}> {
  try {
    const raw = await fs.readFile(CROPS_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw) as { crops?: Record<string, never> };
    return { crops: parsed.crops ?? {} };
  } catch {
    return { crops: {} };
  }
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
      archiveCardId?: string | null;
      archiveImageId?: string | null;
      customImageDataUrl?: string | null;
      crop?: {
        leftPct: number;
        topPct: number;
        widthPct: number;
        heightPct: number;
      };
    };

    const generalId = sanitizeGeneralId(body.generalId ?? "");
    if (!generalId) {
      return NextResponse.json(
        { error: "Mã tướng (generalId) không hợp lệ." },
        { status: 400 }
      );
    }

    const crop = body.crop;
    if (
      !crop ||
      !Number.isFinite(crop.leftPct) ||
      !Number.isFinite(crop.topPct) ||
      !Number.isFinite(crop.widthPct) ||
      !Number.isFinite(crop.heightPct) ||
      crop.widthPct <= 0.02 ||
      crop.heightPct <= 0.02
    ) {
      return NextResponse.json(
        { error: "Tọa độ vùng cắt không hợp lệ." },
        { status: 400 }
      );
    }

    // 2. Load raw unwatermarked source bytes (either custom uploaded file or Archive DB original)
    let rawBuffer: Buffer | null = null;

    if (
      body.customImageDataUrl &&
      body.customImageDataUrl.startsWith("data:image/")
    ) {
      const commaIdx = body.customImageDataUrl.indexOf(",");
      if (commaIdx === -1) {
        return NextResponse.json(
          { error: "Ảnh tải lên không hợp lệ." },
          { status: 400 }
        );
      }
      rawBuffer = Buffer.from(
        body.customImageDataUrl.slice(commaIdx + 1),
        "base64"
      );
    } else if (body.archiveCardId && isSupabaseConfigured()) {
      const supabase = await createServerSupabaseClient();
      if (!supabase) {
        return NextResponse.json(
          { error: "Supabase chưa sẵn sàng." },
          { status: 503 }
        );
      }
      const { data } = await supabase
        .from("cards")
        .select("images")
        .eq("id", body.archiveCardId)
        .maybeSingle();

      const images = (data?.images as CardImage[] | null) ?? [];
      const targetImage =
        images.find((img) => img.id === body.archiveImageId) ??
        images.find((img) => img.is_primary) ??
        images[0];

      if (!targetImage?.url) {
        return NextResponse.json(
          { error: "Không tìm thấy ảnh gốc trong Archive DB." },
          { status: 404 }
        );
      }

      const upstreamUrl = buildCloudinarySizedUrl(targetImage.url, 1600, {
        format: "auto",
        quality: "best",
      });
      const upstream = await fetch(upstreamUrl, { cache: "force-cache" });
      if (!upstream.ok) {
        return NextResponse.json(
          { error: "Không thể tải ảnh gốc từ Cloudinary." },
          { status: 502 }
        );
      }
      rawBuffer = Buffer.from(await upstream.arrayBuffer());
    }

    if (!rawBuffer) {
      return NextResponse.json(
        { error: "Thiếu ảnh nguồn (hãy chọn ảnh từ DB hoặc tải file từ máy)." },
        { status: 400 }
      );
    }

    // 3. Crop exact normalized box via Sharp and export 450x600 WebP (3:4 portrait standard)
    const rotated = sharp(rawBuffer).rotate();
    const meta = await rotated.metadata();
    const imgW = meta.width ?? 1000;
    const imgH = meta.height ?? 1400;

    const left = Math.max(
      0,
      Math.min(imgW - 16, Math.round(crop.leftPct * imgW))
    );
    const top = Math.max(
      0,
      Math.min(imgH - 16, Math.round(crop.topPct * imgH))
    );
    const width = Math.max(
      16,
      Math.min(imgW - left, Math.round(crop.widthPct * imgW))
    );
    const height = Math.max(
      16,
      Math.min(imgH - top, Math.round(crop.heightPct * imgH))
    );

    const outBuffer = await rotated
      .extract({ left, top, width, height })
      .resize(450, 600, { fit: "cover", position: "center" })
      .webp({ quality: 88, effort: 5 })
      .toBuffer();

    await fs.mkdir(PORTRAITS_DIR, { recursive: true });
    const outPath = path.join(PORTRAITS_DIR, `${generalId}.webp`);
    await fs.writeFile(outPath, outBuffer);

    // 4. Persist crop coordinates in src/data/portrait-crops.json
    const now = Date.now();
    const record = {
      leftPct: Number(crop.leftPct.toFixed(4)),
      topPct: Number(crop.topPct.toFixed(4)),
      widthPct: Number(crop.widthPct.toFixed(4)),
      heightPct: Number(crop.heightPct.toFixed(4)),
      updatedAt: now,
    };

    try {
      const data = await readCropsFile();
      data.crops[generalId] = record;
      await fs.writeFile(
        CROPS_JSON_PATH,
        JSON.stringify(data, null, 2) + "\n",
        "utf8"
      );
    } catch {
      // Non-fatal if metadata file is read-only
    }

    return NextResponse.json({
      ok: true,
      generalId,
      sizeKb: Number((outBuffer.byteLength / 1024).toFixed(1)),
      croppedUrl: `${gameAssetUrl(`portraits/${generalId}.webp`)}?v=${now}`,
      savedCrop: record,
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
  if (!generalId) {
    return NextResponse.json({ error: "Thiếu mã tướng." }, { status: 400 });
  }

  try {
    const outPath = path.join(PORTRAITS_DIR, `${generalId}.webp`);
    await fs.unlink(outPath).catch(() => {});
    const data = await readCropsFile();
    delete data.crops[generalId];
    await fs.writeFile(
      CROPS_JSON_PATH,
      JSON.stringify(data, null, 2) + "\n",
      "utf8"
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Xóa ảnh thất bại." },
      { status: 500 }
    );
  }
}
