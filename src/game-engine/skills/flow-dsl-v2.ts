import { pickRandom } from "../core/rng";
import type {
  CardColor,
  CardInstance,
  CardKind,
  DamageElement,
  GameState,
  PlayerState,
  ResolutionFrame,
  Suit,
  TempModifier,
  TriggerTiming,
} from "../core/types";
import {
  CARD_DEFINITIONS,
  getAttackRange,
  getCardColor,
  getSeatDistance,
  isSlashKind,
} from "../rules/deck-v1";
import type { CustomCardEffectHook } from "../rules/custom-card-registry";
import {
  matchesCardFilter,
  type RuntimeSkill,
  type SkillPrimitives,
  type SkillRegistry,
  type TriggerEventPayload,
  type ViewAsSpec,
} from "./framework";
import { registerFlowResumeHandler } from "./flow-runtime-hook";
import { getSkillSwitchState, isCompulsorySkill } from "./tag-rules";

/**
 * Dynamic X value expressions for non-coders (no JavaScript needed!)
 */
export interface DynamicNumberExpr {
  source:
    | "const"
    | "self_lost_hp"
    | "self_hp"
    | "self_hp_max"
    | "self_hand_count"
    | "cost_count"
    | "drawn_count"
    | "general_pile_count"
    | "mark_count"
    | "alive_count"
    | "alive_faction_count"
    | "same_faction_count"
    | "damage_amount"
    | "lost_equip_count";
  value?: number; // for "const" or default
  multiplier?: number; // optional multiplier (e.g. lost_equip_count * 2 for Kiêu Cơ)
  offset?: number; // optional +/- adjustment
  min?: number;
  max?: number;
  key?: string; // pileKey or markKey
}

export type TargetSelector =
  | "self"
  | "event_owner"
  | "event_target"
  | "event_source"
  | "chosen_target"
  | "target_0"
  | "target_1"
  | "all_other"
  | "all_same_faction"
  | "all_alive";

export type EventCardGroup =
  | "slash"
  | "basic"
  | "normal_scroll"
  | "delayed_scroll"
  | "equipment"
  | "weapon"
  | "armor"
  | "red"
  | "black";

export interface FlowConditionExpr {
  kind:
    // === 11 Consolidated Parameterized Conditions (Recommended Studio v2) ===
    | "event_card_matches"
    | "event_role"
    | "turn_state"
    | "player_cards_check"
    | "player_hp_check"
    | "target_relation_check"
    | "player_status_check"
    | "judge_result_matches"
    | "cost_card_matches"
    | "compare_dynamic"
    | "interaction_check"
    // === Legacy Conditions (100% Backward Compatible) ===
    | "is_event_owner"
    | "is_event_target"
    | "is_damage_source"
    | "is_other_player"
    | "is_own_turn"
    | "outside_own_turn"
    | "hand_is_empty"
    | "had_hand_before_loss"
    | "event_has_limbo_cards"
    | "judge_card_in_limbo"
    | "event_card_is_scroll"
    | "event_card_is_slash"
    | "lost_equip_gt_zero"
    | "distance_lte_1"
    | "target_in_attack_range"
    | "target_out_attack_range"
    | "target_is_male"
    | "target_is_female"
    | "target_has_equip"
    | "target_has_hand"
    | "self_wounded"
    | "self_full_hp"
    | "self_hp_is_1"
    | "self_has_equip"
    | "self_no_equip"
    | "self_is_chained"
    | "self_is_flipped"
    | "self_faction_smallest"
    | "switch_state_is"
    | "target_has_mark"
    | "has_damage_modifier"
    | "judge_suit_is"
    | "judge_suit_not"
    | "judge_color_is"
    | "pindian_won"
    | "cost_emptied_hand"
    | "cost_card_is_red"
    | "cost_card_is_black"
    | "cost_card_is_equip"
    | "not_cancelled";
  suit?: Suit;
  suits?: Suit[];
  color?: CardColor;
  mark?: string;
  switchState?: "yang" | "yin";
  negate?: boolean;
  // Parameters for 11 consolidated conditions:
  cardGroups?: EventCardGroup[];
  cardKinds?: CardKind[];
  nonConvertedOnly?: boolean;
  multiTargetOnly?: boolean;
  nthSlashInTurn?: number;
  role?: "owner" | "target" | "damage_source" | "other_player" | "same_faction" | "other_faction";
  turnScope?:
    | "own"
    | "outside"
    | "used_4_suits_or_3_types"
    | "same_color_or_none";
  subject?: "self" | "target" | "owner";
  cardsState?:
    | "empty_hand"
    | "has_hand"
    | "has_equip"
    | "no_equip"
    | "lost_equip"
    | "had_hand_before_loss"
    | "hand_gt_other"
    | "hand_lt_other";
  hpState?: "wounded" | "full" | "hp_is_1" | "hp_lte" | "hp_gte";
  value?: number;
  relation?:
    | "male"
    | "female"
    | "diff_gender"
    | "same_gender"
    | "dist_lte_1"
    | "in_range"
    | "out_range"
    | "same_faction"
    | "other_faction";
  statusCheck?:
    | "chained"
    | "flipped"
    | "smallest_faction"
    | "has_damage_mod"
    | "switch_yang"
    | "switch_yin"
    | "has_mark";
  judgeCheck?: "red" | "black" | "spade" | "heart" | "club" | "diamond" | "in_limbo";
  costCheck?:
    | "red"
    | "black"
    | "equip"
    | "basic"
    | "scroll"
    | "spade"
    | "heart"
    | "club"
    | "diamond"
    | "emptied_hand";
  left?: DynamicNumberExpr;
  operator?: ">" | ">=" | "=" | "<=" | "<";
  rightValue?: number;
  interaction?: "pindian_won" | "not_cancelled" | "has_limbo_cards" | "slash_dodged";
}

export type LegacyTargetFilter =
  | "none"
  | "any_alive"
  | "wounded_alive"
  | "other_alive"
  | "same_faction"
  | "other_faction"
  | "in_distance_1";

/**
 * Composable Target Filter covering ALL QC 2026 + Expansion / OL / Mobile / 10th-Anniversary targeting rules!
 */
export interface TargetFilterSpec {
  scope: "none" | "other_alive" | "any_alive" | "self";
  minTargets?: number;
  maxTargets?: number;
  gender?: "any" | "male" | "female" | "same_as_self" | "diff_from_self";
  range?:
    | "any"
    | "dist_lte_1"
    | "dist_gt_1"
    | "in_attack_range"
    | "out_attack_range"
    | "target_can_reach_self";
  hp?:
    | "any"
    | "wounded"
    | "full_hp"
    | "hp_gt_self"
    | "hp_gte_self"
    | "hp_lt_self"
    | "hp_lte_self"
    | "hp_highest"
    | "hp_lowest";
  faction?:
    | "any"
    | "same_faction"
    | "other_faction"
    | "unrevealed"
    | "revealed_any"
    | "revealed_both"
    | "careerist";
  cards?:
    | "any"
    | "has_hand"
    | "no_hand"
    | "has_any_card"
    | "has_equip"
    | "has_empty_equip"
    | "hand_gt_self"
    | "hand_lt_self"
    | "hand_highest";
  status?: "any" | "chained" | "unchained" | "flipped" | "not_flipped";
  hasMark?: string;
}

/**
 * Universal Active Skill Cost Spec (cards + HP + flip/chain/hide/mark)
 */
export interface ActiveCostSpec {
  /** How selected cards are spent: discard, give directly to chosen target, show, put on general, or recast */
  cardAction?: "discard" | "give_to_target" | "show" | "put_on_general" | "recast";
  zones?: Array<"hand" | "equip">;
  minCards?: number;
  maxCards?: number;
  allHand?: boolean;
  color?: CardColor;
  suits?: Suit[];
  cardCategory?: "basic" | "scroll" | "equipment" | "weapon" | "slash";
  multiCardRule?: "any" | "same_suit" | "diff_suit" | "same_color" | "diff_color";
  pileKey?: string;
  pileLabel?: string;
  /** Non-card costs (can combine with card costs, e.g. Hoàng Cái Khổ Nhục = discard 1 + lose 1 HP!) */
  loseHp?: number;
  loseMaxHp?: number;
  flipOver?: boolean;
  chainSelf?: boolean;
  hideGeneral?: "primary" | "deputy";
  spendMark?: { mark: string; amount: number };
}

export type ConditionLogic = "all" | "any";
export type StepExecutionMode = "all" | "choose_one";

export interface FlowStepBase {
  /** Optional button/summary label when stepMode === "choose_one" (OR) */
  optionLabel?: string;
  /** Optional per-step condition(s) — skips this step if false without blocking trigger */
  when?: FlowConditionExpr[];
  /** How `when` conditions are combined: "all" (AND, default) or "any" (OR) */
  whenLogic?: ConditionLogic;
}

export type FlowStepBody =
  | {
      op: "draw";
      target: TargetSelector;
      amount: DynamicNumberExpr;
      fromBottom?: boolean;
    }
  | {
      op: "recover_hp";
      target: TargetSelector;
      amount: DynamicNumberExpr;
    }
  | {
      op: "lose_hp";
      target: TargetSelector;
      amount: DynamicNumberExpr;
    }
  | {
      op: "change_max_hp";
      target: TargetSelector;
      delta: number;
    }
  | {
      op: "deal_damage";
      source?: "self" | "event_source";
      target: TargetSelector;
      amount: DynamicNumberExpr;
      element?: DamageElement;
    }
  | {
      op: "modify_damage";
      delta?: number;
      useDamageModifier?: boolean;
      prevent?: boolean;
    }
  | {
      op: "discard_cards";
      target: TargetSelector;
      amount: DynamicNumberExpr;
      all?: boolean;
    }
  | { op: "obtain_damage_cards" }
  | { op: "obtain_judge_card" }
  | { op: "steal_random_hand"; target: TargetSelector }
  | {
      op: "distribute_cards";
      source: "drawn" | "hand";
      promptMessage?: string;
    }
  | {
      op: "start_judge";
      target: TargetSelector;
      reason?: string;
    }
  | {
      op: "prompt_modify_judge";
      color?: CardColor;
    }
  | {
      op: "start_scry";
      amount: DynamicNumberExpr;
      reason?: string;
    }
  | {
      op: "start_pindian";
      target: TargetSelector;
      reason?: string;
    }
  | {
      op: "pick_target";
      filter:
        | "other_alive"
        | "any_alive"
        | "wounded_alive"
        | "same_faction"
        | "other_faction"
        | "in_distance_1";
      targetSpec?: TargetFilterSpec;
      minTargets?: number;
      maxTargets?: number;
      message?: string;
    }
  | { op: "steal_equip"; target: TargetSelector }
  | { op: "discard_zone_card"; target: TargetSelector; zone?: "any" | "hand" | "equip" }
  | { op: "draw_up_to"; target: TargetSelector; amount: DynamicNumberExpr }
  | { op: "recast_cards"; amount: DynamicNumberExpr }
  | {
      op: "gain_marker";
      target: TargetSelector;
      marker: "am_duong_ngu" | "chau_lien" | "tien_phong";
    }
  | { op: "toggle_switch_state" }
  | { op: "unrespondable_slash" }
  | { op: "flip_over"; target: TargetSelector }
  | { op: "set_chained"; target: TargetSelector; chained: boolean }
  | { op: "hide_general"; target: TargetSelector; slot: "primary" | "deputy" }
  | {
      op: "skip_phase";
      target: TargetSelector;
      phase: "judge" | "draw" | "play" | "discard";
    }
  | { op: "grant_extra_turn"; target: TargetSelector }
  | {
      op: "put_on_general_pile";
      pileKey: string;
      label: string;
      visibility?: "public" | "private";
    }
  | { op: "swap_hands"; target: TargetSelector }
  | {
      op: "virtual_use";
      asKind: CardKind;
      actor?: "self" | "target_0";
      target: TargetSelector;
    }
  | {
      op: "add_mark";
      target: TargetSelector;
      mark: string;
      amount: number;
    }
  | { op: "remove_all_marks"; target: TargetSelector; mark: string }
  | {
      op: "add_temp_modifier";
      target: TargetSelector;
      modType: TempModifier["type"];
      value: number;
      expires: TempModifier["expires"];
      againstSelf?: boolean;
      cardKind?: CardKind | "slash_any";
    }
  | {
      op: "disable_skills";
      target: TargetSelector;
      expires?: "end_of_turn" | "end_of_round";
    }
  | {
      op: "remove_general_skills";
      target: TargetSelector;
      slot: "primary" | "deputy";
    }
  | {
      op: "if_else";
      conditions: FlowConditionExpr[];
      conditionLogic?: ConditionLogic;
      thenSteps: FlowStep[];
      elseSteps?: FlowStep[];
    }
  | {
      op: "choose_option";
      chooser: "self" | "event_source" | "event_target" | "chosen_target";
      message?: string;
      options: Array<{
        id: string;
        label: string;
        description?: string;
        conditions?: FlowConditionExpr[];
        conditionLogic?: ConditionLogic;
        steps: FlowStep[];
      }>;
    }
  | {
      op: "random_branch";
      branches: Array<{
        label: string;
        steps: FlowStep[];
      }>;
    }
  | {
      op: "repeat_steps";
      /** 1-indexed start step N in the root step list */
      fromStep: number;
      /** Non-negative offset X: repeats steps [N .. N + X] inclusive */
      span: number;
      /** Ask player before repeating each iteration (e.g. Lạc Thần) */
      askConfirm?: boolean;
      confirmMessage?: string;
      /** Hard safety limit (default 20, max 30) */
      maxIterations?: number;
    }
  | {
      /** Interactive cost payment step (e.g. discard 1 card at phase_draw_end for [Khỏa Y]) */
      op: "pay_cost_interactive";
      cost: ActiveCostSpec;
      label?: string;
    };

