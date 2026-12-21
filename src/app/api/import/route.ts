import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { normalizeName, slugify } from "@/lib/utils";
import type { Card, Pack } from "@/types/database";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để Import JSON." },
      { status: 503 }
    );
  }

  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để Import dữ liệu JSON." },
      { status: 401 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  try {
    const body = (await request.json()) as {
      packs?: Partial<Pack>[];
      cards?: Partial<Card & { faction_slug?: string; secondary_faction_slug?: string; pack_slug?: string }>[];
    };

    const [factionsRes, existingPacksRes] = await Promise.all([
      supabase.from("factions").select("id, slug, name"),
      supabase.from("packs").select("id, slug, name"),
    ]);

    const factionById = new Map<string, string>();
    const factionBySlug = new Map<string, string>();
    for (const f of factionsRes.data ?? []) {
      factionById.set(f.id, f.id);
      factionBySlug.set(f.slug.toLowerCase(), f.id);
      factionBySlug.set(normalizeName(f.name), f.id);
    }

    const packById = new Map<string, string>();
    const packBySlug = new Map<string, string>();
    for (const p of existingPacksRes.data ?? []) {
      packById.set(p.id, p.id);
      packBySlug.set(p.slug.toLowerCase(), p.id);
      packBySlug.set(normalizeName(p.name), p.id);
    }

    let importedPacks = 0;
    let importedCards = 0;

    // 1. Import missing packs
    for (const p of body.packs ?? []) {
      if (!p.name) continue;
      const slug = (p.slug || slugify(p.name)).toLowerCase();
      if (packBySlug.has(slug) || (p.id && packById.has(p.id))) continue;

      const { data: createdPack } = await supabase
        .from("packs")
        .insert({
          slug,
          name: p.name,
          code_prefix: p.code_prefix ?? null,
          is_diy: Boolean(p.is_diy),
          game_mode: p.game_mode ?? (p.is_diy ? "diy" : "standard"),
          description: p.description ?? null,
          release_year: p.release_year ?? null,
          sort_order: p.sort_order ?? 50,
          created_by: user.id,
        })
        .select("id, slug")
        .single();

      if (createdPack) {
        packById.set(createdPack.id, createdPack.id);
        packBySlug.set(createdPack.slug, createdPack.id);
        if (p.id) packById.set(p.id, createdPack.id);
        importedPacks++;
      }
    }

    // 2. Import cards
    const defaultFactionId = factionsRes.data?.[0]?.id;
    const defaultPackId = existingPacksRes.data?.[0]?.id;

    for (const c of body.cards ?? []) {
      if (!c.name) continue;
      const resolvedFactionId =
        (c.faction_id && factionById.get(c.faction_id)) ||
        (c.faction_slug && factionBySlug.get(c.faction_slug.toLowerCase())) ||
        defaultFactionId;

      const resolvedSecondaryFactionId =
        (c.secondary_faction_id && factionById.get(c.secondary_faction_id)) ||
        (c.secondary_faction_slug &&
          factionBySlug.get(c.secondary_faction_slug.toLowerCase())) ||
        null;

      const resolvedPackId =
        (c.pack_id && packById.get(c.pack_id)) ||
        (c.pack_slug && packBySlug.get(c.pack_slug.toLowerCase())) ||
        defaultPackId;

      if (!resolvedFactionId || !resolvedPackId) continue;

      const uniqueSlug =
        c.slug ||
        `${slugify(c.name)}-${Math.random().toString(36).slice(2, 6)}`;

      const { error } = await supabase.from("cards").upsert(
        {
          slug: uniqueSlug,
          card_type: c.card_type ?? "general",
          is_diy: Boolean(c.is_diy),
          name: c.name,
          name_normalized: normalizeName(c.name),
          name_zh: c.name_zh ?? null,
          title: c.title ?? null,
          title_zh: c.title_zh ?? null,
          faction_id: resolvedFactionId,
          secondary_faction_id: resolvedSecondaryFactionId,
          pack_id: resolvedPackId,
          card_code: c.card_code ?? null,
          pack_number: c.pack_number ?? null,
          hp: c.hp ?? null,
          hp_max: c.hp_max ?? c.hp ?? null,
          gender: c.gender ?? "unknown",
          companion: c.companion ?? null,
          skills: c.skills ?? [],
          images: c.images ?? [],
          faq_notes: c.faq_notes ?? null,
          created_by: user.id,
          updated_by: user.id,
        },
        { onConflict: "slug" }
      );

      if (!error) importedCards++;
    }

    return NextResponse.json({
      ok: true,
      importedPacks,
      importedCards,
    });
  } catch {
    return NextResponse.json(
      { error: "Tệp JSON không hợp lệ hoặc bị lỗi định dạng." },
      { status: 400 }
    );
  }
}
