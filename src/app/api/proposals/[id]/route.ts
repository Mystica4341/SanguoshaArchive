import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireActiveUser } from "@/lib/auth-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { deleteCloudinaryImages } from "@/lib/cloudinary";
import type { Card, CardEditProposal, CardImage } from "@/types/database";

export async function DELETE(
  _request: Request,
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

  const { data: propData } = await supabase
    .from("card_edit_proposals")
    .select("*")
    .eq("id", id)
    .single();

  if (!propData) {
    return NextResponse.json({ error: "Không tìm thấy đề xuất." }, { status: 404 });
  }

  const proposal = propData as CardEditProposal;
  const canDelete =
    profile.role === "admin" ||
    (proposal.proposer_id === user.id && proposal.status === "pending");

  if (!canDelete) {
    return NextResponse.json(
      { error: "Bạn không có quyền rút/xóa đề xuất này." },
      { status: 403 }
    );
  }

  // Cleanup any new Cloudinary images uploaded only in this pending proposal
  if (proposal.status === "pending") {
    const { data: cardData } = await supabase
      .from("cards")
      .select("images")
      .eq("id", proposal.card_id)
      .maybeSingle();

    const liveIds = new Set(
      (((cardData as Pick<Card, "images"> | null)?.images ?? []) as CardImage[])
        .map((img) => img.public_id)
        .filter((pid): pid is string => Boolean(pid))
    );
    const propIds = ((proposal.proposed_data?.images ?? []) as CardImage[])
      .map((img) => img.public_id)
      .filter((pid): pid is string => Boolean(pid))
      .filter((pid) => !liveIds.has(pid));

    if (propIds.length > 0) {
      await deleteCloudinaryImages(propIds);
    }
  }

  const { error } = await supabase
    .from("card_edit_proposals")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
