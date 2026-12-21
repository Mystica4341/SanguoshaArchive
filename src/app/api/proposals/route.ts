import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { CardEditProposal } from "@/types/database";

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ proposals: [], pendingCount: 0 });
  }

  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xem toàn bộ hàng đợi đề xuất." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ proposals: [], pendingCount: 0 });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") || "pending";

  let query = supabase
    .from("card_edit_proposals")
    .select(
      `
      *,
      proposer:profiles!card_edit_proposals_proposer_id_fkey(id, display_name, avatar_url, role),
      reviewer:profiles!card_edit_proposals_reviewer_id_fkey(id, display_name, avatar_url, role),
      card:cards!card_edit_proposals_card_id_fkey(
        id, slug, name, is_diy, card_code, created_by,
        faction:factions!cards_faction_id_fkey(name, name_zh, color_hex),
        pack:packs!cards_pack_id_fkey(name)
      )
    `
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  const [listRes, countRes] = await Promise.all([
    query,
    supabase
      .from("card_edit_proposals")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
  ]);

  if (listRes.error) {
    return NextResponse.json({
      proposals: [],
      pendingCount: 0,
      warning: listRes.error.message,
    });
  }

  const proposals = ((listRes.data as unknown as CardEditProposal[]) ?? []).map(
    (p) => ({
      ...p,
      proposed_data: p.proposed_data
        ? {
            ...p.proposed_data,
            images: (p.proposed_data.images ?? []).map((img) => ({
              ...img,
              url: "",
              public_id: null,
            })),
          }
        : {},
    })
  );

  return NextResponse.json({
    proposals,
    pendingCount: countRes.count ?? 0,
  });
}
