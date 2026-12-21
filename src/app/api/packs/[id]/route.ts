import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }
  const { id } = await context.params;
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile) {
    return NextResponse.json({ error: "Bạn cần đăng nhập để sửa Pack." }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const { data: existingPack, error: fetchErr } = await supabase
    .from("packs")
    .select("id, created_by")
    .eq("id", id)
    .single();

  if (fetchErr || !existingPack) {
    return NextResponse.json({ error: "Không tìm thấy Pack." }, { status: 404 });
  }

  const isOwner = existingPack.created_by === user.id;
  if (!isOwner && profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ người tạo Pack hoặc Admin mới có quyền chỉnh sửa Pack này." },
      { status: 403 }
    );
  }

  const body = (await request.json()) as {
    name?: string;
    code_prefix?: string | null;
    is_diy?: boolean;
    game_mode?: "standard" | "guozhan" | "mixed" | "diy";
    description?: string | null;
    sort_order?: number;
  };

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Tên Pack không được để trống." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("packs")
    .update({
      name,
      code_prefix: body.code_prefix?.trim() || null,
      is_diy: Boolean(body.is_diy),
      game_mode: body.game_mode === "diy" ? "standard" : body.game_mode ?? "guozhan",
      description: body.description?.trim() || null,
      ...(typeof body.sort_order === "number" ? { sort_order: body.sort_order } : {}),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ pack: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }
  const { id } = await context.params;
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới có quyền xóa Pack." }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const { error } = await supabase.from("packs").delete().eq("id", id);
  if (error) {
    return NextResponse.json(
      {
        error:
          "Không thể xóa Pack đang còn lá bài bên trong. Hãy chuyển hoặc xóa lá bài trước.",
      },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
