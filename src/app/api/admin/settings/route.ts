import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      discord_webhook_url: "",
      ocr_service_url: process.env.OCR_SERVICE_URL ?? "",
      ocr_service_has_secret: Boolean(process.env.OCR_SERVICE_SECRET),
    });
  }

  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới được truy cập." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({
      discord_webhook_url: "",
      ocr_service_url: "",
      ocr_service_has_secret: false,
    });
  }

  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["discord_webhook_url", "ocr_service"]);

  const map = new Map<string, Record<string, unknown>>(
    (data ?? []).map((row) => [
      row.key as string,
      (row.value as Record<string, unknown>) ?? {},
    ])
  );

  const discordVal = map.get("discord_webhook_url");
  const ocrVal = map.get("ocr_service");

  return NextResponse.json({
    discord_webhook_url: (discordVal?.url as string) ?? "",
    ocr_service_url: (ocrVal?.url as string) ?? "",
    ocr_service_has_secret: Boolean(
      (ocrVal?.secret as string)?.trim() || process.env.OCR_SERVICE_SECRET
    ),
    ocr_env_fallback_url: process.env.OCR_SERVICE_URL ?? "",
  });
}

export async function PUT(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chưa cấu hình Supabase." },
      { status: 503 }
    );
  }

  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền cập nhật." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase chưa sẵn sàng." },
      { status: 503 }
    );
  }

  const body = (await request.json()) as {
    discord_webhook_url?: string;
    ocr_service_url?: string;
    ocr_service_secret?: string;
    clear_ocr_secret?: boolean;
  };

  const nowIso = new Date().toISOString();

  // 1. Update Discord Webhook URL (only if provided in request body)
  if (body.discord_webhook_url !== undefined) {
    const url = body.discord_webhook_url.trim();
    if (
      url &&
      !url.startsWith("https://discord.com/api/webhooks/") &&
      !url.startsWith("https://discordapp.com/api/webhooks/")
    ) {
      return NextResponse.json(
        {
          error:
            "URL Discord Webhook phải bắt đầu bằng https://discord.com/api/webhooks/...",
        },
        { status: 400 }
      );
    }

    const { error } = await supabase.from("app_settings").upsert(
      {
        key: "discord_webhook_url",
        value: { url },
        updated_by: user.id,
        updated_at: nowIso,
      },
      { onConflict: "key" }
    );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  // 2. Update Self-Hosted Python OCR Service URL / Secret (only if provided in request body)
  if (
    body.ocr_service_url !== undefined ||
    body.ocr_service_secret !== undefined ||
    body.clear_ocr_secret
  ) {
    const { data: existingRow } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "ocr_service")
      .maybeSingle();

    const prev = (existingRow?.value as { url?: string; secret?: string } | null) ?? {};
    const nextUrl =
      body.ocr_service_url !== undefined
        ? body.ocr_service_url.trim().replace(/\/+$/, "")
        : prev.url ?? "";

    if (
      nextUrl &&
      !nextUrl.startsWith("https://") &&
      !nextUrl.startsWith("http://")
    ) {
      return NextResponse.json(
        {
          error:
            "URL Python OCR Server phải bắt đầu bằng https:// hoặc http:// (vd: https://username-sanguosha-ocr.hf.space)",
        },
        { status: 400 }
      );
    }

    let nextSecret = prev.secret ?? "";
    if (body.clear_ocr_secret) {
      nextSecret = "";
    } else if (
      body.ocr_service_secret !== undefined &&
      body.ocr_service_secret.trim().length > 0
    ) {
      nextSecret = body.ocr_service_secret.trim();
    }

    const { error } = await supabase.from("app_settings").upsert(
      {
        key: "ocr_service",
        value: { url: nextUrl, secret: nextSecret },
        updated_by: user.id,
        updated_at: nowIso,
      },
      { onConflict: "key" }
    );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}
