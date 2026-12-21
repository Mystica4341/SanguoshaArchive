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
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xem." },
      { status: 403 }
    );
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
    return NextResponse.json(
      { error: "Chưa cấu hình Supabase." },
      { status: 503 }
    );
  }
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền quản trị tài khoản." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase)
    return NextResponse.json(
      { error: "Supabase chưa sẵn sàng." },
      { status: 503 }
    );

  const body = (await request.json()) as {
    userId?: string;
    action?: "role" | "ban" | "unban";
    role?: "member" | "admin";
    durationDays?: number | null;
    reason?: string | null;
  };

  if (!body.userId) {
    return NextResponse.json({ error: "Thiếu userId." }, { status: 400 });
  }

  const action = body.action ?? "role";

  if (action === "role") {
    if (body.role !== "member" && body.role !== "admin") {
      return NextResponse.json({ error: "Vai trò không hợp lệ." }, { status: 400 });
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

  if (action === "ban") {
    if (body.userId === user.id) {
      return NextResponse.json(
        { error: "Bạn không thể tự khóa tài khoản của chính mình." },
        { status: 400 }
      );
    }

    const days =
      typeof body.durationDays === "number" && body.durationDays > 0
        ? body.durationDays
        : null;
    const bannedUntil = days
      ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const reason = (body.reason ?? "").trim() || "Vi phạm quy định cộng đồng";

    const { data, error } = await supabase
      .from("profiles")
      .update({
        is_banned: true,
        banned_until: bannedUntil,
        ban_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.userId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        {
          error: error.message.includes("column")
            ? "Cần chạy migration 003_admin_ban_and_skill_taxonomy.sql trên Supabase trước khi sử dụng tính năng Ban."
            : error.message,
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ user: data });
  }

  if (action === "unban") {
    const { data, error } = await supabase
      .from("profiles")
      .update({
        is_banned: false,
        banned_until: null,
        ban_reason: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.userId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ user: data });
  }

  return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
}
