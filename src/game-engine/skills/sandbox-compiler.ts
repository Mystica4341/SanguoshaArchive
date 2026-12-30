import vm from "node:vm";
import type {
  CardInstance,
  GameState,
  PlayerState,
  TriggerTiming,
} from "../core/types";
import {
  CARD_DEFINITIONS,
  getCardColor,
  getSeatDistance,
  isSlashKind,
} from "../rules/deck-v1";
import { pickRandom } from "../core/rng";
import type {
  RuntimeSkill,
  SkillExecutionContext,
  SkillPrimitives,
  ViewAsCheckContext,
  ViewAsSpec,
} from "./framework";
import { isCompulsorySkill } from "./tag-rules";
import {
  clearCustomCardEffects,
  getCustomCardEffect,
  registerCustomCardEffect,
  type CustomCardEffectHook,
} from "../rules/custom-card-registry";
import type { StudioCardEffectDsl } from "../../lib/game-studio/types";

const SANDBOX_TIMEOUT_MS = 120;

export {
  clearCustomCardEffects,
  getCustomCardEffect,
  registerCustomCardEffect,
  type CustomCardEffectHook,
};

function createSafeSandboxGlobals() {
  return Object.freeze({
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Map,
    Set,
    Date,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    helpers: Object.freeze({
      CARD_DEFINITIONS,
      isSlashKind,
      getCardColor,
      getSeatDistance,
      pickRandom,
    }),
  });
}

function runSandboxedFactory(codeSource: string): Record<string, unknown> {
  const trimmed = codeSource.trim();
  if (!trimmed) {
    throw new Error("Mã nguồn không được để trống.");
  }
  const wrapped = `"use strict";\n(function(helpers) {\n${trimmed}\n})(helpers);`;
  const script = new vm.Script(wrapped, {
    filename: "studio-sandbox-hook.js",
  });
  const ctx = vm.createContext(createSafeSandboxGlobals(), {
    codeGeneration: { strings: false, wasm: false },
  });
  const result = script.runInContext(ctx, { timeout: SANDBOX_TIMEOUT_MS });
  if (!result || typeof result !== "object") {
    throw new Error(
      "Code hook phải `return { ... }` một object chứa các hàm xử lý (vd: timings, canTrigger, onTrigger, canActivateInPlayPhase, onActivateInPlayPhase)."
    );
  }
  return result as Record<string, unknown>;
}

function invokeSafely<T>(fn: (...args: unknown[]) => T, args: unknown[]): T {
  // Re-guard runtime execution inside a short timeout wrapper
  const sandbox = vm.createContext({ __fn: fn, __args: args });
  return vm.runInContext("__fn(...__args)", sandbox, {
    timeout: SANDBOX_TIMEOUT_MS,
  }) as T;
}

export interface CompileSandboxSkillInput {
  id: string;
  name: string;
  description: string;
  tags: string[];
  frequency?: string | null;
  compulsory?: boolean;
  codeSource: string;
}

