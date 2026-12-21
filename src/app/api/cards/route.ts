import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCards } from "@/lib/data-service";
import { extractCardSnapshot } from "@/lib/diff";
import { normalizeName, slugify } from "@/lib/utils";
import { sendDiscordWebhookNotification } from "@/lib/discord";
import type { Card } from "@/types/database";

const skillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, "Tên kỹ năng không được để trống"),
  name_zh: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
  frequency: z.string().nullable().optional(),
  description: z.string().default(""),
  description_zh: z.string().nullable().optional(),
});

const imageSchema = z.object({
  id: z.string().min(1),
  url: z
    .string()
    .refine(
      (u) =>
        u.startsWith("http://") ||
        u.startsWith("https://") ||
        u.startsWith("/api/card-image/"),
      "URL ảnh không hợp lệ"
    ),
  public_id: z.string().nullable().optional(),
  label: z.string().default("Ảnh chính"),
  is_primary: z.boolean().default(false),
});

export const cardPayloadSchema = z.object({
  card_type: z
    .enum(["general", "basic", "scroll", "equipment", "command"])
    .default("general"),
  is_diy: z.boolean().default(false),
  name: z.string().trim().min(1, "Tên tướng không được để trống"),
  name_zh: z.string().trim().nullable().optional(),
  title: z.string().trim().nullable().optional(),
  title_zh: z.string().trim().nullable().optional(),
  faction_id: z.string().uuid("Thế lực chính không hợp lệ"),
  secondary_faction_id: z.string().uuid().nullable().optional(),
  pack_id: z.string().uuid("Pack không hợp lệ"),
  card_code: z.string().trim().nullable().optional(),
  pack_number: z.string().trim().nullable().optional(),
  hp: z.number().min(0.5).max(20).nullable().optional(),
  hp_max: z.number().min(0.5).max(20).nullable().optional(),
  gender: z.enum(["male", "female", "unknown"]).default("unknown"),
  companion: z.string().trim().nullable().optional(),
  skills: z.array(skillSchema).default([]),
  images: z.array(imageSchema).default([]),
  faq_notes: z.string().nullable().optional(),
  extra_metadata: z
    .object({
      hp_mode: z.enum(["standard", "position"]).optional(),
      companion_ids: z.array(z.string()).optional(),
      companion_fallback_names: z.array(z.string()).optional(),
    })
    .passthrough()
    .optional(),
  summary: z.string().trim().nullable().optional(),
});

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

  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để thêm lá bài mới." },
      { status: 401 }
    );
  }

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

    // Fetch pack name for slug generation & notification
    const { data: packData } = await supabase
      .from("packs")
      .select("id, name, slug, is_diy")
      .eq("id", data.pack_id)
      .single();

    const baseSlug = slugify(
      `${data.name}-${packData?.slug || "pack"}${data.pack_number ? `-${data.pack_number}` : ""}`
    );
    const uniqueSlug = `${baseSlug || "card"}-${Math.random().toString(36).slice(2, 6)}`;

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
      extra_metadata: data.extra_metadata ?? {},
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
