export type GameMode = "guozhan" | "identity";

export type FactionCode = "wei" | "shu" | "wu" | "qun" | "careerist" | "hidden";

export type Suit = "spade" | "heart" | "club" | "diamond";
export type CardColor = "red" | "black";

export type BuiltInCardKind =
  | "slash_normal"
  | "slash_fire"
  | "slash_thunder"
  | "dodge"
  | "peach"
  | "alcohol"
  | "dismantle"
  | "scroll_snatch"
  | "scroll_ex_nihilo"
  | "scroll_duel"
  | "scroll_savage"
  | "scroll_archery"
  | "scroll_peach_garden"
  | "scroll_nullification"
  | "scroll_nullification_gz"
  | "scroll_amazing_grace"
  | "scroll_await_exhausted"
  | "scroll_borrow_sword"
  | "scroll_iron_chain"
  | "scroll_fire_attack"
  | "scroll_know_enemy"
  | "scroll_befriend_distant"
  | "scroll_indulgence"
  | "scroll_supply_shortage"
  | "scroll_lightning"
  | "equip_crossbow"
  | "equip_qinggang"
  | "equip_double_swords"
  | "equip_ice_sword"
  | "equip_wuliu_sword"
  | "equip_triblade"
  | "equip_qilin_bow"
  | "equip_zhuque_fan"
  | "equip_guanshi_axe"
  | "equip_serpent_spear"
  | "equip_bagua"
  | "equip_renwang"
  | "equip_vine_armor"
  | "equip_silver_lion"
  | "equip_chitu"
  | "equip_dayuan"
  | "equip_zixing"
  | "equip_jingfan"
  | "equip_dilu"
  | "equip_jueying"
  | "equip_zhuahuang"
  | "equip_hualiu"
  | "equip_wooden_ox";

export type CardKind = BuiltInCardKind | (string & {});

export type CardCategory = "basic" | "scroll" | "equipment";
export type DamageElement = "normal" | "fire" | "thunder";

export type EquipSlot =
  | "weapon"
  | "armor"
  | "horse_plus"
  | "horse_minus"
  | "treasure";

export type GuoZhanMarkerKind = "am_duong_ngu" | "tien_phong" | "chau_lien";

export type TurnPhase =
  | "prepare"
  | "judge"
  | "draw"
  | "play"
  | "discard"
  | "finish";

export type IdentityRole = "lord" | "loyalist" | "rebel" | "spy";

export interface CardDefinition {
  kind: CardKind;
  name: string;
  shortSubTitle?: string;
  category: CardCategory;
  isDelayedScroll?: boolean;
  packLabel: string;
  timingLabel: string;
  targetLabel: string;
  effectLabel: string;
  element?: DamageElement;
  equipSlot?: EquipSlot;
  weaponRange?: number;
  imagePath: string | null;
  description: string;
  isSlash?: boolean;
  isAoeScroll?: boolean;
}

export interface CardInstance {
  instanceId: string;
  kind: CardKind;
  suit: Suit;
  rank: number; // 1 = A, 11 = J, 12 = Q, 13 = K
}

export interface GeneralSkillMeta {
  id: string;
  name: string;
  nameZh?: string | null;
  description: string;
  descriptionZh?: string | null;
  tags?: string[];
  frequency?: string | null;
  /** Game-only flag: false when synced from Archive but not yet coded in Game Engine */
  isCoded?: boolean;
}

export interface GeneralVariant {
  id: string;
  archiveCardId?: string;
  archiveSlug?: string | null;
  cardCode?: string | null;
  packNumber?: string | null;
  name: string;
  nameZh?: string | null;
  title?: string | null;
  titleZh?: string | null;
  packName?: string | null;
  faction: Exclude<FactionCode, "hidden" | "careerist">;
  secondaryFaction?: Exclude<FactionCode, "hidden" | "careerist"> | null;
  hp: number;
  hpMax?: number | null;
  gender: "male" | "female" | "unknown";
  imageUrl?: string | null;
  gzImageUrl?: string | null;
  skillIds: string[];
  skillsMeta: GeneralSkillMeta[];
  companionNames?: string[];
  faqNotes?: string | null;
  isVerified?: boolean;
  isDiy?: boolean;
  hasUncodedSkills?: boolean;
  allowIncompletePlay?: boolean;
}

