import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { computeCardDiff, extractCardSnapshot } from "@/lib/diff";
import { pruneCardChangelogs } from "@/lib/changelog-retention";
import { normalizeName } from "@/lib/utils";
import { sendDiscordWebhookNotification } from "@/lib/discord";
import type { Card, CardChangelog, Faction, Pack } from "@/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }

  const { id: cardId } = await context.params;
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền Rollback phiên bản." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
  }

  try {
    const body = (await request.json()) as {
      changelogId: string;
      target?: "before" | "after";
    };

    if (!body.changelogId) {
      return NextResponse.json({ error: "Thiếu changelogId." }, { status: 400 });
    }

    const [cardRes, logRes, factionsRes, packsRes] = await Promise.all([
      supabase.from("cards").select("*").eq("id", cardId).single(),
      supabase
        .from("card_changelogs")
        .select("*")
        .eq("id", body.changelogId)
        .eq("card_id", cardId)
        .single(),
      supabase.from("factions").select("*"),
      supabase.from("packs").select("*"),
    ]);

    if (cardRes.error || !cardRes.data) {
      return NextResponse.json({ error: "Không tìm thấy lá bài." }, { status: 404 });
    }
    if (logRes.error || !logRes.data) {
      return NextResponse.json(
        { error: "Không tìm thấy bản ghi Change Log." },
        { status: 404 }
      );
    }

    const currentCard = cardRes.data as Card;
    const targetLog = logRes.data as CardChangelog;
    const snapshot =
      body.target === "before" && targetLog.snapshot_before
        ? targetLog.snapshot_before
        : targetLog.snapshot_after;

    if (!snapshot || !snapshot.name) {
      return NextResponse.json(
        { error: "Bản snapshot này không đủ dữ liệu để khôi phục." },
        { status: 400 }
      );
    }

    const factionsMap = new Map<string, Faction>(
      ((factionsRes.data as Faction[]) ?? []).map((f) => [f.id, f])
    );
    const packsMap = new Map<string, Pack>(
      ((packsRes.data as Pack[]) ?? []).map((p) => [p.id, p])
    );

    const restorePayload = {
      card_type: snapshot.card_type ?? currentCard.card_type,
      is_diy: snapshot.is_diy ?? currentCard.is_diy,
      name: snapshot.name,
      name_normalized: normalizeName(snapshot.name),
      name_zh: snapshot.name_zh ?? null,
      title: snapshot.title ?? null,
      title_zh: snapshot.title_zh ?? null,
      faction_id: snapshot.faction_id ?? currentCard.faction_id,
      secondary_faction_id: snapshot.secondary_faction_id ?? null,
      pack_id: snapshot.pack_id ?? currentCard.pack_id,
      card_code: snapshot.card_code ?? null,
      pack_number: snapshot.pack_number ?? null,
      hp: snapshot.hp ?? null,
      hp_max: snapshot.hp_max ?? snapshot.hp ?? null,
      gender: snapshot.gender ?? "unknown",
      companion: snapshot.companion ?? null,
      skills: snapshot.skills ?? [],
      images: snapshot.images ?? [],
      faq_notes: snapshot.faq_notes ?? null,
      extra_metadata: snapshot.extra_metadata ?? currentCard.extra_metadata ?? {},
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    };

    const diffs = computeCardDiff(currentCard, restorePayload, {
      factions: factionsMap,
      packs: packsMap,
    });

    const { data: updated, error: updateErr } = await supabase
      .from("cards")
      .update(restorePayload)
      .eq("id", cardId)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Rollback thất bại." },
        { status: 500 }
      );
    }

    const updatedCard = updated as Card;
    const summaryText = `Khôi phục (Rollback) về phiên bản ${
      body.target === "before" ? "trước" : "sau"
    } chỉnh sửa của ${targetLog.editor_name}`;

    const { data: newLog } = await supabase
      .from("card_changelogs")
      .insert({
        card_id: cardId,
        action: "rollback",
        editor_id: user.id,
        editor_name: profile.display_name,
        summary: summaryText,
        diff: diffs,
        snapshot_before: extractCardSnapshot(currentCard),
        snapshot_after: extractCardSnapshot(updatedCard),
      })
      .select("id")
      .single();

    // Auto-prune oldest changelog versions beyond MAX_CARD_CHANGELOGS
    await pruneCardChangelogs(supabase, cardId);

    await supabase.from("notifications").insert({
      type: "card_rollback",
      title: `Rollback lá bài: ${updatedCard.name}`,
      message: `${profile.display_name} — ${summaryText}`,
      card_id: cardId,
      card_slug: updatedCard.slug,
      changelog_id: newLog?.id ?? null,
      actor_id: user.id,
      actor_name: profile.display_name,
    });

    await sendDiscordWebhookNotification({
      action: "rollback",
      cardName: updatedCard.name,
      cardSlug: updatedCard.slug,
      packName: packsMap.get(updatedCard.pack_id)?.name,
      isDiy: updatedCard.is_diy,
      editorName: profile.display_name,
      summary: summaryText,
      diffs,
    });

    return NextResponse.json({ card: updatedCard, diffs });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
