import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { CardExtraMetadata } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để lưu tùy chọn tắt lỗi." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const { user, profile } = await getCurrentUserWithProfile();
  if (!user || !profile) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để thực hiện thao tác này." },
      { status: 401 }
    );
  }
  if (profile.is_banned) {
    return NextResponse.json(
      { error: "Tài khoản của bạn đang bị hạn chế." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });
  }

  try {
    const body = (await request.json()) as {
      action?: "ignore" | "restore" | "restore_all";
      errorKey?: string;
    };

    const action = body.action;
    const errorKey = typeof body.errorKey === "string" ? body.errorKey.trim() : "";

    if (
      action !== "ignore" &&
      action !== "restore" &&
      action !== "restore_all"
    ) {
      return NextResponse.json(
        { error: "Hành động không hợp lệ." },
        { status: 400 }
      );
    }

    if ((action === "ignore" || action === "restore") && !errorKey) {
      return NextResponse.json(
        { error: "Thiếu mã lỗi (errorKey)." },
        { status: 400 }
      );
    }

    // Disallow muting non-dismissible system/report errors server-side too
    if (
      action === "ignore" &&
      (errorKey.startsWith("missing_tax:") ||
        errorKey.startsWith("image_report:"))
    ) {
      return NextResponse.json(
        {
          error:
            "Không thể tắt thủ công lỗi MISSING tag/tần suất hoặc Báo lỗi ảnh chờ duyệt.",
        },
        { status: 400 }
      );
    }

    const { data: existing, error: fetchErr } = await supabase
      .from("cards")
      .select("id, slug, is_diy, created_by, extra_metadata")
      .eq("id", id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Không tìm thấy lá bài." },
        { status: 404 }
      );
    }

    const isAdmin = profile.role === "admin";
    const isDiyOwner = Boolean(existing.is_diy && existing.created_by === user.id);

    if (!isAdmin && !isDiyOwner) {
      return NextResponse.json(
        {
          error:
            "Chỉ Admin (hoặc chủ lá bài DIY) mới có quyền tắt/bật thông báo lỗi.",
        },
        { status: 403 }
      );
    }

    const currentMeta = (existing.extra_metadata ?? {}) as CardExtraMetadata;
    const currentList = Array.isArray(currentMeta.ignored_errors)
      ? currentMeta.ignored_errors.filter(
          (k): k is string => typeof k === "string" && k.length > 0
        )
      : [];

    let nextList: string[];
    if (action === "restore_all") {
      nextList = [];
    } else if (action === "ignore") {
      nextList = currentList.includes(errorKey)
        ? currentList
        : [...currentList, errorKey];
    } else {
      nextList = currentList.filter((k) => k !== errorKey);
    }

    const nextMeta: CardExtraMetadata = {
      ...currentMeta,
      ignored_errors: nextList,
    };

    const { error: updateErr } = await supabase
      .from("cards")
      .update({ extra_metadata: nextMeta })
      .eq("id", id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    revalidatePath("/", "layout");
    if (existing.slug) {
      revalidatePath(`/cards/${existing.slug}`);
    }

    return NextResponse.json({
      ok: true,
      ignored_errors: nextList,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi máy chủ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
