import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export async function requireGameStudioAdmin(): Promise<
  | { ok: true; userId: string; displayName: string }
  | { ok: false; response: NextResponse }
> {
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile || profile.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Chỉ Admin mới có quyền sử dụng Game Studio." },
        { status: 403 }
      ),
    };
  }
  return { ok: true, userId: user.id, displayName: profile.display_name };
}

export async function notifyGameServerReload(): Promise<{
  reloaded: boolean;
  detail?: string;
}> {
  const wsUrl =
    process.env.NEXT_PUBLIC_GAME_SERVER_URL ??
    process.env.NEXT_PUBLIC_GAME_WS_URL ??
    "ws://localhost:3001";
  const httpBase = wsUrl
    .replace(/^wss:\/\//i, "https://")
    .replace(/^ws:\/\//i, "http://")
    .replace(/\/+$/, "");

  const headers: Record<string, string> = {};
  if (process.env.GAME_RELOAD_SECRET) {
    headers["x-game-reload-secret"] = process.env.GAME_RELOAD_SECRET;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${httpBase}/reload`, {
      method: "POST",
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { reloaded: false, detail: `HTTP ${res.status}` };
    }
    return { reloaded: true };
  } catch {
    return {
      reloaded: false,
      detail: "Game server chưa chạy hoặc không phản hồi /reload.",
    };
  }
}
