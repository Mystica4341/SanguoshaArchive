import { getCardColor, isSlashKind } from "../rules/deck-v1";
import { isCompulsorySkill, getSkillSwitchState } from "./tag-rules";
import {
  DeclarativeSkillSchema,
  matchesCardFilter,
  type DeclarativeSkillSpec,
  type RuntimeSkill,
  type SkillExecutionContext,
  type ViewAsSpec,
} from "./framework";

function runDeclarativeEffects(
  ctx: SkillExecutionContext,
  effects: NonNullable<DeclarativeSkillSpec["effects"]>,
  chosenTargetSeat?: number
): void {
  const { state, seatIndex, primitives, event } = ctx;
  for (const eff of effects) {
    switch (eff.op) {
      case "draw": {
        const who =
          eff.target === "self"
            ? seatIndex
            : (event?.seatIndex ?? event?.damage?.targetSeat ?? seatIndex);
        primitives.drawCards(who, eff.amount, ctx.skillId);
        break;
      }
      case "recover": {
        const who =
          eff.target === "self" ? seatIndex : (chosenTargetSeat ?? seatIndex);
        primitives.recoverHp(who, eff.amount, ctx.skillId);
        break;
      }
      case "lose_hp": {
        const who =
          eff.target === "self"
            ? seatIndex
            : eff.target === "chosen_target"
              ? (chosenTargetSeat ?? seatIndex)
              : (event?.seatIndex ?? seatIndex);
        primitives.loseHp(who, eff.amount, ctx.skillId);
        break;
      }
      case "obtain_damage_cards": {
        const dmg = event?.damage;
        if (!dmg) break;
        const claimableIds = dmg.sourceCardIds.filter(
          (cid) =>
            state.limbo.some((e) => e.card.instanceId === cid) ||
            state.discardPile.some((c) => c.instanceId === cid)
        );
        if (claimableIds.length > 0) {
          primitives.moveCardsToHand(claimableIds, seatIndex, ctx.skillId);
        }
        break;
      }
      case "obtain_judge_card": {
        const judge = event?.judge;
        if (!judge || !judge.cardId) break;
        const stillInLimbo = state.limbo.some(
          (e) => e.card.instanceId === judge.cardId
        );
        if (stillInLimbo) {
          primitives.moveCardsToHand([judge.cardId], seatIndex, ctx.skillId);
          judge.claimed = true;
        }
        break;
      }
      case "add_mark": {
        const who =
          eff.target === "self"
            ? seatIndex
            : eff.target === "chosen_target"
              ? (chosenTargetSeat ?? seatIndex)
              : (event?.seatIndex ?? seatIndex);
        primitives.addMark(who, eff.mark, eff.amount);
        break;
      }
      case "modify_damage": {
        if (event?.damage) {
          event.damage.amount = Math.max(0, event.damage.amount + eff.delta);
        }
        break;
      }
    }
  }
}

/**
 * Compiles a Layer 1 Declarative JSON Skill Spec into a RuntimeSkill executable by the engine.
 * Throws a detailed Zod validation error if invalid — safe for Visual Skill Builder & non-coders!
 */
