import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import {
  isCloudinaryConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import {
  deleteCloudinaryImages,
  extractCloudinaryPublicIdFromUrl,
  listCloudinaryFolderResources,
} from "@/lib/cloudinary";
import type { CardImage } from "@/types/database";

export const runtime = "nodejs";

async function findOrphanedCloudinaryResources() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase chưa sẵn sàng.");

  const [resources, cardsRes, profilesRes] = await Promise.all([
    listCloudinaryFolderResources(),
    supabase.from("cards").select("images"),
    supabase.from("profiles").select("avatar_url"),
  ]);

  const referencedIds = new Set<string>();

  for (const row of cardsRes.data ?? []) {
    const imgs = (row.images as CardImage[] | null) ?? [];
    for (const img of imgs) {
      if (img.public_id) referencedIds.add(img.public_id);
      const fromUrl = extractCloudinaryPublicIdFromUrl(img.url);
      if (fromUrl) referencedIds.add(fromUrl);
    }
  }

  for (const row of profilesRes.data ?? []) {
    const fromUrl = extractCloudinaryPublicIdFromUrl(
      row.avatar_url as string | null
    );
    if (fromUrl) referencedIds.add(fromUrl);
  }

  const orphans = resources.filter((r) => !referencedIds.has(r.public_id));
  const orphanBytes = orphans.reduce((sum, r) => sum + (r.bytes || 0), 0);

  return {
    totalInFolder: resources.length,
    referencedCount: resources.length - orphans.length,
    orphans,
    orphanBytes,
  };
}

export async function GET() {
  if (!isSupabaseConfigured() || !isCloudinaryConfigured()) {
    return NextResponse.json(
      { error: "Supabase hoặc Cloudinary chưa được cấu hình." },
      { status: 503 }
    );
  }

  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền quét ảnh rác Cloudinary." },
      { status: 403 }
    );
  }

  try {
    const report = await findOrphanedCloudinaryResources();
    return NextResponse.json(report);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Quét Cloudinary thất bại.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!isSupabaseConfigured() || !isCloudinaryConfigured()) {
    return NextResponse.json(
      { error: "Supabase hoặc Cloudinary chưa được cấu hình." },
      { status: 503 }
    );
  }

  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền dọn ảnh rác Cloudinary." },
      { status: 403 }
    );
  }

  try {
    let targetIds: string[] = [];
    try {
      const body = (await request.json()) as { publicIds?: string[] };
      if (Array.isArray(body?.publicIds) && body.publicIds.length > 0) {
        targetIds = body.publicIds;
      }
    } catch {
      // No JSON body -> delete all currently detected orphans
    }

    // Always re-verify against DB so we never delete an active card/profile image!
    const report = await findOrphanedCloudinaryResources();
    const validOrphanSet = new Set(report.orphans.map((o) => o.public_id));
    const toDelete =
      targetIds.length > 0
        ? targetIds.filter((id) => validOrphanSet.has(id))
        : Array.from(validOrphanSet);

    if (toDelete.length > 0) {
      await deleteCloudinaryImages(toDelete);
    }

    return NextResponse.json({
      ok: true,
      deletedCount: toDelete.length,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Dọn ảnh rác Cloudinary thất bại.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
