import { NextRequest, NextResponse } from "next/server";
import {
  notifyGameServerReload,
  requireGameStudioAdmin,
} from "@/lib/game-studio/api-helpers";
import {
  deleteStudioGeneral,
  upsertStudioGeneral,
} from "@/lib/game-studio/store";
import type { StudioGeneralRecord } from "@/lib/game-studio/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_FACTIONS = new Set(["wei", "shu", "wu", "qun"]);

export async function POST(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as StudioGeneralRecord;
    const id = String(body.id ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_");
    if (!id || !body.name?.trim()) {
      return NextResponse.json(
        { error: "ID và Tên tướng là bắt buộc." },
        { status: 400 }
      );
    }
    const faction = VALID_FACTIONS.has(body.faction) ? body.faction : "qun";
    const secondaryFaction =
      body.secondaryFaction && VALID_FACTIONS.has(body.secondaryFaction)
        ? body.secondaryFaction
        : null;

    const record: StudioGeneralRecord = {
      id,
      archiveCardId: body.archiveCardId?.trim() ? body.archiveCardId.trim() : null,
      name: body.name.trim(),
      title: body.title?.trim() ? body.title.trim() : null,
      packName: body.packName?.trim() ? body.packName.trim() : "Studio Custom",
      faction,
      secondaryFaction,
      hp: Math.max(0.5, Math.min(10, Number(body.hp) || 2)),
      gender:
        body.gender === "female" || body.gender === "unknown"
          ? body.gender
          : "male",
      imageUrl: body.imageUrl?.trim() ? body.imageUrl.trim() : null,
      skillIds: Array.isArray(body.skillIds)
        ? body.skillIds.map(String).filter(Boolean)
        : [],
      companionNames: Array.isArray(body.companionNames)
        ? body.companionNames.map((s) => String(s).trim()).filter(Boolean)
        : [],
      allowIncompletePlay: Boolean(body.allowIncompletePlay),
      enabled: body.enabled !== false,
    };

    const saved = await upsertStudioGeneral(record);
    const reload = await notifyGameServerReload();

    return NextResponse.json({
      ok: true,
      general: record,
      backend: saved.backend,
      hotReloaded: reload.reloaded,
      reloadDetail: reload.detail,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu tướng." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Thiếu id tướng." }, { status: 400 });
  }

  try {
    const res = await deleteStudioGeneral(id);
    const reload = await notifyGameServerReload();
    return NextResponse.json({
      ok: true,
      backend: res.backend,
      hotReloaded: reload.reloaded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa tướng." },
      { status: 500 }
    );
  }
}
