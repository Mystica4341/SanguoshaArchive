import type { GameState } from "../core/types";
import type { SkillPrimitives } from "../skills/framework";

export interface CustomCardEffectHook {
  kind: string;
  getLegalTargets?: (state: GameState, actorSeat: number) => number[];
  onResolveTarget?: (ctx: {
    state: GameState;
    actorSeat: number;
    targetSeat: number;
    cardIds: string[];
    primitives: SkillPrimitives;
  }) => void;
}

const customCardEffects = new Map<string, CustomCardEffectHook>();

export function registerCustomCardEffect(hook: CustomCardEffectHook): void {
  customCardEffects.set(hook.kind, hook);
}

export function clearCustomCardEffects(): void {
  customCardEffects.clear();
}

export function getCustomCardEffect(
  kind: string
): CustomCardEffectHook | undefined {
  return customCardEffects.get(kind);
}
