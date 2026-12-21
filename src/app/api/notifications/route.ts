import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_NOTIFICATIONS } from "@/lib/demo-data";
import type { NotificationItem } from "@/types/database";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      notifications: DEMO_NOTIFICATIONS,
      unreadCount: DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length,
    });
  }

  const { user } = await getCurrentUserWithProfile();
  if (!user) {
    return NextResponse.json({ notifications: [], unreadCount: 0 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ notifications: [], unreadCount: 0 });

  const [notifsRes, readsRes] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("notification_reads")
      .select("notification_id")
      .eq("user_id", user.id),
  ]);

  const readIds = new Set(
    (readsRes.data ?? []).map((r: { notification_id: string }) => r.notification_id)
  );

  const notifications: NotificationItem[] = (
    (notifsRes.data as NotificationItem[]) ?? []
  ).map((n) => ({
    ...n,
    is_read: readIds.has(n.id) || n.actor_id === user.id,
  }));

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return NextResponse.json({ notifications, unreadCount });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const { user } = await getCurrentUserWithProfile();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ ok: true });

  const body = (await request.json()) as {
    notificationId?: string;
    markAll?: boolean;
  };

  if (body.markAll) {
    const { data: recent } = await supabase
      .from("notifications")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(50);

    if (recent && recent.length > 0) {
      await supabase.from("notification_reads").upsert(
        recent.map((r: { id: string }) => ({
          notification_id: r.id,
          user_id: user.id,
        })),
        { onConflict: "notification_id,user_id" }
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (body.notificationId) {
    await supabase.from("notification_reads").upsert(
      {
        notification_id: body.notificationId,
        user_id: user.id,
      },
      { onConflict: "notification_id,user_id" }
    );
  }

  return NextResponse.json({ ok: true });
}
