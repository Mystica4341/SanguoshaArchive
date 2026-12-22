import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { CardExtraMetadata } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để lưu trạng thái kiểm duyệt." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền đánh dấu kiểm duyệt lá bài." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
  }

  try {
    const body = (await request.json()) as { verified?: boolean };
    const nextVerified = Boolean(body.verified);

    const { data: existing, error: fetchErr } = await supabase
      .from("cards")
      .select("id, extra_metadata")
      .eq("id", id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Không tìm thấy lá bài." },
        { status: 404 }
      );
    }

    const currentMeta = (existing.extra_metadata ?? {}) as CardExtraMetadata;
    const nextMeta: CardExtraMetadata = {
      ...currentMeta,
      is_verified: nextVerified,
      verified_by: nextVerified ? user.id : null,
      verified_by_name: nextVerified ? profile.display_name : null,
      verified_at: nextVerified ? new Date().toISOString() : null,
    };

    const { error: updateErr } = await supabase
      .from("cards")
      .update({ extra_metadata: nextMeta })
      .eq("id", id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      is_verified: nextVerified,
      verified_by_name: nextMeta.verified_by_name,
      verified_at: nextMeta.verified_at,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