export interface GeneralSlotState {
  generalId: string;
  name: string;
  title?: string | null;
  faction: Exclude<FactionCode, "hidden" | "careerist">;
  secondaryFaction?: Exclude<FactionCode, "hidden" | "careerist"> | null;
  hp: number;
  gender?: "male" | "female" | "unknown";
  imageUrl?: string | null;
  gzImageUrl?: string | null;
  revealed: boolean;
  skillIds: string[];
  skillsMeta: GeneralSkillMeta[];
  companionNames?: string[];
  archiveCardId?: string;
}

export interface EquipmentState {
  weapon: CardInstance | null;
  armor: CardInstance | null;
  horse_plus: CardInstance | null;
  horse_minus: CardInstance | null;
  treasure: CardInstance | null;
}

export interface TempModifier {
  id: string;
  sourceSeat: number;
  targetSeat: number;
  type:
    | "slash_limit_delta"
    | "hand_limit_delta"
    | "damage_delta"
    | "forbid_card_on_target"
    | "distance_offense_delta"
    | "distance_defense_delta"
    | "disable_skills"
    | "immune_card_kind"
    | "immune_card_color"
    | "forbid_target_by_card"
    | "require_extra_dodge"
    | "unblockable_slash"
    | "weapon_range_set";
  value: number;
  cardKind?: CardKind | "slash_any";
  cardColor?: CardColor;
  againstSeat?: number;
  expires: "end_of_turn" | "end_of_round" | "until_consumed";
}

export interface PlayerState {
  seatIndex: number;
  playerId: string;
  displayName: string;
  avatarUrl?: string | null;
  isBot: boolean;
  isDelegated: boolean;
  alive: boolean;
  identity?: IdentityRole;
  faction: FactionCode;
  primary: GeneralSlotState | null;
  deputy: GeneralSlotState | null;
  hp: number;
  hpMax: number;
  hasHalfHp: boolean;
  amDuongNguAwarded: boolean;
  chauLienAwarded: boolean;
  flippedOver: boolean;
  chained: boolean;
  hand: CardInstance[];
  equip: EquipmentState;
  judge: CardInstance[];
  specialPiles: Record<string, CardInstance[]>;
  generalPileMeta: Record<
    string,
    { label: string; visibility: "public" | "private" }
  >;
  marks: Record<string, number>;
  /** Seats/slots privately peeked via [Tiên Phong] */
  peekedSlots: Array<{ targetSeat: number; slot: "primary" | "deputy" }>;
  skippedPhases: TurnPhase[];
  extraTurnsQueued: number;
  disabledSkillIds: string[];
  slashUsedThisTurn: number;
  alcoholUsedThisTurn: number;
  alcoholBuffActive: boolean;
  suitsUsedThisTurn?: Suit[];
  categoriesUsedThisTurn?: CardCategory[];
  colorsUsedThisTurn?: ("red" | "black")[];
  skillUsesThisTurn: Record<string, number>;
  skillUsesThisPhase: Record<string, number>;
  skillUsesThisGame: Record<string, number>;
  skillSwitchStates: Record<string, "yang" | "yin">;
}

export type TriggerTiming =
  | "turn_start"
  | "phase_prepare"
  | "phase_judge_start"
  | "phase_judge"
  | "phase_draw_start"
  | "phase_draw"
  | "phase_draw_end"
  | "phase_play_start"
  | "phase_play_end"
  | "phase_discard_start"
  | "phase_discard_end"
  | "phase_finish"
  | "turn_end"
  | "card_used"
  | "card_responded"
  | "target_specifying"
  | "becoming_target"
  | "target_confirmed"
  | "card_missed"
  | "card_entering_discard"
  | "damage_before"
  | "damage_inflicting"
  | "after_damage_dealt"
  | "after_damage_taken"
  | "hp_recovered"
  | "hp_lost"
  | "dying"
  | "death"
  | "kill_player"
  | "judge_before_effective"
  | "after_judge_resolved"
  | "cards_lost"
  | "cards_gained"
  | "general_revealed"
  | "general_flipped"
  | "pindian_resolved";

