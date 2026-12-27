import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { requireActiveUser } from "@/lib/auth-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCards } from "@/lib/data-service";
import { cardPayloadSchema } from "@/lib/card-schema";
import { extractCardSnapshot } from "@/lib/diff";
import { normalizeName, slugify } from "@/lib/utils";
import { sendDiscordWebhookNotification } from "@/lib/discord";
import {
  promoteExistingFallbacksForNewCard,
  resolveOwnFallbackCompanions,
} from "@/lib/companion-reconcile";
import type { Card } from "@/types/database";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const isDiyParam = searchParams.get("is_diy");
  const factionId = searchParams.get("faction_id") || undefined;
  const packId = searchParams.get("pack_id") || undefined;
  const search = searchParams.get("search") || undefined;
  const sortBy = (searchParams.get("sort") || "pack_number") as
    | "pack_number"
    | "name"
    | "updated_at";

  const cards = await getCards({
    isDiy:
      isDiyParam === "true"
        ? true
        : isDiyParam === "false"
        ? false
        : undefined,
    factionId,
    packId,
    search,
    sortBy,
  });

  return NextResponse.json({ cards });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Hãy cấu hình Supabase trong .env.local để lưu dữ liệu." },
      { status: 503 }
    );
  }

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

    const data = parsed.data;

    // Fetch pack name & game_mode for slug generation, companion reconciliation & notification
    const { data: packData } = await supabase
      .from("packs")
      .select("id, name, slug, is_diy, game_mode, sort_order")
      .eq("id", data.pack_id)
      .single();

    const baseSlug = slugify(
      `${data.name}-${packData?.slug || "pack"}${data.pack_number ? `-${data.pack_number}` : ""}`
    );
    const uniqueSlug = `${baseSlug || "card"}-${Math.random().toString(36).slice(2, 6)}`;

    const resolvedExtraMeta = await resolveOwnFallbackCompanions(
      supabase,
      {
        id: "",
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
        pack: packData
          ? {
              game_mode: packData.game_mode,
              sort_order: packData.sort_order,
            }
          : null,
      },
      data.extra_metadata ?? {}
    );

    const insertRow = {
      slug: uniqueSlug,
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
      images: data.images,
      faq_notes: data.faq_notes || null,
      extra_metadata: resolvedExtraMeta,
      created_by: user.id,
      updated_by: user.id,
    };

    const { data: created, error } = await supabase
      .from("cards")
      .insert(insertRow)
      .select("*")
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Không thể tạo lá bài." },
        { status: 500 }
      );
    }

    const createdCard = created as Card;

    // Auto-promote existing cards' matching fallback companion names into concrete companion_ids
    await promoteExistingFallbacksForNewCard(supabase, {
      id: createdCard.id,
      name: createdCard.name,
      name_normalized: createdCard.name_normalized,
      is_diy: createdCard.is_diy,
      faction_id: createdCard.faction_id,
      secondary_faction_id: createdCard.secondary_faction_id,
      pack_number: createdCard.pack_number,
      pack: packData
        ? {
            game_mode: packData.game_mode,
            sort_order: packData.sort_order,
          }
        : null,
    });

    // Record changelog entry
    const { data: logRow } = await supabase
      .from("card_changelogs")
      .insert({
        card_id: createdCard.id,
        action: "create",
        editor_id: user.id,
        editor_name: profile.display_name,
        summary: data.summary || "Tạo mới lá bài",
        diff: [
          {
            field: "card",
            label: "Tạo mới",
            oldValue: "(Chưa có)",
            newValue: `${createdCard.name} (${packData?.name ?? "Pack"})`,
          },
        ],
        snapshot_before: null,
        snapshot_after: extractCardSnapshot(createdCard),
      })
      .select("id")
      .single();

    // In-app notification
    await supabase.from("notifications").insert({
      type: "card_create",
      title: `Lá bài mới: ${createdCard.name}${createdCard.is_diy ? " [DIY]" : ""}`,
      message: `${profile.display_name} đã thêm ${createdCard.name} vào pack ${packData?.name ?? ""}${data.summary ? ` — ${data.summary}` : ""}`,
      card_id: createdCard.id,
      card_slug: createdCard.slug,
      changelog_id: logRow?.id ?? null,
      actor_id: user.id,
      actor_name: profile.display_name,
    });

    // Optional Discord webhook
    await sendDiscordWebhookNotification({
      action: "create",
      cardName: createdCard.name,
      cardSlug: createdCard.slug,
      packName: packData?.name,
      isDiy: createdCard.is_diy,
      editorName: profile.display_name,
      summary: data.summary || "Tạo mới lá bài",
    });

    return NextResponse.json({ card: createdCard }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