export type FlowStep = FlowStepBody & FlowStepBase;

export interface FlowViewAsRule {
  asKind: CardKind;
  usages: Array<
    "play_phase" | "respond_dodge" | "respond_slash" | "respond_dying"
  >;
  outsideOwnTurnOnly?: boolean;
  cardCount: number;
  sameSuitOnly?: boolean;
  filter: {
    color?: CardColor;
    suits?: Suit[];
    kinds?: string[];
    isSlash?: boolean;
    zones: Array<"hand" | "equip">;
  };
}

export interface FlowSkillSpecV2 {
  version: 2;
  id: string;
  name: string;
  description: string;
  tags: string[];
  frequency?: string | null;
  compulsory?: boolean;

  /** Supports combining multiple mechanics on ONE skill (e.g. Từ Vinh Hung Hoạch = Active + 2 Triggers!) */
  triggers?: Array<{
    timings: TriggerTiming[];
    compulsory?: boolean;
    /**
     * For after_damage_taken / after_damage_dealt:
     * - false (default): triggers ONCE per damage instance (even when taking 2+ damage, e.g. Gian Hùng, Phóng Trục, Cương Liệt).
     * - true: triggers ONCE PER 1 DAMAGE POINT (2 damage -> triggers 2 times, e.g. Di Kế, Cuồng Cốt).
     */
    perDamagePoint?: boolean;
    conditions: FlowConditionExpr[];
    conditionLogic?: ConditionLogic;
    /** Optional interactive activation cost (e.g. discard 1 card at phase_draw_end for [Khỏa Y]) */
    cost?: ActiveCostSpec;
    stepMode?: StepExecutionMode;
    steps: FlowStep[];
  }>;

  active?: {
    /** When omitted or "play_phase", runs as a Play-Phase button; when set to another TriggerTiming (e.g. phase_draw_end / phase_discard_start), fires interactively at that timing! */
    activationTiming?: "play_phase" | TriggerTiming;
    maxUsesPerPlayPhase: number;
    discardCount: number;
    cost?: ActiveCostSpec;
    conditions?: FlowConditionExpr[];
    conditionLogic?: ConditionLogic;
    targetFilter:
      | "none"
      | "any_alive"
      | "wounded_alive"
      | "other_alive"
      | "same_faction"
      | "other_faction";
    targetSpec?: TargetFilterSpec;
    stepMode?: StepExecutionMode;
    steps: FlowStep[];
  };

  viewAs?: FlowViewAsRule[];

  passiveModifiers?: Array<{
    type: TempModifier["type"];
    value: number;
    cardKind?: CardKind | "slash_any";
    cardColor?: CardColor;
  }>;
}

export interface FlowCardEffectSpecV2 {
  version: 2;
  targetScope:
    | "self"
    | "other_alive"
    | "other_in_range"
    | "all_other_alive"
    | "all_alive";
  steps: FlowStep[];
}

export function resolveDynamicNumber(
  expr: DynamicNumberExpr,
  state: GameState,
  seatIndex: number,
  vars: Record<string, unknown>,
  event?: TriggerEventPayload
): number {
  const self = state.players[seatIndex];
  let base = 0;

  switch (expr.source) {
    case "const":
      base = expr.value ?? 1;
      break;
    case "self_lost_hp":
      base = Math.max(0, (self?.hpMax ?? 0) - (self?.hp ?? 0));
      break;
    case "self_hp":
      base = Math.max(0, self?.hp ?? 0);
      break;
    case "self_hp_max":
      base = Math.max(1, self?.hpMax ?? 1);
      break;
    case "self_hand_count":
      base = self?.hand.length ?? 0;
      break;
    case "cost_count":
      base = Array.isArray(vars.$cost) ? vars.$cost.length : 0;
      break;
    case "drawn_count":
      base = Array.isArray(vars.$drawn) ? vars.$drawn.length : 0;
      break;
    case "general_pile_count":
      base = expr.key ? (self?.specialPiles[expr.key]?.length ?? 0) : 0;
      break;
    case "mark_count":
      base = expr.key ? (self?.marks[expr.key] ?? 0) : 0;
      break;
    case "alive_count":
      base = state.players.filter((p) => p.alive).length;
      break;
    case "alive_faction_count": {
      const factions = new Set<string>();
      for (const p of state.players) {
        if (!p.alive || p.faction === "hidden") continue;
        if (p.faction === "careerist") factions.add(`careerist_${p.seatIndex}`);
        else factions.add(p.faction);
      }
      base = Math.max(1, factions.size);
      break;
    }
    case "same_faction_count":
      base = state.players.filter(
        (p) =>
          p.alive &&
          self &&
          self.faction !== "hidden" &&
          p.faction === self.faction
      ).length;
      break;
    case "damage_amount":
      base = event?.damage?.amount ?? 1;
      break;
    case "lost_equip_count":
      base = Math.max(1, event?.lostEquipCount ?? 1);
      break;
  }

  let res = base * (expr.multiplier ?? 1) + (expr.offset ?? 0);
  if (expr.min !== undefined) res = Math.max(expr.min, res);
  if (expr.max !== undefined) res = Math.min(expr.max, res);
  return Math.floor(res);
}

function resolveTargetSeats(
  selector: TargetSelector,
  state: GameState,
  seatIndex: number,
  vars: Record<string, unknown>,
  event?: TriggerEventPayload
): number[] {
  const self = state.players[seatIndex];
  const chosen = Array.isArray(vars.$targets) ? (vars.$targets as number[]) : [];

  switch (selector) {
    case "self":
      return [seatIndex];
    case "event_owner": {
      const s = event?.judge?.seatIndex ?? event?.lostFromSeat ?? event?.seatIndex;
      return s !== undefined ? [s] : [];
    }
    case "event_target": {
      if (event?.damage?.targetSeat !== undefined) {
        return [event.damage.targetSeat];
      }
      if (event?.targetSeat !== undefined) {
        return [event.targetSeat];
      }
      if (Array.isArray(event?.targetSeats) && event.targetSeats.length > 0) {
        return event.targetSeats.filter((t) => state.players[t]?.alive);
      }
      return event?.seatIndex !== undefined ? [event.seatIndex] : [];
    }
    case "event_source": {
      const s = event?.damage?.sourceSeat;
      return s !== null && s !== undefined ? [s] : [];
    }
    case "chosen_target":
      return chosen.length > 0 ? chosen : [];
    case "target_0":
      return chosen[0] !== undefined ? [chosen[0]] : [];
    case "target_1":
      return chosen[1] !== undefined ? [chosen[1]] : [];
    case "all_other":
      return state.players
        .filter((p) => p.alive && p.seatIndex !== seatIndex)
        .map((p) => p.seatIndex);
    case "all_same_faction":
      return state.players
        .filter(
          (p) =>
            p.alive &&
            (p.seatIndex === seatIndex ||
              (self.faction !== "hidden" && p.faction === self.faction))
        )
        .map((p) => p.seatIndex);
    case "all_alive":
      return state.players.filter((p) => p.alive).map((p) => p.seatIndex);
  }
}

export function getPlayerEffectiveGender(
  player: PlayerState
): "male" | "female" | "unknown" {
  if (player.primary?.revealed && player.primary.gender && player.primary.gender !== "unknown") {
    return player.primary.gender;
  }
  if (player.deputy?.revealed && player.deputy.gender && player.deputy.gender !== "unknown") {
    return player.deputy.gender;
  }
  return player.primary?.gender ?? player.deputy?.gender ?? "unknown";
}

function getPlayerEquipCards(player: PlayerState): CardInstance[] {
  return [
    player.equip.weapon,
    player.equip.armor,
    player.equip.horse_plus,
    player.equip.horse_minus,
    player.equip.treasure,
  ].filter((c): c is CardInstance => Boolean(c));
}

export function legacyTargetFilterToSpec(
  legacy?: LegacyTargetFilter
): TargetFilterSpec {
  switch (legacy) {
    case "any_alive":
      return { scope: "any_alive", minTargets: 1, maxTargets: 1 };
    case "wounded_alive":
      return { scope: "any_alive", hp: "wounded", minTargets: 1, maxTargets: 1 };
    case "other_alive":
      return { scope: "other_alive", minTargets: 1, maxTargets: 1 };
    case "same_faction":
      return { scope: "any_alive", faction: "same_faction", minTargets: 1, maxTargets: 1 };
    case "other_faction":
      return { scope: "other_alive", faction: "other_faction", minTargets: 1, maxTargets: 1 };
    case "in_distance_1":
      return { scope: "other_alive", range: "dist_lte_1", minTargets: 1, maxTargets: 1 };
    default:
      return { scope: "none", minTargets: 0, maxTargets: 0 };
  }
}

export function resolveTargetFilterCandidates(
  state: GameState,
  seatIndex: number,
  spec: TargetFilterSpec
): number[] {
  if (spec.scope === "none") return [];
  const self = state.players[seatIndex];
  if (!self) return [];
  if (spec.scope === "self") return self.alive ? [seatIndex] : [];

  const alive = state.players.filter((p) => p.alive);
  const maxHp = Math.max(...alive.map((p) => p.hp), 0);
  const minHp = Math.min(...alive.map((p) => p.hp), 99);
  const maxHand = Math.max(...alive.map((p) => p.hand.length), 0);
  const selfGender = getPlayerEffectiveGender(self);
  const selfAttackRange = getAttackRange(state, seatIndex);

  return alive
    .filter((p) => {
      if (spec.scope === "other_alive" && p.seatIndex === seatIndex) return false;

      if (spec.gender && spec.gender !== "any") {
        const g = getPlayerEffectiveGender(p);
        if (spec.gender === "male" && g !== "male") return false;
        if (spec.gender === "female" && g !== "female") return false;
        if (spec.gender === "same_as_self" && (g === "unknown" || g !== selfGender)) return false;
        if (spec.gender === "diff_from_self" && (g === "unknown" || selfGender === "unknown" || g === selfGender)) return false;
      }

      if (spec.range && spec.range !== "any") {
        const dist = getSeatDistance(state, seatIndex, p.seatIndex);
        if (spec.range === "dist_lte_1" && (p.seatIndex === seatIndex || dist > 1)) return false;
        if (spec.range === "dist_gt_1" && dist <= 1) return false;
        if (spec.range === "in_attack_range" && (p.seatIndex === seatIndex || dist > selfAttackRange)) return false;
        if (spec.range === "out_attack_range" && (p.seatIndex === seatIndex || dist <= selfAttackRange)) return false;
        if (spec.range === "target_can_reach_self") {
          const revDist = getSeatDistance(state, p.seatIndex, seatIndex);
          const theirRange = getAttackRange(state, p.seatIndex);
          if (p.seatIndex === seatIndex || revDist > theirRange) return false;
        }
      }

      if (spec.hp && spec.hp !== "any") {
        if (spec.hp === "wounded" && p.hp >= p.hpMax) return false;
        if (spec.hp === "full_hp" && p.hp < p.hpMax) return false;
        if (spec.hp === "hp_gt_self" && p.hp <= self.hp) return false;
        if (spec.hp === "hp_gte_self" && p.hp < self.hp) return false;
        if (spec.hp === "hp_lt_self" && p.hp >= self.hp) return false;
        if (spec.hp === "hp_lte_self" && p.hp > self.hp) return false;
        if (spec.hp === "hp_highest" && p.hp < maxHp) return false;
        if (spec.hp === "hp_lowest" && p.hp > minHp) return false;
      }

      if (spec.faction && spec.faction !== "any") {
        const revealedCount =
          (p.primary?.revealed ? 1 : 0) + (p.deputy?.revealed ? 1 : 0);
        if (spec.faction === "same_faction") {
          const same =
            p.seatIndex === seatIndex ||
            (self.faction !== "hidden" &&
              self.faction !== "careerist" &&
              p.faction === self.faction);
          if (!same) return false;
        }
        if (spec.faction === "other_faction") {
          if (p.seatIndex === seatIndex) return false;
          if (
            self.faction !== "hidden" &&
            self.faction !== "careerist" &&
            p.faction === self.faction
          ) {
            return false;
          }
        }
        if (spec.faction === "unrevealed" && p.faction !== "hidden") return false;
        if (spec.faction === "revealed_any" && revealedCount === 0) return false;
        if (spec.faction === "revealed_both" && revealedCount < 2) return false;
        if (spec.faction === "careerist" && p.faction !== "careerist") return false;
      }

      if (spec.cards && spec.cards !== "any") {
        const eqCount = getPlayerEquipCards(p).length;
        if (spec.cards === "has_hand" && p.hand.length === 0) return false;
        if (spec.cards === "no_hand" && p.hand.length > 0) return false;
        if (spec.cards === "has_any_card" && p.hand.length + eqCount === 0) return false;
        if (spec.cards === "has_equip" && eqCount === 0) return false;
        if (spec.cards === "has_empty_equip" && eqCount >= 4) return false;
        if (spec.cards === "hand_gt_self" && p.hand.length <= self.hand.length) return false;
        if (spec.cards === "hand_lt_self" && p.hand.length >= self.hand.length) return false;
        if (spec.cards === "hand_highest" && p.hand.length < maxHand) return false;
      }

      if (spec.status && spec.status !== "any") {
        if (spec.status === "chained" && !p.chained) return false;
        if (spec.status === "unchained" && p.chained) return false;
        if (spec.status === "flipped" && !p.flippedOver) return false;
        if (spec.status === "not_flipped" && p.flippedOver) return false;
      }

      if (spec.hasMark && (p.marks[spec.hasMark] ?? 0) <= 0) return false;

      return true;
    })
    .map((p) => p.seatIndex);
}

