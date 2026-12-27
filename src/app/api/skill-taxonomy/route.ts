import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSkillTaxonomy } from "@/lib/data-service";

export async function GET() {
  const items = await getSkillTaxonomy();
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Chưa cấu hình Supabase." }, { status: 503 });
  }
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền thêm Tag / Tần suất kỹ năng." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase chưa sẵn sàng." }, { status: 503 });

  const body = (await request.json()) as {
    kind?: "tag" | "frequency" | "keyword";
    name?: string;
    color_hex?: string | null;
    description?: string | null;
    sort_order?: number;
  };

  const name = (body.name ?? "").trim();
  const kind =
    body.kind === "frequency"
      ? "frequency"
      : body.kind === "keyword"
      ? "keyword"
      : "tag";
  const description = (body.description ?? "").trim().slice(0, 600) || null;
  if (!name || name.length > 80) {
    return NextResponse.json(
      { error: "Tên mục phải từ 1 đến 80 ký tự." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("skill_taxonomy")
    .insert({
      kind,
      name,
      color_hex: body.color_hex?.trim() || null,
      description,
      sort_order: typeof body.sort_order === "number" ? body.sort_order : 50,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      {
        error: error.message.includes("relation")
          ? "Cần chạy migration 003_admin_ban_and_skill_taxonomy.sql trên Supabase trước."
          : error.message.includes("skill_taxonomy_kind_check")
          ? "Cần chạy migration 008_skill_taxonomy_keywords.sql trên Supabase để thêm Thuật ngữ Tooltip."
          : error.message,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ item: data }, { status: 201 });
}
