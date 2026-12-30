import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  notifyGameServerReload,
  requireGameStudioAdmin,
} from "@/lib/game-studio/api-helpers";
import {
  loadFullStudioSnapshot,
  upsertStudioGeneral,
} from "@/lib/game-studio/store";
import {
  computeCardDiff,
  extractCardSnapshot,
} from "@/lib/diff";
import { normalizeName, slugify } from "@/lib/utils";
import {
  promoteExistingFallbacksForNewCard,
  resolveOwnFallbackCompanions,
} from "@/lib/companion-reconcile";
import type { Card, CardImage, CardSkill, Faction, Pack } from "@/types/database";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PushArchivePayload {
  generalId: string;
  mode?: "create" | "update";
  archiveCardId?: string | null;
  packId: string;
  isDiy?: boolean;
  name: string;
  nameZh?: string | null;
  title?: string | null;
  titleZh?: string | null;
  cardCode?: string | null;
  packNumber?: string | null;
  factionSlug: "wei" | "shu" | "wu" | "qun";
  secondaryFactionSlug?: "wei" | "shu" | "wu" | "qun" | null;
  hp: number;
  hpMax?: number | null;
  gender: "male" | "female" | "unknown";
  companion?: string | null;
  faqNotes?: string | null;
  imageUrl?: string | null;
  skills: Array<{
    id?: string;
    name: string;
    name_zh?: string | null;
    tags?: string[];
    frequency?: string | null;
    description: string;
    description_zh?: string | null;
  }>;
  summary?: string | null;
}

function findFactionIdBySlug(
  factions: Faction[],
  slug: string | null | undefined
): string | null {
  if (!slug) return null;
  const norm = slug.toLowerCase();
  const exact = factions.find((f) => f.slug.toLowerCase() === norm);
  if (exact) return exact.id;
  const match = factions.find((f) => {
    const s = f.slug.toLowerCase();
    const n = normalizeName(f.name);
    if (norm === "wei") return s.includes("wei") || n.includes("nguy");
    if (norm === "shu") return s.includes("shu") || n.includes("thuc");
    if (norm === "wu") return s.includes("wu") || n.includes("ngo");
    if (norm === "qun") return s.includes("qun") || n.includes("quan");
    return false;
  });
  return match?.id ?? null;
}