function matchesActiveCostCard(
  card: CardInstance,
  cost: ActiveCostSpec
): boolean {
  if (cost.color && getCardColor(card.suit) !== cost.color) return false;
  if (cost.suits && cost.suits.length > 0 && !cost.suits.includes(card.suit)) {
    return false;
  }
  if (cost.cardCategory) {
    const def = CARD_DEFINITIONS[card.kind];
    if (cost.cardCategory === "slash" && !isSlashKind(card.kind)) return false;
    if (cost.cardCategory === "weapon" && def?.equipSlot !== "weapon") return false;
    if (
      (cost.cardCategory === "basic" ||
        cost.cardCategory === "scroll" ||
        cost.cardCategory === "equipment") &&
      def?.category !== cost.cardCategory
    ) {
      return false;
    }
  }
  return true;
}

function hasValidMultiCardSubset(
  cards: CardInstance[],
  minCards: number,
  rule?: ActiveCostSpec["multiCardRule"]
): boolean {
  if (cards.length < minCards) return false;
  if (minCards < 2 || !rule || rule === "any") return true;
  if (rule === "same_suit") {
    const counts = new Map<Suit, number>();
    for (const c of cards) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1);
    return Array.from(counts.values()).some((n) => n >= minCards);
  }
  if (rule === "diff_suit") {
    return new Set(cards.map((c) => c.suit)).size >= minCards;
  }
  if (rule === "same_color") {
    let red = 0;
    let black = 0;
    for (const c of cards) {
      if (getCardColor(c.suit) === "red") red += 1;
      else black += 1;
    }
    return red >= minCards || black >= minCards;
  }
  if (rule === "diff_color") {
    const colors = new Set(cards.map((c) => getCardColor(c.suit)));
    return colors.size >= 2;
  }
  return true;
}

