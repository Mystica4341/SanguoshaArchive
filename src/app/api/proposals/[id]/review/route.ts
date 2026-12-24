import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireActiveUser } from "@/lib/auth-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { computeCardDiff, extractCardSnapshot } from "@/lib/diff";
import { pruneCardChangelogs } from "@/lib/changelog-retention";
import { deleteCloudinaryImages } from "@/lib/cloudinary";
import { sendDiscordWebhookNotification } from "@/lib/discord";
import type {
  Card,
  CardEditProposal,
  CardImage,
  Faction,
  Pack,
} from "@/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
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
    const body = (await request.json()) as {
      action?: "approve" | "reject";
      review_note?: string;
    };
    const action = body.action;
    const reviewNote = body.review_note?.trim() || null;

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json(
        { error: "Hành động duyệt phải là 'approve' hoặc 'reject'." },
        { status: 400 }
      );
    }

    const { data: proposalData, error: propErr } = await supabase
      .from("card_edit_proposals")
      .select("*")
      .eq("id", id)
      .single();

    if (propErr || !proposalData) {
      return NextResponse.json(
        { error: "Không tìm thấy đề xuất chỉnh sửa này." },
        { status: 404 }
      );
    }

    const proposal = proposalData as CardEditProposal;
    if (proposal.status !== "pending") {
      return NextResponse.json(
        { error: "Đề xuất này đã được xử lý trước đó." },
        { status: 400 }
      );
    }

    const { data: cardData, error: cardErr } = await supabase
      .from("cards")
      .select("*")
      .eq("id", proposal.card_id)
      .single();

    if (cardErr || !cardData) {
      return NextResponse.json(
        { error: "Không tìm thấy lá bài tương ứng." },
        { status: 404 }
      );
    }

    const existingCard = cardData as Card;

    // Permission: Admin OR creator of a DIY card
    const canReview =
      profile.role === "admin" ||
      (existingCard.is_diy && existingCard.created_by === user.id);

    if (!canReview) {
      return NextResponse.json(
        { error: "Chỉ Admin (hoặc chủ lá bài DIY này) mới có quyền duyệt đề xuất." },
        { status: 403 }
      );
    }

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

    const proposedData = (proposal.proposed_data ?? {}) as Partial<Card> & {
      image_notes?: Array<{ image_id: string; image_label: string; note: string }>;
    };
    const isImageNoteOnlyProposal =
      !proposedData.name &&
      !proposedData.faction_id &&
      ((proposedData.image_notes?.length ?? 0) > 0 ||
        (proposal.diff ?? []).every((d) => d.field.startsWith("image_note:")));
    const existingPublicIds = new Set(
      (existingCard.images ?? [])
        .map((img) => img.public_id)
        .filter((pid): pid is string => Boolean(pid))
    );
    const proposedImages = (
      proposedData.images ?? existingCard.images ?? []
    ) as CardImage[];
    const proposedPublicIds = new Set(
      proposedImages
        .map((img) => img.public_id)
        .filter((pid): pid is string => Boolean(pid))
    );

    const nowIso = new Date().toISOString();

    if (action === "reject") {
      const { error: rejErr } = await supabase
        .from("card_edit_proposals")
        .update({
          status: "rejected",
          reviewer_id: user.id,
          reviewer_name: profile.display_name,
          review_note: reviewNote,
          reviewed_at: nowIso,
        })
        .eq("id", proposal.id);

      if (rejErr) {
        return NextResponse.json({ error: rejErr.message }, { status: 500 });
      }

      // Cleanup any newly uploaded Cloudinary images from this rejected proposal
      const orphanPublicIds = Array.from(proposedPublicIds).filter(
        (pid) => !existingPublicIds.has(pid)
      );
      if (orphanPublicIds.length > 0) {
        await deleteCloudinaryImages(orphanPublicIds);
      }

      await supabase.from("notifications").insert({
        type: "proposal_rejected",
        title: `Từ chối đề xuất: ${existingCard.name}`,
        message: `${profile.display_name} đã từ chối đề xuất của ${proposal.proposer_name}${reviewNote ? ` — "${reviewNote}"` : ""}`,
        card_id: existingCard.id,
        card_slug: existingCard.slug,
        actor_id: user.id,
        actor_name: profile.display_name,
      });

      await sendDiscordWebhookNotification({
        action: "proposal_rejected",
        cardName: existingCard.name,
        cardSlug: existingCard.slug,
        packName: packsMap.get(existingCard.pack_id)?.name,
        isDiy: existingCard.is_diy,
        editorName: profile.display_name,
        proposerName: proposal.proposer_name,
        summary: reviewNote || proposal.summary,
        diffs: proposal.diff,
      });

      return NextResponse.json({ ok: true, status: "rejected" });
    }

    // APPROVE: If image-note-only proposal, resolve without overwriting card data!
    if (isImageNoteOnlyProposal) {
      await supabase
        .from("card_edit_proposals")
        .update({
          status: "approved",
          reviewer_id: user.id,
          reviewer_name: profile.display_name,
          review_note: reviewNote,
          reviewed_at: nowIso,
        })
        .eq("id", proposal.id);

      const summaryMsg =
        proposal.summary || "Đã kiểm tra & xử lý ghi chú lỗi ảnh";

      await supabase.from("notifications").insert({
        type: "proposal_approved",
        title: `Đã xử lý báo lỗi ảnh: ${existingCard.name}${existingCard.is_diy ? " [DIY]" : ""}`,
        message: `${profile.display_name} đã đánh dấu xử lý báo lỗi ảnh của ${proposal.proposer_name}${reviewNote ? ` — "${reviewNote}"` : ""}`,
        card_id: existingCard.id,
        card_slug: existingCard.slug,
        actor_id: user.id,
        actor_name: profile.display_name,
      });

      await sendDiscordWebhookNotification({
        action: "proposal_approved",
        cardName: existingCard.name,
        cardSlug: existingCard.slug,
        packName: packsMap.get(existingCard.pack_id)?.name,
        isDiy: existingCard.is_diy,
        editorName: profile.display_name,
        proposerName: proposal.proposer_name,
        summary: reviewNote ? `${summaryMsg} (${reviewNote})` : summaryMsg,
        diffs: proposal.diff,
      });

      return NextResponse.json({
        ok: true,
        status: "approved",
        card: existingCard,
        diffs: proposal.diff,
      });
    }

    // APPROVE: Apply proposed_data onto the live card
    const updatePayload = {
      card_type: proposedData.card_type ?? existingCard.card_type,
      is_diy:
        typeof proposedData.is_diy === "boolean"
          ? proposedData.is_diy
          : existingCard.is_diy,
      name: proposedData.name ?? existingCard.name,
      name_normalized:
        proposedData.name_normalized ?? existingCard.name_normalized,
      name_zh:
        proposedData.name_zh !== undefined
          ? proposedData.name_zh
          : existingCard.name_zh,
      title:
        proposedData.title !== undefined
          ? proposedData.title
          : existingCard.title,
      title_zh:
        proposedData.title_zh !== undefined
          ? proposedData.title_zh
          : existingCard.title_zh,
      faction_id: proposedData.faction_id ?? existingCard.faction_id,
      secondary_faction_id:
        proposedData.secondary_faction_id !== undefined
          ? proposedData.secondary_faction_id
          : existingCard.secondary_faction_id,
      pack_id: proposedData.pack_id ?? existingCard.pack_id,
      card_code:
        proposedData.card_code !== undefined
          ? proposedData.card_code
          : existingCard.card_code,
      pack_number:
        proposedData.pack_number !== undefined
          ? proposedData.pack_number
          : existingCard.pack_number,
      hp: proposedData.hp !== undefined ? proposedData.hp : existingCard.hp,
      hp_max:
        proposedData.hp_max !== undefined
          ? proposedData.hp_max
          : existingCard.hp_max,
      gender: proposedData.gender ?? existingCard.gender,
      companion:
        proposedData.companion !== undefined
          ? proposedData.companion
          : existingCard.companion,
      skills: proposedData.skills ?? existingCard.skills,
      images: proposedImages,
      faq_notes:
        proposedData.faq_notes !== undefined
          ? proposedData.faq_notes
          : existingCard.faq_notes,
      extra_metadata: {
        ...(existingCard.extra_metadata ?? {}),
        ...(proposedData.extra_metadata ?? {}),
      },
      updated_by: proposal.proposer_id ?? user.id,
      updated_at: nowIso,
    };

    const freshDiffs = computeCardDiff(existingCard, updatePayload, {
      factions: factionsMap,
      packs: packsMap,
    });
    const preservedImageNoteDiffs = (proposal.diff ?? []).filter((d) =>
      d.field.startsWith("image_note:")
    );
    const effectiveDiffs =
      freshDiffs.length > 0
        ? [...freshDiffs, ...preservedImageNoteDiffs]
        : proposal.diff;

    const { data: updatedCardData, error: updateErr } = await supabase
      .from("cards")
      .update(updatePayload)
      .eq("id", existingCard.id)
      .select("*")
      .single();

    if (updateErr || !updatedCardData) {
      return NextResponse.json(
        { error: updateErr?.message || "Áp dụng đề xuất lên lá bài thất bại." },
        { status: 500 }
      );
    }

    const updatedCard = updatedCardData as Card;

    await supabase
      .from("card_edit_proposals")
      .update({
        status: "approved",
        reviewer_id: user.id,
        reviewer_name: profile.display_name,
        review_note: reviewNote,
        reviewed_at: nowIso,
        diff: effectiveDiffs,
      })
      .eq("id", proposal.id);

    // Cleanup old Cloudinary images removed by this approved edit
    const removedOldPublicIds = Array.from(existingPublicIds).filter(
      (pid) => !proposedPublicIds.has(pid)
    );
    if (removedOldPublicIds.length > 0) {
      await deleteCloudinaryImages(removedOldPublicIds);
    }

    const changedLabels = effectiveDiffs.map((d) => d.label).join(", ");
    const changelogSummary = [
      proposal.summary || (changedLabels ? `Sửa: ${changedLabels}` : "Áp dụng đề xuất chỉnh sửa"),
      reviewNote ? `(Ghi chú duyệt: ${reviewNote})` : null,
    ]
      .filter(Boolean)
      .join(" ");

    const { data: logRow } = await supabase
      .from("card_changelogs")
      .insert({
        card_id: updatedCard.id,
        action: "update",
        editor_id: user.id,
        editor_name: profile.display_name,
        proposer_id: proposal.proposer_id,
        proposer_name: proposal.proposer_name,
        proposer_avatar_url: proposal.proposer_avatar_url,
        proposal_id: proposal.id,
        summary: changelogSummary,
        diff: effectiveDiffs,
        snapshot_before: extractCardSnapshot(existingCard),
        snapshot_after: extractCardSnapshot(updatedCard),
      })
      .select("id")
      .single();

    // Auto-prune oldest changelog versions beyond MAX_CARD_CHANGELOGS
    await pruneCardChangelogs(supabase, updatedCard.id);

    await supabase.from("notifications").insert({
      type: "proposal_approved",
      title: `Đã duyệt đề xuất: ${updatedCard.name}${updatedCard.is_diy ? " [DIY]" : ""}`,
      message: `${profile.display_name} đã duyệt đề xuất của ${proposal.proposer_name} (${changedLabels || "cập nhật lá bài"})`,
      card_id: updatedCard.id,
      card_slug: updatedCard.slug,
      changelog_id: logRow?.id ?? null,
      actor_id: user.id,
      actor_name: profile.display_name,
    });

    await sendDiscordWebhookNotification({
      action: "proposal_approved",
      cardName: updatedCard.name,
      cardSlug: updatedCard.slug,
      packName: packsMap.get(updatedCard.pack_id)?.name,
      isDiy: updatedCard.is_diy,
      editorName: profile.display_name,
      proposerName: proposal.proposer_name,
      summary: changelogSummary,
      diffs: effectiveDiffs,
    });

    return NextResponse.json({
      ok: true,
      status: "approved",
      card: updatedCard,
      diffs: effectiveDiffs,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