export interface DamageContext {
  id: string;
  sourceSeat: number | null;
  targetSeat: number;
  amount: number;
  element: DamageElement;
  sourceCardIds: string[];
  prevented?: boolean;
  isChainPropagation?: boolean;
  armorIgnored?: boolean;
  fromSlash?: boolean;
}

export interface JudgeContext {
  id: string;
  seatIndex: number;
  reason: string;
  cardId: string | null;
  resultSuit?: Suit;
  resultRank?: number;
  claimed?: boolean;
  delayedCard?: CardInstance;
}

export type ResolutionFrame =
  | {
      kind: "turn_step";
      seatIndex: number;
      phase: TurnPhase;
      revealAsked?: boolean;
      turnStartEmitted?: boolean;
      judgeStartEmitted?: boolean;
      drawStartEmitted?: boolean;
      discardStartEmitted?: boolean;
      discardedCardsInPhase?: string[];
    }
  | {
      kind: "use_card_resolve";
      actorSeat: number;
      cardIds: string[];
      virtualKind: CardKind;
      virtualSuit?: Suit;
      virtualRank?: number;
      targetSeats: number[];
      currentTargetIdx: number;
      viaSkillId?: string;
      stage: "declared" | "resolve_targets" | "cleanup";
      targetNullifiedChecked?: boolean;
      nullified?: boolean;
      nullifiedFactions?: FactionCode[];
      amazingGracePool?: string[];
      amazingGraceCards?: Array<{
        card: CardInstance;
        takenBySeat?: number;
        takenByName?: string;
      }>;
      borrowVictimSeat?: number;
      borrowSlashAsked?: boolean;
      fireAttackRevealedCardId?: string;
      fireAttackDiscardAsked?: boolean;
      huongLacChecked?: boolean;
      fanTried?: boolean;
      doubleSwordsTried?: boolean;
      doubleSwordsChoice?: string;
      baguaTried?: boolean;
      axeTried?: boolean;
      iceSwordTried?: boolean;
      iceSwordAccepted?: boolean;
      scrollChoice?: string;
      dodgesNeeded?: number;
      dodged?: boolean;
      slashed?: boolean;
    }
  | {
      kind: "nullification_window";
      scrollKind: CardKind;
      scrollLabel: string;
      targetSeat: number;
      canceled: boolean;
      lastNullifyKind?: CardKind;
      askOrder: number[];
      askCursor: number;
      amazingGraceCards?: Array<{
        card: CardInstance;
        takenBySeat?: number;
        takenByName?: string;
      }>;
    }
  | {
      kind: "duel_resolve";
      initiatorSeat: number;
      targetSeat: number;
      responderSeat: number;
      otherSeat: number;
      sourceCardIds: string[];
    }
  | {
      kind: "bagua_judge_check";
      seatIndex: number;
      judgeId: string;
      stage: "start" | "evaluate";
    }
  | {
      kind: "damage_resolve";
      damage: DamageContext;
      stage: "before" | "inflicting" | "apply_hp" | "check_dying" | "after";
      remainingAfterTriggers: number;
      triggerChainPropagation?: boolean;
      weaponPostHitTried?: boolean;
    }
  | {
      kind: "dying_resolve";
      dyingSeat: number;
      sourceSeat: number | null;
      askOrder: number[];
      askCursor: number;
    }
  | {
      kind: "judge_resolve";
      judge: JudgeContext;
      stage: "flip" | "before_effective" | "after_trigger" | "cleanup";
    }
  | {
      kind: "scry_resolve";
      seatIndex: number;
      cardIds: string[];
      reason: string;
    }
  | {
      kind: "pindian_resolve";
      initiatorSeat: number;
      targetSeat: number;
      initiatorCardId?: string;
      targetCardId?: string;
      reason: string;
    }
  | {
      kind: "flow_resume";
      seatIndex: number;
      skillId: string;
      slot: "primary" | "deputy";
      steps: unknown[];
      cursor: number;
      vars: Record<string, unknown>;
      eventData?: Record<string, unknown>;
    }
  | {
      kind: "dismantle_pick";
      actorSeat: number;
      targetSeat: number;
      sourceCardIds: string[];
      mode?: "discard" | "obtain";
    }
  | {
      kind: "trigger_queue";
      timing: TriggerTiming;
      eventData: Record<string, unknown>;
      candidates: Array<{
        seatIndex: number;
        skillId: string;
        slot: "primary" | "deputy";
      }>;
      cursor: number;
    }
  | {
      kind: "skill_effect_followup";
      seatIndex: number;
      skillId: string;
      step: string;
      payload: Record<string, unknown>;
    };