export function evaluateFlowConditions(
  conditions: FlowConditionExpr[],
  state: GameState,
  seatIndex: number,
  skillId: string,
  vars: Record<string, unknown>,
  event?: TriggerEventPayload,
  logic: ConditionLogic = "all"
): boolean {
  const player = state.players[seatIndex];
  if (!player) return false;
  if (conditions.length === 0) return true;

  for (const cond of conditions) {
    let ok = true;
    switch (cond.kind) {
      case "is_event_owner": {
        const owner = event?.judge?.seatIndex ?? event?.lostFromSeat ?? event?.seatIndex;
        ok = owner === seatIndex;
        break;
      }
      case "is_event_target": {
        const target = event?.damage?.targetSeat ?? event?.targetSeat ?? event?.seatIndex;
        ok = target === seatIndex;
        break;
      }
      case "is_damage_source":
        ok =
          event?.damage?.sourceSeat === seatIndex &&
          event.damage.targetSeat !== seatIndex;
        break;
      case "is_other_player": {
        const who = event?.seatIndex ?? event?.damage?.targetSeat;
        ok = who !== undefined && who !== seatIndex;
        break;
      }
      case "is_own_turn":
        ok = state.activeSeatIndex === seatIndex;
        break;
      case "outside_own_turn":
        ok = state.activeSeatIndex !== seatIndex;
        break;
      case "hand_is_empty":
        ok = player.hand.length === 0;
        break;
      case "had_hand_before_loss":
        ok = Boolean(event?.hadHandBefore);
        break;
      case "event_has_limbo_cards": {
        const ids = event?.damage?.sourceCardIds ?? [];
        ok = ids.some(
          (cid) =>
            state.limbo.some((e) => e.card.instanceId === cid) ||
            state.discardPile.some((c) => c.instanceId === cid)
        );
        break;
      }
      case "judge_card_in_limbo": {
        const cid = event?.judge?.cardId;
        ok = Boolean(cid && state.limbo.some((e) => e.card.instanceId === cid));
        break;
      }
      case "event_card_is_scroll":
        ok = Boolean(
          event?.virtualKind &&
            CARD_DEFINITIONS[event.virtualKind]?.category === "scroll"
        );
        break;
      case "event_card_is_slash":
        ok = Boolean(event?.virtualKind && isSlashKind(event.virtualKind));
        break;
      case "lost_equip_gt_zero":
        ok = (event?.lostEquipCount ?? 0) > 0;
        break;
      case "distance_lte_1": {
        const tgt = event?.damage?.targetSeat ?? event?.targetSeat;
        ok =
          tgt !== undefined &&
          tgt !== seatIndex &&
          getSeatDistance(state, seatIndex, tgt) <= 1;
        break;
      }
      case "target_in_attack_range": {
        const tgt =
          event?.damage?.targetSeat ??
          event?.targetSeat ??
          (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
        ok =
          tgt !== undefined &&
          tgt !== seatIndex &&
          getSeatDistance(state, seatIndex, tgt) <= getAttackRange(state, seatIndex);
        break;
      }
      case "target_out_attack_range": {
        const tgt =
          event?.damage?.targetSeat ??
          event?.targetSeat ??
          (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
        ok =
          tgt !== undefined &&
          tgt !== seatIndex &&
          getSeatDistance(state, seatIndex, tgt) > getAttackRange(state, seatIndex);
        break;
      }
      case "target_is_male": {
        const tgt =
          event?.damage?.targetSeat ??
          event?.targetSeat ??
          (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
        ok = Boolean(
          tgt !== undefined &&
            state.players[tgt] &&
            getPlayerEffectiveGender(state.players[tgt]) === "male"
        );
        break;
      }
      case "target_is_female": {
        const tgt =
          event?.damage?.targetSeat ??
          event?.targetSeat ??
          (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
        ok = Boolean(
          tgt !== undefined &&
            state.players[tgt] &&
            getPlayerEffectiveGender(state.players[tgt]) === "female"
        );
        break;
      }
      case "target_has_equip": {
        const tgt =
          event?.damage?.targetSeat ??
          event?.targetSeat ??
          (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
        ok = Boolean(
          tgt !== undefined &&
            state.players[tgt] &&
            getPlayerEquipCards(state.players[tgt]).length > 0
        );
        break;
      }
      case "target_has_hand": {
        const tgt =
          event?.damage?.targetSeat ??
          event?.targetSeat ??
          (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
        ok = Boolean(
          tgt !== undefined &&
            state.players[tgt] &&
            state.players[tgt].hand.length > 0
        );
        break;
      }
      case "self_wounded":
        ok = player.hp < player.hpMax;
        break;
      case "self_full_hp":
        ok = player.hp >= player.hpMax;
        break;
      case "self_hp_is_1":
        ok = player.hp === 1;
        break;
      case "self_has_equip":
        ok = getPlayerEquipCards(player).length > 0;
        break;
      case "self_no_equip":
        ok = getPlayerEquipCards(player).length === 0;
        break;
      case "self_is_chained":
        ok = Boolean(player.chained);
        break;
      case "self_is_flipped":
        ok = Boolean(player.flippedOver);
        break;
      case "self_faction_smallest": {
        if (player.faction === "hidden") {
          ok = false;
        } else {
          const counts = new Map<string, number>();
          for (const p of state.players) {
            if (p.alive && p.faction !== "hidden") {
              counts.set(p.faction, (counts.get(p.faction) ?? 0) + 1);
            }
          }
          const myCount = counts.get(player.faction) ?? 1;
          ok = Array.from(counts.values()).every((n) => myCount <= n);
        }
        break;
      }
      case "switch_state_is":
        ok = getSkillSwitchState(player, skillId) === (cond.switchState ?? "yang");
        break;
      case "target_has_mark": {
        const target = event?.damage?.targetSeat ?? event?.seatIndex;
        ok = Boolean(
          cond.mark &&
            target !== undefined &&
            (state.players[target]?.marks[cond.mark] ?? 0) > 0
        );
        break;
      }
      case "has_damage_modifier":
        ok = state.modifiers.some(
          (m) => m.type === "damage_delta" && m.sourceSeat === seatIndex && m.value > 0
        );
        break;
      case "judge_suit_is": {
        const j = vars.$judge as { suit?: Suit } | undefined;
        ok = Boolean(j?.suit && j.suit === cond.suit);
        break;
      }
      case "judge_suit_not": {
        const j = vars.$judge as { suit?: Suit } | undefined;
        ok = Boolean(j?.suit && j.suit !== cond.suit);
        break;
      }
      case "judge_color_is": {
        const j = vars.$judge as { color?: CardColor } | undefined;
        ok = Boolean(j?.color && j.color === cond.color);
        break;
      }
      case "pindian_won": {
        const pd = vars.$pindian as { won?: boolean } | undefined;
        ok = Boolean(pd?.won);
        break;
      }
      case "cost_emptied_hand":
        ok = Boolean(vars.$cost_emptied_hand);
        break;
      case "cost_card_is_red": {
        const cids = Array.isArray(vars.$cost) ? (vars.$cost as string[]) : [];
        ok = cids.some((cid) => {
          const c = state.allCardsById[cid];
          return Boolean(c && getCardColor(c.suit) === "red");
        });
        break;
      }
      case "cost_card_is_black": {
        const cids = Array.isArray(vars.$cost) ? (vars.$cost as string[]) : [];
        ok = cids.some((cid) => {
          const c = state.allCardsById[cid];
          return Boolean(c && getCardColor(c.suit) === "black");
        });
        break;
      }
      case "cost_card_is_equip": {
        const cids = Array.isArray(vars.$cost) ? (vars.$cost as string[]) : [];
        ok = cids.some((cid) => {
          const c = state.allCardsById[cid];
          return Boolean(c && CARD_DEFINITIONS[c.kind]?.category === "equipment");
        });
        break;
      }
      case "not_cancelled":
        ok = !vars.$cancelled;
        break;

      // === 11 Consolidated Parameterized Conditions ===
      case "event_card_matches": {
        if (cond.nonConvertedOnly && event?.viaSkillId) {
          ok = false;
          break;
        }
        if (cond.multiTargetOnly && (event?.targetSeats?.length ?? 0) < 2) {
          ok = false;
          break;
        }
        if (cond.nthSlashInTurn !== undefined && player.slashUsedThisTurn !== cond.nthSlashInTurn) {
          ok = false;
          break;
        }
        const sourceIds = [
          ...(event?.cardIds ?? []),
          ...(event?.damage?.sourceCardIds ?? []),
        ];
        const eventCards: Array<{ kind: CardKind; suit?: Suit }> = sourceIds
          .map((cid) => state.allCardsById[cid])
          .filter((c): c is CardInstance => Boolean(c))
          .map((c) => ({ kind: c.kind, suit: c.suit }));
        if (event?.virtualKind) {
          const singleSuit = eventCards.length === 1 ? eventCards[0].suit : undefined;
          eventCards.unshift({ kind: event.virtualKind, suit: singleSuit });
        }
        if (eventCards.length === 0) {
          ok = false;
          break;
        }
        const hasGroupFilter = (cond.cardGroups?.length ?? 0) > 0;
        const hasKindFilter = (cond.cardKinds?.length ?? 0) > 0;
        const hasSuitFilter = (cond.suits?.length ?? 0) > 0;
        if (!hasGroupFilter && !hasKindFilter && !hasSuitFilter) {
          ok = true;
          break;
        }
        ok = eventCards.some((ec) => {
          const def = CARD_DEFINITIONS[ec.kind];
          if (hasKindFilter && cond.cardKinds!.includes(ec.kind)) return true;
          if (hasSuitFilter && ec.suit && cond.suits!.includes(ec.suit)) return true;
          if (hasGroupFilter) {
            for (const g of cond.cardGroups!) {
              if (g === "slash" && isSlashKind(ec.kind)) return true;
              if (g === "basic" && def?.category === "basic") return true;
              if (g === "normal_scroll" && def?.category === "scroll" && !def.isDelayedScroll) return true;
              if (g === "delayed_scroll" && def?.category === "scroll" && Boolean(def.isDelayedScroll)) return true;
              if (g === "equipment" && def?.category === "equipment") return true;
              if (g === "weapon" && def?.equipSlot === "weapon") return true;
              if (g === "armor" && def?.equipSlot === "armor") return true;
              if (g === "red" && ec.suit && getCardColor(ec.suit) === "red") return true;
              if (g === "black" && ec.suit && getCardColor(ec.suit) === "black") return true;
            }
          }
          return false;
        });
        break;
      }

      case "event_role": {
        const role = cond.role ?? "owner";
        if (role === "owner") {
          const owner = event?.judge?.seatIndex ?? event?.lostFromSeat ?? event?.seatIndex;
          ok = owner === seatIndex;
        } else if (role === "target") {
          const target = event?.damage?.targetSeat ?? event?.targetSeat ?? event?.seatIndex;
          ok = target === seatIndex;
        } else if (role === "damage_source") {
          ok = event?.damage?.sourceSeat === seatIndex && event.damage.targetSeat !== seatIndex;
        } else if (role === "other_player") {
          const who = event?.seatIndex ?? event?.damage?.targetSeat;
          ok = who !== undefined && who !== seatIndex;
        } else if (role === "same_faction" || role === "other_faction") {
          const who = event?.seatIndex ?? event?.damage?.targetSeat;
          const other = who !== undefined ? state.players[who] : undefined;
          const isSame = Boolean(
            other &&
              player.faction !== "hidden" &&
              player.faction !== "careerist" &&
              other.faction === player.faction
          );
          ok = role === "same_faction" ? isSame : Boolean(other && other.seatIndex !== seatIndex && !isSame);
        }
        break;
      }

      case "turn_state": {
        const scope = cond.turnScope ?? "own";
        if (scope === "used_4_suits_or_3_types") {
          const pSelf = state.players[seatIndex];
          ok =
            (pSelf?.suitsUsedThisTurn?.length ?? 0) >= 4 ||
            (pSelf?.categoriesUsedThisTurn?.length ?? 0) >= 3;
        } else if (scope === "same_color_or_none") {
          const pSelf = state.players[seatIndex];
          ok = (pSelf?.colorsUsedThisTurn?.length ?? 0) <= 1;
        } else {
          ok =
            scope === "own"
              ? state.activeSeatIndex === seatIndex
              : state.activeSeatIndex !== seatIndex;
        }
        break;
      }

      case "player_cards_check": {
        const subj = cond.subject ?? "self";
        const subjSeat =
          subj === "self"
            ? seatIndex
            : subj === "owner"
              ? (event?.seatIndex ?? seatIndex)
              : (event?.damage?.targetSeat ?? event?.targetSeat ?? (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : seatIndex));
        const sp = state.players[subjSeat];
        const st = cond.cardsState ?? "has_hand";
        if (!sp) {
          ok = false;
        } else if (st === "empty_hand") {
          ok = sp.hand.length === 0;
        } else if (st === "has_hand") {
          ok = sp.hand.length > 0;
        } else if (st === "has_equip") {
          ok = getPlayerEquipCards(sp).length > 0;
        } else if (st === "no_equip") {
          ok = getPlayerEquipCards(sp).length === 0;
        } else if (st === "lost_equip") {
          ok = (event?.lostEquipCount ?? 0) > 0;
        } else if (st === "had_hand_before_loss") {
          ok = Boolean(event?.hadHandBefore);
        } else if (st === "hand_gt_other") {
          const otherSeat = event?.damage?.targetSeat ?? event?.targetSeat ?? (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
          ok = otherSeat !== undefined && sp.hand.length > (state.players[otherSeat]?.hand.length ?? 0);
        } else if (st === "hand_lt_other") {
          const otherSeat = event?.damage?.targetSeat ?? event?.targetSeat ?? (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
          ok = otherSeat !== undefined && sp.hand.length < (state.players[otherSeat]?.hand.length ?? 0);
        }
        break;
      }

      case "player_hp_check": {
        const subjSeat =
          (cond.subject ?? "self") === "self"
            ? seatIndex
            : (event?.damage?.targetSeat ?? event?.targetSeat ?? (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : seatIndex));
        const sp = state.players[subjSeat];
        const hs = cond.hpState ?? "wounded";
        const val = cond.value ?? 1;
        if (!sp) ok = false;
        else if (hs === "wounded") ok = sp.hp < sp.hpMax;
        else if (hs === "full") ok = sp.hp >= sp.hpMax;
        else if (hs === "hp_is_1") ok = sp.hp === 1;
        else if (hs === "hp_lte") ok = sp.hp <= val;
        else if (hs === "hp_gte") ok = sp.hp >= val;
        break;
      }

      case "target_relation_check": {
        const tgtSeat =
          event?.damage?.targetSeat ??
          event?.targetSeat ??
          (Array.isArray(vars.$targets) ? (vars.$targets as number[])[0] : undefined);
        const tp = tgtSeat !== undefined ? state.players[tgtSeat] : undefined;
        const rel = cond.relation ?? "dist_lte_1";
        if (!tp || tgtSeat === undefined) {
          ok = false;
        } else {
          const gSelf = getPlayerEffectiveGender(player);
          const gTgt = getPlayerEffectiveGender(tp);
          if (rel === "male") ok = gTgt === "male";
          else if (rel === "female") ok = gTgt === "female";
          else if (rel === "diff_gender") ok = gSelf !== "unknown" && gTgt !== "unknown" && gSelf !== gTgt;
          else if (rel === "same_gender") ok = gSelf !== "unknown" && gSelf === gTgt;
          else if (rel === "dist_lte_1") ok = tgtSeat !== seatIndex && getSeatDistance(state, seatIndex, tgtSeat) <= 1;
          else if (rel === "in_range") ok = tgtSeat !== seatIndex && getSeatDistance(state, seatIndex, tgtSeat) <= getAttackRange(state, seatIndex);
          else if (rel === "out_range") ok = tgtSeat !== seatIndex && getSeatDistance(state, seatIndex, tgtSeat) > getAttackRange(state, seatIndex);
          else if (rel === "same_faction") ok = player.faction !== "hidden" && player.faction !== "careerist" && tp.faction === player.faction;
          else if (rel === "other_faction") ok = tgtSeat !== seatIndex && (player.faction === "hidden" || player.faction === "careerist" || tp.faction !== player.faction);
        }
        break;
      }

      case "player_status_check": {
        const sc = cond.statusCheck ?? "has_damage_mod";
        if (sc === "chained") ok = player.chained;
        else if (sc === "flipped") ok = player.flippedOver;
        else if (sc === "has_damage_mod") {
          ok = state.modifiers.some((m) => m.type === "damage_delta" && m.targetSeat === seatIndex && m.value !== 0);
        } else if (sc === "switch_yang") {
          ok = getSkillSwitchState(player, skillId) === "yang";
        } else if (sc === "switch_yin") {
          ok = getSkillSwitchState(player, skillId) === "yin";
        } else if (sc === "has_mark") {
          const tgtSeat = event?.damage?.targetSeat ?? event?.targetSeat ?? seatIndex;
          ok = Boolean(cond.mark && (state.players[tgtSeat]?.marks[cond.mark] ?? 0) > 0);
        } else if (sc === "smallest_faction") {
          const counts = new Map<string, number>();
          for (const p of state.players) {
            if (p.alive && p.faction !== "hidden" && p.faction !== "careerist") {
              counts.set(p.faction, (counts.get(p.faction) ?? 0) + 1);
            }
          }
          const myCount = counts.get(player.faction) ?? 1;
          const minCount = counts.size > 0 ? Math.min(...counts.values()) : 1;
          ok = myCount <= minCount;
        }
        break;
      }

      case "judge_result_matches": {
        const j = (vars.$judge as { resultSuit?: Suit; cardId?: string | null } | undefined) ?? event?.judge;
        const jc = cond.judgeCheck ?? "black";
        if (!j) {
          ok = false;
        } else if (jc === "in_limbo") {
          ok = Boolean(j.cardId && (state.limbo.some((e) => e.card.instanceId === j.cardId) || state.discardPile.some((c) => c.instanceId === j.cardId)));
        } else if (jc === "red" || jc === "black") {
          ok = Boolean(j.resultSuit && getCardColor(j.resultSuit) === jc);
        } else {
          ok = j.resultSuit === jc;
        }
        break;
      }

      case "cost_card_matches": {
        const cids = Array.isArray(vars.$cost) ? (vars.$cost as string[]) : [];
        const cc = cond.costCheck ?? "equip";
        if (cc === "emptied_hand") {
          ok = Boolean(vars.$cost_emptied_hand);
        } else {
          ok = cids.some((cid) => {
            const c = state.allCardsById[cid];
            if (!c) return false;
            if (cc === "red" || cc === "black") return getCardColor(c.suit) === cc;
            if (cc === "equip") return CARD_DEFINITIONS[c.kind]?.category === "equipment";
            if (cc === "basic") return CARD_DEFINITIONS[c.kind]?.category === "basic";
            if (cc === "scroll") return CARD_DEFINITIONS[c.kind]?.category === "scroll";
            return c.suit === cc;
          });
        }
        break;
      }

      case "compare_dynamic": {
        const lhs = resolveDynamicNumber(
          cond.left ?? { source: "alive_faction_count" },
          state,
          seatIndex,
          vars,
          event
        );
        const rhs = cond.rightValue ?? 1;
        const op = cond.operator ?? ">";
        if (op === ">") ok = lhs > rhs;
        else if (op === ">=") ok = lhs >= rhs;
        else if (op === "=") ok = lhs === rhs;
        else if (op === "<=") ok = lhs <= rhs;
        else if (op === "<") ok = lhs < rhs;
        break;
      }

      case "interaction_check": {
        const ic = cond.interaction ?? "not_cancelled";
        if (ic === "pindian_won") ok = Boolean(vars.$pindian_won ?? event?.pindian?.won);
        else if (ic === "not_cancelled") ok = !vars.$cancelled;
        else if (ic === "slash_dodged") ok = Boolean(event?.slashDodged);
        else if (ic === "has_limbo_cards") {
          const ids = event?.damage?.sourceCardIds ?? [];
          ok = ids.some(
            (cid) =>
              state.limbo.some((e) => e.card.instanceId === cid) ||
              state.discardPile.some((c) => c.instanceId === cid)
          );
        }
        break;
      }
    }

    if (cond.negate) ok = !ok;
    if (logic === "any") {
      if (ok) return true;
    } else if (!ok) {
      return false;
    }
  }
  return logic === "all";
}

/**
 * Stack-based resumable Flow Step Interpreter.
 * Executes FlowStep[] sequentially; pauses cleanly whenever an interactive prompt
 * or sub-frame (judge, scry, pindian, distribute, choose_option, pick_target) is pushed!
 */
export function resumeFlowV2Frame(
  state: GameState,
  frame: Extract<ResolutionFrame, { kind: "flow_resume" }>,
  primitives: SkillPrimitives,
  _registry: SkillRegistry
): void {
  const player = state.players[frame.seatIndex];
  if (!player?.alive) {
    state.stack.pop();
    return;
  }

  const steps = frame.steps as FlowStep[];
  const event = frame.eventData as TriggerEventPayload | undefined;
  // Re-bind live damage/judge references on the stack if present
  if (event?.damage) {
    for (let i = state.stack.length - 1; i >= 0; i -= 1) {
      const f = state.stack[i];
      if (f.kind === "damage_resolve") {
        event.damage = f.damage;
        break;
      }
    }
  }

  while (frame.cursor < steps.length) {
    const step = steps[frame.cursor];

    // Per-step conditional guard (`when`): skips ONLY this step if unmet (does not block skill or later steps!)
    if (
      step.when &&
      step.when.length > 0 &&
      frame.vars.$distribute_response === undefined &&
      frame.vars.$chosen_option === undefined
    ) {
      const stepOk = evaluateFlowConditions(
        step.when,
        state,
        frame.seatIndex,
        frame.skillId,
        frame.vars,
        event,
        step.whenLogic ?? "all"
      );
      if (!stepOk) {
        frame.cursor += 1;
        continue;
      }
    }

    // Special interactive loop: distribute_cards stays on current cursor until user finishes!
    if (step.op === "distribute_cards") {
      const resp = frame.vars.$distribute_response as
        | { cardIds: string[]; targetSeat?: number; done: boolean }
        | undefined;
      if (resp) {
        delete frame.vars.$distribute_response;
        if (resp.done) {
          delete frame.vars.$distribute_remaining;
          frame.cursor += 1;
          continue;
        }
        const rem = (frame.vars.$distribute_remaining as string[] | undefined) ?? [];
        const chosen = resp.cardIds.filter(
          (cid) => rem.includes(cid) && player.hand.some((c) => c.instanceId === cid)
        );
        if (
          chosen.length > 0 &&
          resp.targetSeat !== undefined &&
          resp.targetSeat !== frame.seatIndex &&
          state.players[resp.targetSeat]?.alive
        ) {
          primitives.moveCardsToHand(chosen, resp.targetSeat, frame.skillId);
          const left = rem.filter((cid) => !chosen.includes(cid));
          frame.vars.$distribute_remaining = left;
          if (left.length === 0) {
            delete frame.vars.$distribute_remaining;
            frame.cursor += 1;
            continue;
          }
        }
      }

      const poolIds =
        (frame.vars.$distribute_remaining as string[] | undefined) ??
        (step.source === "drawn"
          ? ((frame.vars.$drawn as string[] | undefined) ?? [])
          : player.hand.map((c) => c.instanceId));
      const validIds = poolIds.filter((cid) =>
        player.hand.some((c) => c.instanceId === cid)
      );
      const otherAlive = state.players
        .filter((p) => p.alive && p.seatIndex !== frame.seatIndex)
        .map((p) => p.seatIndex);

      if (validIds.length === 0 || otherAlive.length === 0) {
        delete frame.vars.$distribute_remaining;
        frame.cursor += 1;
        continue;
      }

      frame.vars.$distribute_remaining = validIds;
      primitives.setPrompt({
        id: `flow_dist_${state.nextEventId + 1}`,
        type: "choose_cards_and_target",
        seatIndex: frame.seatIndex,
        skillId: frame.skillId,
        skillName: frame.skillId,
        message:
          step.promptMessage ??
          `Chọn bài và 1 người chơi khác để giao, hoặc bấm Hủy để giữ lại.`,
        timeoutSeconds: state.config.responseTimeoutSeconds,
        minCards: 1,
        maxCards: validIds.length,
        allowedCardIds: validIds,
        allowedTargetSeats: otherAlive,
        canCancel: true,
      });
      return; // Pause until player responds!
    }

    // Special interactive option branch
    if (step.op === "choose_option") {
      const picked = frame.vars.$chosen_option as string | undefined;
      if (picked !== undefined) {
        delete frame.vars.$chosen_option;
        const opt = step.options.find((o) => o.id === picked) ?? step.options[0];
        frame.cursor += 1;
        if (opt && opt.steps.length > 0) {
          // Splice chosen branch steps right at current cursor (steps are read-only objects)
          steps.splice(frame.cursor, 0, ...opt.steps);
        }
        continue;
      }

      const chooserSeats =
        step.chooser === "self"
          ? [frame.seatIndex]
          : resolveTargetSeats(step.chooser, state, frame.seatIndex, frame.vars, event);
      const chooserSeat = chooserSeats[0];
      if (chooserSeat === undefined || !state.players[chooserSeat]?.alive) {
        frame.cursor += 1;
        continue;
      }

      const eligibleOptions = step.options.filter(
        (opt) =>
          !opt.conditions?.length ||
          evaluateFlowConditions(
            opt.conditions,
            state,
            frame.seatIndex,
            frame.skillId,
            frame.vars,
            event,
            opt.conditionLogic ?? "all"
          )
      );

      if (eligibleOptions.length === 0) {
        frame.cursor += 1;
        continue;
      }

      // Auto-execute when only 1 option is eligible (no redundant 1-button popup!)
      if (eligibleOptions.length === 1) {
        const onlyOpt = eligibleOptions[0];
        frame.cursor += 1;
        if (onlyOpt.steps.length > 0) {
          steps.splice(frame.cursor, 0, ...onlyOpt.steps);
        }
        continue;
      }

      primitives.setPrompt({
        id: `flow_opt_${state.nextEventId + 1}`,
        type: "choose_option",
        seatIndex: chooserSeat,
        skillId: frame.skillId,
        message: step.message ?? "Chọn 1 hạng mục để thực thi:",
        timeoutSeconds: state.config.responseTimeoutSeconds,
        options: eligibleOptions.map((o) => ({
          id: o.id,
          label: o.label,
          description: o.description,
        })),
        canCancel: false,
      });
      return; // Pause until chooser picks an option!
    }

    // Advance cursor BEFORE running the step so any pushed sub-frame resumes at next step!
    frame.cursor += 1;

    switch (step.op) {
      case "draw": {
        const targets = resolveTargetSeats(
          step.target,
          state,
          frame.seatIndex,
          frame.vars,
          event
        );
        const count = resolveDynamicNumber(
          step.amount,
          state,
          frame.seatIndex,
          frame.vars,
          event
        );
        const allDrawn: string[] = [];
        for (const t of targets) {
          const cards = step.fromBottom
            ? primitives.drawFromBottom(t, count, frame.skillId)
            : primitives.drawCards(t, count, frame.skillId);
          for (const c of cards) allDrawn.push(c.instanceId);
        }
        frame.vars.$drawn = allDrawn;
        break;
      }

      case "recover_hp": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const count = resolveDynamicNumber(step.amount, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.recoverHp(t, count, frame.skillId);
        break;
      }

      case "lose_hp": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const count = resolveDynamicNumber(step.amount, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.loseHp(t, count, frame.skillId);
        break;
      }

      case "change_max_hp": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.changeMaxHp(t, step.delta, frame.skillId);
        break;
      }

      case "deal_damage": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const count = resolveDynamicNumber(step.amount, state, frame.seatIndex, frame.vars, event);
        const src =
          step.source === "event_source"
            ? (event?.damage?.sourceSeat ?? frame.seatIndex)
            : frame.seatIndex;
        for (const t of targets) {
          if (state.players[t]?.alive && count > 0) {
            primitives.dealDamage(src, t, count, step.element ?? "normal", []);
          }
        }
        if (state.stack[state.stack.length - 1] !== frame) return;
        break;
      }

      case "modify_damage": {
        if (event?.damage) {
          if (step.prevent) {
            event.damage.prevented = true;
            event.damage.amount = 0;
          } else if (step.useDamageModifier) {
            const bonus = state.modifiers
              .filter(
                (m) =>
                  m.type === "damage_delta" && m.sourceSeat === frame.seatIndex
              )
              .reduce((sum, m) => sum + m.value, 0);
            if (bonus !== 0) {
              event.damage.amount = Math.max(0, event.damage.amount + bonus);
            }
          } else if (step.delta) {
            event.damage.amount = Math.max(0, event.damage.amount + step.delta);
          }
        }
        break;
      }

      case "discard_cards": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const count = resolveDynamicNumber(step.amount, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) {
          const tp = state.players[t];
          if (!tp) continue;
          if (step.all) {
            primitives.discardAllHand(t, frame.skillId);
          } else if (count > 0 && tp.hand.length > 0) {
            const drop = tp.hand.slice(0, count).map((c) => c.instanceId);
            primitives.discardCards(t, drop, frame.skillId);
          }
        }
        break;
      }

      case "obtain_damage_cards": {
        const dmg = event?.damage;
        if (dmg) {
          const claimableIds = dmg.sourceCardIds.filter(
            (cid) =>
              state.limbo.some((e) => e.card.instanceId === cid) ||
              state.discardPile.some((c) => c.instanceId === cid)
          );
          if (claimableIds.length > 0) {
            primitives.moveCardsToHand(claimableIds, frame.seatIndex, frame.skillId);
          }
        }
        break;
      }

      case "obtain_judge_card": {
        const judge =
          (frame.vars.$judge as { cardId?: string | null; claimed?: boolean } | undefined) ??
          event?.judge;
        const jid = judge?.cardId;
        if (
          jid &&
          !judge.claimed &&
          (state.limbo.some((e) => e.card.instanceId === jid) ||
            state.discardPile.some((c) => c.instanceId === jid))
        ) {
          primitives.moveCardsToHand([jid], frame.seatIndex, frame.skillId);
          judge.claimed = true;
        }
        break;
      }

      case "steal_random_hand": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) {
          const tp = state.players[t];
          if (tp && tp.hand.length > 0) {
            const stolen = pickRandom(tp.hand, state.rng);
            primitives.moveCardsToHand([stolen.instanceId], frame.seatIndex, frame.skillId);
          }
        }
        break;
      }

      case "start_judge": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const t = targets[0] ?? frame.seatIndex;
        primitives.startJudge(t, step.reason ?? frame.skillId);
        return; // Pause until judge_resolve completes and sets vars.$judge!
      }

      case "prompt_modify_judge": {
        const eligible = player.hand.filter(
          (c) => !step.color || getCardColor(c.suit) === step.color
        );
        if (eligible.length > 0) {
          primitives.setPrompt({
            id: `flow_mj_${state.nextEventId + 1}`,
            type: "modify_judge",
            seatIndex: frame.seatIndex,
            skillId: frame.skillId,
            skillName: frame.skillId,
            message: `[${frame.skillId}]: Chọn 1 lá trên tay để thay thế lá Phán xét (hoặc Hủy để giữ nguyên).`,
            timeoutSeconds: state.config.responseTimeoutSeconds,
            minCards: 1,
            maxCards: 1,
            allowedCardIds: eligible.map((c) => c.instanceId),
            canCancel: true,
          });
          return;
        }
        break;
      }

      case "start_scry": {
        const count = resolveDynamicNumber(step.amount, state, frame.seatIndex, frame.vars, event);
        if (count > 0) {
          primitives.startScry(frame.seatIndex, count, step.reason ?? frame.skillId);
          return;
        }
        break;
      }

      case "start_pindian": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const t = targets[0];
        if (t !== undefined && t !== frame.seatIndex) {
          primitives.startPindian(frame.seatIndex, t, step.reason ?? frame.skillId);
          if (state.stack[state.stack.length - 1] !== frame) return;
        }
        break;
      }

      case "pick_target": {
        const effectiveSpec: TargetFilterSpec = step.targetSpec
          ? step.targetSpec
          : {
              ...legacyTargetFilterToSpec(step.filter),
              minTargets: step.minTargets ?? 1,
              maxTargets: step.maxTargets ?? step.minTargets ?? 1,
            };
        const candidates = resolveTargetFilterCandidates(
          state,
          frame.seatIndex,
          effectiveSpec
        );

        const minT = effectiveSpec.minTargets ?? step.minTargets ?? 1;
        const maxT = effectiveSpec.maxTargets ?? step.maxTargets ?? minT;
        if (candidates.length < minT) {
          frame.vars.$targets = [];
          frame.vars.$cancelled = true;
          break;
        }

        primitives.setPrompt({
          id: `flow_tgt_${state.nextEventId + 1}`,
          type: "pick_target",
          seatIndex: frame.seatIndex,
          skillId: frame.skillId,
          message: step.message ?? `Chọn ${minT === maxT ? minT : `${minT}–${maxT}`} mục tiêu cho [${frame.skillId}].`,
          timeoutSeconds: state.config.responseTimeoutSeconds,
          allowedTargetSeats: candidates,
          minTargets: minT,
          maxTargets: maxT,
          canCancel: true,
        });
        return;
      }

      case "steal_equip": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) {
          const tp = state.players[t];
          if (!tp) continue;
          const eqs = getPlayerEquipCards(tp);
          if (eqs.length > 0) {
            primitives.moveCardsToHand([eqs[0].instanceId], frame.seatIndex, frame.skillId);
          }
        }
        break;
      }

      case "discard_zone_card": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const zonePref = step.zone ?? "any";
        for (const t of targets) {
          const tp = state.players[t];
          if (!tp) continue;
          const eqs = getPlayerEquipCards(tp);
          let chosenId: string | undefined;
          if (zonePref === "equip" && eqs.length > 0) {
            chosenId = eqs[0].instanceId;
          } else if (zonePref === "hand" && tp.hand.length > 0) {
            chosenId = pickRandom(tp.hand, state.rng).instanceId;
          } else if (zonePref === "any") {
            const pool = [...eqs, ...tp.hand];
            if (pool.length > 0) chosenId = pickRandom(pool, state.rng).instanceId;
          }
          if (chosenId) {
            primitives.discardCards(t, [chosenId], frame.skillId);
          }
        }
        break;
      }

      case "draw_up_to": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        const targetCount = resolveDynamicNumber(step.amount, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) {
          const tp = state.players[t];
          if (!tp?.alive) continue;
          const need = Math.max(0, targetCount - tp.hand.length);
          if (need > 0) {
            const cards = primitives.drawCards(t, need, frame.skillId);
            frame.vars.$drawn = cards.map((c) => c.instanceId);
          }
        }
        break;
      }

      case "recast_cards": {
        const count = resolveDynamicNumber(step.amount, state, frame.seatIndex, frame.vars, event);
        if (count > 0 && player.hand.length > 0) {
          const toRecast = player.hand.slice(0, count).map((c) => c.instanceId);
          for (const cid of toRecast) {
            primitives.recastCard(frame.seatIndex, cid, frame.skillId);
          }
        }
        break;
      }

      case "gain_marker": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) {
          primitives.addMark(t, step.marker, 1);
        }
        break;
      }

      case "toggle_switch_state": {
        player.skillSwitchStates = player.skillSwitchStates ?? {};
        const cur = getSkillSwitchState(player, frame.skillId);
        const next = cur === "yang" ? "yin" : "yang";
        player.skillSwitchStates[frame.skillId] = next;
        primitives.log(
          "skill",
          `[${frame.skillId}] chuyển trạng thái sang ${next === "yang" ? "Dương" : "Âm"}.`,
          { actorSeat: frame.seatIndex }
        );
        break;
      }

      case "unrespondable_slash": {
        primitives.addModifier({
          sourceSeat: frame.seatIndex,
          targetSeat: frame.seatIndex,
          type: "unblockable_slash",
          value: 1,
          expires: "end_of_turn",
        });
        break;
      }

      case "flip_over": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.flipOver(t, frame.skillId);
        break;
      }

      case "set_chained": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.setChained(t, step.chained, frame.skillId);
        break;
      }

      case "hide_general": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.hideGeneral(t, step.slot, frame.skillId);
        break;
      }

      case "skip_phase": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.skipPhase(t, step.phase, frame.skillId);
        break;
      }

      case "grant_extra_turn": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.grantExtraTurn(t, frame.skillId);
        break;
      }

      case "put_on_general_pile": {
        const ids = Array.isArray(frame.vars.$cost)
          ? (frame.vars.$cost as string[])
          : player.hand.slice(0, 1).map((c) => c.instanceId);
        if (ids.length > 0) {
          primitives.putOnGeneralPile(
            frame.seatIndex,
            step.pileKey,
            step.label,
            ids,
            step.visibility ?? "public"
          );
        }
        break;
      }

      case "swap_hands": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        if (targets[0] !== undefined) {
          primitives.swapHands(frame.seatIndex, targets[0], frame.skillId);
        }
        break;
      }

      case "virtual_use": {
        const chosen = Array.isArray(frame.vars.$targets) ? (frame.vars.$targets as number[]) : [];
        const actorSeat =
          step.actor === "target_0" && chosen[0] !== undefined
            ? chosen[0]
            : frame.seatIndex;
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        if (targets.length > 0) {
          primitives.virtualUseCard(actorSeat, step.asKind, targets, {
            viaSkillId: frame.skillId,
          });
          return;
        }
        break;
      }

      case "add_mark": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.addMark(t, step.mark, step.amount);
        break;
      }

      case "remove_all_marks": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.removeAllMarks(t, step.mark);
        break;
      }

      case "add_temp_modifier": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) {
          primitives.addModifier({
            sourceSeat: frame.seatIndex,
            targetSeat: t,
            type: step.modType,
            value: step.value,
            expires: step.expires,
            cardKind: step.cardKind,
            againstSeat: step.againstSelf ? frame.seatIndex : undefined,
          });
        }
        break;
      }

      case "disable_skills": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) {
          primitives.disableSkillsTemporarily(t, step.expires ?? "end_of_turn");
        }
        break;
      }

      case "remove_general_skills": {
        const targets = resolveTargetSeats(step.target, state, frame.seatIndex, frame.vars, event);
        for (const t of targets) primitives.removeGeneralSkills(t, step.slot);
        break;
      }

      case "if_else": {
        const condOk = evaluateFlowConditions(
          step.conditions,
          state,
          frame.seatIndex,
          frame.skillId,
          frame.vars,
          event,
          step.conditionLogic ?? "all"
        );
        const branchSteps = condOk ? step.thenSteps : (step.elseSteps ?? []);
        if (branchSteps.length > 0) {
          steps.splice(frame.cursor, 0, ...branchSteps);
        }
        break;
      }

      case "random_branch": {
        if (step.branches.length > 0) {
          const picked = pickRandom(step.branches, state.rng);
          primitives.log(
            "skill",
            `[${frame.skillId}] kích hoạt ngẫu nhiên nhánh: ${picked.label}.`,
            { actorSeat: frame.seatIndex }
          );
          if (picked.steps.length > 0) {
            steps.splice(frame.cursor, 0, ...picked.steps);
          }
        }
        break;
      }

      case "repeat_steps": {
        const rootSteps =
          (frame.vars.__rootSteps as FlowStep[] | undefined) ?? [];
        const fromN = Math.max(1, Math.floor(step.fromStep || 1));
        const spanX = Math.max(0, Math.floor(step.span || 0));
        const cap = Math.max(1, Math.min(30, Math.floor(step.maxIterations ?? 20)));
        const iterKey = `__repeat_iter_${fromN}_${spanX}`;
        const curIter = Number(frame.vars[iterKey] ?? 0);

        if (curIter >= cap) {
          primitives.log(
            "skill",
            `[${frame.skillId}] đã đạt giới hạn lặp tối đa (${cap} vòng) — thoát vòng lặp.`,
            { actorSeat: frame.seatIndex }
          );
          break;
        }

        const startIdx = fromN - 1;
        const endIdx = Math.min(rootSteps.length - 1, startIdx + spanX);
        if (startIdx >= rootSteps.length || endIdx < startIdx) {
          break;
        }
        const slice = rootSteps.slice(startIdx, endIdx + 1);
        frame.vars[iterKey] = curIter + 1;

        if (step.askConfirm) {
          const repeatOptionStep: FlowStep = {
            op: "choose_option",
            chooser: "self",
            message:
              step.confirmMessage?.trim() ||
              `[${frame.skillId}]: Tiếp tục lặp lại Bước ${fromN} → Bước ${fromN + spanX}?`,
            options: [
              {
                id: `repeat_yes_${curIter + 1}`,
                label: "Tiếp tục lặp",
                steps: slice,
              },
              {
                id: `repeat_no_${curIter + 1}`,
                label: "Dừng lại",
                steps: [],
              },
            ],
          };
          steps.splice(frame.cursor, 0, repeatOptionStep);
        } else {
          steps.splice(frame.cursor, 0, ...slice);
        }
        break;
      }

      case "pay_cost_interactive": {
        const cost = step.cost;
        const zones = cost.zones && cost.zones.length > 0 ? cost.zones : ["hand"];
        const poolCards: CardInstance[] = [];
        if (zones.includes("hand")) poolCards.push(...player.hand);
        if (zones.includes("equip")) poolCards.push(...getPlayerEquipCards(player));
        const eligibleCards = poolCards.filter((c) => matchesActiveCostCard(c, cost));
        const minCards = cost.allHand ? Math.max(1, player.hand.length) : (cost.minCards ?? 0);
        const maxCards = cost.allHand
          ? player.hand.length
          : Math.max(minCards, cost.maxCards ?? minCards);

        if (minCards > 0) {
          if (eligibleCards.length < minCards) {
            state.stack.pop();
            return;
          }
          const actionVerb =
            cost.cardAction === "show"
              ? "mở"
              : cost.cardAction === "recast"
                ? "trọng chú"
                : cost.cardAction === "put_on_general"
                  ? `đặt lên tướng (${cost.pileLabel || step.label || frame.skillId})`
                  : "bỏ";
          primitives.setPrompt({
            id: `flow_cost_${state.nextEventId + 1}`,
            type: "discard_phase",
            seatIndex: frame.seatIndex,
            message: `[${step.label || frame.skillId}]: Chọn ${actionVerb} ${minCards === maxCards ? minCards : `${minCards}–${maxCards}`} lá bài để kích hoạt (hoặc bấm HỦY để bỏ qua).`,
            timeoutSeconds: state.config.responseTimeoutSeconds,
            minCards,
            maxCards,
            allowedCardIds: eligibleCards.map((c) => c.instanceId),
            canCancel: true,
            meta: {
              kind: "flow_pay_cost",
              cost,
              label: step.label || frame.skillId,
            },
          });
          return;
        }

        if (cost.loseHp && cost.loseHp > 0) primitives.loseHp(frame.seatIndex, cost.loseHp, step.label || frame.skillId);
        if (cost.loseMaxHp && cost.loseMaxHp > 0) primitives.changeMaxHp(frame.seatIndex, -cost.loseMaxHp, step.label || frame.skillId);
        if (cost.flipOver) primitives.flipOver(frame.seatIndex, step.label || frame.skillId);
        if (cost.chainSelf) primitives.setChained(frame.seatIndex, true, step.label || frame.skillId);
        if (cost.hideGeneral) primitives.hideGeneral(frame.seatIndex, cost.hideGeneral, step.label || frame.skillId);
        if (cost.spendMark && cost.spendMark.amount > 0) primitives.addMark(frame.seatIndex, cost.spendMark.mark, -cost.spendMark.amount);
        break;
      }
    }
  }

  state.stack.pop();
}

