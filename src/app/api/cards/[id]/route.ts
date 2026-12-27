import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { requireActiveUser } from "@/lib/auth-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { cardPayloadSchema } from "@/lib/card-schema";
import { computeCardDiff, extractCardSnapshot } from "@/lib/diff";
import { pruneCardChangelogs } from "@/lib/changelog-retention";
import { normalizeName } from "@/lib/utils";
import { deleteCloudinaryImages } from "@/lib/cloudinary";
import { resolveOwnFallbackCompanions } from "@/lib/companion-reconcile";
import { sendDiscordWebhookNotification } from "@/lib/discord";
import type { Card, CardImage, Faction, Pack } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để chỉnh sửa lá bài." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;
  const { user, profile } = guard;

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = cardPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }

    const { data: existingData, error: fetchError } = await supabase
      .from("cards")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchError || !existingData) {
      return NextResponse.json(
        { error: "Không tìm thấy lá bài cần sửa." },
        { status: 404 }
      );
    }

    const existing = existingData as Card;

    // Permission check: Only Admin OR creator of a DIY card can directly edit
    const canDirectEdit =
      profile.role === "admin" ||
      (existing.is_diy && existing.created_by === user.id);
    if (!canDirectEdit) {
      return NextResponse.json(
        {
          error:
            "Chỉ Admin (hoặc chủ lá bài DIY này) mới được sửa trực tiếp. Vui lòng dùng nút 'Đề xuất chỉnh sửa' để gửi xét duyệt.",
        },
        { status: 403 }
      );
    }

    const data = parsed.data;

    // Preserve real original Cloudinary url & public_id for any existing image ID
    // (since browsers only receive the watermarked /api/card-image/... proxy URL).
    const existingImgMap = new Map<string, CardImage>(
      (existing.images ?? []).map((img) => [img.id, img])
    );
    const resolvedImages: CardImage[] = data.images
      .map((img) => {
        const orig = existingImgMap.get(img.id);
        if (orig && img.url.startsWith("/api/card-image/")) {
          return {
            ...img,
            url: orig.url,
            public_id: orig.public_id ?? null,
          };
        }
        return img;
      })
      .filter((img) => !img.url.startsWith("/api/card-image/"));

    const [factionsRes, packsRes] = await Promise.all([
      supabase.from("factions").select("*"),
      supabase.from("packs").select("*"),
    ]);

    const factionsMap = new Map<string, Faction>(
      ((factionsRes.data as Faction[]) ?? []).map((f) => [f.id, f])
    );
    const packsMap = new Map<string, Pack>(
      ((packsRes.data as Pack[]) ?? []).map((p) => [p.id, p])
    );

    const targetPack = packsMap.get(data.pack_id);
    const mergedExtraMeta = await resolveOwnFallbackCompanions(
      supabase,
      {
        id,
        name: data.name,
        name_normalized: normalizeName(data.name),
        is_diy: data.is_diy,
        faction_id: data.faction_id,
        secondary_faction_id:
          data.secondary_faction_id &&
          data.secondary_faction_id !== data.faction_id
            ? data.secondary_faction_id
            : null,
        pack_number: data.pack_number || null,
        pack: targetPack
          ? {
              game_mode: targetPack.game_mode,
              sort_order: targetPack.sort_order,
            }
          : null,
      },
      {
        ...(existing.extra_metadata ?? {}),
        ...(data.extra_metadata ?? {}),
      }
    );

    const updatePayload = {
      card_type: data.card_type,
      is_diy: data.is_diy,
      name: data.name,
      name_normalized: normalizeName(data.name),
      name_zh: data.name_zh || null,
      title: data.title || null,
      title_zh: data.title_zh || null,
      faction_id: data.faction_id,
      secondary_faction_id:
        data.secondary_faction_id && data.secondary_faction_id !== data.faction_id
          ? data.secondary_faction_id
          : null,
      pack_id: data.pack_id,
      card_code: data.card_code || null,
      pack_number: data.pack_number || null,
      hp: data.hp ?? null,
      hp_max: data.hp_max ?? data.hp ?? null,
      gender: data.gender,
      companion: data.companion || null,
      skills: data.skills,
      images: resolvedImages,
      faq_notes: data.faq_notes || null,
      extra_metadata: mergedExtraMeta,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    };

    const diffs = computeCardDiff(existing, updatePayload, {
      factions: factionsMap,
      packs: packsMap,
    });

    if (diffs.length === 0) {
      return NextResponse.json(
        { error: "Không phát hiện thay đổi nào so với bản hiện tại." },
        { status: 400 }
      );
    }

    const { data: updated, error: updateError } = await supabase
      .from("cards")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: updateError?.message || "Cập nhật lá bài thất bại." },
        { status: 500 }
      );
    }

    const updatedCard = updated as Card;
    const changedLabels = diffs.map((d) => d.label).join(", ");

    // Automatically delete removed old Cloudinary images so no orphans remain
    const keptPublicIds = new Set(
      resolvedImages
        .map((img) => img.public_id)
        .filter((pid): pid is string => Boolean(pid))
    );
    const removedPublicIds = (existing.images ?? [])
      .map((img) => img.public_id)
      .filter((pid): pid is string => Boolean(pid))
      .filter((pid) => !keptPublicIds.has(pid));

    if (removedPublicIds.length > 0) {
      await deleteCloudinaryImages(removedPublicIds);
    }

    // Insert changelog entry
    const { data: logRow } = await supabase
      .from("card_changelogs")
      .insert({
        card_id: updatedCard.id,
        action: "update",
        editor_id: user.id,
        editor_name: profile.display_name,
        summary: data.summary || `Đã sửa: ${changedLabels}`,
        diff: diffs,
        snapshot_before: extractCardSnapshot(existing),
        snapshot_after: extractCardSnapshot(updatedCard),
      })
      .select("id")
      .single();

    // Auto-prune oldest changelog versions beyond MAX_CARD_CHANGELOGS
    await pruneCardChangelogs(supabase, updatedCard.id);

    // Insert in-app notification
    await supabase.from("notifications").insert({
      type: "card_edit",
      title: `Chỉnh sửa Wiki: ${updatedCard.name}${updatedCard.is_diy ? " [DIY]" : ""}`,
      message: `${profile.display_name} đã sửa ${changedLabels}${data.summary ? ` — "${data.summary}"` : ""}`,
      card_id: updatedCard.id,
      card_slug: updatedCard.slug,
      changelog_id: logRow?.id ?? null,
      actor_id: user.id,
      actor_name: profile.display_name,
    });

    // Optional Discord Webhook
    await sendDiscordWebhookNotification({
      action: "update",
      cardName: updatedCard.name,
      cardSlug: updatedCard.slug,
      packName: packsMap.get(updatedCard.pack_id)?.name,
      isDiy: updatedCard.is_diy,
      editorName: profile.display_name,
      summary: data.summary,
      diffs,
    });

    return NextResponse.json({ card: updatedCard, diffs });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }

  const { id } = await context.params;
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xóa lá bài." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
  }

  const { data: card } = await supabase
    .from("cards")
    .select("images")
    .eq("id", id)
    .single();

  const { error } = await supabase.from("cards").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Clean up images from Cloudinary
  const publicIds = ((card?.images as CardImage[] | null) ?? [])
    .map((img) => img.public_id)
    .filter((pid): pid is string => Boolean(pid));

  if (publicIds.length > 0) {
    await deleteCloudinaryImages(publicIds);
  }

  return NextResponse.json({ ok: true });
}
