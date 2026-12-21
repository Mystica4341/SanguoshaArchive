import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ users: [] });
  }
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới có quyền xem." }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ users: [] });

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ users: data ?? [] });
}

export async function PATCH(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới có quyền phân quyền." }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const body = (await request.json()) as { userId?: string; role?: "member" | "admin" };
  if (!body.userId || (body.role !== "member" && body.role !== "admin")) {
    return NextResponse.json({ error: "Tham số không hợp lệ." }, { status: 400 });
  }

  if (body.userId === user.id && body.role !== "admin") {
    return NextResponse.json(
      { error: "Bạn không thể tự hạ quyền Admin của chính mình." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ role: body.role, updated_at: new Date().toISOString() })
    .eq("id", body.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ user: data });
}