export async function POST(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase chưa được cấu hình — không thể đẩy tướng lên Archive." },
      { status: 503 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Không thể kết nối Supabase." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as PushArchivePayload;
    const generalId = String(body.generalId ?? "").trim();
    const name = String(body.name ?? "").trim();
    const packId = String(body.packId ?? "").trim();

    if (!generalId || !name) {
      return NextResponse.json(
        { error: "Thiếu ID hoặc Tên tướng." },
        { status: 400 }
      );
    }
    if (!packId) {
      return NextResponse.json(
        { error: "Hãy chọn Pack trên Archive để đẩy tướng." },
        { status: 400 }
      );
    }

    const [factionsRes, packsRes] = await Promise.all([
      supabase.from("factions").select("*"),
      supabase.from("packs").select("*"),
    ]);

    const factions = (factionsRes.data as Faction[] | null) ?? [];
    const packs = (packsRes.data as Pack[] | null) ?? [];
    const packData = packs.find((p) => p.id === packId);
    if (!packData) {
      return NextResponse.json(
        { error: "Pack Archive không tồn tại." },
        { status: 404 }
      );
    }

    const factionId = findFactionIdBySlug(factions, body.factionSlug);
    if (!factionId) {
      return NextResponse.json(
        { error: `Không tìm thấy thế lực [${body.factionSlug}] trên Archive.` },
        { status: 400 }
      );
    }
    const secFactionId = findFactionIdBySlug(factions, body.secondaryFactionSlug);
    const cleanSecFactionId =
      secFactionId && secFactionId !== factionId ? secFactionId : null;

    const skills: CardSkill[] = (body.skills ?? [])
      .filter((s) => s?.name?.trim())
      .map((s, idx) => ({
        id: s.id?.trim() || `sk-${Date.now()}-${idx}`,
        name: s.name.trim(),
        name_zh: s.name_zh?.trim() || null,
        tags: Array.isArray(s.tags) ? s.tags.map(String).filter(Boolean) : [],
        frequency: s.frequency?.trim() || null,
        description: String(s.description ?? "").trim(),
        description_zh: s.description_zh?.trim() || null,
      }));

    const isDiy = body.isDiy ?? Boolean(packData.is_diy);
    const companionStr = body.companion?.trim() || null;
    const companionFallbackNames = companionStr
      ? companionStr
          .split(/[,;/|]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const externalImageUrl =
      body.imageUrl &&
      (body.imageUrl.startsWith("http://") || body.imageUrl.startsWith("https://"))
        ? body.imageUrl.trim()
        : null;

    const isUpdate = Boolean(body.archiveCardId && body.mode !== "create");
    let savedCard: Card;
    let actionKind: "created" | "updated" = "created";

    if (isUpdate && body.archiveCardId) {
      const { data: existingRow, error: fetchErr } = await supabase
        .from("cards")
        .select("*")
        .eq("id", body.archiveCardId)
        .maybeSingle();

      if (fetchErr || !existingRow) {
        return NextResponse.json(
          { error: "Không tìm thấy lá tướng cũ trên Archive để cập nhật." },
          { status: 404 }
        );
      }

      const beforeCard = existingRow as Card;
      const existingImages = Array.isArray(beforeCard.images)
        ? beforeCard.images
        : [];
      const nextImages: CardImage[] =
        existingImages.length > 0
          ? existingImages
          : externalImageUrl
            ? [
                {
                  id: `img-${Date.now()}`,
                  url: externalImageUrl,
                  label: "Ảnh từ Game Studio",
                  is_primary: true,
                },
              ]
            : [];

      const mergedExtraMeta = await resolveOwnFallbackCompanions(
        supabase,
        {
          id: beforeCard.id,
          name,
          name_normalized: normalizeName(name),
          is_diy: isDiy,
          faction_id: factionId,
          secondary_faction_id: cleanSecFactionId,
          pack_number: body.packNumber?.trim() || null,
          pack: {
            game_mode: packData.game_mode,
            sort_order: packData.sort_order,
          },
        },
        {
          ...(beforeCard.extra_metadata ?? {}),
          ...(companionFallbackNames.length > 0
            ? { companion_fallback_names: companionFallbackNames }
            : {}),
        }
      );

      const updateRow = {
        is_diy: isDiy,
        name,
        name_normalized: normalizeName(name),
        name_zh: body.nameZh?.trim() || beforeCard.name_zh || null,
        title: body.title?.trim() || null,
        title_zh: body.titleZh?.trim() || beforeCard.title_zh || null,
        faction_id: factionId,
        secondary_faction_id: cleanSecFactionId,
        pack_id: packId,
        card_code: body.cardCode?.trim() || beforeCard.card_code || null,
        pack_number: body.packNumber?.trim() || beforeCard.pack_number || null,
        hp: Number(body.hp) || beforeCard.hp || 2,
        hp_max:
          body.hpMax !== undefined && body.hpMax !== null
            ? Number(body.hpMax)
            : Number(body.hp) || beforeCard.hp_max || 2,
        gender: body.gender,
        companion: companionStr,
        skills,
        images: nextImages,
        faq_notes:
          body.faqNotes !== undefined
            ? body.faqNotes?.trim() || null
            : beforeCard.faq_notes,
        extra_metadata: mergedExtraMeta,
        updated_by: auth.userId,
      };

      const { data: updated, error: updateErr } = await supabase
        .from("cards")
        .update(updateRow)
        .eq("id", beforeCard.id)
        .select("*")
        .single();

      if (updateErr || !updated) {
        return NextResponse.json(
          { error: updateErr?.message || "Cập nhật lá tướng trên Archive thất bại." },
          { status: 500 }
        );
      }

      savedCard = updated as Card;
      actionKind = "updated";

      const diff = computeCardDiff(beforeCard, savedCard, {
        factions: new Map(factions.map((f) => [f.id, f])),
        packs: new Map(packs.map((p) => [p.id, p])),
      });

      await supabase.from("card_changelogs").insert({
        card_id: savedCard.id,
        action: "update",
        editor_id: auth.userId,
        editor_name: auth.displayName,
        summary: body.summary?.trim() || "Đồng bộ cập nhật từ Game Studio",
        diff:
          diff.length > 0
            ? diff
            : [
                {
                  field: "studio_sync",
                  label: "Đồng bộ Studio",
                  oldValue: "(Bản cũ)",
                  newValue: `${savedCard.name} (${packData.name})`,
                },
              ],
        snapshot_before: extractCardSnapshot(beforeCard),
        snapshot_after: extractCardSnapshot(savedCard),
      });
    } else {
      const baseSlug = slugify(
        `${name}-${packData.slug || "pack"}${body.packNumber ? `-${body.packNumber}` : ""}`
      );
      const uniqueSlug = `${baseSlug || "card"}-${Math.random().toString(36).slice(2, 6)}`;

      const resolvedExtraMeta = await resolveOwnFallbackCompanions(
        supabase,
        {
          id: "",
          name,
          name_normalized: normalizeName(name),
          is_diy: isDiy,
          faction_id: factionId,
          secondary_faction_id: cleanSecFactionId,
          pack_number: body.packNumber?.trim() || null,
          pack: {
            game_mode: packData.game_mode,
            sort_order: packData.sort_order,
          },
        },
        companionFallbackNames.length > 0
          ? { companion_fallback_names: companionFallbackNames }
          : {}
      );

      const images: CardImage[] = externalImageUrl
        ? [
            {
              id: `img-${Date.now()}`,
              url: externalImageUrl,
              label: "Ảnh từ Game Studio",
              is_primary: true,
            },
          ]
        : [];

      const insertRow = {
        slug: uniqueSlug,
        card_type: "general" as const,
        is_diy: isDiy,
        name,
        name_normalized: normalizeName(name),
        name_zh: body.nameZh?.trim() || null,
        title: body.title?.trim() || null,
        title_zh: body.titleZh?.trim() || null,
        faction_id: factionId,
        secondary_faction_id: cleanSecFactionId,
        pack_id: packId,
        card_code: body.cardCode?.trim() || null,
        pack_number: body.packNumber?.trim() || null,
        hp: Number(body.hp) || 2,
        hp_max:
          body.hpMax !== undefined && body.hpMax !== null
            ? Number(body.hpMax)
            : Number(body.hp) || 2,
        gender: body.gender,
        companion: companionStr,
        skills,
        images,
        faq_notes: body.faqNotes?.trim() || null,
        extra_metadata: resolvedExtraMeta,
        created_by: auth.userId,
        updated_by: auth.userId,
      };

      const { data: created, error: insertErr } = await supabase
        .from("cards")
        .insert(insertRow)
        .select("*")
        .single();

      if (insertErr || !created) {
        return NextResponse.json(
          { error: insertErr?.message || "Tạo lá tướng mới trên Archive thất bại." },
          { status: 500 }
        );
      }

      savedCard = created as Card;
      actionKind = "created";

      await promoteExistingFallbacksForNewCard(supabase, {
        id: savedCard.id,
        name: savedCard.name,
        name_normalized: savedCard.name_normalized,
        is_diy: savedCard.is_diy,
        faction_id: savedCard.faction_id,
        secondary_faction_id: savedCard.secondary_faction_id,
        pack_number: savedCard.pack_number,
        pack: {
          game_mode: packData.game_mode,
          sort_order: packData.sort_order,
        },
      });

      await supabase.from("card_changelogs").insert({
        card_id: savedCard.id,
        action: "create",
        editor_id: auth.userId,
        editor_name: auth.displayName,
        summary: body.summary?.trim() || "Import ngược từ Game Studio",
        diff: [
          {
            field: "card",
            label: "Tạo mới từ Game Studio",
            oldValue: "(Chưa có)",
            newValue: `${savedCard.name} (${packData.name})`,
          },
        ],
        snapshot_before: null,
        snapshot_after: extractCardSnapshot(savedCard),
      });
    }

    // Bind 2-way link on Game Studio general record immediately!
    const snapshot = await loadFullStudioSnapshot();
    const existingGen = snapshot.generals.find((g) => g.id === generalId);
    if (existingGen) {
      await upsertStudioGeneral({
        ...existingGen,
        archiveCardId: savedCard.id,
        archiveSlug: savedCard.slug,
        name: savedCard.name,
        title: savedCard.title,
        packName: packData.name,
        faction: body.factionSlug,
        secondaryFaction: body.secondaryFactionSlug ?? null,
        hp: savedCard.hp ?? existingGen.hp,
        gender: body.gender,
        companionNames: companionFallbackNames,
      });
    }

    const reload = await notifyGameServerReload();

    return NextResponse.json({
      ok: true,
      action: actionKind,
      card: {
        id: savedCard.id,
        slug: savedCard.slug,
        name: savedCard.name,
        packName: packData.name,
      },
      hotReloaded: reload.reloaded,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Lỗi khi đẩy tướng lên Archive.",
      },
      { status: 500 }
    );
  }
}