// Register the flow_resume interpreter automatically on module load!
registerFlowResumeHandler(resumeFlowV2Frame);

function capitalizeVi(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function wrapStepsForExecutionMode(
  steps: FlowStep[],
  stepMode: StepExecutionMode | undefined,
  skillName: string
): FlowStep[] {
  if (stepMode !== "choose_one" || steps.length <= 1) {
    return steps.slice();
  }
  return [
    {
      op: "choose_option",
      chooser: "self",
      message: `[${skillName}]: Chọn 1 hạng mục để thực hiện:`,
      options: steps.map((st, idx) => {
        const { when, whenLogic, optionLabel, ...innerStep } = st;
        return {
          id: `step_opt_${idx}`,
          label: optionLabel?.trim() || capitalizeVi(describeStepVi(st)),
          conditions: when,
          conditionLogic: whenLogic,
          steps: [innerStep as FlowStep],
        };
      }),
    },
  ];
}

/**
 * Compiles a FlowSkillSpecV2 into a full RuntimeSkill executable by the Sanguosha Engine!
 */
export function compileFlowSkillV2(spec: FlowSkillSpecV2): RuntimeSkill {
  const effectiveTriggers: NonNullable<FlowSkillSpecV2["triggers"]> = [
    ...(spec.triggers ?? []),
  ];
  const isPlayPhaseActive =
    Boolean(spec.active) &&
    (!spec.active!.activationTiming || spec.active!.activationTiming === "play_phase");

  if (spec.active && spec.active.activationTiming && spec.active.activationTiming !== "play_phase") {
    const act = spec.active;
    const derivedCost: ActiveCostSpec | undefined =
      act.cost ??
      (act.discardCount > 0
        ? { cardAction: "discard", zones: ["hand"], minCards: act.discardCount, maxCards: act.discardCount }
        : undefined);
    const derivedSteps: FlowStep[] = [];
    if (act.targetFilter !== "none" || (act.targetSpec && act.targetSpec.scope !== "none")) {
      derivedSteps.push({
        op: "pick_target",
        filter: act.targetFilter === "none" ? "other_alive" : act.targetFilter,
        targetSpec: act.targetSpec,
        minTargets: act.targetSpec?.minTargets ?? 1,
        maxTargets: act.targetSpec?.maxTargets ?? 1,
        message: `[${spec.name}]: Chọn mục tiêu kích hoạt kỹ năng`,
      });
    }
    derivedSteps.push(...act.steps);
    effectiveTriggers.push({
      timings: [act.activationTiming as TriggerTiming],
      compulsory: false,
      conditions: [
        { kind: "event_role", role: "owner" },
        ...(act.conditions ?? []),
      ],
      conditionLogic: act.conditionLogic ?? "all",
      cost: derivedCost,
      stepMode: act.stepMode,
      steps: derivedSteps,
    });
  }

  const allTimings = Array.from(
    new Set(effectiveTriggers.flatMap((t) => t.timings))
  );

  const canPayCost = (
    state: GameState,
    seatIndex: number,
    cost?: ActiveCostSpec
  ): boolean => {
    if (!cost) return true;
    const player = state.players[seatIndex];
    if (!player?.alive) return false;
    if (cost.spendMark && (player.marks[cost.spendMark.mark] ?? 0) < cost.spendMark.amount) {
      return false;
    }
    if (cost.hideGeneral) {
      const slotObj = cost.hideGeneral === "primary" ? player.primary : player.deputy;
      if (!slotObj?.revealed) return false;
    }
    const zones = cost.zones && cost.zones.length > 0 ? cost.zones : ["hand"];
    const poolCards: CardInstance[] = [];
    if (zones.includes("hand")) poolCards.push(...player.hand);
    if (zones.includes("equip")) poolCards.push(...getPlayerEquipCards(player));
    const eligible = poolCards.filter((c) => matchesActiveCostCard(c, cost));
    const minCards = cost.allHand ? Math.max(1, player.hand.length) : (cost.minCards ?? 0);
    if (cost.allHand && player.hand.length === 0) return false;
    if (minCards > 0 && !hasValidMultiCardSubset(eligible, minCards, cost.multiCardRule)) {
      return false;
    }
    return true;
  };

  const skill: RuntimeSkill = {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    tags: spec.tags ?? [],
    frequency: spec.frequency ?? null,
    compulsory:
      Boolean(spec.compulsory) ||
      isCompulsorySkill({ tags: spec.tags ?? [], compulsory: Boolean(spec.compulsory) }),
    sourceLayer: "flow_v2",
    flowSpec: spec,
  };

  if (spec.passiveModifiers && spec.passiveModifiers.length > 0) {
    const mods = spec.passiveModifiers;
    skill.getPassiveModifiers = (_state, seatIndex) =>
      mods.map((m) => ({
        sourceSeat: seatIndex,
        targetSeat: seatIndex,
        type: m.type,
        value: m.value,
        cardKind: m.cardKind,
        cardColor: m.cardColor,
        expires: "end_of_turn",
      }));
  }

  if (spec.viewAs && spec.viewAs.length > 0) {
    const rules = spec.viewAs;
    skill.getViewAsSpecs = ({ state, seatIndex, player, usage }) => {
      const out: ViewAsSpec[] = [];
      for (const r of rules) {
        if (!r.usages.includes(usage)) continue;
        if (r.outsideOwnTurnOnly && state.activeSeatIndex === seatIndex) continue;

        let candidates: CardInstance[] = [];
        if (r.filter.zones.includes("hand")) {
          candidates.push(
            ...player.hand.filter((c) =>
              matchesCardFilter(c, r.filter, isSlashKind, getCardColor)
            )
          );
        }
        if (r.filter.zones.includes("equip")) {
          const eqs = [
            player.equip.weapon,
            player.equip.armor,
            player.equip.horse_plus,
            player.equip.horse_minus,
          ].filter((e): e is CardInstance => Boolean(e));
          candidates.push(
            ...eqs.filter((c) =>
              matchesCardFilter(c, r.filter, isSlashKind, getCardColor)
            )
          );
        }

        if (r.sameSuitOnly && r.cardCount >= 2) {
          const counts = new Map<Suit, number>();
          for (const c of candidates) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1);
          candidates = candidates.filter((c) => (counts.get(c.suit) ?? 0) >= r.cardCount);
        }

        if (candidates.length >= r.cardCount) {
          out.push({
            skillId: spec.id,
            skillName: spec.name,
            asKind: r.asKind,
            minCards: r.cardCount,
            maxCards: r.cardCount,
            allowedCardIds: candidates.map((c) => c.instanceId),
            description: spec.description,
          });
        }
      }
      return out;
    };
  }

  if (allTimings.length > 0 && effectiveTriggers.length > 0) {
    skill.timings = allTimings;
    // Pre-wrap step arrays ONCE at compile time (zero per-trigger allocation!)
    const compiledTriggers = effectiveTriggers.map((tb) => {
      const wrapped = wrapStepsForExecutionMode(tb.steps, tb.stepMode, spec.name);
      const withCost: FlowStep[] = tb.cost
        ? [{ op: "pay_cost_interactive", cost: tb.cost, label: spec.name }, ...wrapped]
        : wrapped;
      return {
        tb,
        compiledSteps: withCost,
        rootSteps: wrapped,
      };
    });
    skill.isCompulsoryForTiming = (timing) =>
      compiledTriggers.some(
        ({ tb }) => tb.timings.includes(timing) && Boolean(tb.compulsory)
      );
    const matchesTriggerBlock = (
      tb: NonNullable<FlowSkillSpecV2["triggers"]>[number],
      state: GameState,
      seatIndex: number,
      event: TriggerEventPayload
    ): boolean => {
      if (!tb.timings.includes(event.timing)) return false;
      if (
        (event.timing === "after_damage_taken" ||
          event.timing === "after_damage_dealt") &&
        !tb.perDamagePoint &&
        typeof event.damageTriggerIndex === "number" &&
        event.damageTriggerIndex > 1
      ) {
        return false;
      }
      if (!canPayCost(state, seatIndex, tb.cost)) return false;
      return evaluateFlowConditions(
        tb.conditions,
        state,
        seatIndex,
        spec.id,
        {},
        event,
        tb.conditionLogic ?? "all"
      );
    };

    skill.canTrigger = ({ state, seatIndex, event }) => {
      if (!event) return false;
      return compiledTriggers.some(({ tb }) =>
        matchesTriggerBlock(tb, state, seatIndex, event)
      );
    };
    skill.onTrigger = ({ state, seatIndex, slot, primitives, event }) => {
      if (!event) return;
      const matched = compiledTriggers.find(({ tb }) =>
        matchesTriggerBlock(tb, state, seatIndex, event)
      );
      if (!matched) return;
      primitives.pushFrame({
        kind: "flow_resume",
        seatIndex,
        skillId: spec.id,
        slot,
        steps: matched.compiledSteps.slice(),
        cursor: 0,
        vars: {
          __rootSteps: matched.rootSteps,
        },
        eventData: { ...event },
      });
    };
  }

  if (isPlayPhaseActive && spec.active) {
    const act = spec.active;
    const compiledActiveSteps = wrapStepsForExecutionMode(
      act.steps,
      act.stepMode,
      spec.name
    );
    skill.canActivateInPlayPhase = (state, seatIndex) => {
      const player = state.players[seatIndex];
      const cost: ActiveCostSpec = act.cost ?? {};
      const used = player.skillUsesThisPhase[spec.id] ?? 0;
      const minCards = cost.allHand
        ? Math.max(1, player.hand.length)
        : (cost.minCards ?? act.discardCount ?? 0);
      const maxCards = cost.allHand
        ? player.hand.length
        : Math.max(minCards, cost.maxCards ?? minCards);

      if (used >= act.maxUsesPerPlayPhase) {
        return {
          usable: false,
          discardCount: minCards,
          maxCards,
          allowedCardIds: [],
          allowedTargetSeats: [],
          reason: `Đã dùng ${spec.name} trong giai đoạn ra bài này`,
        };
      }

      if (
        act.conditions &&
        act.conditions.length > 0 &&
        !evaluateFlowConditions(
          act.conditions,
          state,
          seatIndex,
          spec.id,
          {},
          undefined,
          act.conditionLogic ?? "all"
        )
      ) {
        return {
          usable: false,
          discardCount: minCards,
          maxCards,
          allowedCardIds: [],
          allowedTargetSeats: [],
          reason: `Chưa thỏa điều kiện kích hoạt [${spec.name}]`,
        };
      }

      if (cost.spendMark && (player.marks[cost.spendMark.mark] ?? 0) < cost.spendMark.amount) {
        return {
          usable: false,
          discardCount: minCards,
          maxCards,
          allowedCardIds: [],
          allowedTargetSeats: [],
          reason: `Không đủ tiêu ký [${cost.spendMark.mark}]`,
        };
      }

      if (cost.hideGeneral) {
        const slotObj = cost.hideGeneral === "primary" ? player.primary : player.deputy;
        if (!slotObj?.revealed) {
          return {
            usable: false,
            discardCount: minCards,
            maxCards,
            allowedCardIds: [],
            allowedTargetSeats: [],
            reason: `Không có lá tướng đang mở để úp`,
          };
        }
      }

      const zones = cost.zones && cost.zones.length > 0 ? cost.zones : ["hand"];
      const poolCards: CardInstance[] = [];
      if (zones.includes("hand")) poolCards.push(...player.hand);
      if (zones.includes("equip")) poolCards.push(...getPlayerEquipCards(player));
      const eligibleCards = poolCards.filter((c) => matchesActiveCostCard(c, cost));

      if (cost.allHand && player.hand.length === 0) {
        return {
          usable: false,
          discardCount: 1,
          maxCards: 1,
          allowedCardIds: [],
          allowedTargetSeats: [],
          reason: "Không có bài trên tay",
        };
      }

      if (
        minCards > 0 &&
        !hasValidMultiCardSubset(eligibleCards, minCards, cost.multiCardRule)
      ) {
        return {
          usable: false,
          discardCount: minCards,
          maxCards,
          multiCardRule: cost.multiCardRule,
          allowedCardIds: eligibleCards.map((c) => c.instanceId),
          allowedTargetSeats: [],
          reason: "Không đủ bài thỏa điều kiện chi phí",
        };
      }

      const targetSpec: TargetFilterSpec = act.targetSpec
        ? act.targetSpec
        : legacyTargetFilterToSpec(act.targetFilter);
      const targets = resolveTargetFilterCandidates(state, seatIndex, targetSpec);
      const needsTarget = targetSpec.scope !== "none";
      const minTargets = needsTarget ? Math.max(1, targetSpec.minTargets ?? 1) : 0;
      const maxTargets = needsTarget
        ? Math.max(minTargets, targetSpec.maxTargets ?? minTargets)
        : 0;

      return {
        usable: !needsTarget || targets.length >= minTargets,
        discardCount: minCards,
        maxCards,
        minTargets,
        maxTargets,
        multiCardRule: cost.multiCardRule,
        allowedCardIds: eligibleCards.map((c) => c.instanceId),
        allowedTargetSeats: targets,
        reason:
          needsTarget && targets.length < minTargets
            ? "Không đủ mục tiêu phù hợp bộ lọc"
            : undefined,
      };
    };

    skill.onActivateInPlayPhase = ({ seatIndex, player, slot, primitives }, input) => {
      const cost: ActiveCostSpec = act.cost ?? {};
      const action = cost.cardAction ?? "discard";
      const effectiveCardIds = cost.allHand
        ? player.hand.map((c) => c.instanceId)
        : input.cardIds;
      const handIdsInCost = effectiveCardIds.filter((cid) =>
        player.hand.some((c) => c.instanceId === cid)
      );
      const willEmpty =
        effectiveCardIds.length > 0 &&
        action !== "show" &&
        player.hand.length > 0 &&
        player.hand.length <= handIdsInCost.length;

      // 1. Pay card cost according to action type
      if (effectiveCardIds.length > 0) {
        if (action === "discard") {
          primitives.discardCards(seatIndex, effectiveCardIds, spec.name);
        } else if (action === "give_to_target") {
          const tgt = input.targetSeats[0];
          if (tgt !== undefined && tgt !== seatIndex) {
            primitives.moveCardsToHand(effectiveCardIds, tgt, spec.name);
          }
        } else if (action === "show") {
          primitives.log(
            "skill",
            `[${spec.name}] trưng bày ${effectiveCardIds.length} lá bài trên tay.`,
            { actorSeat: seatIndex }
          );
        } else if (action === "put_on_general") {
          primitives.putOnGeneralPile(
            seatIndex,
            cost.pileKey || spec.id,
            cost.pileLabel || spec.name,
            effectiveCardIds,
            "public"
          );
        } else if (action === "recast") {
          for (const cid of effectiveCardIds) {
            primitives.recastCard(seatIndex, cid, spec.name);
          }
        }
      }

      // 2. Pay non-card costs (can combine with card cost!)
      if (cost.loseHp && cost.loseHp > 0) {
        primitives.loseHp(seatIndex, cost.loseHp, spec.name);
      }
      if (cost.loseMaxHp && cost.loseMaxHp > 0) {
        primitives.changeMaxHp(seatIndex, -cost.loseMaxHp, spec.name);
      }
      if (cost.flipOver) {
        primitives.flipOver(seatIndex, spec.name);
      }
      if (cost.chainSelf) {
        primitives.setChained(seatIndex, true, spec.name);
      }
      if (cost.hideGeneral) {
        primitives.hideGeneral(seatIndex, cost.hideGeneral, spec.name);
      }
      if (cost.spendMark && cost.spendMark.amount > 0) {
        primitives.addMark(seatIndex, cost.spendMark.mark, -cost.spendMark.amount);
      }

      player.skillUsesThisPhase[spec.id] =
        (player.skillUsesThisPhase[spec.id] ?? 0) + 1;
      primitives.pushFrame({
        kind: "flow_resume",
        seatIndex,
        skillId: spec.id,
        slot,
        steps: compiledActiveSteps.slice(),
        cursor: 0,
        vars: {
          __rootSteps: compiledActiveSteps,
          $cost: [...effectiveCardIds],
          $cost_emptied_hand: willEmpty,
          $targets: [...input.targetSeats],
        },
      });
    };
  }

  return skill;
}