export function compileDeclarativeSkill(raw: unknown): RuntimeSkill {
  const spec = DeclarativeSkillSchema.parse(raw);

  const skill: RuntimeSkill = {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    tags: spec.tags,
    frequency: spec.frequency ?? null,
    compulsory: spec.compulsory || isCompulsorySkill(spec),
    sourceLayer: "dsl",
    dslSpec: spec,
  };

  if (spec.kind === "passive_modifier" && spec.passiveModifier) {
    const mod = spec.passiveModifier;
    skill.getPassiveModifiers = (_state, seatIndex) => [
      {
        sourceSeat: seatIndex,
        targetSeat: seatIndex,
        type: mod.type,
        value: mod.value,
        expires: "end_of_turn",
      },
    ];
  }

  if (spec.kind === "view_as" && spec.viewAs) {
    const rules = spec.viewAs;
    skill.getViewAsSpecs = ({ state, seatIndex, player, usage }) => {
      const specs: ViewAsSpec[] = [];
      for (const r of rules) {
        if (!r.usages.includes(usage)) continue;
        if (r.outsideOwnTurnOnly && state.activeSeatIndex === seatIndex) {
          continue;
        }
        const candidates: string[] = [];
        if (r.filter.zones.includes("hand")) {
          for (const c of player.hand) {
            if (matchesCardFilter(c, r.filter, isSlashKind, getCardColor)) {
              candidates.push(c.instanceId);
            }
          }
        }
        if (r.filter.zones.includes("equip")) {
          const equips = [
            player.equip.weapon,
            player.equip.armor,
            player.equip.horse_plus,
            player.equip.horse_minus,
          ];
          for (const eq of equips) {
            if (eq && matchesCardFilter(eq, r.filter, isSlashKind, getColorSafe)) {
              candidates.push(eq.instanceId);
            }
          }
        }
        if (candidates.length >= r.cardCount) {
          specs.push({
            skillId: spec.id,
            skillName: spec.name,
            asKind: r.asKind,
            minCards: r.cardCount,
            maxCards: r.cardCount,
            allowedCardIds: candidates,
            description: spec.description,
          });
        }
      }
      return specs;
    };
  }

  if (spec.kind === "trigger" && spec.timing && spec.effects) {
    const cond = spec.condition ?? {};
    const effects = spec.effects;
    skill.timings = [spec.timing];
    skill.canTrigger = ({ state, seatIndex, player, event }) => {
      if (!event || event.timing !== spec.timing) return false;
      if (cond.outsideOwnTurn && state.activeSeatIndex === seatIndex) {
        return false;
      }
      if (cond.isEventTarget) {
        const target = event.damage?.targetSeat ?? event.seatIndex;
        if (target !== seatIndex) return false;
      }
      if (cond.isEventOwner) {
        const owner = event.judge?.seatIndex ?? event.lostFromSeat ?? event.seatIndex;
        if (owner !== seatIndex) return false;
      }
      if (cond.isOtherPlayer && event.seatIndex === seatIndex) {
        return false;
      }
      if (cond.handIsEmpty && player.hand.length !== 0) {
        return false;
      }
      if (cond.hadHandBeforeLoss && !event.hadHandBefore) {
        return false;
      }
      if (cond.eventHasLimboCards) {
        const ids = event.damage?.sourceCardIds ?? [];
        const hasAny = ids.some((cid) =>
          state.limbo.some((e) => e.card.instanceId === cid)
        );
        if (!hasAny) return false;
      }
      if (cond.judgeCardInLimbo) {
        const cid = event.judge?.cardId;
        if (!cid || !state.limbo.some((e) => e.card.instanceId === cid)) {
          return false;
        }
      }
      if (cond.targetHasMark) {
        const target = event.damage?.targetSeat ?? event.seatIndex;
        if (target === undefined) return false;
        if ((state.players[target]?.marks[cond.targetHasMark] ?? 0) <= 0) {
          return false;
        }
      }
      if (cond.switchState) {
        if (getSkillSwitchState(player, spec.id) !== cond.switchState) {
          return false;
        }
      }
      return true;
    };
    skill.onTrigger = (ctx) => {
      runDeclarativeEffects(ctx, effects);
    };
  }

  if (spec.kind === "active" && spec.active) {
    const act = spec.active;
    skill.canActivateInPlayPhase = (state, seatIndex) => {
      const player = state.players[seatIndex];
      const used = player.skillUsesThisPhase[spec.id] ?? 0;
      if (used >= act.maxUsesPerPlayPhase) {
        return {
          usable: false,
          discardCount: act.discardHandCount,
          allowedCardIds: [],
          allowedTargetSeats: [],
          reason: "Đã dùng trong giai đoạn ra bài này",
        };
      }
      if (player.hand.length < act.discardHandCount) {
        return {
          usable: false,
          discardCount: act.discardHandCount,
          allowedCardIds: [],
          allowedTargetSeats: [],
          reason: "Không đủ bài trên tay",
        };
      }
      let targets: number[] = [];
      if (act.targetFilter === "any_alive") {
        targets = state.players.filter((p) => p.alive).map((p) => p.seatIndex);
      } else if (act.targetFilter === "wounded_alive") {
        targets = state.players
          .filter((p) => p.alive && p.hp < p.hpMax)
          .map((p) => p.seatIndex);
      } else if (act.targetFilter === "other_alive") {
        targets = state.players
          .filter((p) => p.alive && p.seatIndex !== seatIndex)
          .map((p) => p.seatIndex);
      }
      const needsTarget = act.targetFilter !== "none";
      return {
        usable: !needsTarget || targets.length > 0,
        discardCount: act.discardHandCount,
        allowedCardIds: player.hand.map((c) => c.instanceId),
        allowedTargetSeats: targets,
        reason:
          needsTarget && targets.length === 0
            ? "Không có mục tiêu hợp lệ"
            : undefined,
      };
    };

    skill.onActivateInPlayPhase = (ctx, input) => {
      if (act.discardHandCount > 0) {
        ctx.primitives.discardCards(
          ctx.seatIndex,
          input.cardIds.slice(0, act.discardHandCount),
          spec.name
        );
      }
      ctx.player.skillUsesThisPhase[spec.id] =
        (ctx.player.skillUsesThisPhase[spec.id] ?? 0) + 1;
      runDeclarativeEffects(ctx, act.effects, input.targetSeats[0]);
    };
  }

  return skill;
}

function getColorSafe(suit: "spade" | "heart" | "club" | "diamond") {
  return getCardColor(suit);
}
