import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ commentId: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }

  const { commentId } = await context.params;
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const body = (await request.json()) as { content?: string };
  const content = (body.content ?? "").trim();
  if (!content || content.length > 2000) {
    return NextResponse.json({ error: "Nội dung bình luận không hợp lệ." }, { status: 400 });
  }

  const { data: updated, error } = await supabase
    .from("card_comments")
    .update({ content, updated_at: new Date().toISOString() })
    .eq("id", commentId)
    .select(
      `*, author:profiles!card_comments_user_id_fkey(id, display_name, avatar_url, role)`
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  return NextResponse.json({ comment: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ commentId: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }

  const { commentId } = await context.params;
  const { user } = await getCurrentUserWithProfile();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const { error } = await supabase
    .from("card_comments")
    .delete()
    .eq("id", commentId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  return NextResponse.json({ ok: true });
}