export type PendingPromptType =
  | "draft_generals"
  | "mulligan_hand"
  | "play_phase"
  | "respond_dodge"
  | "respond_slash"
  | "respond_nullification"
  | "respond_dying"
  | "discard_phase"
  | "confirm_skill"
  | "choose_dismantle_card"
  | "choose_axe_discard"
  | "choose_cards_and_target"
  | "choose_option"
  | "scry_cards"
  | "pindian_pick"
  | "modify_judge"
  | "pick_target";

export interface PromptOption {
  id: string;
  label: string;
  description?: string;
}

export interface PendingPrompt {
  id: string;
  type: PendingPromptType;
  seatIndex: number;
  message: string;
  skillId?: string;
  skillName?: string;
  timeoutSeconds: number;
  minCards?: number;
  maxCards?: number;
  allowedCardIds?: string[];
  allowedTargetSeats?: number[];
  dismantleTargetSeat?: number;
  dismantleHandCount?: number;
  dismantleEquipSlots?: Array<{ slot: EquipSlot; card: CardInstance }>;
  dismantleJudgeCards?: CardInstance[];
  options?: PromptOption[];
  draftPools?: Record<number, GeneralVariant[]>;
  draftSelections?: Record<
    number,
    { primaryId: string; deputyId: string | null }
  >;
  mulliganRemaining?: Record<number, number>;
  mulliganReady?: Record<number, boolean>;
  scryCards?: CardInstance[];
  pindianInitiatorSeat?: number;
  pindianTargetSeat?: number;
  pindianSubmittedSeats?: number[];
  judgeCard?: CardInstance;
  judgeTargetSeat?: number;
  minTargets?: number;
  maxTargets?: number;
  canCancel?: boolean;
  meta?: Record<string, unknown>;
}

export interface GameLogEntry {
  id: number;
  round: number;
  timestamp: number;
  kind: "system" | "action" | "skill" | "damage" | "judge" | "stack" | "debug";
  text: string;
  actorSeat?: number;
  targetSeat?: number;
  cardIds?: string[];
  stackDepth?: number;
  detail?: string;
}

export interface RngState {
  seed: number;
  state: number;
  calls: number;
}

export interface LimboEntry {
  card: CardInstance;
  actorSeat: number;
  targetSeats: number[];
  label: string;
  virtualKind?: CardKind;
}

export interface TurnCenterCard {
  id: string;
  card: CardInstance;
  actorSeat: number;
  actorName: string;
  targetNames: string[];
  actionLabel: string;
  isJudge?: boolean;
}

export interface VisualGameEvent {
  id: number;
  kind:
    | "play_card"
    | "respond_card"
    | "equip_card"
    | "discard_cards"
    | "draw_cards"
    | "obtain_cards"
    | "transfer_cards"
    | "judge_card"
    | "damage"
    | "recover"
    | "skill_trigger"
    | "dying"
    | "death"
    | "flip_over"
    | "chained"
    | "pindian"
    | "scry"
    | "modify_judge"
    | "lightning_strike";
  actorSeat: number;
  sourceSeat?: number;
  sourceZone?: "center" | "discard" | "limbo" | "hand" | "equip" | "judge" | "deck";
  targetSeats?: number[];
  cards?: CardInstance[];
  count?: number;
  label?: string;
  amount?: number;
  element?: DamageElement;
  virtualKind?: CardKind;
  equipSlot?: EquipSlot;
  skillId?: string;
  generalId?: string;
}

export interface GameConfig {
  mode: GameMode;
  seatCount: number;
  seed: number;
  debugMode: boolean;
  draftPoolSize: number;
  mulliganLimit: number;
  draftTimeoutSeconds: number;
  turnTimeoutSeconds: number;
  responseTimeoutSeconds: number;
}

export interface ReplayActionRecord {
  index: number;
  action: GameAction;
}

