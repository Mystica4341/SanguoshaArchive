import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getPacks } from "@/lib/data-service";
import { slugify } from "@/lib/utils";

const createPackSchema = z.object({
  name: z.string().trim().min(1, "Tên Pack không được để trống").max(80),
  code_prefix: z.string().trim().max(20).nullable().optional(),
  is_diy: z.boolean().default(false),
  game_mode: z.enum(["standard", "guozhan", "mixed", "diy"]).default("standard"),
  description: z.string().trim().max(500).nullable().optional(),
  release_year: z.number().int().min(2000).max(2100).nullable().optional(),
  sort_order: z.number().int().default(50),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const isDiyParam = searchParams.get("is_diy");
  const packs = await getPacks({
    isDiy:
      isDiyParam === "true"
        ? true
        : isDiyParam === "false"
        ? false
        : undefined,
  });
  return NextResponse.json({ packs });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase để tạo Pack mới." },
      { status: 503 }
    );
  }

  const { user } = await getCurrentUserWithProfile();
  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để tạo Pack mới." },
      { status: 401 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  try {
    const body = await request.json();
    const parsed = createPackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu Pack không hợp lệ." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const baseSlug = slugify(d.name) || "pack";
    const uniqueSlug = `${d.is_diy ? "diy-" : ""}${baseSlug}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;

    const { data: pack, error } = await supabase
      .from("packs")
      .insert({
        slug: uniqueSlug,
        name: d.name,
        code_prefix: d.code_prefix || null,
        is_diy: d.is_diy,
        game_mode: d.game_mode === "diy" ? "standard" : d.game_mode,
        description: d.description || null,
        release_year: d.release_year ?? null,
        sort_order: d.is_diy ? Math.max(100, d.sort_order) : d.sort_order,
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error || !pack) {
      return NextResponse.json(
        { error: error?.message || "Tạo Pack thất bại." },
        { status: 500 }
      );
    }

    return NextResponse.json({ pack }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Lỗi máy chủ." }, { status: 500 });
  }
}
