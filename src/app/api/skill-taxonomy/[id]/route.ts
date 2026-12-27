import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { CardSkill } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chưa cấu hình Supabase." },
      { status: 503 }
    );
  }
  const { id } = await context.params;
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền sửa." },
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
    name?: string;
    color_hex?: string | null;
    description?: string | null;
    sort_order?: number;
  };

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json(
      { error: "Tên không được để trống." },
      { status: 400 }
    );
  }

  // Read existing item before updating so we can cascade-rename across all cards if name changed
  const { data: existing, error: fetchErr } = await supabase
    .from("skill_taxonomy")
    .select("id, kind, name")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json(
      { error: fetchErr?.message || "Không tìm thấy mục cần sửa." },
      { status: 404 }
    );
  }

  const updateData: Record<string, unknown> = {
    name,
    color_hex: body.color_hex?.trim() || null,
  };
  if (body.description !== undefined) {
    updateData.description =
      (body.description ?? "").trim().slice(0, 600) || null;
  }
  if (typeof body.sort_order === "number") {
    updateData.sort_order = body.sort_order;
  }

  const { data, error } = await supabase
    .from("skill_taxonomy")
    .update(updateData)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Cascade-update all cards referencing the old Tag or Frequency name (skip for inline keywords)
  let updatedCardsCount = 0;
  const oldName = String(existing.name ?? "").trim();
  const kind = existing.kind as "tag" | "frequency" | "keyword";

  if (kind !== "keyword" && oldName && oldName !== name) {
    const { data: allCards } = await supabase
      .from("cards")
      .select("id, skills");

    if (Array.isArray(allCards) && allCards.length > 0) {
      const updates: Array<PromiseLike<unknown>> = [];

      for (const row of allCards) {
        const skills = Array.isArray(row.skills)
          ? (row.skills as CardSkill[])
          : [];
        if (skills.length === 0) continue;

        let changed = false;
        const nextSkills = skills.map((sk) => {
          if (kind === "frequency") {
            if (sk.frequency === oldName) {
              changed = true;
              return { ...sk, frequency: name };
            }
            return sk;
          }
          // kind === "tag"
          if (Array.isArray(sk.tags) && sk.tags.includes(oldName)) {
            changed = true;
            const nextTags = Array.from(
              new Set(sk.tags.map((t) => (t === oldName ? name : t)))
            );
            return { ...sk, tags: nextTags };
          }
          return sk;
        });

        if (changed) {
          updatedCardsCount++;
          updates.push(
            supabase
              .from("cards")
              .update({ skills: nextSkills })
              .eq("id", row.id)
          );
        }
      }

      if (updates.length > 0) {
        await Promise.all(updates);
      }
    }
  }

  revalidatePath("/", "layout");
  return NextResponse.json({ item: data, updatedCardsCount });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chưa cấu hình Supabase." },
      { status: 503 }
    );
  }
  const { id } = await context.params;
  const { profile } = await getCurrentUserWithProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xóa." },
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

  const { data: existing } = await supabase
    .from("skill_taxonomy")
    .select("id, kind, name")
    .eq("id", id)
    .maybeSingle();

  // Find any cards still referencing this Tag/Frequency so Admin gets a clear MISSING report
  const affectedCards: Array<{
    id: string;
    slug: string;
    name: string;
    card_code: string | null;
    skillNames: string[];
  }> = [];

  if (existing?.name && existing.kind !== "keyword") {
    const targetName = String(existing.name).trim();
    const kind = existing.kind as "tag" | "frequency";
    const { data: allCards } = await supabase
      .from("cards")
      .select("id, slug, name, card_code, skills");

    for (const row of allCards ?? []) {
      const skills = Array.isArray(row.skills)
        ? (row.skills as CardSkill[])
        : [];
      const matchedSkills: string[] = [];
      for (const sk of skills) {
        if (kind === "frequency" && sk.frequency === targetName) {
          matchedSkills.push(sk.name || "Kỹ năng");
        } else if (
          kind === "tag" &&
          Array.isArray(sk.tags) &&
          sk.tags.includes(targetName)
        ) {
          matchedSkills.push(sk.name || "Kỹ năng");
        }
      }
      if (matchedSkills.length > 0) {
        affectedCards.push({
          id: row.id,
          slug: row.slug,
          name: row.name,
          card_code: row.card_code ?? null,
          skillNames: matchedSkills,
        });
      }
    }
  }

  const { error } = await supabase.from("skill_taxonomy").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidatePath("/", "layout");
  return NextResponse.json({
    ok: true,
    deletedName: existing?.name ?? "",
    deletedKind: existing?.kind ?? "tag",
    affectedCards,
  });
}
