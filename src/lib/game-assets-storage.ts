import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const LOCAL_ASSETS_ROOT = path.join(process.cwd(), "public", "game-assets");
const BUCKET_NAME = process.env.GAME_ASSETS_BUCKET || "game-assets";

export function isRemoteGameAssetsConfigured(): boolean {
  const baseUrl = process.env.NEXT_PUBLIC_GAME_ASSETS_BASE_URL ?? "";
  return baseUrl.startsWith("http://") || baseUrl.startsWith("https://");
}

function getStorageAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || serviceKey.length < 20 || serviceKey.includes("your-")) {
    return null;
  }
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

/**
 * Saves an optimized game asset to local public/game-assets/ (dev)
 * AND uploads to Supabase Storage bucket `game-assets` when configured (Vercel / production).
 * Throws only if BOTH local write and cloud upload fail.
 */
export async function persistGameAssetBuffer(
  relativePath: string,
  buffer: Buffer,
  contentType = "image/webp"
): Promise<{ savedLocal: boolean; uploadedCloud: boolean }> {
  const cleanRel = relativePath.replace(/^\/+/, "");
  let savedLocal = false;
  let uploadedCloud = false;
  let localErr: unknown = null;
  let cloudErr: unknown = null;

  // 1. Best-effort local disk write (works in local dev; skipped gracefully on Vercel read-only FS)
  try {
    const absPath = path.join(LOCAL_ASSETS_ROOT, cleanRel);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, buffer);
    savedLocal = true;
  } catch (err) {
    localErr = err;
  }

  // 2. Upload to Supabase Storage when remote assets URL or production is active
  const shouldUploadCloud =
    isRemoteGameAssetsConfigured() || Boolean(process.env.VERCEL);
  if (shouldUploadCloud) {
    const client = getStorageAdminClient();
    if (client) {
      try {
        const { error } = await client.storage
          .from(BUCKET_NAME)
          .upload(cleanRel, buffer, {
            contentType,
            cacheControl: "31536000",
            upsert: true,
          });
        if (error) {
          cloudErr = new Error(error.message);
        } else {
          uploadedCloud = true;
        }
      } catch (err) {
        cloudErr = err;
      }
    } else if (!savedLocal) {
      cloudErr = new Error(
        "Thiếu SUPABASE_SERVICE_ROLE_KEY để lưu ảnh lên Supabase Storage trên môi trường online."
      );
    }
  }

  if (!savedLocal && !uploadedCloud) {
    const msg =
      cloudErr instanceof Error
        ? cloudErr.message
        : localErr instanceof Error
          ? localErr.message
          : "Không thể lưu file tài nguyên game.";
    throw new Error(msg);
  }

  return { savedLocal, uploadedCloud };
}

/**
 * Deletes game assets from local disk (best-effort) AND Supabase Storage (when configured).
 */
export async function deleteGameAssetFiles(relativePaths: string[]): Promise<void> {
  const cleaned = relativePaths.map((p) => p.replace(/^\/+/, "")).filter(Boolean);
  if (cleaned.length === 0) return;

  await Promise.all(
    cleaned.map((rel) =>
      fs.unlink(path.join(LOCAL_ASSETS_ROOT, rel)).catch(() => {})
    )
  );

  if (isRemoteGameAssetsConfigured() || Boolean(process.env.VERCEL)) {
    const client = getStorageAdminClient();
    if (client) {
      await client.storage.from(BUCKET_NAME).remove(cleaned).catch(() => {});
    }
  }
}
