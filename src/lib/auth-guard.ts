import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "./supabase/server";
import { formatDateVi, isProfileBanned } from "./utils";
import type { Profile } from "@/types/database";

export async function requireActiveUser(): Promise<
  | { ok: true; user: { id: string; email?: string | null }; profile: Profile }
  | { ok: false; response: NextResponse }
> {
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Bạn cần đăng nhập để thực hiện thao tác này." },
        { status: 401 }
      ),
    };
  }

  if (isProfileBanned(profile)) {
    const untilText = profile.banned_until
      ? ` đến ${formatDateVi(profile.banned_until)}`
      : " vĩnh viễn";
    const reasonText = profile.ban_reason
      ? ` — Lý do: ${profile.ban_reason}`
      : "";
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Tài khoản của bạn đã bị khóa quyền chỉnh sửa${untilText}${reasonText}.`,
        },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user, profile };
}
