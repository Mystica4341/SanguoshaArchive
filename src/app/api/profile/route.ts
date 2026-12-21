import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { requireActiveUser } from "@/lib/auth-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  deleteCloudinaryImages,
  extractCloudinaryPublicIdFromUrl,
} from "@/lib/cloudinary";

export async function GET() {
  const { profile } = await getCurrentUserWithProfile();
  if (!profile) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để cập nhật hồ sơ." },
      { status: 503 }
    );
  }

  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;
  const { user, profile: currentProfile } = guard;

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
  }

  try {
    const body = (await request.json()) as {
      display_name?: string;
      avatar_url?: string | null;
    };

    const displayName = (body.display_name ?? "").trim();
    if (!displayName || displayName.length > 60) {
      return NextResponse.json(
        { error: "Tên hiển thị phải từ 1 đến 60 ký tự." },
        { status: 400 }
      );
    }

    const avatarUrl = body.avatar_url?.trim() || null;
    if (avatarUrl && !avatarUrl.startsWith("http://") && !avatarUrl.startsWith("https://")) {
      return NextResponse.json(
        { error: "URL ảnh đại diện phải bắt đầu bằng http:// hoặc https://" },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("profiles")
      .update({
        display_name: displayName,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Cập nhật hồ sơ thất bại." },
        { status: 500 }
      );
    }

    // Automatically clean up old Cloudinary avatar if replaced or removed
    if (
      currentProfile.avatar_url &&
      currentProfile.avatar_url !== avatarUrl
    ) {
      const oldPid = extractCloudinaryPublicIdFromUrl(currentProfile.avatar_url);
      if (oldPid) {
        await deleteCloudinaryImages([oldPid]);
      }
    }

    return NextResponse.json({ profile: data });
  } catch {
    return NextResponse.json({ error: "Lỗi máy chủ." }, { status: 500 });
  }
}
