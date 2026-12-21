import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getFactions } from "@/lib/data-service";
import { slugify } from "@/lib/utils";

export async function GET() {
  const factions = await getFactions();
  return NextResponse.json({ factions });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền thêm Thế lực mở rộng." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const body = (await request.json()) as {
    name?: string;
    name_zh?: string;
    color_hex?: string;
    sort_order?: number;
  };

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Tên thế lực không được trống." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("factions")
    .insert({
      slug: slugify(name) || `faction-${Date.now()}`,
      name,
      name_zh: body.name_zh?.trim() || null,
      color_hex: body.color_hex || "#d97706",
      sort_order: body.sort_order ?? 10,
      is_default: false,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ faction: data }, { status: 201 });
}
