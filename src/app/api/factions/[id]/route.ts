import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { slugify } from "@/lib/utils";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }
  const { id } = await context.params;
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền sửa Thế lực." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const body = (await request.json()) as {
    name?: string;
    slug?: string;
    name_zh?: string | null;
    color_hex?: string;
    sort_order?: number;
  };

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Tên thế lực không được trống." }, { status: 400 });
  }

  const updatePayload: Record<string, unknown> = {
    name,
    name_zh: body.name_zh?.trim() || null,
    color_hex: body.color_hex || "#64748b",
  };

  if (body.slug !== undefined) {
    const cleanSlug = slugify(body.slug);
    if (!cleanSlug || cleanSlug.length > 32) {
      return NextResponse.json(
        { error: "Slug thế lực phải gồm chữ/số không dấu (1–32 ký tự, vd: ye, god, wei)." },
        { status: 400 }
      );
    }
    updatePayload.slug = cleanSlug;
  }

  if (typeof body.sort_order === "number") {
    updatePayload.sort_order = body.sort_order;
  }

  const { data, error } = await supabase
    .from("factions")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    const msg =
      error.code === "23505"
        ? `Slug "${String(updatePayload.slug)}" đã tồn tại ở thế lực khác.`
        : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ faction: data });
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
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xóa Thế lực." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const { error } = await supabase.from("factions").delete().eq("id", id);
  if (error) {
    return NextResponse.json(
      {
        error:
          "Không thể xóa Thế lực đang có lá bài sử dụng. Hãy chuyển thế lực các lá bài đó trước.",
      },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