/**
 * Compiles a FlowCardEffectSpecV2 for custom/delayed Playing Cards!
 */
export function compileFlowCardEffectV2(
  kind: string,
  spec: FlowCardEffectSpecV2
): CustomCardEffectHook {
  return {
    kind,
    getLegalTargets(state, actorSeat) {
      const alive = state.players.filter((p) => p.alive);
      if (spec.targetScope === "self") return [actorSeat];
      if (spec.targetScope === "all_alive") return alive.map((p) => p.seatIndex);
      if (spec.targetScope === "all_other_alive" || spec.targetScope === "other_alive") {
        return alive.filter((p) => p.seatIndex !== actorSeat).map((p) => p.seatIndex);
      }
      if (spec.targetScope === "other_in_range") {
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
      primitives.pushFrame({
        kind: "flow_resume",
        seatIndex: actorSeat,
        skillId: kind,
        slot: "primary",
        steps: spec.steps.slice(),
        cursor: 0,
        vars: {
          $targets: [targetSeat],
          $cost: cardIds,
        },
      });
    },
  };
}

/**
 * Auto-generates readable Vietnamese TQS description from a FlowSkillSpecV2
 * so non-coders can immediately verify the logic they assembled!
 */
export function describeDynamicNumberVi(expr: DynamicNumberExpr): string {
  const map: Record<DynamicNumberExpr["source"], string> = {
    const: String(expr.value ?? 1),
    self_lost_hp: "X (sinh lực đã mất)",
    self_hp: "X (sinh lực hiện tại)",
    self_hp_max: "X (giới hạn sinh lực)",
    self_hand_count: "X (số bài trên tay)",
    cost_count: "X (số lá vừa bỏ)",
    drawn_count: "X (số lá vừa rút)",
    general_pile_count: `X (số bài "${expr.key ?? "kho"}")`,
    mark_count: `X (số tiêu ký [${expr.key ?? ""}])`,
    alive_count: "X (số người còn sống)",
    alive_faction_count: "X (số thế lực còn sống)",
    same_faction_count: "X (số người cùng thế lực)",
    damage_amount: "X (điểm Sát thương)",
    lost_equip_count: "X (số trang bị vừa mất)",
  };
  let text = map[expr.source] ?? "1";
  if (expr.offset && expr.offset !== 0) {
    text += expr.offset > 0 ? ` + ${expr.offset}` : ` - ${Math.abs(expr.offset)}`;
  }
  if (expr.max !== undefined) text += ` (tối đa ${expr.max})`;
  return text;
}

function describeStepVi(step: FlowStep): string {
  switch (step.op) {
    case "draw":
      return `rút ${describeDynamicNumberVi(step.amount)} lá${step.fromBottom ? " từ đáy chồng bài" : ""}`;
    case "recover_hp":
      return `hồi ${describeDynamicNumberVi(step.amount)} sinh lực`;
    case "lose_hp":
      return `mất ${describeDynamicNumberVi(step.amount)} sinh lực`;
    case "change_max_hp":
      return `${step.delta > 0 ? "tăng" : "giảm"} ${Math.abs(step.delta)} giới hạn sinh lực`;
    case "deal_damage":
      return `gây ${describeDynamicNumberVi(step.amount)} Sát thương${step.element === "fire" ? " Hỏa" : step.element === "thunder" ? " Lôi" : ""}`;
    case "modify_damage":
      return step.prevent
        ? "chặn Sát thương này"
        : `thay đổi Sát thương ${step.delta && step.delta > 0 ? `+${step.delta}` : step.delta ?? "+1"}`;
    case "discard_cards":
      return step.all
        ? "bỏ tất cả bài trên tay"
        : `bỏ ${describeDynamicNumberVi(step.amount)} lá`;
    case "obtain_damage_cards":
      return "thu lấy lá bài gây Sát thương";
    case "obtain_judge_card":
      return "thu lấy lá Phán xét";
    case "steal_random_hand":
      return "thu ngẫu nhiên 1 lá trên tay mục tiêu";
    case "distribute_cards":
      return "tùy ý giao các lá vừa rút cho người chơi khác";
    case "start_judge":
      return "mở 1 lá Phán xét";
    case "prompt_modify_judge":
      return `đổi lá Phán xét${step.color === "black" ? " bằng bài Đen" : step.color === "red" ? " bằng bài Đỏ" : ""}`;
    case "start_scry":
      return `Quan Tinh xem ${describeDynamicNumberVi(step.amount)} lá đầu chồng bài rút`;
    case "start_pindian":
      return "đấu điểm với mục tiêu";
    case "pick_target":
      return `chọn ${describeTargetFilterVi(step.targetSpec ?? legacyTargetFilterToSpec(step.filter))}`;
    case "steal_equip":
      return "thu lấy 1 lá trong khu Trang Bị của mục tiêu";
    case "discard_zone_card":
      return `hủy 1 lá ${step.zone === "equip" ? "Trang Bị" : step.zone === "hand" ? "trên tay" : "trong khu vực"} của mục tiêu`;
    case "draw_up_to":
      return `rút bài cho đến khi đủ ${describeDynamicNumberVi(step.amount)} lá`;
    case "recast_cards":
      return `trọng chú ${describeDynamicNumberVi(step.amount)} lá`;
    case "gain_marker":
      return `nhận tiêu ký [${step.marker === "am_duong_ngu" ? "Âm Dương Ngư" : step.marker === "chau_lien" ? "Châu Liên" : "Tiên Phong"}]`;
    case "toggle_switch_state":
      return "chuyển đổi trạng thái Chuyển Hoán Kỹ (Dương ↔ Âm)";
    case "unrespondable_slash":
      return "khiến [Sát] lượt này không thể hưởng ứng bằng [Thiểm]";
    case "flip_over":
      return "đặt chồng tướng / khôi phục võ tướng";
    case "set_chained":
      return step.chained ? "nối xích (Hoành Trí)" : "gỡ xích";
    case "hide_general":
      return `úp ${step.slot === "primary" ? "Chủ tướng" : "Phó tướng"}`;
    case "skip_phase":
      return `bỏ qua giai đoạn ${step.phase}`;
    case "grant_extra_turn":
      return "nhận thêm 1 lượt chơi";
    case "put_on_general_pile":
      return `đặt bài lên võ tướng gọi là "${step.label}"`;
    case "swap_hands":
      return "hoán đổi bài trên tay với mục tiêu";
    case "virtual_use":
      return `xem như sử dụng [${CARD_DEFINITIONS[step.asKind]?.name ?? step.asKind}]`;
    case "add_mark":
      return `giao ${step.amount} tiêu ký [${step.mark}]`;
    case "remove_all_marks":
      return `bỏ hết tiêu ký [${step.mark}]`;
    case "add_temp_modifier":
      return `thêm hiệu ứng tạm thời (${step.modType}: ${step.value})`;
    case "disable_skills":
      return "vô hiệu hóa kỹ năng không Tỏa Định của mục tiêu";
    case "remove_general_skills":
      return "lệnh mất toàn bộ kỹ năng của lá tướng";
    case "if_else":
      return `nếu thỏa điều kiện → (${step.thenSteps.map(describeStepVi).join(", ")})${step.elseSteps?.length ? ` ngược lại → (${step.elseSteps.map(describeStepVi).join(", ")})` : ""}`;
    case "choose_option":
      return `chọn 1 hạng mục: ${step.options.map((o) => `[${o.label}]`).join(" hoặc ")}`;
    case "random_branch":
      return `chấp hành ngẫu nhiên 1 trong ${step.branches.length} nhánh`;
    case "repeat_steps": {
      const fromN = Math.max(1, Math.floor(step.fromStep || 1));
      const toM = fromN + Math.max(0, Math.floor(step.span || 0));
      return `lặp lại Bước ${fromN} → Bước ${toM}${step.askConfirm ? " (hỏi xác nhận)" : ""}`;
    }
    case "pay_cost_interactive":
      return "trả chi phí kích hoạt";
  }
}

function describeStepWithGuardVi(step: FlowStep): string {
  const base = step.optionLabel?.trim() || describeStepVi(step);
  if (step.when && step.when.length > 0) {
    const logicTxt =
      step.when.length > 1
        ? step.whenLogic === "any"
          ? "1 trong các ĐK riêng"
          : "đủ ĐK riêng"
        : "thỏa ĐK riêng";
    return `${base} (nếu ${logicTxt})`;
  }
  return base;
}

function describeStepListVi(
  steps: FlowStep[],
  stepMode?: StepExecutionMode
): string {
  if (steps.length === 0) return "(chưa có hành động)";
  if (stepMode === "choose_one" && steps.length > 1) {
    return `chọn 1 hạng mục: ${steps.map((s, i) => `${i + 1}. ${describeStepWithGuardVi(s)}`).join(" HOẶC ")}`;
  }
  return steps.map(describeStepWithGuardVi).join(", sau đó ");
}

export function describeTargetFilterVi(spec: TargetFilterSpec): string {
  if (spec.scope === "none") return "";
  if (spec.scope === "self") return "bản thân";
  const count =
    (spec.minTargets ?? 1) === (spec.maxTargets ?? spec.minTargets ?? 1)
      ? `${spec.minTargets ?? 1}`
      : `${spec.minTargets ?? 1}–${spec.maxTargets ?? 1}`;
  const quals: string[] = [];
  if (spec.gender === "male") quals.push("Nam");
  if (spec.gender === "female") quals.push("Nữ");
  if (spec.gender === "same_as_self") quals.push("cùng giới tính");
  if (spec.gender === "diff_from_self") quals.push("khác giới tính");
  if (spec.range === "dist_lte_1") quals.push("cự ly ≤ 1");
  if (spec.range === "dist_gt_1") quals.push("cự ly > 1");
  if (spec.range === "in_attack_range") quals.push("trong tầm đánh");
  if (spec.range === "out_attack_range") quals.push("ngoài tầm đánh");
  if (spec.range === "target_can_reach_self") quals.push("có bạn trong tầm đánh của họ");
  if (spec.hp === "wounded") quals.push("đang bị thương");
  if (spec.hp === "full_hp") quals.push("đầy sinh lực");
  if (spec.hp === "hp_gt_self") quals.push("sinh lực > bạn");
  if (spec.hp === "hp_lt_self") quals.push("sinh lực < bạn");
  if (spec.hp === "hp_highest") quals.push("sinh lực nhiều nhất");
  if (spec.hp === "hp_lowest") quals.push("sinh lực ít nhất");
  if (spec.faction === "same_faction") quals.push("cùng thế lực");
  if (spec.faction === "other_faction") quals.push("khác thế lực");
  if (spec.faction === "unrevealed") quals.push("chưa mở tướng");
  if (spec.faction === "revealed_both") quals.push("đã mở 2 tướng");
  if (spec.cards === "has_hand") quals.push("có bài trên tay");
  if (spec.cards === "has_equip") quals.push("có Trang bị");
  if (spec.cards === "hand_gt_self") quals.push("nhiều bài tay hơn bạn");
  if (spec.status === "chained") quals.push("đang nối xích");
  if (spec.status === "flipped") quals.push("đang chồng tướng");
  if (spec.hasMark) quals.push(`có tiêu ký [${spec.hasMark}]`);
  const base = spec.scope === "other_alive" ? "người chơi khác" : "người chơi";
  return `${count} ${base}${quals.length ? ` (${quals.join(", ")})` : ""}`;
}

function describeActiveCostVi(act: NonNullable<FlowSkillSpecV2["active"]>): string {
  const c = act.cost ?? {};
  const parts: string[] = [];
  const minC = c.allHand ? -1 : (c.minCards ?? act.discardCount ?? 0);
  const maxC = c.allHand ? -1 : Math.max(minC, c.maxCards ?? minC);
  if (minC !== 0) {
    const verb =
      c.cardAction === "give_to_target"
        ? "giao"
        : c.cardAction === "show"
          ? "trưng bày"
          : c.cardAction === "put_on_general"
            ? `đặt lên tướng "${c.pileLabel || "kho"}"`
            : c.cardAction === "recast"
              ? "trọng chú"
              : "bỏ";
    const qty = c.allHand
      ? "tất cả bài trên tay"
      : minC === maxC
        ? `${minC} lá`
        : `${minC}–${maxC} lá`;
    const mods: string[] = [];
    if (c.color === "red") mods.push("Đỏ");
    if (c.color === "black") mods.push("Đen");
    if (c.cardCategory === "basic") mods.push("Cơ Bản");
    if (c.cardCategory === "scroll") mods.push("Cẩm Nang");
    if (c.cardCategory === "equipment") mods.push("Trang Bị");
    if (c.cardCategory === "weapon") mods.push("Vũ Khí");
    if (c.cardCategory === "slash") mods.push("[Sát]");
    if (c.multiCardRule === "same_suit") mods.push("cùng chất");
    if (c.multiCardRule === "diff_suit") mods.push("khác chất");
    if (c.multiCardRule === "same_color") mods.push("cùng màu");
    if (c.multiCardRule === "diff_color") mods.push("khác màu");
    if (c.zones?.includes("equip") && !c.zones?.includes("hand")) mods.push("khu Trang Bị");
    else if (c.zones?.includes("equip") && c.zones?.includes("hand")) mods.push("tay/Trang Bị");
    parts.push(`${verb} ${qty}${mods.length ? ` (${mods.join(", ")})` : ""}`);
  }
  if (c.loseHp) parts.push(`mất ${c.loseHp} sinh lực`);
  if (c.loseMaxHp) parts.push(`giảm ${c.loseMaxHp} giới hạn sinh lực`);
  if (c.flipOver) parts.push("đặt chồng tướng");
  if (c.chainSelf) parts.push("nối xích bản thân");
  if (c.hideGeneral) parts.push(`úp ${c.hideGeneral === "primary" ? "Chủ tướng" : "Phó tướng"}`);
  if (c.spendMark) parts.push(`bỏ ${c.spendMark.amount} tiêu ký [${c.spendMark.mark}]`);
  return parts.join(" + ");
}

export function describeFlowSkillVietnamese(spec: FlowSkillSpecV2): string {
  const parts: string[] = [];
  if (spec.tags?.length) parts.push(`${spec.tags.join(", ")}.`);

  if (spec.active) {
    const costStr = describeActiveCostVi(spec.active);
    const tSpec =
      spec.active.targetSpec ?? legacyTargetFilterToSpec(spec.active.targetFilter);
    const tgtStr = describeTargetFilterVi(tSpec);
    parts.push(
      `Giai đoạn ra bài ${spec.active.maxUsesPerPlayPhase} lần${costStr ? `, ${costStr}` : ""}${tgtStr ? `, chọn ${tgtStr}` : ""}: ${describeStepListVi(spec.active.steps, spec.active.stepMode)}.`
    );
  }
  for (const t of spec.triggers ?? []) {
    parts.push(
      `Tại [${t.timings.join("/")}] → ${describeStepListVi(t.steps, t.stepMode)}.`
    );
  }
  for (const v of spec.viewAs ?? []) {
    parts.push(
      `Xem ${v.cardCount} lá${v.sameSuitOnly ? " cùng chất" : ""} như [${CARD_DEFINITIONS[v.asKind]?.name ?? v.asKind}].`
    );
  }
  for (const p of spec.passiveModifiers ?? []) {
    parts.push(`Chỉ số tĩnh (${p.type}: ${p.value}).`);
  }
  return parts.join(" ");
}

/**
 * Converts a legacy Layer 1 DeclarativeSkillSpec into FlowSkillSpecV2
 * so every existing skill opens cleanly inside the Visual Flow Builder v2!
 */
export function convertLegacyDslToFlowV2(
  legacy: import("./framework").DeclarativeSkillSpec
): FlowSkillSpecV2 {
  const out: FlowSkillSpecV2 = {
    version: 2,
    id: legacy.id,
    name: legacy.name,
    description: legacy.description,
    tags: [...(legacy.tags ?? [])],
    frequency: legacy.frequency ?? null,
    compulsory: Boolean(legacy.compulsory),
  };

  if (legacy.kind === "passive_modifier" && legacy.passiveModifier) {
    out.passiveModifiers = [
      {
        type: legacy.passiveModifier.type,
        value: legacy.passiveModifier.value,
      },
    ];
  }

  if (legacy.kind === "view_as" && legacy.viewAs) {
    out.viewAs = legacy.viewAs.map((v) => ({
      asKind: v.asKind,
      usages: [...v.usages],
      outsideOwnTurnOnly: v.outsideOwnTurnOnly,
      cardCount: v.cardCount,
      filter: {
        color: v.filter.color,
        suits: v.filter.suits ? [...v.filter.suits] : undefined,
        kinds: v.filter.kinds ? [...v.filter.kinds] : undefined,
        isSlash: v.filter.isSlash,
        zones: [...v.filter.zones],
      },
    }));
  }

  const mapEffect = (
    e: NonNullable<import("./framework").DeclarativeSkillSpec["effects"]>[number]
  ): FlowStep => {
    switch (e.op) {
      case "draw":
        return {
          op: "draw",
          target: e.target === "event_target" ? "event_target" : "self",
          amount: { source: "const", value: e.amount },
        };
      case "recover":
        return {
          op: "recover_hp",
          target: e.target === "chosen_target" ? "chosen_target" : "self",
          amount: { source: "const", value: e.amount },
        };
      case "lose_hp":
        return {
          op: "lose_hp",
          target:
            e.target === "chosen_target"
              ? "chosen_target"
              : e.target === "event_target"
                ? "event_target"
                : "self",
          amount: { source: "const", value: e.amount },
        };
      case "obtain_damage_cards":
        return { op: "obtain_damage_cards" };
      case "obtain_judge_card":
        return { op: "obtain_judge_card" };
      case "add_mark":
        return {
          op: "add_mark",
          target:
            e.target === "chosen_target"
              ? "chosen_target"
              : e.target === "event_target"
                ? "event_target"
                : "self",
          mark: e.mark,
          amount: e.amount,
        };
      case "modify_damage":
        return { op: "modify_damage", delta: e.delta };
    }
  };

  if (legacy.kind === "trigger" && legacy.timing) {
    const conds: FlowConditionExpr[] = [];
    const c = legacy.condition ?? {};
    if (c.isEventOwner) conds.push({ kind: "is_event_owner" });
    if (c.isEventTarget) conds.push({ kind: "is_event_target" });
    if (c.isOtherPlayer) conds.push({ kind: "is_other_player" });
    if (c.handIsEmpty) conds.push({ kind: "hand_is_empty" });
    if (c.hadHandBeforeLoss) conds.push({ kind: "had_hand_before_loss" });
    if (c.eventHasLimboCards) conds.push({ kind: "event_has_limbo_cards" });
    if (c.judgeCardInLimbo) conds.push({ kind: "judge_card_in_limbo" });
    if (c.outsideOwnTurn) conds.push({ kind: "outside_own_turn" });
    if (c.targetHasMark) conds.push({ kind: "target_has_mark", mark: c.targetHasMark });
    if (c.switchState) conds.push({ kind: "switch_state_is", switchState: c.switchState });

    out.triggers = [
      {
        timings: [legacy.timing],
        compulsory: legacy.compulsory,
        conditions: conds,
        steps: (legacy.effects ?? []).map(mapEffect),
      },
    ];
  }

  if (legacy.kind === "active" && legacy.active) {
    out.active = {
      maxUsesPerPlayPhase: legacy.active.maxUsesPerPlayPhase,
      discardCount: legacy.active.discardHandCount,
      targetFilter: legacy.active.targetFilter,
      steps: legacy.active.effects.map(mapEffect),
    };
  }

  return out;
}
