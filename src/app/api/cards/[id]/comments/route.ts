import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ comments: [] });
  }
  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ comments: [] });

  const { data, error } = await supabase
    .from("card_comments")
    .select(
      `*, author:profiles!card_comments_user_id_fkey(id, display_name, avatar_url, role)`
    )
    .eq("card_id", id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ comments: data ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để gửi bình luận." },
      { status: 503 }
    );
  }

  const { id: cardId } = await context.params;
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để bình luận." },
      { status: 401 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
  }

  try {
    const body = (await request.json()) as { content?: string };
    const content = (body.content ?? "").trim();
    if (!content || content.length > 2000) {
      return NextResponse.json(
        { error: "Nội dung bình luận phải từ 1 đến 2000 ký tự." },
        { status: 400 }
      );
    }

    const { data: card } = await supabase
      .from("cards")
      .select("id, name, slug")
      .eq("id", cardId)
      .single();

    if (!card) {
      return NextResponse.json({ error: "Không tìm thấy lá bài." }, { status: 404 });
    }

    const { data: created, error } = await supabase
      .from("card_comments")
      .insert({
        card_id: cardId,
        user_id: user.id,
        content,
      })
      .select(
        `*, author:profiles!card_comments_user_id_fkey(id, display_name, avatar_url, role)`
      )
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Gửi bình luận thất bại." },
        { status: 500 }
      );
    }

    await supabase.from("notifications").insert({
      type: "comment_new",
      title: `Bình luận mới tại ${card.name}`,
      message: `${profile.display_name}: "${content.slice(0, 100)}${content.length > 100 ? "..." : ""}"`,
      card_id: card.id,
      card_slug: card.slug,
      actor_id: user.id,
      actor_name: profile.display_name,
    });

    return NextResponse.json({ comment: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Lỗi máy chủ." }, { status: 500 });
  }
}
