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
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới có quyền sửa." }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const body = (await request.json()) as {
    name?: string;
    color_hex?: string | null;
    description?: string | null;
    sort_order?: number;
  };

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Tên không được để trống." }, { status: 400 });
  }

  const updateData: Record<string, unknown> = {
    name,
    color_hex: body.color_hex?.trim() || null,
  };
  if (body.description !== undefined) {
    updateData.description = (body.description ?? "").trim().slice(0, 600) || null;
  }
  if (typeof body.sort_order === "number") {
    updateData.sort_order = body.sort_order;
  }

  const { data, error } = await supabase
    .from("skill_taxonomy")
    .update(updateData)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ item: data });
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
    return NextResponse.json({ error: "Chỉ Admin mới có quyền xóa." }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const { error } = await supabase.from("skill_taxonomy").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
