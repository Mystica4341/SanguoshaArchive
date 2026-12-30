import { NextRequest, NextResponse } from "next/server";
import {
  CARD_DEFINITIONS,
  applyAction,
  compileDeclarativeSkill,
  compileFlowCardEffectV2,
  compileFlowSkillV2,
  createDefaultSkillRegistry,
  createMatch,
  type GeneralVariant,
} from "@/game-engine";
import {
  compileDeclarativeCardEffect,
  compileSandboxCardEffect,
  compileSandboxSkill,
  getCustomCardEffect,
  registerCustomCardEffect,
  summarizePlayerForTest,
} from "@/game-engine/skills/sandbox-compiler";
import { requireGameStudioAdmin } from "@/lib/game-studio/api-helpers";
import type {
  StudioCardRecord,
  StudioSkillRecord,
} from "@/lib/game-studio/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireGameStudioAdmin();
  if (!auth.ok) return auth.response;

  const startMs = Date.now();
  try {
    const body = (await req.json()) as {
      type: "skill" | "card";
      skill?: StudioSkillRecord;
      card?: StudioCardRecord;
      scenario?: "play_phase" | "phase_prepare" | "phase_finish" | "after_damage" | "judge";
    };

    if (body.type === "skill" && body.skill) {
      const sk = body.skill;
      const registry = createDefaultSkillRegistry();
      const compiled =
        sk.authorMode === "dsl" && sk.flowSpec
          ? compileFlowSkillV2({
              ...sk.flowSpec,
              version: 2,
              id: sk.id,
              name: sk.name,
              description: sk.description || sk.name,
              tags: sk.tags,
              frequency: sk.frequency,
              compulsory: sk.compulsory,
            })
          : sk.authorMode === "dsl" && sk.dslSpec
          ? compileDeclarativeSkill({
              ...sk.dslSpec,
              id: sk.id,
              name: sk.name,
              description: sk.description || sk.name,
              tags: sk.tags,
              frequency: sk.frequency,
              compulsory: sk.compulsory,
            })
          : compileSandboxSkill({
              id: sk.id,
              name: sk.name,
              description: sk.description || sk.name,
              tags: sk.tags,
              frequency: sk.frequency,
              compulsory: sk.compulsory,
              codeSource: sk.codeSource ?? "",
            });
      registry.register(compiled);

      const testHero: GeneralVariant = {
        id: "studio_test_hero",
        name: "Tướng Thử Nghiệm",
        faction: "wei",
        hp: 2,
        gender: "male",
        skillIds: [compiled.id],
        skillsMeta: [
          {
            id: compiled.id,
            name: compiled.name,
            description: compiled.description,
            tags: compiled.tags,
            frequency: compiled.frequency,
          },
        ],
      };
      const dummyHero: GeneralVariant = {
        id: "studio_dummy_hero",
        name: "Mộc Nhân",
        faction: "shu",
        hp: 2,
        gender: "male",
        skillIds: [],
        skillsMeta: [],
      };

      let state = createMatch(
        {
          id: "studio_test_match",
          config: {
            mode: "guozhan",
            seatCount: 2,
            seed: 4242,
            debugMode: true,
            mulliganLimit: 0,
          },
          seats: [
            { playerId: "p0", displayName: "Người Thử (Ghế 1)", isBot: false },
            { playerId: "p1", displayName: "Mộc Nhân (Ghế 2)", isBot: true },
          ],
          generalCatalog: [testHero, dummyHero],
          presetGenerals: {
            0: { primaryId: testHero.id, deputyId: dummyHero.id, reveal: true },
            1: { primaryId: dummyHero.id, deputyId: dummyHero.id, reveal: true },
          },
        },
        registry
      );

      const scenario = body.scenario ?? "play_phase";

      // Auto-accept any confirm_skill prompt for seat 0 during simulation
      const flushConfirms = () => {
        for (let i = 0; i < 6; i += 1) {
          if (state.pendingPrompt?.type === "confirm_skill") {
            const r = applyAction(
              state,
              {
                type: "confirm_skill",
                seatIndex: state.pendingPrompt.seatIndex,
                accept: true,
              },
              registry
            );
            if (r.ok) state = r.state;
            else break;
          } else {
            break;
          }
        }
      };

      flushConfirms();

      if (scenario === "play_phase" && compiled.canActivateInPlayPhase) {
        const check = compiled.canActivateInPlayPhase(state, 0);
        if (check.usable) {
          const r = applyAction(
            state,
            {
              type: "activate_skill",
              seatIndex: 0,
              skillId: compiled.id,
              cardIds: check.allowedCardIds.slice(0, check.discardCount),
              targetSeats: check.allowedTargetSeats.slice(0, 1),
            },
            registry
          );
          if (r.ok) state = r.state;
          flushConfirms();
        }
      } else if (scenario === "after_damage") {
        const r = applyAction(
          state,
          {
            type: "debug_adjust_hp",
            seatIndex: 0,
            targetSeat: 0,
            delta: -1,
          },
          registry
        );
        if (r.ok) state = r.state;
        flushConfirms();
      } else if (scenario === "judge") {
        const r = applyAction(
          state,
          {
            type: "debug_trigger_judge",
            seatIndex: 0,
            targetSeat: 0,
            reason: "Kiểm thử phán xét",
          },
          registry
        );
        if (r.ok) state = r.state;
        flushConfirms();
      } else if (scenario === "phase_finish") {
        if (state.pendingPrompt?.type === "play_phase") {
          const r = applyAction(
            state,
            { type: "end_play_phase", seatIndex: 0 },
            registry
          );
          if (r.ok) state = r.state;
          if (state.pendingPrompt?.type === "discard_phase") {
            const need = state.pendingPrompt.minCards ?? 1;
            const drop = state.players[0].hand
              .slice(0, need)
              .map((c) => c.instanceId);
            const r2 = applyAction(
              state,
              { type: "respond_cards", seatIndex: 0, cardIds: drop },
              registry
            );
            if (r2.ok) state = r2.state;
          }
          flushConfirms();
        }
      }

      return NextResponse.json({
        ok: true,
        durationMs: Date.now() - startMs,
        logs: state.logs.slice(-20).map((l) => l.text),
        players: state.players.map(summarizePlayerForTest),
        pendingPrompt: state.pendingPrompt
          ? {
              type: state.pendingPrompt.type,
              message: state.pendingPrompt.message,
            }
          : null,
      });
    }

    if (body.type === "card" && body.card) {
      const card = body.card;
      const prevDef = CARD_DEFINITIONS[card.kind];
      const prevHook = getCustomCardEffect(card.kind);

      try {
        CARD_DEFINITIONS[card.kind] = {
          kind: card.kind,
          name: card.name,
          shortSubTitle: card.shortSubTitle ?? undefined,
          category: card.category,
          isDelayedScroll: card.isDelayedScroll || undefined,
          packLabel: card.packLabel,
          timingLabel: card.timingLabel,
          targetLabel: card.targetLabel,
          effectLabel: card.effectLabel,
          description: card.description,
          element: card.element ?? undefined,
          equipSlot: card.equipSlot ?? undefined,
          weaponRange: card.weaponRange ?? undefined,
          imagePath: card.imagePath,
          isSlash: card.isSlash || undefined,
          isAoeScroll: card.isAoeScroll || undefined,
        };

        if (card.effectMode === "dsl" && card.effectFlow) {
          registerCustomCardEffect(
            compileFlowCardEffectV2(card.kind, card.effectFlow)
          );
        } else if (card.effectMode === "dsl" && card.effectDsl) {
          registerCustomCardEffect(
            compileDeclarativeCardEffect(card.kind, card.effectDsl)
          );
        } else if (card.effectMode === "code" && card.effectCode?.trim()) {
          registerCustomCardEffect(
            compileSandboxCardEffect(card.kind, card.effectCode)
          );
        }

        let state = createMatch({
          id: "studio_card_test",
          config: {
            mode: "identity",
            seatCount: 2,
            seed: 9999,
            debugMode: true,
            mulliganLimit: 0,
          },
          seats: [
            { playerId: "p0", displayName: "Người Dùng (Ghế 1)", isBot: false },
            { playerId: "p1", displayName: "Mục Tiêu (Ghế 2)", isBot: true },
          ],
          presetGenerals: {
            0: { primaryId: "gz_cao_cao", deputyId: null, reveal: true },
            1: { primaryId: "gz_zhang_fei", deputyId: null, reveal: true },
          },
        });

        // Inject 1 instance of the test card into seat 0's hand
        const testInst = {
          instanceId: `test_${card.kind}_1`,
          kind: card.kind,
          suit: "heart" as const,
          rank: 7,
        };
        state.allCardsById[testInst.instanceId] = testInst;
        state.players[0].hand.push(testInst);

        const targetSeat = card.category === "equipment" ? 0 : 1;
        const r = applyAction(state, {
          type: "play_card",
          seatIndex: 0,
          cardIds: [testInst.instanceId],
          targetSeats: [targetSeat],
        });
        if (!r.ok) {
          // Retry targeting self if card is self-targeted
          const rSelf = applyAction(state, {
            type: "play_card",
            seatIndex: 0,
            cardIds: [testInst.instanceId],
            targetSeats: [0],
          });
          if (!rSelf.ok) {
            return NextResponse.json({
              ok: false,
              error: r.error ?? rSelf.error ?? "Không thể đánh thử lá bài này.",
              durationMs: Date.now() - startMs,
              logs: state.logs.slice(-15).map((l) => l.text),
            });
          }
          state = rSelf.state;
        } else {
          state = r.state;
        }

        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startMs,
          logs: state.logs.slice(-20).map((l) => l.text),
          players: state.players.map(summarizePlayerForTest),
          pendingPrompt: state.pendingPrompt
            ? {
                type: state.pendingPrompt.type,
                message: state.pendingPrompt.message,
              }
            : null,
        });
      } finally {
        if (prevDef) CARD_DEFINITIONS[card.kind] = prevDef;
        else delete CARD_DEFINITIONS[card.kind];
        if (prevHook) registerCustomCardEffect(prevHook);
      }
    }

    return NextResponse.json(
      { ok: false, error: "Loại kiểm thử không hợp lệ." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json({
      ok: false,
      error: err instanceof Error ? err.message : "Lỗi biên dịch / chạy thử.",
      durationMs: Date.now() - startMs,
    });
  }
}
