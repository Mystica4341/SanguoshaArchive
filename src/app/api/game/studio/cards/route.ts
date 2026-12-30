import { NextRequest, NextResponse } from "next/server";
import { compileFlowCardEffectV2 } from "@/game-engine";
import {
  compileDeclarativeCardEffect,
  compileSandboxCardEffect,
} from "@/game-engine/skills/sandbox-compiler";
import {
  notifyGameServerReload,
  requireGameStudioAdmin,
} from "@/lib/game-studio/api-helpers";
import {
  deleteStudioCard,
  upsertStudioCard,
} from "@/lib/game-studio/store";
import type { StudioCardRecord } from "@/lib/game-studio/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as StudioCardRecord;
    const kind = String(body.kind ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_");
    if (!kind || !body.name?.trim()) {
      return NextResponse.json(
        { error: "Mã lá bài (kind) và Tên lá bài là bắt buộc." },
        { status: 400 }
      );
    }

    const record: StudioCardRecord = {
      kind,
      name: body.name.trim(),
      shortSubTitle: body.shortSubTitle?.trim() ? body.shortSubTitle.trim() : null,
      category:
        body.category === "basic" || body.category === "equipment"
          ? body.category
          : "scroll",
      isDelayedScroll: Boolean(body.isDelayedScroll),
      packLabel: body.packLabel?.trim() || "Tùy chỉnh · Studio",
      timingLabel: body.timingLabel?.trim() || "Giai đoạn hành động",
      targetLabel: body.targetLabel?.trim() || "1 người chơi khác",
      effectLabel: body.effectLabel?.trim() || body.description?.trim() || "",
      description: body.description?.trim() || body.effectLabel?.trim() || "",
      element:
        body.element === "fire" ||
        body.element === "thunder" ||
        body.element === "normal"
          ? body.element
          : null,
      equipSlot:
        body.equipSlot === "weapon" ||
        body.equipSlot === "armor" ||
        body.equipSlot === "horse_plus" ||
        body.equipSlot === "horse_minus" ||
        body.equipSlot === "treasure"
          ? body.equipSlot
          : null,
      weaponRange:
        body.weaponRange !== null && body.weaponRange !== undefined
          ? Math.max(1, Math.min(9, Number(body.weaponRange)))
          : null,
      imagePath: body.imagePath?.trim() ? body.imagePath.trim() : null,
      isSlash: Boolean(body.isSlash),
      isAoeScroll: Boolean(body.isAoeScroll),
      effectMode:
        body.effectMode === "code"
          ? "code"
          : body.effectMode === "dsl"
            ? "dsl"
            : "builtin",
      effectDsl: body.effectDsl ?? null,
      effectFlow: body.effectFlow ?? null,
      effectCode: body.effectCode ?? null,
      deckCopies: Array.isArray(body.deckCopies)
        ? body.deckCopies
            .filter(
              (c) =>
                c &&
                ["spade", "heart", "club", "diamond"].includes(c.suit) &&
                Number(c.rank) >= 1 &&
                Number(c.rank) <= 13
            )
            .map((c) => ({ suit: c.suit, rank: Math.floor(Number(c.rank)) }))
        : [],
      enabled: body.enabled !== false,
    };

    // Dry-run compile validation for custom card effects
    if (record.effectMode === "dsl" && record.effectFlow) {
      compileFlowCardEffectV2(record.kind, record.effectFlow);
    } else if (record.effectMode === "dsl" && record.effectDsl) {
      compileDeclarativeCardEffect(record.kind, record.effectDsl);
    } else if (record.effectMode === "code" && record.effectCode?.trim()) {
      compileSandboxCardEffect(record.kind, record.effectCode);
    }

    const saved = await upsertStudioCard(record);
    const reload = await notifyGameServerReload();

    return NextResponse.json({
      ok: true,
      card: record,
      backend: saved.backend,
      hotReloaded: reload.reloaded,
      reloadDetail: reload.detail,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu lá bài." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  const kind = req.nextUrl.searchParams.get("kind")?.trim();
  if (!kind) {
    return NextResponse.json({ error: "Thiếu mã lá bài (kind)." }, { status: 400 });
  }

  try {
    const res = await deleteStudioCard(kind);
    const reload = await notifyGameServerReload();
    return NextResponse.json({
      ok: true,
      backend: res.backend,
      hotReloaded: reload.reloaded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa lá bài." },
      { status: 500 }
    );
  }
}
