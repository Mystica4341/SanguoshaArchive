import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireActiveUser } from "@/lib/auth-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  cardPayloadSchema,
  imageNoteOnlyProposalSchema,
} from "@/lib/card-schema";
import { computeCardDiff, extractCardSnapshot } from "@/lib/diff";
import { normalizeName } from "@/lib/utils";
import { sendDiscordWebhookNotification } from "@/lib/discord";
import type {
  Card,
  CardEditProposal,
  CardImage,
  ChangeLogDiffItem,
  Faction,
  ImageProposalNote,
  Pack,
} from "@/types/database";

function sanitizeProposalForClient(proposal: CardEditProposal): CardEditProposal {
  return {
    ...proposal,
    proposed_data: proposal.proposed_data
      ? {
          ...proposal.proposed_data,
          images: (proposal.proposed_data.images ?? []).map((img) => ({
            ...img,
            url: "",
            public_id: null,
          })),
        }
      : {},
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ proposals: [] });
  }

  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ proposals: [] });
  }

  const { data, error } = await supabase
    .from("card_edit_proposals")
    .select(
      `
      *,
      proposer:profiles!card_edit_proposals_proposer_id_fkey(id, display_name, avatar_url, role),
      reviewer:profiles!card_edit_proposals_reviewer_id_fkey(id, display_name, avatar_url, role)
    `
    )
    .eq("card_id", id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error || !data) {
    return NextResponse.json({ proposals: [] });
  }

  const proposals = (data as unknown as CardEditProposal[]).map(
    sanitizeProposalForClient
  );
  return NextResponse.json({ proposals });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để gửi đề xuất." },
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

    const { data: existingData, error: fetchError } = await supabase
      .from("cards")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchError || !existingData) {
      return NextResponse.json(
        { error: "Không tìm thấy lá bài cần đề xuất chỉnh sửa." },
        { status: 404 }
      );
    }

    const existing = existingData as Card;

    // Fast path: Quick "Báo lỗi ảnh" report from Card Detail (image notes only, no card field changes)
    if (body && body.mode === "image_note_only") {
      const quickParsed = imageNoteOnlyProposalSchema.safeParse(body);
      if (!quickParsed.success) {
        return NextResponse.json(
          {
            error:
              quickParsed.error.issues[0]?.message ||
              "Vui lòng nhập ghi chú lỗi ảnh hợp lệ.",
          },
          { status: 400 }
        );
      }

      const existingImgMap = new Map<string, CardImage>(
        (existing.images ?? []).map((img) => [img.id, img])
      );
      const cleanedNotes: ImageProposalNote[] = quickParsed.data.image_notes.map(
        (n) => ({
          image_id: n.image_id,
          image_label:
            existingImgMap.get(n.image_id)?.label ||
            n.image_label ||
            "Ảnh lá bài",
          note: n.note.trim(),
        })
      );

      const imageDiffs: ChangeLogDiffItem[] = cleanedNotes.map((n) => ({
        field: `image_note:${n.image_id}`,
        label: `Báo lỗi ảnh (${n.image_label})`,
        oldValue: "(Ảnh hiện tại)",
        newValue: n.note,
      }));

      const summaryText =
        quickParsed.data.summary?.trim() ||
        `Báo lỗi ảnh: ${cleanedNotes
          .map((n) => `${n.image_label} — ${n.note}`)
          .join("; ")}`;

      const { data: created, error: insertError } = await supabase
        .from("card_edit_proposals")
        .insert({
          card_id: existing.id,
          proposer_id: user.id,
          proposer_name: profile.display_name,
          proposer_avatar_url: profile.avatar_url ?? null,
          proposer_role: profile.role,
          status: "pending",
          summary: summaryText,
          diff: imageDiffs,
          proposed_data: { image_notes: cleanedNotes },
        })
        .select(
          `
          *,
          proposer:profiles!card_edit_proposals_proposer_id_fkey(id, display_name, avatar_url, role)
        `
        )
        .single();

      if (insertError || !created) {
        return NextResponse.json(
          {
            error:
              insertError?.message ||
              "Không thể gửi báo lỗi ảnh cho Admin.",
          },
          { status: 500 }
        );
      }

      const { data: packRow } = await supabase
        .from("packs")
        .select("name")
        .eq("id", existing.pack_id)
        .single();

      await supabase.from("notifications").insert({
        type: "proposal_new",
        title: `Báo lỗi ảnh: ${existing.name}${existing.is_diy ? " [DIY]" : ""}`,
        message: `${profile.display_name} ghi chú lỗi ảnh: ${cleanedNotes
          .map((n) => `[${n.image_label}] ${n.note}`)
          .join("; ")}`,
        card_id: existing.id,
        card_slug: existing.slug,
        actor_id: user.id,
        actor_name: profile.display_name,
      });

      await sendDiscordWebhookNotification({
        action: "proposal_new",
        cardName: existing.name,
        cardSlug: existing.slug,
        packName: (packRow as { name?: string } | null)?.name,
        isDiy: existing.is_diy,
        editorName: profile.display_name,
        proposerName: profile.display_name,
        summary: summaryText,
        diffs: imageDiffs,
      });

      return NextResponse.json({
        proposal: sanitizeProposalForClient(
          created as unknown as CardEditProposal
        ),
        cardSlug: existing.slug,
        diffs: imageDiffs,
      });
    }

    const parsed = cardPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu đề xuất không hợp lệ." },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Resolve existing proxy image URLs back to their real stored url & public_id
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

    const proposedPayload = extractCardSnapshot({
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
      extra_metadata: data.extra_metadata ?? existing.extra_metadata ?? {},
    });

    const cleanedImageNotes: ImageProposalNote[] = (data.image_notes ?? [])
      .map((n) => ({
        image_id: n.image_id,
        image_label:
          existingImgMap.get(n.image_id)?.label ||
          n.image_label ||
          "Ảnh lá bài",
        note: n.note.trim(),
      }))
      .filter((n) => n.note.length > 0);

    const cardDiffs = computeCardDiff(existing, proposedPayload, {
      factions: factionsMap,
      packs: packsMap,
    });

    const imageNoteDiffs: ChangeLogDiffItem[] = cleanedImageNotes.map((n) => ({
      field: `image_note:${n.image_id}`,
      label: `Báo lỗi ảnh (${n.image_label})`,
      oldValue: "(Ảnh hiện tại)",
      newValue: n.note,
    }));

    const diffs = [...cardDiffs, ...imageNoteDiffs];

    if (diffs.length === 0) {
      return NextResponse.json(
        {
          error:
            "Không phát hiện thay đổi nào (hoặc chưa có ghi chú lỗi ảnh) so với bản hiện tại.",
        },
        { status: 400 }
      );
    }

    const storedProposedData =
      cardDiffs.length === 0 && cleanedImageNotes.length > 0
        ? { image_notes: cleanedImageNotes }
        : cleanedImageNotes.length > 0
        ? { ...proposedPayload, image_notes: cleanedImageNotes }
        : proposedPayload;

    const changedLabels = diffs.map((d) => d.label).join(", ");
    const summaryText = data.summary?.trim() || `Đề xuất sửa: ${changedLabels}`;

    const { data: created, error: insertError } = await supabase
      .from("card_edit_proposals")
      .insert({
        card_id: existing.id,
        proposer_id: user.id,
        proposer_name: profile.display_name,
        proposer_avatar_url: profile.avatar_url ?? null,
        proposer_role: profile.role,
        status: "pending",
        summary: summaryText,
        diff: diffs,
        proposed_data: storedProposedData,
      })
      .select(
        `
        *,
        proposer:profiles!card_edit_proposals_proposer_id_fkey(id, display_name, avatar_url, role)
      `
      )
      .single();

    if (insertError || !created) {
      return NextResponse.json(
        {
          error:
            insertError?.message ||
            "Không thể gửi đề xuất chỉnh sửa (hãy kiểm tra đã chạy migration 004_edit_proposals.sql).",
        },
        { status: 500 }
      );
    }

    await supabase.from("notifications").insert({
      type: "proposal_new",
      title: `Đề xuất chỉnh sửa: ${existing.name}${existing.is_diy ? " [DIY]" : ""}`,
      message: `${profile.display_name} đề xuất sửa ${changedLabels}${data.summary ? ` — "${data.summary}"` : ""}`,
      card_id: existing.id,
      card_slug: existing.slug,
      actor_id: user.id,
      actor_name: profile.display_name,
    });

    await sendDiscordWebhookNotification({
      action: "proposal_new",
      cardName: existing.name,
      cardSlug: existing.slug,
      packName: packsMap.get(existing.pack_id)?.name,
      isDiy: existing.is_diy,
      editorName: profile.display_name,
      proposerName: profile.display_name,
      summary: data.summary,
      diffs,
    });

    return NextResponse.json({
      proposal: sanitizeProposalForClient(created as unknown as CardEditProposal),
      cardSlug: existing.slug,
      diffs,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
