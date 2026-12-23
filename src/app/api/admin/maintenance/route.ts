import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";

const SETTINGS_KEY = "maintenance_doc";

async function readLocalMaintenanceFile(): Promise<string | null> {
  try {
    const filePath = path.join(process.cwd(), "MAINTENANCE.md");
    return await fs.readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const wantDownload = searchParams.get("download") === "1";

  let content = "";
  let updatedAt: string | null = null;
  let source: "db" | "local" | "empty" = "empty";

  if (!isSupabaseConfigured()) {
    const local = await readLocalMaintenanceFile();
    if (local !== null) {
      content = local;
      source = "local";
    }
  } else {
    const { profile } = await getCurrentUserWithProfile();
    if (!profile || profile.role !== "admin") {
      return NextResponse.json(
        { error: "Chỉ Admin mới có quyền xem hoặc tải sổ tay bảo trì." },
        { status: 403 }
      );
    }

    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from("app_settings")
        .select("value, updated_at")
        .eq("key", SETTINGS_KEY)
        .maybeSingle();

      const val = (data?.value as { content?: string } | null) ?? null;
      if (val && typeof val.content === "string" && val.content.length > 0) {
        content = val.content;
        updatedAt = (data?.updated_at as string) ?? null;
        source = "db";
      }
    }

    // Fallback to local gitignored MAINTENANCE.md on dev machine if DB hasn't been synced yet
    if (!content) {
      const local = await readLocalMaintenanceFile();
      if (local !== null) {
        content = local;
        source = "local";
      }
    }
  }

  if (wantDownload) {
    if (!content) {
      return NextResponse.json(
        { error: "Chưa có nội dung MAINTENANCE.md để tải về." },
        { status: 404 }
      );
    }
    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": 'attachment; filename="MAINTENANCE.md"',
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({
    content,
    updated_at: updatedAt,
    source,
  });
}

export async function PUT(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chưa cấu hình Supabase để lưu sổ tay bảo trì." },
      { status: 503 }
    );
  }

  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền cập nhật sổ tay bảo trì." },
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

  try {
    const body = (await request.json()) as { content?: string };
    const content = typeof body.content === "string" ? body.content : "";
    const nowIso = new Date().toISOString();

    const { error } = await supabase.from("app_settings").upsert(
      {
        key: SETTINGS_KEY,
        value: { content },
        updated_by: user.id,
        updated_at: nowIso,
      },
      { onConflict: "key" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      updated_at: nowIso,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
