import { z } from "zod";
import type {
  CardColor,
  CardInstance,
  CardKind,
  DamageContext,
  DamageElement,
  GameLogEntry,
  GameState,
  JudgeContext,
  PendingPrompt,
  PlayerState,
  ResolutionFrame,
  Suit,
  TempModifier,
  TriggerTiming,
} from "../core/types";

/**
 * Layer 0: Engine Primitives exposed to both Layer 1 (JSON DSL) and Layer 2 (Custom TS Hooks).
 */
export interface SkillPrimitives {
  drawCards: (seatIndex: number, count: number, reason?: string) => CardInstance[];
  discardCards: (seatIndex: number, cardIds: string[], reason?: string) => CardInstance[];
  moveCardsToHand: (cardIds: string[], targetSeat: number, reason?: string) => CardInstance[];
  dealDamage: (
    sourceSeat: number | null,
    targetSeat: number,
    amount: number,
    element?: DamageElement,
    sourceCardIds?: string[]
  ) => void;
  recoverHp: (seatIndex: number, amount: number, reason?: string) => number;
  loseHp: (seatIndex: number, amount: number, reason?: string) => void;
  startJudge: (seatIndex: number, reason: string) => void;
  addMark: (targetSeat: number, markKey: string, delta: number) => number;
  removeAllMarks: (targetSeat: number, markKey: string) => number;
  getMark: (targetSeat: number, markKey: string) => number;
  addModifier: (mod: Omit<TempModifier, "id">) => void;
  revealGeneral: (seatIndex: number, slot: "primary" | "deputy") => void;
  log: (
    kind: GameLogEntry["kind"],
    text: string,
    extra?: Partial<Omit<GameLogEntry, "id" | "round" | "timestamp" | "kind" | "text">>
  ) => void;
  pushFrame: (frame: ResolutionFrame) => void;
  setPrompt: (prompt: PendingPrompt) => void;
}

export interface TriggerEventPayload {
  timing: TriggerTiming;
  seatIndex?: number;
  damage?: DamageContext;
  judge?: JudgeContext;
  lostFromSeat?: number;
  lostCardIds?: string[];
  lostEquipCount?: number;
  hadHandBefore?: boolean;
  cardIds?: string[];
  virtualKind?: CardKind;
  [key: string]: unknown;
}

export interface SkillExecutionContext {
  state: GameState;
  seatIndex: number;
  player: PlayerState;
  skillId: string;
  slot: "primary" | "deputy";
  primitives: SkillPrimitives;
  event?: TriggerEventPayload;
}

export interface ViewAsCheckContext {
  state: GameState;
  seatIndex: number;
  player: PlayerState;
  usage: "play_phase" | "respond_dodge" | "respond_slash" | "respond_dying";
  targetCardKind?: CardKind;
}

export interface ViewAsSpec {
  skillId: string;
  skillName: string;
  asKind: CardKind;
  minCards: number;
  maxCards: number;
  allowedCardIds: string[];
  description: string;
}

/**
 * Layer 1: Zod-validated Declarative JSON Skill DSL Schema.
 * Non-coders & Visual Skill Builder author skills directly in this schema.
 */
const ALL_CARD_KINDS = [
  "slash_normal",
  "slash_fire",
  "slash_thunder",
  "dodge",
  "peach",
  "alcohol",
  "dismantle",
  "scroll_snatch",
  "scroll_ex_nihilo",
  "scroll_duel",
  "scroll_savage",
  "scroll_archery",
  "scroll_peach_garden",
  "scroll_nullification",
  "equip_crossbow",
  "equip_qinggang",
  "equip_zhuque_fan",
  "equip_guanshi_axe",
  "equip_serpent_spear",
  "equip_bagua",
  "equip_renwang",
  "equip_vine_armor",
  "equip_chitu",
  "equip_dayuan",
  "equip_zixing",
  "equip_jingfan",
  "equip_dilu",
  "equip_jueying",
  "equip_zhuahuang",
  "equip_hualiu",
  "equip_wooden_ox",
] as const;

export const CardFilterSchema = z.object({
  color: z.enum(["red", "black"]).optional(),
  suits: z.array(z.enum(["spade", "heart", "club", "diamond"])).optional(),
  kinds: z.array(z.enum(ALL_CARD_KINDS)).optional(),
  isSlash: z.boolean().optional(),
  zones: z.array(z.enum(["hand", "equip"])).default(["hand"]),
});

export const TriggerConditionSchema = z.object({
  isEventTarget: z.boolean().optional(),
  isEventOwner: z.boolean().optional(),
  isOtherPlayer: z.boolean().optional(),
  handIsEmpty: z.boolean().optional(),
  hadHandBeforeLoss: z.boolean().optional(),
  eventHasLimboCards: z.boolean().optional(),
  judgeCardInLimbo: z.boolean().optional(),
  targetHasMark: z.string().optional(),
  outsideOwnTurn: z.boolean().optional(),
});

