import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ discord_webhook_url: "" });
  }

  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới được truy cập." }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ discord_webhook_url: "" });

  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "discord_webhook_url")
    .maybeSingle();

  return NextResponse.json({
    discord_webhook_url: (data?.value as { url?: string } | null)?.url ?? "",
  });
}

export async function PUT(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }

  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới có quyền cập nhật." }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const body = (await request.json()) as { discord_webhook_url?: string };
  const url = (body.discord_webhook_url ?? "").trim();

  if (url && !url.startsWith("https://discord.com/api/webhooks/") && !url.startsWith("https://discordapp.com/api/webhooks/")) {
    return NextResponse.json(
      { error: "URL Discord Webhook phải bắt đầu bằng https://discord.com/api/webhooks/..." },
      { status: 400 }
    );
  }

  const { error } = await supabase.from("app_settings").upsert(
    {
      key: "discord_webhook_url",
      value: { url },
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, discord_webhook_url: url });
}