export interface GameState {
  id: string;
  config: GameConfig;
  status: "lobby" | "drafting" | "playing" | "finished";
  winnerFaction: FactionCode | null;
  winnerSeats: number[];
  round: number;
  activeSeatIndex: number;
  currentPhase: TurnPhase;
  firstRevealAwarded: boolean;
  rng: RngState;
  allCardsById: Record<string, CardInstance>;
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  limbo: LimboEntry[];
  turnCenterCards: TurnCenterCard[];
  players: PlayerState[];
  stack: ResolutionFrame[];
  stackOpsInCurrentAction: number;
  pendingPrompt: PendingPrompt | null;
  modifiers: TempModifier[];
  logs: GameLogEntry[];
  nextLogId: number;
  nextEventId: number;
  visualEvents: VisualGameEvent[];
  nextVisualEventId: number;
  actionHistory: ReplayActionRecord[];
  generalCatalog: GeneralVariant[];
}

export type GameAction =
  | {
      type: "submit_draft";
      seatIndex: number;
      primaryId: string;
      deputyId: string | null;
    }
  | {
      type: "mulligan_hand";
      seatIndex: number;
      action: "redraw" | "keep";
    }
  | {
      type: "play_card";
      seatIndex: number;
      cardIds: string[];
      targetSeats: number[];
      asKind?: CardKind;
      viaSkillId?: string;
      recast?: boolean;
    }
  | {
      type: "activate_skill";
      seatIndex: number;
      skillId: string;
      cardIds?: string[];
      targetSeats?: number[];
      optionId?: string;
    }
  | {
      type: "use_marker";
      seatIndex: number;
      marker: GuoZhanMarkerKind;
      optionId?: "draw" | "hand_limit" | "recover" | "peek";
      targetSeat?: number;
      slot?: "primary" | "deputy";
    }
  | {
      type: "wooden_ox_action";
      seatIndex: number;
      cardId: string;
      targetSeat?: number;
    }
  | {
      type: "reveal_general";
      seatIndex: number;
      slot: "primary" | "deputy";
    }
  | {
      type: "end_play_phase";
      seatIndex: number;
    }
  | {
      type: "respond_cards";
      seatIndex: number;
      cardIds: string[];
      viaSkillId?: string;
      asKind?: CardKind;
      pass?: boolean;
    }
  | {
      type: "confirm_skill";
      seatIndex: number;
      accept: boolean;
    }
  | {
      type: "choose_dismantle";
      seatIndex: number;
      zone: "hand" | "equip" | "judge";
      handIndex?: number;
      equipSlot?: EquipSlot;
      cardId?: string;
    }
  | {
      type: "choose_cards_and_target";
      seatIndex: number;
      cardIds: string[];
      targetSeat?: number;
      done?: boolean;
    }
  | {
      type: "choose_option";
      seatIndex: number;
      optionId: string;
    }
  | {
      type: "submit_scry";
      seatIndex: number;
      topCardIds: string[];
      bottomCardIds: string[];
    }
  | {
      type: "submit_pindian";
      seatIndex: number;
      cardId: string;
    }
  | {
      type: "modify_judge_action";
      seatIndex: number;
      cardId?: string;
      pass?: boolean;
    }
  | {
      type: "choose_targets";
      seatIndex: number;
      targetSeats: number[];
      cancel?: boolean;
    }
  | {
      type: "toggle_delegate";
      seatIndex: number;
      delegated: boolean;
    }
  | {
      type: "debug_give_card";
      seatIndex: number;
      targetSeat: number;
      cardKind: CardKind;
      destination: "hand" | "top_of_deck";
    }
  | {
      type: "debug_set_generals";
      seatIndex: number;
      targetSeat: number;
      primaryId: string;
      deputyId: string | null;
      reveal?: boolean;
    }
  | {
      type: "debug_trigger_judge";
      seatIndex: number;
      targetSeat: number;
      reason?: string;
    }
  | {
      type: "debug_adjust_hp";
      seatIndex: number;
      targetSeat: number;
      delta: number;
    }
  | {
      type: "debug_add_mark";
      seatIndex: number;
      targetSeat: number;
      mark: string;
      delta: number;
    };

export interface ActionResult {
  ok: boolean;
  error?: string;
  state: GameState;
}