export function compileSandboxSkill(
  input: CompileSandboxSkillInput
): RuntimeSkill {
  const exported = runSandboxedFactory(input.codeSource);

  const skill: RuntimeSkill = {
    id: input.id,
    name: input.name,
    description: input.description,
    tags: input.tags ?? [],
    frequency: input.frequency ?? null,
    compulsory: Boolean(input.compulsory) || isCompulsorySkill({
      tags: input.tags ?? [],
      compulsory: Boolean(input.compulsory),
    }),
    sourceLayer: "sandbox",
    codeSource: input.codeSource,
  };

  if (Array.isArray(exported.timings)) {
    skill.timings = exported.timings.filter(
      (t): t is TriggerTiming => typeof t === "string"
    );
  }

  if (typeof exported.getPassiveModifiers === "function") {
    const fn = exported.getPassiveModifiers as (
      state: GameState,
      seatIndex: number
    ) => ReturnType<NonNullable<RuntimeSkill["getPassiveModifiers"]>>;
    skill.getPassiveModifiers = (state, seatIndex) => {
      try {
        const res = invokeSafely(fn as (...a: unknown[]) => unknown, [
          state,
          seatIndex,
        ]);
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    };
  }

  if (typeof exported.getViewAsSpecs === "function") {
    const fn = exported.getViewAsSpecs as (ctx: ViewAsCheckContext) => ViewAsSpec[];
    skill.getViewAsSpecs = (ctx) => {
      try {
        const res = invokeSafely(fn as (...a: unknown[]) => unknown, [ctx]);
        return Array.isArray(res) ? (res as ViewAsSpec[]) : [];
      } catch {
        return [];
      }
    };
  }

  if (typeof exported.canActivateInPlayPhase === "function") {
    const fn = exported.canActivateInPlayPhase as NonNullable<
      RuntimeSkill["canActivateInPlayPhase"]
    >;
    skill.canActivateInPlayPhase = (state, seatIndex) => {
      try {
        const res = invokeSafely(fn as (...a: unknown[]) => unknown, [
          state,
          seatIndex,
        ]) as ReturnType<NonNullable<RuntimeSkill["canActivateInPlayPhase"]>>;
        return (
          res ?? {
            usable: false,
            discardCount: 0,
            allowedCardIds: [],
            allowedTargetSeats: [],
          }
        );
      } catch (err) {
        return {
          usable: false,
          discardCount: 0,
          allowedCardIds: [],
          allowedTargetSeats: [],
          reason: err instanceof Error ? err.message : "Sandbox error",
        };
      }
    };
  }

  if (typeof exported.onActivateInPlayPhase === "function") {
    const fn = exported.onActivateInPlayPhase as NonNullable<
      RuntimeSkill["onActivateInPlayPhase"]
    >;
    skill.onActivateInPlayPhase = (ctx, actInput) => {
      invokeSafely(fn as (...a: unknown[]) => unknown, [ctx, actInput]);
    };
  }

  if (typeof exported.canTrigger === "function") {
    const fn = exported.canTrigger as (ctx: SkillExecutionContext) => boolean;
    skill.canTrigger = (ctx) => {
      try {
        return Boolean(invokeSafely(fn as (...a: unknown[]) => unknown, [ctx]));
      } catch {
        return false;
      }
    };
  }

  if (typeof exported.onTrigger === "function") {
    const fn = exported.onTrigger as (ctx: SkillExecutionContext) => void;
    skill.onTrigger = (ctx) => {
      invokeSafely(fn as (...a: unknown[]) => unknown, [ctx]);
    };
  }

  if (typeof exported.onFollowup === "function") {
    const fn = exported.onFollowup as NonNullable<RuntimeSkill["onFollowup"]>;
    skill.onFollowup = (ctx, step, payload, response) => {
      invokeSafely(fn as (...a: unknown[]) => unknown, [
        ctx,
        step,
        payload,
        response,
      ]);
    };
  }

  return skill;
}

export function compileDeclarativeCardEffect(
  kind: string,
  dsl: StudioCardEffectDsl
): CustomCardEffectHook {
  return {
    kind,
    getLegalTargets(state, actorSeat) {
      const alive = state.players.filter((p) => p.alive);
      if (dsl.targetScope === "self") return [actorSeat];
      if (dsl.targetScope === "all_alive") return alive.map((p) => p.seatIndex);
      if (dsl.targetScope === "all_other_alive" || dsl.targetScope === "other_alive") {
        return alive
          .filter((p) => p.seatIndex !== actorSeat)
          .map((p) => p.seatIndex);
      }
      if (dsl.targetScope === "other_in_range") {
        return alive
          .filter(
            (p) =>
              p.seatIndex !== actorSeat &&
              getSeatDistance(state, actorSeat, p.seatIndex) <= 1
          )
          .map((p) => p.seatIndex);
      }
      return [];
    },
    onResolveTarget({ actorSeat, targetSeat, cardIds, primitives }) {
      for (const eff of dsl.effects) {
        const who = eff.target === "self" ? actorSeat : targetSeat;
        if (eff.op === "draw") {
          primitives.drawCards(who, eff.amount, kind);
        } else if (eff.op === "recover") {
          primitives.recoverHp(who, eff.amount, kind);
        } else if (eff.op === "lose_hp") {
          primitives.loseHp(who, eff.amount, kind);
        } else if (eff.op === "deal_damage") {
          primitives.dealDamage(
            actorSeat,
            targetSeat,
            eff.amount,
            eff.element ?? "normal",
            cardIds
          );
        }
      }
    },
  };
}

export function compileSandboxCardEffect(
  kind: string,
  codeSource: string
): CustomCardEffectHook {
  const exported = runSandboxedFactory(codeSource);
  const hook: CustomCardEffectHook = { kind };

  if (typeof exported.getLegalTargets === "function") {
    const fn = exported.getLegalTargets as (
      state: GameState,
      actorSeat: number
    ) => number[];
    hook.getLegalTargets = (state, actorSeat) => {
      try {
        const res = invokeSafely(fn as (...a: unknown[]) => unknown, [
          state,
          actorSeat,
        ]);
        return Array.isArray(res) ? (res as number[]) : [];
      } catch {
        return [];
      }
    };
  }

  if (typeof exported.onResolveTarget === "function") {
    const fn = exported.onResolveTarget as NonNullable<
      CustomCardEffectHook["onResolveTarget"]
    >;
    hook.onResolveTarget = (ctx) => {
      invokeSafely(fn as (...a: unknown[]) => unknown, [ctx]);
    };
  }

  return hook;
}

export const DEFAULT_SKILL_CODE_TEMPLATE = `// Viết logic kỹ năng bằng JavaScript (chạy trong Node VM sandbox an toàn).
// Có sẵn biến \`helpers\`: { CARD_DEFINITIONS, isSlashKind, getCardColor, getSeatDistance, pickRandom }
// \`ctx\` có: { state, seatIndex, player, skillId, slot, switchState, primitives, event }
// \`ctx.primitives\` có: drawCards, discardCards, moveCardsToHand, dealDamage, recoverHp, loseHp, startJudge, addMark, removeAllMarks, getMark, addModifier, revealGeneral, log

return {
  timings: ["phase_finish"],
  canTrigger(ctx) {
    return ctx.event?.seatIndex === ctx.seatIndex;
  },
  onTrigger(ctx) {
    ctx.primitives.drawCards(ctx.seatIndex, 1, ctx.skillId);
  },
};
`;

export const DEFAULT_CARD_CODE_TEMPLATE = `// Viết logic cho lá bài đánh (chạy trong Node VM sandbox an toàn).
// Có sẵn biến \`helpers\`: { CARD_DEFINITIONS, isSlashKind, getCardColor, getSeatDistance, pickRandom }

return {
  getLegalTargets(state, actorSeat) {
    return state.players
      .filter((p) => p.alive && p.seatIndex !== actorSeat)
      .map((p) => p.seatIndex);
  },
  onResolveTarget(ctx) {
    // ctx: { state, actorSeat, targetSeat, cardIds, primitives }
    ctx.primitives.dealDamage(ctx.actorSeat, ctx.targetSeat, 1, "normal", ctx.cardIds);
    ctx.primitives.drawCards(ctx.actorSeat, 1, "Hiệu ứng lá bài");
  },
};
`;

export function summarizePlayerForTest(p: PlayerState): {
  name: string;
  hp: number;
  hpMax: number;
  handCount: number;
  marks: Record<string, number>;
  cards: CardInstance[];
} {
  return {
    name: p.displayName,
    hp: p.hp,
    hpMax: p.hpMax,
    handCount: p.hand.length,
    marks: { ...p.marks },
    cards: p.hand.slice(0, 6),
  };
}
