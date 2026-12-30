import { NextRequest, NextResponse } from "next/server";
import { compileDeclarativeSkill, compileFlowSkillV2 } from "@/game-engine";
import { compileSandboxSkill } from "@/game-engine/skills/sandbox-compiler";
import {
  notifyGameServerReload,
  requireGameStudioAdmin,
} from "@/lib/game-studio/api-helpers";
import {
  deleteStudioSkill,
  upsertStudioSkill,
} from "@/lib/game-studio/store";
import type { StudioSkillRecord } from "@/lib/game-studio/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as StudioSkillRecord;
    const id = String(body.id ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_");
    if (!id || !body.name?.trim()) {
      return NextResponse.json(
        { error: "ID (chữ thường/số/_) và Tên kỹ năng là bắt buộc." },
        { status: 400 }
      );
    }

    const record: StudioSkillRecord = {
      id,
      name: body.name.trim(),
      description: String(body.description ?? "").trim(),
      tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
      frequency: body.frequency?.trim() ? body.frequency.trim() : null,
      compulsory: Boolean(body.compulsory),
      authorMode: body.authorMode === "code" ? "code" : "dsl",
      dslSpec: body.dslSpec ?? null,
      flowSpec: body.flowSpec ?? null,
      codeSource: body.codeSource ?? null,
      enabled: body.enabled !== false,
    };

    // Dry-run compile validation before saving!
    if (record.authorMode === "dsl" && record.flowSpec) {
      compileFlowSkillV2({
        ...record.flowSpec,
        version: 2,
        id: record.id,
        name: record.name,
        description: record.description || record.name,
        tags: record.tags,
        frequency: record.frequency,
        compulsory: record.compulsory,
      });
    } else if (record.authorMode === "dsl" && record.dslSpec) {
      compileDeclarativeSkill({
        ...record.dslSpec,
        id: record.id,
        name: record.name,
        description: record.description || record.name,
        tags: record.tags,
        frequency: record.frequency,
        compulsory: record.compulsory,
      });
    } else if (
      record.authorMode === "code" &&
      record.codeSource &&
      !record.codeSource.includes("Kỹ năng core tích hợp sẵn")
    ) {
      compileSandboxSkill({
        id: record.id,
        name: record.name,
        description: record.description || record.name,
        tags: record.tags,
        frequency: record.frequency,
        compulsory: record.compulsory,
        codeSource: record.codeSource,
      });
    }

    const saved = await upsertStudioSkill(record);
    const reload = await notifyGameServerReload();

    return NextResponse.json({
      ok: true,
      skill: record,
      backend: saved.backend,
      hotReloaded: reload.reloaded,
      reloadDetail: reload.detail,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu kỹ năng." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Thiếu id kỹ năng." }, { status: 400 });
  }

  try {
    const res = await deleteStudioSkill(id);
    const reload = await notifyGameServerReload();
    return NextResponse.json({
      ok: true,
      backend: res.backend,
      hotReloaded: reload.reloaded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa kỹ năng." },
      { status: 500 }
    );
  }
}