export const DeclarativeEffectSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("draw"), target: z.enum(["self", "event_target"]), amount: z.number().int().min(1) }),
  z.object({ op: z.literal("recover"), target: z.enum(["self", "chosen_target"]), amount: z.number().int().min(1) }),
  z.object({ op: z.literal("lose_hp"), target: z.enum(["self", "event_target", "chosen_target"]), amount: z.number().int().min(1) }),
  z.object({ op: z.literal("obtain_damage_cards") }),
  z.object({ op: z.literal("obtain_judge_card") }),
  z.object({ op: z.literal("add_mark"), target: z.enum(["self", "chosen_target", "event_target"]), mark: z.string(), amount: z.number().int() }),
  z.object({ op: z.literal("modify_damage"), delta: z.number().int() }),
]);

export const DeclarativeSkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  tags: z.array(z.string()).default([]),
  frequency: z.string().nullable().optional(),
  compulsory: z.boolean().default(false),
  kind: z.enum(["view_as", "passive_modifier", "trigger", "active"]),

  // For kind === "view_as"
  viewAs: z
    .array(
      z.object({
        asKind: z.enum(ALL_CARD_KINDS),
        usages: z.array(
          z.enum([
            "play_phase",
            "respond_dodge",
            "respond_slash",
            "respond_dying",
          ])
        ),
        outsideOwnTurnOnly: z.boolean().optional(),
        cardCount: z.number().int().min(1).default(1),
        filter: CardFilterSchema,
      })
    )
    .optional(),

  // For kind === "passive_modifier"
  passiveModifier: z
    .object({
      type: z.enum([
        "slash_limit_delta",
        "hand_limit_delta",
        "distance_offense_delta",
        "distance_defense_delta",
      ]),
      value: z.number(),
    })
    .optional(),

  // For kind === "trigger"
  timing: z
    .enum([
      "phase_prepare",
      "phase_judge",
      "phase_draw",
      "phase_play_start",
      "phase_finish",
      "card_used",
      "damage_before",
      "damage_inflicting",
      "after_damage_taken",
      "after_judge_resolved",
      "cards_lost",
      "general_revealed",
    ])
    .optional(),
  condition: TriggerConditionSchema.optional(),
  effects: z.array(DeclarativeEffectSchema).optional(),

  // For kind === "active"
  active: z
    .object({
      maxUsesPerPlayPhase: z.number().int().min(1).default(1),
      discardHandCount: z.number().int().min(0).default(0),
      targetFilter: z.enum(["none", "any_alive", "wounded_alive", "other_alive"]).default("none"),
      effects: z.array(DeclarativeEffectSchema),
    })
    .optional(),
});

export type DeclarativeSkillSpec = z.infer<typeof DeclarativeSkillSchema>;

/**
 * Unified Runtime Skill Interface (implemented by both Layer 1 DSL Compiler & Layer 2 Custom Hooks).
 */
export interface RuntimeSkill {
  id: string;
  name: string;
  description: string;
  tags: string[];
  frequency?: string | null;
  compulsory: boolean;
  sourceLayer: "dsl" | "custom";
  dslSpec?: DeclarativeSkillSpec;

  /** Static modifiers active while this general is revealed */
  getPassiveModifiers?: (
    state: GameState,
    seatIndex: number
  ) => Array<Omit<TempModifier, "id">>;

  /** ViewAs card conversions available right now */
  getViewAsSpecs?: (ctx: ViewAsCheckContext) => ViewAsSpec[];

  /** Active play-phase ability availability */
  canActivateInPlayPhase?: (
    state: GameState,
    seatIndex: number
  ) => {
    usable: boolean;
    discardCount: number;
    allowedCardIds: string[];
    allowedTargetSeats: number[];
    reason?: string;
  };

  /** Execute active play-phase ability */
  onActivateInPlayPhase?: (
    ctx: SkillExecutionContext,
    input: { cardIds: string[]; targetSeats: number[]; optionId?: string }
  ) => void;

  /** Trigger matching & execution */
  timings?: TriggerTiming[];
  canTrigger?: (ctx: SkillExecutionContext) => boolean;
  onTrigger?: (ctx: SkillExecutionContext) => void;

  /** Multi-step followup handler (e.g. Quách Gia Di Kế card distribution) */
  onFollowup?: (
    ctx: SkillExecutionContext,
    step: string,
    payload: Record<string, unknown>,
    response: { cardIds?: string[]; targetSeat?: number; optionId?: string; done?: boolean }
  ) => void;
}

export class SkillRegistry {
  private readonly skills = new Map<string, RuntimeSkill>();

  register(skill: RuntimeSkill): void {
    this.skills.set(skill.id, skill);
  }

  get(id: string): RuntimeSkill | undefined {
    return this.skills.get(id);
  }

  listAll(): RuntimeSkill[] {
    return Array.from(this.skills.values());
  }
}

export function defineCustomSkill(
  def: Omit<RuntimeSkill, "sourceLayer">
): RuntimeSkill {
  return {
    ...def,
    sourceLayer: "custom",
  };
}

export function matchesCardFilter(
  card: CardInstance,
  filter: z.infer<typeof CardFilterSchema>,
  isSlashFn: (kind: CardKind) => boolean,
  getColorFn: (suit: Suit) => CardColor
): boolean {
  if (filter.color && getColorFn(card.suit) !== filter.color) return false;
  if (filter.suits && !filter.suits.includes(card.suit)) return false;
  if (filter.kinds && !filter.kinds.includes(card.kind)) return false;
  if (filter.isSlash !== undefined && isSlashFn(card.kind) !== filter.isSlash) {
    return false;
  }
  return true;
}
