import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const emailName = user.email ? user.email.split("@")[0] : null;
  const displayName =
    profile?.display_name || profile?.username || emailName || "Thành viên";

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        id: user.id,
        displayName,
        avatarUrl: profile?.avatar_url ?? null,
        role: profile?.role ?? "member",
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
