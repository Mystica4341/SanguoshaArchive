import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";
import { requireGameStudioAdmin } from "@/lib/game-studio/api-helpers";
import { gameAssetUrl } from "@/lib/game-assets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      kind?: string;
      imageDataUrl?: string;
    };
    const safeKind = String(body.kind ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-");
    if (!safeKind || !body.imageDataUrl) {
      return NextResponse.json(
        { error: "Thiếu mã lá bài hoặc dữ liệu ảnh." },
        { status: 400 }
      );
    }

    const match = body.imageDataUrl.match(
      /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/
    );
    if (!match) {
      return NextResponse.json(
        { error: "Định dạng ảnh không hợp lệ (cần data URL base64)." },
        { status: 400 }
      );
    }

    const rawBuf = Buffer.from(match[1], "base64");
    const outDir = path.join(process.cwd(), "public", "game-assets", "cards");
    fs.mkdirSync(outDir, { recursive: true });
    const fileName = `${safeKind}.webp`;
    const outPath = path.join(outDir, fileName);

    const optimized = await sharp(rawBuf)
      .resize({ width: 420, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();

    fs.writeFileSync(outPath, optimized);

    return NextResponse.json({
      ok: true,
      imagePath: `${gameAssetUrl(`cards/${fileName}`)}?v=${Date.now()}`,
      sizeKb: Number((optimized.length / 1024).toFixed(1)),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý ảnh bài đánh." },
      { status: 500 }
    );
  }
}
