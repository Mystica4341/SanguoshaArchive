import {
  CARD_DEFINITIONS,
  CLASSIC_COMPANION_PAIRS,
  FACTION_LABELS,
  buildDeckV1,
  formatCardLabel,
  formatSuitSymbol,
  getAttackRange,
  getCardColor,
  getHandLimit,
  getSeatDistance,
  getSlashLimit,
  isSlashKind,
} from "../rules/deck-v1";
import { getCustomCardEffect } from "../rules/custom-card-registry";
import {
  type RuntimeSkill,
  type SkillPrimitives,
  type SkillRegistry,
  type TriggerEventPayload,
  type ViewAsSpec,
} from "../skills/framework";
import {
  getSkillSwitchState,
  isCompulsorySkill,
  isSkillActiveInSlot,
  recordSkillTagExecution,
} from "../skills/tag-rules";
import {
  DEFAULT_OFFICIAL_GENERALS,
  createDefaultSkillRegistry,
} from "../skills/presets/official-v1";
import { createRng, fnv1aHash, pickRandom, shuffleInPlace } from "./rng";
import type {
  ActionResult,
  CardInstance,
  CardKind,
  DamageContext,
  DamageElement,
  EquipSlot,
  FactionCode,
  GameAction,
  GameConfig,
  GameLogEntry,
  GameState,
  GeneralSlotState,
  GeneralVariant,
  JudgeContext,
  PendingPrompt,
  PlayerState,
  PromptOption,
  ResolutionFrame,
  Suit,
  TriggerTiming,
  VisualGameEvent,
} from "./types";
import {
  drawFromBottomOfDeck,
  drawFromDeck,
  extractCardById,
  getPlayerZoneCardCount,
  moveCardToBottomOfDeck,
  moveCardToDiscard,
  moveCardToHand,
  moveCardToJudge,
  moveCardToLimbo,
  moveCardToSpecialPile,
  moveCardToTopOfDeck,
} from "./zones";
import { runFlowResumeFrame } from "../skills/flow-runtime-hook";

export const MAX_STACK_OPS_PER_ACTION = 100;

export interface CreateMatchSeatInput {
  playerId: string;
  displayName: string;
  avatarUrl?: string | null;
  isBot: boolean;
}

export interface CreateMatchOptions {
  id: string;
  config: Partial<GameConfig>;
  seats: CreateMatchSeatInput[];
  generalCatalog?: GeneralVariant[];
  customDeck?: CardInstance[];
  presetGenerals?: Record<
    number,
    { primaryId: string; deputyId: string | null; reveal?: boolean }
  >;
}

const DEFAULT_REGISTRY = createDefaultSkillRegistry();

function cloneGeneralSlot(slot: GeneralSlotState | null): GeneralSlotState | null {
  if (!slot) return null;
  return {
    ...slot,
    skillIds: slot.skillIds.slice(),
  };
}

function clonePlayerState(p: PlayerState): PlayerState {
  const specialPiles: Record<string, CardInstance[]> = {};
  for (const key in p.specialPiles) {
    specialPiles[key] = p.specialPiles[key].slice();
  }
  return {
    ...p,
    primary: cloneGeneralSlot(p.primary),
    deputy: cloneGeneralSlot(p.deputy),
    hand: p.hand.slice(),
    equip: { ...p.equip },
    judge: p.judge.slice(),
    specialPiles,
    generalPileMeta: { ...p.generalPileMeta },
    marks: { ...p.marks },
    peekedSlots: p.peekedSlots.slice(),
    skippedPhases: p.skippedPhases.slice(),
    disabledSkillIds: p.disabledSkillIds.slice(),
    skillUsesThisTurn: { ...p.skillUsesThisTurn },
    skillUsesThisPhase: { ...p.skillUsesThisPhase },
    skillUsesThisGame: { ...p.skillUsesThisGame },
    skillSwitchStates: { ...p.skillSwitchStates },
  };
}

/**
 * High-performance structural GameState cloner:
 * Shares immutable references (config, generalCatalog, allCardsById) and shallow-slices
 * append-only arrays (logs, visualEvents, actionHistory, piles) instead of O(N) structuredClone!
 */
function cloneState(state: GameState): GameState {
  return {
    ...state,
    winnerSeats: state.winnerSeats.slice(),
    rng: { ...state.rng },
    drawPile: state.drawPile.slice(),
    discardPile: state.discardPile.slice(),
    limbo: state.limbo.slice(),
    turnCenterCards: state.turnCenterCards.slice(),
    players: state.players.map(clonePlayerState),
    stack: state.stack.length > 0 ? structuredClone(state.stack) : [],
    pendingPrompt: state.pendingPrompt ? structuredClone(state.pendingPrompt) : null,
    modifiers: state.modifiers.slice(),
    logs: state.logs.slice(),
    visualEvents: state.visualEvents.slice(),
    actionHistory: state.actionHistory.slice(),
  };
}

function nextId(state: GameState, prefix: string): string {
  state.nextEventId += 1;
  return `${prefix}_${state.nextEventId}`;
}

export function appendLog(
  state: GameState,
  kind: GameLogEntry["kind"],
  text: string,
  extra?: Partial<Omit<GameLogEntry, "id" | "round" | "timestamp" | "kind" | "text">>
): void {
  state.nextLogId += 1;
  state.logs.push({
    id: state.nextLogId,
    round: state.round,
    timestamp: state.nextLogId * 100,
    kind,
    text,
    stackDepth: state.stack.length,
    ...extra,
  });
  if (state.logs.length > 400) {
    state.logs.splice(0, state.logs.length - 400);
  }
}

function getPublicActorName(player: PlayerState): string {
  if (player.primary?.revealed) return player.primary.name;
  if (player.deputy?.revealed) return player.deputy.name;
  return player.displayName;
}

function recordTurnCenterCards(
  state: GameState,
  cards: CardInstance[],
  actorSeat: number,
  actionLabel: string,
  targetSeats: number[] = [],
  isJudge = false
): void {
  const actor = state.players[actorSeat];
  if (!actor || cards.length === 0) return;
  const actorName = getPublicActorName(actor);
  const targetNames = targetSeats
    .filter((s) => s !== actorSeat && state.players[s])
    .map((s) => getPublicActorName(state.players[s]));

  for (const c of cards) {
    state.turnCenterCards.push({
      id: nextId(state, "tcc"),
      card: { ...c },
      actorSeat,
      actorName,
      targetNames,
      actionLabel,
      ...(isJudge ? { isJudge: true } : {}),
    });
  }
  if (state.turnCenterCards.length > 10) {
    state.turnCenterCards.splice(0, state.turnCenterCards.length - 10);
  }
}

function pushVisualEvent(
  state: GameState,
  ev: Omit<VisualGameEvent, "id">
): void {
  state.nextVisualEventId += 1;
  state.visualEvents.push({
    id: state.nextVisualEventId,
    ...ev,
  });
  if (state.visualEvents.length > 36) {
    state.visualEvents.splice(0, state.visualEvents.length - 36);
  }
}

function toGeneralSlot(variant: GeneralVariant, revealed: boolean): GeneralSlotState {
  return {
    generalId: variant.id,
    name: variant.name,
    title: variant.title ?? null,
    faction: variant.faction,
    secondaryFaction: variant.secondaryFaction ?? null,
    hp: variant.hp,
    gender: variant.gender ?? "unknown",
    imageUrl: variant.imageUrl ?? null,
    gzImageUrl: variant.gzImageUrl ?? null,
    revealed,
    skillIds: [...variant.skillIds],
    skillsMeta: variant.skillsMeta.map((m) => ({ ...m })),
    companionNames: variant.companionNames ? [...variant.companionNames] : undefined,
    archiveCardId: variant.archiveCardId,
  };
}

export function isCompanionPair(
  a: Pick<GeneralSlotState, "name" | "companionNames">,
  b: Pick<GeneralSlotState, "name" | "companionNames">
): boolean {
  const an = a.name.trim().toLowerCase();
  const bn = b.name.trim().toLowerCase();
  if (!an || !bn || an === bn) return false;
  if (a.companionNames !== undefined || b.companionNames !== undefined) {
    if (a.companionNames?.some((c) => c.trim().toLowerCase() === bn)) return true;
    if (b.companionNames?.some((c) => c.trim().toLowerCase() === an)) return true;
    return false;
  }
  return CLASSIC_COMPANION_PAIRS.some(([x, y]) => {
    const xl = x.toLowerCase();
    const yl = y.toLowerCase();
    return (an === xl && bn === yl) || (an === yl && bn === xl);
  });
}

function hasRevealedSkill(player: PlayerState, skillId: string): boolean {
  return (
    Boolean(player.primary?.revealed && player.primary.skillIds.includes(skillId)) ||
    Boolean(player.deputy?.revealed && player.deputy.skillIds.includes(skillId))
  );
}

export function getSharedFactions(
  a: GeneralVariant,
  b: GeneralVariant
): Array<Exclude<FactionCode, "hidden" | "careerist">> {
  const aList = [a.faction, ...(a.secondaryFaction ? [a.secondaryFaction] : [])];
  const bList = [b.faction, ...(b.secondaryFaction ? [b.secondaryFaction] : [])];
  return aList.filter((f) => bList.includes(f));
}

export function canPairInGuoZhan(a: GeneralVariant, b: GeneralVariant): boolean {
  if (a.id === b.id || a.name === b.name) return false;
  return getSharedFactions(a, b).length > 0;
}

function generateDraftPools(
  state: GameState,
  catalog: GeneralVariant[],
  poolSize: number
): Record<number, GeneralVariant[]> {
  const pools: Record<number, GeneralVariant[]> = {};
  for (const p of state.players) {
    pools[p.seatIndex] = [];
  }

  const seenNames = new Set<string>();
  const uniqueDeck: GeneralVariant[] = [];
  for (const g of catalog) {
    const key = g.name.trim().toLowerCase();
    if (!seenNames.has(key)) {
      seenNames.add(key);
      uniqueDeck.push(g);
    }
  }
  shuffleInPlace(uniqueDeck, state.rng);

  const remaining = [...uniqueDeck];
  const takeById = (id: string): GeneralVariant | null => {
    const idx = remaining.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    return remaining.splice(idx, 1)[0];
  };

  if (state.config.mode === "guozhan") {
    for (const player of state.players) {
      const factionBuckets = new Map<string, GeneralVariant[]>();
      for (const g of remaining) {
        const list = factionBuckets.get(g.faction) ?? [];
        list.push(g);
        factionBuckets.set(g.faction, list);
      }
      const validFactions = Array.from(factionBuckets.entries()).filter(
        ([, list]) => list.length >= 2
      );
      if (validFactions.length > 0) {
        const pickIdx =
          (state.rng.calls + player.seatIndex) % validFactions.length;
        const [, list] = validFactions[pickIdx];
        const first = takeById(list[0].id);
        const second = takeById(list[1].id);
        if (first) pools[player.seatIndex].push(first);
        if (second) pools[player.seatIndex].push(second);
      }
    }
  }

  let progress = true;
  while (progress && remaining.length > 0) {
    progress = false;
    for (const player of state.players) {
      if (pools[player.seatIndex].length < poolSize && remaining.length > 0) {
        pools[player.seatIndex].push(remaining.shift()!);
        progress = true;
      }
    }
  }

  for (const player of state.players) {
    shuffleInPlace(pools[player.seatIndex], state.rng);
  }

  return pools;
}

function applyGeneralPairToPlayer(
  state: GameState,
  seatIndex: number,
  primary: GeneralVariant,
  deputy: GeneralVariant | null,
  forceReveal = false
): void {
  const player = state.players[seatIndex];
  const isIdentity = state.config.mode === "identity";
  const revealNow = isIdentity || forceReveal;

  player.primary = toGeneralSlot(primary, revealNow);
  player.deputy = deputy && !isIdentity ? toGeneralSlot(deputy, revealNow) : null;
  player.amDuongNguAwarded = false;
  player.chauLienAwarded = false;

  if (isIdentity) {
    const bonus = player.identity === "lord" && state.players.length >= 4 ? 1 : 0;
    const baseHp =
      primary.hp <= 2.5 ? Math.round(primary.hp * 2) : Math.floor(primary.hp);
    player.hpMax = Math.max(1, baseHp + bonus);
    player.hp = player.hpMax;
    player.hasHalfHp = false;
    player.faction = primary.faction;
  } else {
    const rawSum = primary.hp + (deputy ? deputy.hp : 0);
    const flooredHp = Math.max(1, Math.floor(rawSum));
    player.hpMax = flooredHp;
    player.hp = flooredHp;
    player.hasHalfHp = !Number.isInteger(rawSum);
    delete player.marks.am_duong_ngu;
    if (revealNow) {
      const shared = deputy ? getSharedFactions(primary, deputy) : [primary.faction];
      player.faction = shared[0] ?? primary.faction;
      if (player.primary?.revealed && player.deputy?.revealed) {
        if (player.hasHalfHp) {
          player.amDuongNguAwarded = true;
          player.marks.am_duong_ngu = (player.marks.am_duong_ngu ?? 0) + 1;
        }
        if (isCompanionPair(player.primary, player.deputy)) {
          player.chauLienAwarded = true;
          player.marks.chau_lien = (player.marks.chau_lien ?? 0) + 1;
        }
      }
    } else {
      player.faction = "hidden";
    }
  }
}

function getAllPlayerSkillEntries(
  player: PlayerState,
  includeUnrevealed: boolean
): Array<{ skillId: string; slot: "primary" | "deputy"; revealed: boolean }> {
  const list: Array<{
    skillId: string;
    slot: "primary" | "deputy";
    revealed: boolean;
  }> = [];
  if (player.primary && (includeUnrevealed || player.primary.revealed)) {
    for (const sid of player.primary.skillIds) {
      list.push({
        skillId: sid,
        slot: "primary",
        revealed: player.primary.revealed,
      });
    }
  }
  if (player.deputy && (includeUnrevealed || player.deputy.revealed)) {
    for (const sid of player.deputy.skillIds) {
      list.push({
        skillId: sid,
        slot: "deputy",
        revealed: player.deputy.revealed,
      });
    }
  }
  return list;
}

function getEffectiveSlashLimit(
  state: GameState,
  seatIndex: number,
  registry: SkillRegistry,
  includeUnrevealed = true
): number {
  let limit = getSlashLimit(state, seatIndex);
  const player = state.players[seatIndex];
  for (const entry of getAllPlayerSkillEntries(player, includeUnrevealed)) {
    const skill = registry.get(entry.skillId);
    if (!skill?.getPassiveModifiers) continue;
    if (!isSkillActiveInSlot(state, player, skill, entry.slot).allowed) continue;
    for (const mod of skill.getPassiveModifiers(state, seatIndex)) {
      if (mod.type === "slash_limit_delta") {
        limit += mod.value;
      }
    }
  }
  return limit;
}

function getEffectiveOffenseDistanceDelta(
  state: GameState,
  seatIndex: number,
  registry: SkillRegistry,
  includeUnrevealed = false
): number {
  let delta = 0;
  const player = state.players[seatIndex];
  for (const entry of getAllPlayerSkillEntries(player, includeUnrevealed)) {
    const skill = registry.get(entry.skillId);
    if (!skill?.getPassiveModifiers) continue;
    if (!isSkillActiveInSlot(state, player, skill, entry.slot).allowed) continue;
    for (const mod of skill.getPassiveModifiers(state, seatIndex)) {
      if (mod.type === "distance_offense_delta") {
        delta += mod.value;
      }
    }
  }
  return delta;
}

function isCardForbiddenOnTarget(
  state: GameState,
  actorSeat: number,
  targetSeat: number,
  virtualKind: CardKind
): boolean {
  for (const mod of state.modifiers) {
    if (
      mod.type === "forbid_card_on_target" &&
      mod.targetSeat === actorSeat &&
      mod.againstSeat === targetSeat
    ) {
      if (mod.cardKind === "slash_any" && isSlashKind(virtualKind)) return true;
      if (mod.cardKind === virtualKind) return true;
    }
  }
  return false;
}

export function getUsableHandCards(player: PlayerState): CardInstance[] {
  const ox = player.specialPiles.wooden_ox ?? [];
  return ox.length > 0 ? [...player.hand, ...ox] : player.hand;
}

function flushWoodenOxCardsToDiscard(
  state: GameState,
  player: PlayerState
): void {
  const ox = player.specialPiles.wooden_ox;
  if (!ox || ox.length === 0) return;
  const ids = ox.map((c) => c.instanceId);
  for (const cid of ids) {
    moveCardToDiscard(state, cid);
  }
}

function getPlayerViewAsSpecs(
  state: GameState,
  seatIndex: number,
  usage: "play_phase" | "respond_dodge" | "respond_slash" | "respond_dying",
  registry: SkillRegistry = DEFAULT_REGISTRY
): ViewAsSpec[] {
  const player = state.players[seatIndex];
  if (!player || !player.alive) return [];
  const specs: ViewAsSpec[] = [];
  for (const entry of getAllPlayerSkillEntries(player, true)) {
    const skill = registry.get(entry.skillId);
    if (!skill?.getViewAsSpecs) continue;
    if (!isSkillActiveInSlot(state, player, skill, entry.slot).allowed) continue;
    const found = skill.getViewAsSpecs({
      state,
      seatIndex,
      player,
      usage,
    });
    specs.push(...found);
  }
  // Built-in Weapon ViewAs: [Trượng Bát Xà Mâu] (use 2 hand/ox cards as Normal Slash)
  if (
    player.equip.weapon?.kind === "equip_serpent_spear" &&
    (usage === "play_phase" || usage === "respond_slash")
  ) {
    const usable = getUsableHandCards(player);
    if (usable.length >= 2) {
      specs.push({
        skillId: "equip_serpent_spear",
        skillName: "Trượng Bát Xà Mâu",
        asKind: "slash_normal",
        minCards: 2,
        maxCards: 2,
        allowedCardIds: usable.map((c) => c.instanceId),
        description: "Dùng 2 lá bài trên tay xem như 1 [Sát] Thường.",
      });
    }
  }
  return specs;
}

function getClockwiseSeatsStartingFrom(
  state: GameState,
  startSeat: number
): number[] {
  const total = state.players.length;
  const order: number[] = [];
  for (let offset = 0; offset < total; offset += 1) {
    const idx = (startSeat + offset) % total;
    if (state.players[idx].alive) {
      order.push(idx);
    }
  }
  return order;
}

export function getLegalTargetsForCard(
  state: GameState,
  actorSeat: number,
  virtualKind: CardKind,
  registry: SkillRegistry = DEFAULT_REGISTRY
): number[] {
  const actor = state.players[actorSeat];
  if (!actor || !actor.alive) return [];
  const def = CARD_DEFINITIONS[virtualKind];

  if (def.category === "equipment") {
    return [actorSeat];
  }

  if (isSlashKind(virtualKind)) {
    const limit = getEffectiveSlashLimit(state, actorSeat, registry, true);
    if (actor.slashUsedThisTurn >= limit) return [];
    const range = getAttackRange(state, actorSeat);
    const passiveOffense = getEffectiveOffenseDistanceDelta(
      state,
      actorSeat,
      registry,
      true
    );
    return state.players
      .filter((p) => {
        if (!p.alive || p.seatIndex === actorSeat) return false;
        if (hasRevealedSkill(p, "khong_thanh") && p.hand.length === 0) return false;
        const dist = Math.max(
          1,
          getSeatDistance(state, actorSeat, p.seatIndex) + passiveOffense
        );
        const unlimitedByLietCung =
          hasRevealedSkill(actor, "liet_cung") && p.hand.length <= actor.hand.length;
        return (
          (dist <= range || unlimitedByLietCung) &&
          !isCardForbiddenOnTarget(state, actorSeat, p.seatIndex, virtualKind)
        );
      })
      .map((p) => p.seatIndex);
  }

  const customCardHook = getCustomCardEffect(virtualKind);
  if (customCardHook?.getLegalTargets) {
    return customCardHook.getLegalTargets(state, actorSeat);
  }

  if (virtualKind === "peach") {
    return actor.hp < actor.hpMax ? [actorSeat] : [];
  }

  if (virtualKind === "alcohol") {
    return actor.alcoholUsedThisTurn < 1 ? [actorSeat] : [];
  }

  if (virtualKind === "scroll_ex_nihilo") {
    return [actorSeat];
  }

  if (virtualKind === "dismantle") {
    return state.players
      .filter(
        (p) =>
          p.alive &&
          p.seatIndex !== actorSeat &&
          getPlayerZoneCardCount(state, p.seatIndex).total > 0
      )
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_snatch") {
    const hasKyTai = getAllPlayerSkillEntries(actor, true).some((e) => e.skillId === "ky_tai");
    const passiveOffense = getEffectiveOffenseDistanceDelta(
      state,
      actorSeat,
      registry,
      true
    );
    return state.players
      .filter((p) => {
        if (!p.alive || p.seatIndex === actorSeat) return false;
        if (getPlayerZoneCardCount(state, p.seatIndex).total === 0) return false;
        if (hasRevealedSkill(p, "khiem_ton")) return false;
        if (hasKyTai) return true;
        const dist = Math.max(
          1,
          getSeatDistance(state, actorSeat, p.seatIndex) + passiveOffense
        );
        return dist <= 1;
      })
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_duel") {
    return state.players
      .filter(
        (p) =>
          p.alive &&
          p.seatIndex !== actorSeat &&
          !(hasRevealedSkill(p, "khong_thanh") && p.hand.length === 0)
      )
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_savage" || virtualKind === "scroll_archery") {
    return getClockwiseSeatsStartingFrom(state, actorSeat).filter((s) => {
      if (s === actorSeat) return false;
      const p = state.players[s];
      if (
        virtualKind === "scroll_savage" &&
        (hasRevealedSkill(p, "hoa_thu") || hasRevealedSkill(p, "cu_tuong"))
      ) {
        return false;
      }
      return true;
    });
  }

  if (virtualKind === "scroll_peach_garden" || virtualKind === "scroll_amazing_grace") {
    return getClockwiseSeatsStartingFrom(state, actorSeat);
  }

  if (virtualKind === "scroll_await_exhausted") {
    return getClockwiseSeatsStartingFrom(state, actorSeat).filter((s) => {
      if (s === actorSeat) return true;
      const p = state.players[s];
      return (
        p.alive &&
        actor.faction !== "hidden" &&
        actor.faction !== "careerist" &&
        p.faction === actor.faction
      );
    });
  }

  if (virtualKind === "scroll_borrow_sword") {
    return state.players
      .filter((p) => {
        if (!p.alive || p.seatIndex === actorSeat || !p.equip.weapon) return false;
        const theirRange = getAttackRange(state, p.seatIndex);
        const theirOffense = getEffectiveOffenseDistanceDelta(
          state,
          p.seatIndex,
          registry,
          true
        );
        return state.players.some(
          (v) =>
            v.alive &&
            v.seatIndex !== p.seatIndex &&
            Math.max(1, getSeatDistance(state, p.seatIndex, v.seatIndex) + theirOffense) <= theirRange &&
            !isCardForbiddenOnTarget(state, p.seatIndex, v.seatIndex, "slash_normal")
        );
      })
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_iron_chain") {
    // Any alive seat (including self to toggle Hoành Trí; Trọng Chú now has its own dedicated button!)
    return getClockwiseSeatsStartingFrom(state, actorSeat);
  }

  if (virtualKind === "scroll_fire_attack") {
    return state.players
      .filter((p) => p.alive && p.hand.length > 0)
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_know_enemy") {
    // Other alive players with hand or unrevealed general (Trọng Chú has its own dedicated button!)
    return getClockwiseSeatsStartingFrom(state, actorSeat).filter((s) => {
      if (s === actorSeat) return false;
      const p = state.players[s];
      const hasHidden =
        (p.primary && !p.primary.revealed) || (p.deputy && !p.deputy.revealed);
      return p.hand.length > 0 || Boolean(hasHidden);
    });
  }

  if (virtualKind === "scroll_befriend_distant") {
    return state.players
      .filter(
        (p) =>
          p.alive &&
          p.seatIndex !== actorSeat &&
          p.faction !== "hidden" &&
          (actor.faction === "hidden" ||
            actor.faction === "careerist" ||
            p.faction !== actor.faction)
      )
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_indulgence") {
    return state.players
      .filter(
        (p) =>
          p.alive &&
          p.seatIndex !== actorSeat &&
          !hasRevealedSkill(p, "khiem_ton") &&
          !p.judge.some((j) => j.kind === "scroll_indulgence")
      )
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_supply_shortage") {
    const hasKyTai = getAllPlayerSkillEntries(actor, true).some((e) => e.skillId === "ky_tai");
    const hasDoanLuong = getAllPlayerSkillEntries(actor, true).some((e) => e.skillId === "doan_luong");
    const passiveOffense = getEffectiveOffenseDistanceDelta(
      state,
      actorSeat,
      registry,
      true
    );
    return state.players
      .filter((p) => {
        if (!p.alive || p.seatIndex === actorSeat) return false;
        if (p.judge.some((j) => j.kind === "scroll_supply_shortage")) return false;
        if (hasKyTai) return true;
        const dist = Math.max(
          1,
          getSeatDistance(state, actorSeat, p.seatIndex) + passiveOffense
        );
        return dist <= (hasDoanLuong ? 2 : 1);
      })
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_lightning") {
    return actor.judge.some((j) => j.kind === "scroll_lightning")
      ? []
      : [actorSeat];
  }

  // scroll_nullification / scroll_nullification_gz are response-only
  return [];
}

export function isRecastableCard(kind: CardKind): boolean {
  return kind === "scroll_iron_chain" || kind === "scroll_know_enemy";
}

export interface PlayPhaseAvailability {
  playableCardIds: string[];
  recastableCardIds: string[];
  cardTargets: Record<string, number[]>;
  viewAsSpecs: Array<ViewAsSpec & { allowedTargets: number[] }>;
  activeSkills: Array<{
    skillId: string;
    skillName: string;
    description: string;
    usable: boolean;
    discardCount: number;
    maxCards?: number;
    minTargets?: number;
    maxTargets?: number;
    multiCardRule?: "any" | "same_suit" | "diff_suit" | "same_color" | "diff_color";
    allowedCardIds: string[];
    allowedTargetSeats: number[];
    reason?: string;
  }>;
}

export function getPlayPhaseAvailability(
  state: GameState,
  seatIndex: number,
  registry: SkillRegistry = DEFAULT_REGISTRY
): PlayPhaseAvailability {
  const player = state.players[seatIndex];
  const playableCardIds: string[] = [];
  const recastableCardIds: string[] = [];
  const cardTargets: Record<string, number[]> = {};

  if (!player || !player.alive) {
    return { playableCardIds, recastableCardIds, cardTargets, viewAsSpecs: [], activeSkills: [] };
  }

  for (const card of getUsableHandCards(player)) {
    const targets = getLegalTargetsForCard(state, seatIndex, card.kind, registry);
    const canRecast = isRecastableCard(card.kind);
    if (canRecast) {
      recastableCardIds.push(card.instanceId);
    }
    if (targets.length > 0 || canRecast) {
      playableCardIds.push(card.instanceId);
      cardTargets[card.instanceId] = targets;
    }
  }

  const rawViewAs = getPlayerViewAsSpecs(state, seatIndex, "play_phase", registry);
  const viewAsSpecs = rawViewAs
    .map((spec) => ({
      ...spec,
      allowedTargets: getLegalTargetsForCard(state, seatIndex, spec.asKind, registry),
    }))
    .filter((s) => s.allowedTargets.length > 0);

  const activeSkills: PlayPhaseAvailability["activeSkills"] = [];
  for (const entry of getAllPlayerSkillEntries(player, true)) {
    const skill = registry.get(entry.skillId);
    if (!skill?.canActivateInPlayPhase) continue;
    const tagCheck = isSkillActiveInSlot(state, player, skill, entry.slot);
    if (!tagCheck.allowed) {
      activeSkills.push({
        skillId: skill.id,
        skillName: skill.name,
        description: skill.description,
        usable: false,
        discardCount: 0,
        allowedCardIds: [],
        allowedTargetSeats: [],
        reason: tagCheck.reason,
      });
      continue;
    }
    const check = skill.canActivateInPlayPhase(state, seatIndex);
    activeSkills.push({
      skillId: skill.id,
      skillName: skill.name,
      description: skill.description,
      ...check,
    });
  }

  return { playableCardIds, recastableCardIds, cardTargets, viewAsSpecs, activeSkills };
}

function findNextAliveSeat(state: GameState, currentSeat: number): number {
  const total = state.players.length;
  for (let offset = 1; offset <= total; offset += 1) {
    const idx = (currentSeat + offset) % total;
    if (state.players[idx].alive) return idx;
  }
  return currentSeat;
}

function checkVictory(state: GameState): boolean {
  if (state.status === "finished") return true;
  const alive = state.players.filter((p) => p.alive);

  if (alive.length <= 1) {
    state.status = "finished";
    state.stack = [];
    state.pendingPrompt = null;
    if (alive.length === 1) {
      state.winnerSeats = [alive[0].seatIndex];
      state.winnerFaction = alive[0].faction;
      appendLog(
        state,
        "system",
        `Trận đấu kết thúc! ${alive[0].displayName} (${FACTION_LABELS[alive[0].faction]}) giành chiến thắng!`
      );
    } else {
      state.winnerSeats = [];
      state.winnerFaction = null;
      appendLog(state, "system", "Trận đấu kết thúc với kết quả hòa!");
    }
    return true;
  }

  if (state.config.mode === "guozhan" && state.players.length >= 3) {
    const allRevealed = alive.every(
      (p) => p.faction !== "hidden" && p.faction !== "careerist"
    );
    if (allRevealed) {
      const firstFaction = alive[0].faction;
      if (alive.every((p) => p.faction === firstFaction)) {
        state.status = "finished";
        state.stack = [];
        state.pendingPrompt = null;
        state.winnerFaction = firstFaction;
        state.winnerSeats = alive.map((p) => p.seatIndex);
        appendLog(
          state,
          "system",
          `Thế lực ${FACTION_LABELS[firstFaction]} đã thống nhất chiến trường và giành chiến thắng!`
        );
        return true;
      }
    }
  }

  return false;
}

// Keep recent judge results in memory on state via last flipped card ID lookup
const judgeSuitCache = new Map<string, Suit>();

function createPrimitives(
  state: GameState,
  registry: SkillRegistry
): SkillPrimitives {
  const revealGeneral = (seatIndex: number, slot: "primary" | "deputy") => {
    const player = state.players[seatIndex];
    const targetSlot = slot === "primary" ? player?.primary : player?.deputy;
    if (!player || !targetSlot || targetSlot.revealed) return;

    targetSlot.revealed = true;
    let becameCareerist = false;
    if (player.faction === "hidden") {
      let resolvedFaction: Exclude<FactionCode, "hidden" | "careerist"> = targetSlot.faction;
      if (player.primary && player.deputy) {
        const a: GeneralVariant = {
          id: player.primary.generalId,
          name: player.primary.name,
          faction: player.primary.faction,
          secondaryFaction: player.primary.secondaryFaction,
          hp: player.primary.hp,
          gender: "unknown",
          skillIds: player.primary.skillIds,
          skillsMeta: player.primary.skillsMeta,
        };
        const b: GeneralVariant = {
          id: player.deputy.generalId,
          name: player.deputy.name,
          faction: player.deputy.faction,
          secondaryFaction: player.deputy.secondaryFaction,
          hp: player.deputy.hp,
          gender: "unknown",
          skillIds: player.deputy.skillIds,
          skillsMeta: player.deputy.skillsMeta,
        };
        const shared = getSharedFactions(a, b);
        resolvedFaction = shared[0] ?? targetSlot.faction;
      }

      // GuoZhan Careerist (Dã Tâm Gia) rule: for tables with N >= 4 seats,
      // if a faction already has >= floor(N / 2) members, any later revealer becomes Careerist!
      if (state.config.mode === "guozhan" && state.players.length >= 4) {
        const maxPerFaction = Math.floor(state.players.length / 2);
        const existingCount = state.players.filter(
          (p) => p.seatIndex !== seatIndex && p.faction === resolvedFaction
        ).length;
        if (existingCount >= maxPerFaction) {
          player.faction = "careerist";
          becameCareerist = true;
        } else {
          player.faction = resolvedFaction;
        }
      } else {
        player.faction = resolvedFaction;
      }
    }

    const slotLabel = slot === "primary" ? "Chủ tướng" : "Phó tướng";
    appendLog(
      state,
      "action",
      becameCareerist
        ? `⚡ Dã Tâm Gia xuất hiện! ${player.displayName} lật mở ${slotLabel} [${targetSlot.name}] vượt quá nửa bàn — trở thành thế lực [Dã Tâm]!`
        : `${player.displayName} lật mở ${slotLabel} [${targetSlot.name}] (Thế lực ${FACTION_LABELS[player.faction]}).`,
      { actorSeat: seatIndex }
    );

    if (state.config.mode === "guozhan" && !state.firstRevealAwarded) {
      state.firstRevealAwarded = true;
      player.marks.tien_phong = (player.marks.tien_phong ?? 0) + 1;
      appendLog(
        state,
        "system",
        `${player.displayName} là người đầu tiên lật tướng, nhận tiêu ký [Tiên Phong]!`,
        { actorSeat: seatIndex }
      );
    }

    // Proof of BOTH generals revealed in Quốc Chiến:
    // 1. [Âm Dương Ngư] — only if combined HP was rounded down (.5) AND both generals are now revealed!
    // 2. [Châu Liên Hợp Bích] — only if both companion generals are now revealed!
    // If both qualify, award BOTH markers!
    if (
      state.config.mode === "guozhan" &&
      player.primary?.revealed &&
      player.deputy?.revealed
    ) {
      if (!player.amDuongNguAwarded && player.hasHalfHp) {
        player.amDuongNguAwarded = true;
        player.marks.am_duong_ngu = (player.marks.am_duong_ngu ?? 0) + 1;
        appendLog(
          state,
          "system",
          `Chứng minh Âm Dương Ngư! [${player.primary.name}] (${player.primary.hp}♥) + [${player.deputy.name}] (${player.deputy.hp}♥) làm tròn xuống — ${player.displayName} nhận 1 tiêu ký [Âm Dương Ngư]!`,
          { actorSeat: seatIndex }
        );
      }
      if (
        !player.chauLienAwarded &&
        isCompanionPair(player.primary, player.deputy)
      ) {
        player.chauLienAwarded = true;
        player.marks.chau_lien = (player.marks.chau_lien ?? 0) + 1;
        appendLog(
          state,
          "system",
          `Châu Liên Hợp Bích! [${player.primary.name}] & [${player.deputy.name}] cùng lộ mặt — ${player.displayName} nhận 1 tiêu ký [Châu Liên]!`,
          { actorSeat: seatIndex }
        );
      }
    }

    enqueueTriggers(state, "general_revealed", { seatIndex, slot }, registry);
  };

  const primitives: SkillPrimitives = {
    drawCards: (seatIndex, count, reason) => {
      const player = state.players[seatIndex];
      if (!player || !player.alive || count <= 0) return [];
      const { cards, reshuffled } = drawFromDeck(state, count);
      if (reshuffled) {
        appendLog(state, "system", "Chồng bài rút đã hết — xào lại chồng bài bỏ.");
      }
      for (const c of cards) {
        player.hand.push(c);
      }
      if (cards.length > 0) {
        pushVisualEvent(state, {
          kind: "draw_cards",
          actorSeat: seatIndex,
          cards: cards.map((c) => ({ ...c })),
          count: cards.length,
          label: reason ?? "Rút bài",
        });
      }
      appendLog(
        state,
        "action",
        `${player.displayName} rút ${cards.length} lá bài${reason ? ` (${reason})` : ""}.`,
        { actorSeat: seatIndex }
      );
      return cards;
    },

    discardCards: (seatIndex, cardIds, reason) => {
      const player = state.players[seatIndex];
      if (!player || cardIds.length === 0) return [];
      const hadHandBefore = player.hand.length > 0;
      const equipIdsBefore = new Set(
        (
          ["weapon", "armor", "horse_plus", "horse_minus", "treasure"] as EquipSlot[]
        )
          .map((s) => player.equip[s]?.instanceId)
          .filter((id): id is string => Boolean(id))
      );
      let lostEquipCount = 0;
      let lostSilverLion = false;
      const discarded: CardInstance[] = [];
      for (const cid of cardIds) {
        if (equipIdsBefore.has(cid)) {
          lostEquipCount += 1;
          if (player.equip.armor?.instanceId === cid && player.equip.armor.kind === "equip_silver_lion") {
            lostSilverLion = true;
          }
        }
        const card = moveCardToDiscard(state, cid);
        if (card) discarded.push(card);
      }
      if (lostSilverLion && player.alive && player.hp < player.hpMax) {
        primitives.recoverHp(seatIndex, 1, "Bạch Ngân Sư Tử");
      }
      if (discarded.length > 0) {
        recordTurnCenterCards(
          state,
          discarded,
          seatIndex,
          reason ? `Bỏ (${reason})` : "Bỏ bài"
        );
        pushVisualEvent(state, {
          kind: "discard_cards",
          actorSeat: seatIndex,
          cards: discarded.map((c) => ({ ...c })),
          count: discarded.length,
          label: reason ?? "Bỏ bài",
        });
        appendLog(
          state,
          "action",
          `${player.displayName} bỏ ${discarded.map(formatCardLabel).join(", ")}${reason ? ` (${reason})` : ""}.`,
          { actorSeat: seatIndex, cardIds: discarded.map((c) => c.instanceId) }
        );
        enqueueTriggers(
          state,
          "cards_lost",
          {
            lostFromSeat: seatIndex,
            lostCardIds: discarded.map((c) => c.instanceId),
            lostEquipCount,
            hadHandBefore,
          },
          registry
        );
      }
      return discarded;
    },

    moveCardsToHand: (cardIds, targetSeat, reason) => {
      const target = state.players[targetSeat];
      if (!target || !target.alive) return [];
      const moved: CardInstance[] = [];
      const lostBySeat = new Map<
        number,
        { ids: string[]; hadHandBefore: boolean; lostEquipCount: number }
      >();
      const obtainBuckets = new Map<
        string,
        {
          sourceZone: NonNullable<VisualGameEvent["sourceZone"]>;
          sourceSeat?: number;
          cards: CardInstance[];
        }
      >();

      const pushObtainBucket = (
        sourceZone: NonNullable<VisualGameEvent["sourceZone"]>,
        card: CardInstance,
        sourceSeat?: number
      ) => {
        const key = `${sourceZone}:${sourceSeat ?? -1}`;
        const bucket = obtainBuckets.get(key) ?? {
          sourceZone,
          sourceSeat,
          cards: [],
        };
        bucket.cards.push({ ...card });
        obtainBuckets.set(key, bucket);
      };

      for (const cid of cardIds) {
        // Detect origin zone BEFORE extracting so we can emit accurate obtain animations
        let detectedZone: NonNullable<VisualGameEvent["sourceZone"]> = "discard";
        let detectedFromSeat: number | undefined;

        const inCenter = state.turnCenterCards.some(
          (entry) => entry.card.instanceId === cid
        );
        if (inCenter) {
          detectedZone = "center";
        } else if (state.limbo.some((e) => e.card.instanceId === cid)) {
          detectedZone = "limbo";
        } else if (state.discardPile.some((c) => c.instanceId === cid)) {
          detectedZone = "discard";
        } else if (state.drawPile.some((c) => c.instanceId === cid)) {
          detectedZone = "deck";
        }

        for (const p of state.players) {
          if (p.hand.some((c) => c.instanceId === cid)) {
            detectedZone = "hand";
            detectedFromSeat = p.seatIndex;
            const entry = lostBySeat.get(p.seatIndex) ?? {
              ids: [],
              hadHandBefore: p.hand.length > 0,
              lostEquipCount: 0,
            };
            entry.ids.push(cid);
            lostBySeat.set(p.seatIndex, entry);
            break;
          }
          const equipSlots: EquipSlot[] = [
            "weapon",
            "armor",
            "horse_plus",
            "horse_minus",
            "treasure",
          ];
          if (equipSlots.some((s) => p.equip[s]?.instanceId === cid)) {
            detectedZone = "equip";
            detectedFromSeat = p.seatIndex;
            const entry = lostBySeat.get(p.seatIndex) ?? {
              ids: [],
              hadHandBefore: p.hand.length > 0,
              lostEquipCount: 0,
            };
            entry.ids.push(cid);
            entry.lostEquipCount += 1;
            lostBySeat.set(p.seatIndex, entry);
            // If [Mộc Ngưu Lưu Mã] is snatched/removed from treasure slot, flush its stored cards to discard
            if (p.equip.treasure?.instanceId === cid) {
              flushWoodenOxCardsToDiscard(state, p);
            }
            if (p.equip.armor?.instanceId === cid && p.equip.armor.kind === "equip_silver_lion") {
              if (p.alive && p.hp < p.hpMax) {
                primitives.recoverHp(p.seatIndex, 1, "Bạch Ngân Sư Tử");
              }
            }
            break;
          }
          if (p.judge.some((c) => c.instanceId === cid)) {
            detectedZone = "judge";
            detectedFromSeat = p.seatIndex;
            break;
          }
        }

        const card = moveCardToHand(state, cid, targetSeat);
        if (card) {
          moved.push(card);
          // If the obtained card was displayed in the center row, remove it immediately!
          if (
            inCenter ||
            detectedZone === "center" ||
            detectedZone === "limbo" ||
            detectedZone === "discard"
          ) {
            state.turnCenterCards = state.turnCenterCards.filter(
              (entry) => entry.card.instanceId !== cid
            );
          }
          pushObtainBucket(detectedZone, card, detectedFromSeat);
        }
      }

      if (moved.length > 0) {
        for (const bucket of obtainBuckets.values()) {
          if (
            bucket.sourceZone === "hand" &&
            bucket.sourceSeat === targetSeat
          ) {
            continue;
          }
          pushVisualEvent(state, {
            kind: "obtain_cards",
            actorSeat: targetSeat,
            sourceSeat: bucket.sourceSeat,
            sourceZone: bucket.sourceZone,
            cards: bucket.cards,
            count: bucket.cards.length,
            label: reason ?? "Thu lấy",
          });
        }

        appendLog(
          state,
          "action",
          `${target.displayName} nhận ${moved.length} lá bài${reason ? ` (${reason})` : ""}.`,
          { targetSeat, cardIds: moved.map((c) => c.instanceId) }
        );
        for (const [fromSeat, info] of lostBySeat.entries()) {
          if (fromSeat !== targetSeat) {
            enqueueTriggers(
              state,
              "cards_lost",
              {
                lostFromSeat: fromSeat,
                lostCardIds: info.ids,
                lostEquipCount: info.lostEquipCount,
                hadHandBefore: info.hadHandBefore,
              },
              registry
            );
          }
        }
      }
      return moved;
    },

    dealDamage: (
      sourceSeat,
      targetSeat,
      amount,
      element = "normal",
      sourceCardIds = []
    ) => {
      if (amount <= 0 || !state.players[targetSeat]?.alive) return;
      const damage: DamageContext = {
        id: nextId(state, "dmg"),
        sourceSeat,
        targetSeat,
        amount,
        element,
        sourceCardIds,
      };
      state.stack.push({
        kind: "damage_resolve",
        damage,
        stage: "before",
        remainingAfterTriggers: 0,
      });
    },

    recoverHp: (seatIndex, amount, reason) => {
      const player = state.players[seatIndex];
      if (!player || !player.alive || amount <= 0) return 0;
      const before = player.hp;
      player.hp = Math.min(player.hpMax, Math.floor(player.hp + amount));
      const gained = player.hp - before;
      if (gained > 0) {
        pushVisualEvent(state, {
          kind: "recover",
          actorSeat: seatIndex,
          targetSeats: [seatIndex],
          amount: gained,
          label: reason,
        });
        appendLog(
          state,
          "action",
          `${player.displayName} hồi ${gained} sinh lực (${player.hp}/${player.hpMax})${reason ? ` (${reason})` : ""}.`,
          { targetSeat: seatIndex }
        );
        enqueueTriggers(state, "hp_recovered", { seatIndex, amount: gained }, registry);
      }
      return gained;
    },

    loseHp: (seatIndex, amount, reason) => {
      const player = state.players[seatIndex];
      if (!player || !player.alive || amount <= 0) return;
      player.hp = Math.floor(player.hp - amount);
      pushVisualEvent(state, {
        kind: "damage",
        actorSeat: seatIndex,
        targetSeats: [seatIndex],
        amount,
        element: "normal",
        label: reason ?? "Mất sinh lực",
      });
      appendLog(
        state,
        "damage",
        `${player.displayName} mất ${amount} sinh lực (còn ${player.hp}/${player.hpMax})${reason ? ` (${reason})` : ""}.`,
        { targetSeat: seatIndex }
      );
      enqueueTriggers(state, "hp_lost", { seatIndex, amount }, registry);
      if (player.hp <= 0) {
        pushVisualEvent(state, { kind: "dying", actorSeat: seatIndex });
        enqueueTriggers(state, "dying", { seatIndex }, registry);
        state.stack.push({
          kind: "dying_resolve",
          dyingSeat: seatIndex,
          sourceSeat: null,
          askOrder: getClockwiseSeatsStartingFrom(state, state.activeSeatIndex),
          askCursor: 0,
        });
      }
    },

    drawFromBottom: (seatIndex, count, reason) => {
      const player = state.players[seatIndex];
      if (!player || !player.alive || count <= 0) return [];
      const { cards, reshuffled } = drawFromBottomOfDeck(state, count);
      if (reshuffled) {
        appendLog(state, "system", "Chồng bài rút đã hết — xào lại chồng bài bỏ.");
      }
      for (const c of cards) player.hand.push(c);
      if (cards.length > 0) {
        pushVisualEvent(state, {
          kind: "draw_cards",
          actorSeat: seatIndex,
          cards: cards.map((c) => ({ ...c })),
          count: cards.length,
          label: reason ?? "Rút đáy chồng bài",
        });
        appendLog(
          state,
          "action",
          `${player.displayName} rút ${cards.length} lá từ đáy chồng bài${reason ? ` (${reason})` : ""}.`,
          { actorSeat: seatIndex }
        );
      }
      return cards;
    },

    discardAllHand: (seatIndex, reason) => {
      const player = state.players[seatIndex];
      if (!player || player.hand.length === 0) return [];
      const ids = player.hand.map((c) => c.instanceId);
      return primitives.discardCards(seatIndex, ids, reason ?? "Bỏ tất cả bài trên tay");
    },

    changeMaxHp: (seatIndex, delta, reason) => {
      const player = state.players[seatIndex];
      if (!player || !player.alive || delta === 0) return;
      player.hpMax = Math.max(0, Math.floor(player.hpMax + delta));
      if (player.hp > player.hpMax) player.hp = player.hpMax;
      appendLog(
        state,
        "action",
        `${player.displayName} ${delta > 0 ? "tăng" : "giảm"} ${Math.abs(delta)} giới hạn sinh lực (${player.hp}/${player.hpMax})${reason ? ` (${reason})` : ""}.`,
        { targetSeat: seatIndex }
      );
      if (player.hpMax <= 0) {
        player.alive = false;
        pushVisualEvent(state, { kind: "death", actorSeat: seatIndex });
        checkVictory(state);
      }
    },

    startJudge: (seatIndex, reason, delayedCard) => {
      if (!state.players[seatIndex]?.alive) return;
      state.stack.push({
        kind: "judge_resolve",
        judge: {
          id: nextId(state, "judge"),
          seatIndex,
          reason,
          cardId: null,
          claimed: false,
          delayedCard,
        },
        stage: "flip",
      });
    },

    modifyJudgeCard: (seatIndex, replacementCardId, reason) => {
      // Find active judge_resolve on stack
      let judgeFrame: Extract<ResolutionFrame, { kind: "judge_resolve" }> | null = null;
      for (let i = state.stack.length - 1; i >= 0; i -= 1) {
        const f = state.stack[i];
        if (f.kind === "judge_resolve") {
          judgeFrame = f;
          break;
        }
      }
      if (!judgeFrame) return false;
      const oldCardId = judgeFrame.judge.cardId;
      const replacement = extractCardById(state, replacementCardId);
      if (!replacement) return false;
      if (oldCardId) {
        moveCardToDiscard(state, oldCardId);
      }
      judgeFrame.judge.cardId = replacement.instanceId;
      judgeFrame.judge.resultSuit = replacement.suit;
      judgeFrame.judge.resultRank = replacement.rank;
      judgeSuitCache.set(judgeFrame.judge.id, replacement.suit);
      state.limbo.push({
        card: replacement,
        actorSeat: seatIndex,
        targetSeats: [judgeFrame.judge.seatIndex],
        label: `Đổi phán xét (${reason ?? judgeFrame.judge.reason})`,
      });
      recordTurnCenterCards(state, [replacement], seatIndex, "Đổi Phán xét", [], true);
      pushVisualEvent(state, {
        kind: "modify_judge",
        actorSeat: seatIndex,
        targetSeats: [judgeFrame.judge.seatIndex],
        cards: [{ ...replacement }],
        label: reason ?? "Đổi lá Phán xét",
      });
      appendLog(
        state,
        "judge",
        `${state.players[seatIndex]?.displayName ?? "Người chơi"} đổi lá phán xét thành ${formatCardLabel(replacement)}${reason ? ` (${reason})` : ""}!`,
        { actorSeat: seatIndex, cardIds: [replacement.instanceId] }
      );
      return true;
    },

    startScry: (seatIndex, count, reason) => {
      const player = state.players[seatIndex];
      if (!player?.alive || count <= 0) return;
      const n = Math.min(5, Math.max(1, Math.floor(count)));
      const { cards, reshuffled } = drawFromDeck(state, n);
      if (reshuffled) {
        appendLog(state, "system", "Chồng bài rút đã hết — xào lại chồng bài bỏ.");
      }
      if (cards.length === 0) return;
      for (const c of cards) {
        state.limbo.push({
          card: c,
          actorSeat: seatIndex,
          targetSeats: [seatIndex],
          label: reason ?? "Quan Tinh",
        });
      }
      state.stack.push({
        kind: "scry_resolve",
        seatIndex,
        cardIds: cards.map((c) => c.instanceId),
        reason: reason ?? "Quan Tinh",
      });
      pushVisualEvent(state, {
        kind: "scry",
        actorSeat: seatIndex,
        count: cards.length,
        label: reason ?? "Quan Tinh",
      });
    },

    startPindian: (initiatorSeat, targetSeat, reason) => {
      const a = state.players[initiatorSeat];
      const b = state.players[targetSeat];
      if (!a?.alive || !b?.alive || a.hand.length === 0 || b.hand.length === 0) {
        return;
      }
      state.stack.push({
        kind: "pindian_resolve",
        initiatorSeat,
        targetSeat,
        reason: reason ?? "Đấu điểm",
      });
      appendLog(
        state,
        "action",
        `${a.displayName} khởi xướng Đấu điểm với ${b.displayName}${reason ? ` (${reason})` : ""}!`,
        { actorSeat: initiatorSeat, targetSeat }
      );
    },

    flipOver: (seatIndex, reason) => {
      const player = state.players[seatIndex];
      if (!player?.alive) return false;
      player.flippedOver = !player.flippedOver;
      pushVisualEvent(state, {
        kind: "flip_over",
        actorSeat: seatIndex,
        label: player.flippedOver ? "Đặt chồng tướng" : "Khôi phục tướng",
      });
      appendLog(
        state,
        "action",
        `${player.displayName} ${player.flippedOver ? "bị đặt chồng tướng (úp lượt tới)" : "khôi phục võ tướng"}${reason ? ` (${reason})` : ""}.`,
        { actorSeat: seatIndex }
      );
      enqueueTriggers(state, "general_flipped", { seatIndex, flippedOver: player.flippedOver }, registry);
      return player.flippedOver;
    },

    setChained: (seatIndex, chained, reason) => {
      const player = state.players[seatIndex];
      if (!player?.alive || player.chained === chained) return;
      player.chained = chained;
      pushVisualEvent(state, {
        kind: "chained",
        actorSeat: seatIndex,
        label: chained ? "Nối xích" : "Gỡ xích",
      });
      appendLog(
        state,
        "action",
        `${player.displayName} ${chained ? "vào trạng thái Hoành Trí (nối xích)" : "thoát trạng thái Hoành Trí"}${reason ? ` (${reason})` : ""}.`,
        { actorSeat: seatIndex }
      );
    },

    hideGeneral: (seatIndex, slot, reason) => {
      const player = state.players[seatIndex];
      const slotObj = slot === "primary" ? player?.primary : player?.deputy;
      if (!player?.alive || !slotObj || !slotObj.revealed) return;
      slotObj.revealed = false;
      appendLog(
        state,
        "action",
        `${player.displayName} bị úp ${slot === "primary" ? "Chủ tướng" : "Phó tướng"} [${slotObj.name}]${reason ? ` (${reason})` : ""}.`,
        { actorSeat: seatIndex }
      );
    },

    skipPhase: (seatIndex, phase, reason) => {
      const player = state.players[seatIndex];
      if (!player?.alive) return;
      if (!player.skippedPhases.includes(phase)) {
        player.skippedPhases.push(phase);
      }
      appendLog(
        state,
        "system",
        `${player.displayName} bỏ qua giai đoạn "${phase}"${reason ? ` (${reason})` : ""}.`,
        { targetSeat: seatIndex }
      );
    },

    grantExtraTurn: (seatIndex, reason) => {
      const player = state.players[seatIndex];
      if (!player?.alive) return;
      player.extraTurnsQueued = (player.extraTurnsQueued ?? 0) + 1;
      appendLog(
        state,
        "system",
        `${player.displayName} nhận thêm 1 lượt chơi mới${reason ? ` (${reason})` : ""}!`,
        { targetSeat: seatIndex }
      );
    },

    putOnGeneralPile: (seatIndex, pileKey, label, cardIds, visibility = "public") => {
      const player = state.players[seatIndex];
      if (!player?.alive) return [];
      player.generalPileMeta = player.generalPileMeta ?? {};
      player.generalPileMeta[pileKey] = { label, visibility };
      const moved: CardInstance[] = [];
      for (const cid of cardIds) {
        const card = moveCardToSpecialPile(state, cid, seatIndex, pileKey);
        if (card) moved.push(card);
      }
      if (moved.length > 0) {
        appendLog(
          state,
          "action",
          `${player.displayName} đặt ${moved.length} lá lên võ tướng gọi là "${label}".`,
          { actorSeat: seatIndex }
        );
      }
      return moved;
    },

    takeFromGeneralPile: (ownerSeat, pileKey, cardIds, toSeat) => {
      const owner = state.players[ownerSeat];
      if (!owner) return [];
      const moved: CardInstance[] = [];
      for (const cid of cardIds) {
        const exists = (owner.specialPiles[pileKey] ?? []).some(
          (c) => c.instanceId === cid
        );
        if (!exists) continue;
        const c =
          toSeat === "discard"
            ? moveCardToDiscard(state, cid)
            : moveCardToHand(state, cid, toSeat);
        if (c) moved.push(c);
      }
      return moved;
    },

    recastCard: (seatIndex, cardId, reason) => {
      const player = state.players[seatIndex];
      if (!player?.alive) return [];
      const discarded = primitives.discardCards(seatIndex, [cardId], reason ?? "Trọng Chú");
      if (discarded.length === 0) return [];
      return primitives.drawCards(seatIndex, 1, reason ?? "Trọng Chú");
    },

    swapHands: (seatA, seatB, reason) => {
      const a = state.players[seatA];
      const b = state.players[seatB];
      if (!a?.alive || !b?.alive || seatA === seatB) return;
      const tmp = a.hand;
      a.hand = b.hand;
      b.hand = tmp;
      appendLog(
        state,
        "action",
        `${a.displayName} và ${b.displayName} hoán đổi toàn bộ bài trên tay${reason ? ` (${reason})` : ""}!`,
        { actorSeat: seatA, targetSeat: seatB }
      );
    },

    virtualUseCard: (actorSeat, asKind, targetSeats, options) => {
      const actor = state.players[actorSeat];
      if (!actor?.alive) return;
      const validTargets = targetSeats.filter((s) => state.players[s]?.alive);
      if (validTargets.length === 0) return;
      const def = CARD_DEFINITIONS[asKind];
      appendLog(
        state,
        "action",
        `${actor.displayName} xem như sử dụng [${def?.name ?? asKind}] lên ${validTargets.map((s) => state.players[s].displayName).join(", ")}.`,
        { actorSeat, targetSeat: validTargets[0] }
      );
      state.stack.push({
        kind: "use_card_resolve",
        actorSeat,
        cardIds: options?.sourceCardIds ?? [],
        virtualKind: asKind,
        targetSeats: validTargets,
        currentTargetIdx: 0,
        viaSkillId: options?.viaSkillId,
        stage: "declared",
      });
    },

    disableSkillsTemporarily: (targetSeat, expires = "end_of_turn") => {
      primitives.addModifier({
        sourceSeat: state.activeSeatIndex,
        targetSeat,
        type: "disable_skills",
        value: 1,
        expires,
      });
      appendLog(
        state,
        "skill",
        `Kỹ năng không Tỏa Định của ${state.players[targetSeat]?.displayName ?? "mục tiêu"} bị vô hiệu hóa đến hết ${expires === "end_of_turn" ? "lượt" : "vòng"}!`,
        { targetSeat }
      );
    },

    removeGeneralSkills: (targetSeat, slot) => {
      const target = state.players[targetSeat];
      const slotObj = slot === "primary" ? target?.primary : target?.deputy;
      if (!target || !slotObj) return;
      slotObj.skillIds = [];
      slotObj.skillsMeta = [];
      appendLog(
        state,
        "skill",
        `${target.displayName} mất toàn bộ kỹ năng của ${slot === "primary" ? "Chủ tướng" : "Phó tướng"} [${slotObj.name}]!`,
        { targetSeat }
      );
    },

    grantSkill: (targetSeat, skillId) => {
      const target = state.players[targetSeat];
      const sk = registry.get(skillId);
      if (!target?.primary || !sk) return;
      if (!target.primary.skillIds.includes(skillId)) {
        target.primary.skillIds.push(skillId);
        target.primary.skillsMeta.push({
          id: sk.id,
          name: sk.name,
          description: sk.description,
          tags: [...sk.tags],
          frequency: sk.frequency ?? null,
        });
        appendLog(
          state,
          "skill",
          `${target.displayName} nhận được kỹ năng [${sk.name}]!`,
          { targetSeat }
        );
      }
    },

    addMark: (targetSeat, markKey, delta) => {
      const target = state.players[targetSeat];
      if (!target) return 0;
      const next = Math.max(0, (target.marks[markKey] ?? 0) + delta);
      if (next === 0) {
        delete target.marks[markKey];
      } else {
        target.marks[markKey] = next;
      }
      appendLog(
        state,
        "skill",
        `${target.displayName} ${delta >= 0 ? "nhận" : "mất"} ${Math.abs(delta)} tiêu ký [${markKey}] (hiện có ${next}).`,
        { targetSeat }
      );
      return next;
    },

    removeAllMarks: (targetSeat, markKey) => {
      const target = state.players[targetSeat];
      if (!target) return 0;
      const prev = target.marks[markKey] ?? 0;
      delete target.marks[markKey];
      return prev;
    },

    getMark: (targetSeat, markKey) => {
      return state.players[targetSeat]?.marks[markKey] ?? 0;
    },

    addModifier: (mod) => {
      state.modifiers.push({
        ...mod,
        id: nextId(state, "mod"),
      });
    },

    revealGeneral,

    log: (kind, text, extra) => appendLog(state, kind, text, extra),

    pushFrame: (frame) => {
      state.stack.push(frame);
    },

    setPrompt: (prompt) => {
      state.pendingPrompt = prompt;
    },
  };

  return primitives;
}

function enqueueTriggers(
  state: GameState,
  timing: TriggerTiming,
  eventData: Record<string, unknown>,
  registry: SkillRegistry
): void {
  if (timing === "card_used" || timing === "card_responded") {
    const actorSeat =
      typeof eventData.seatIndex === "number" ? eventData.seatIndex : -1;
    const actor = state.players[actorSeat];
    if (actor) {
      const usedCard = eventData.card as CardInstance | undefined;
      const effKind =
        (typeof eventData.virtualKind === "string"
          ? eventData.virtualKind
          : undefined) ?? usedCard?.kind;
      if (usedCard?.suit) {
        const col = getCardColor(usedCard.suit);
        actor.colorsUsedThisTurn = actor.colorsUsedThisTurn ?? [];
        if (!actor.colorsUsedThisTurn.includes(col)) {
          actor.colorsUsedThisTurn.push(col);
        }
        if (timing === "card_used") {
          actor.suitsUsedThisTurn = actor.suitsUsedThisTurn ?? [];
          if (!actor.suitsUsedThisTurn.includes(usedCard.suit)) {
            actor.suitsUsedThisTurn.push(usedCard.suit);
          }
        }
      }
      if (timing === "card_used" && effKind && CARD_DEFINITIONS[effKind]?.category) {
        const cat = CARD_DEFINITIONS[effKind].category;
        actor.categoriesUsedThisTurn = actor.categoriesUsedThisTurn ?? [];
        if (!actor.categoriesUsedThisTurn.includes(cat)) {
          actor.categoriesUsedThisTurn.push(cat);
        }
      }
    }
  }

  const seatOrder = getClockwiseSeatsStartingFrom(state, state.activeSeatIndex);
  const candidates: Array<{
    seatIndex: number;
    skillId: string;
    slot: "primary" | "deputy";
  }> = [];

  const primitives = createPrimitives(state, registry);
  const payload: TriggerEventPayload = {
    timing,
    ...eventData,
  };

  for (const seatIndex of seatOrder) {
    const player = state.players[seatIndex];
    for (const entry of getAllPlayerSkillEntries(player, true)) {
      const skill = registry.get(entry.skillId);
      if (!skill?.timings?.includes(timing) || !skill.canTrigger) continue;
      if (!isSkillActiveInSlot(state, player, skill, entry.slot, timing).allowed) {
        continue;
      }
      const ok = skill.canTrigger({
        state,
        seatIndex,
        player,
        skillId: entry.skillId,
        slot: entry.slot,
        switchState: getSkillSwitchState(player, entry.skillId),
        primitives,
        event: payload,
      });
      if (ok) {
        candidates.push({
          seatIndex,
          skillId: entry.skillId,
          slot: entry.slot,
        });
      }
    }
  }

  if (candidates.length > 0) {
    appendLog(
      state,
      "stack",
      `[Stack] Cửa sổ sự kiện "${timing}" phát hiện ${candidates.length} kỹ năng khả dụng.`,
      {
        detail: candidates
          .map((c) => `Ghế ${c.seatIndex + 1}:${c.skillId}`)
          .join(", "),
      }
    );
    state.stack.push({
      kind: "trigger_queue",
      timing,
      eventData,
      candidates,
      cursor: 0,
    });
  }
}

function buildDyingPrompt(
  state: GameState,
  dyingSeat: number,
  responderSeat: number,
  registry: SkillRegistry
): PendingPrompt | null {
  const responder = state.players[responderSeat];
  const dyingPlayer = state.players[dyingSeat];
  if (!responder?.alive || !dyingPlayer) return null;

  // [Hoàn Sát] (Giả Hủ): during Giả Hủ's turn, ONLY Giả Hủ and the dying player may use [Đào]!
  const activePlayer = state.players[state.activeSeatIndex];
  if (
    activePlayer?.alive &&
    hasRevealedSkill(activePlayer, "hoan_sat") &&
    responderSeat !== state.activeSeatIndex &&
    responderSeat !== dyingSeat
  ) {
    return null;
  }

  const directIds = getUsableHandCards(responder)
    .filter(
      (c) =>
        c.kind === "peach" ||
        (responderSeat === dyingSeat && c.kind === "alcohol")
    )
    .map((c) => c.instanceId);

  const viewAs = getPlayerViewAsSpecs(
    state,
    responderSeat,
    "respond_dying",
    registry
  ).filter((s) => s.asKind === "peach");

  const allAllowed = new Set<string>(directIds);
  for (const spec of viewAs) {
    for (const cid of spec.allowedCardIds) allAllowed.add(cid);
  }

  if (allAllowed.size === 0) return null;

  return {
    id: nextId(state, "prompt"),
    type: "respond_dying",
    seatIndex: responderSeat,
    message:
      responderSeat === dyingSeat
        ? `Bạn đang hấp hối (${dyingPlayer.hp} máu)! Sử dụng [Đào] hoặc [Tửu] để tự cứu.`
        : `${dyingPlayer.displayName} đang hấp hối (${dyingPlayer.hp} máu)! Bạn có muốn dùng [Đào] để cứu không?`,
    timeoutSeconds: state.config.responseTimeoutSeconds,
    minCards: 1,
    maxCards: 1,
    allowedCardIds: Array.from(allAllowed),
    canCancel: true,
    meta: {
      dyingSeat,
      viewAsSpecs: viewAs,
    },
  };
}

function buildDodgePrompt(
  state: GameState,
  actorSeat: number,
  targetSeat: number,
  sourceKind: CardKind,
  registry: SkillRegistry
): PendingPrompt | null {
  const target = state.players[targetSeat];
  const actor = state.players[actorSeat];
  if (!target?.alive || !actor) return null;

  const directIds = getUsableHandCards(target)
    .filter((c) => c.kind === "dodge")
    .map((c) => c.instanceId);
  const viewAs = getPlayerViewAsSpecs(
    state,
    targetSeat,
    "respond_dodge",
    registry
  ).filter((s) => s.asKind === "dodge");

  const allAllowed = new Set<string>(directIds);
  for (const spec of viewAs) {
    for (const cid of spec.allowedCardIds) allAllowed.add(cid);
  }

  if (allAllowed.size === 0) return null;

  return {
    id: nextId(state, "prompt"),
    type: "respond_dodge",
    seatIndex: targetSeat,
    message: `${actor.displayName} dùng [${CARD_DEFINITIONS[sourceKind].name}] — hãy đả xuất 1 lá [Thiểm] để né tránh.`,
    timeoutSeconds: state.config.responseTimeoutSeconds,
    minCards: 1,
    maxCards: 1,
    allowedCardIds: Array.from(allAllowed),
    canCancel: true,
    meta: {
      actorSeat,
      virtualKind: sourceKind,
      viewAsSpecs: viewAs,
    },
  };
}

function buildSlashPrompt(
  state: GameState,
  opponentSeat: number,
  responderSeat: number,
  sourceLabel: string,
  registry: SkillRegistry
): PendingPrompt | null {
  const responder = state.players[responderSeat];
  const opponent = state.players[opponentSeat];
  if (!responder?.alive || !opponent) return null;

  const directIds = getUsableHandCards(responder)
    .filter((c) => isSlashKind(c.kind))
    .map((c) => c.instanceId);
  const viewAs = getPlayerViewAsSpecs(
    state,
    responderSeat,
    "respond_slash",
    registry
  ).filter((s) => isSlashKind(s.asKind));

  const allAllowed = new Set<string>(directIds);
  for (const spec of viewAs) {
    for (const cid of spec.allowedCardIds) allAllowed.add(cid);
  }

  if (allAllowed.size === 0) return null;

  return {
    id: nextId(state, "prompt"),
    type: "respond_slash",
    seatIndex: responderSeat,
    message: `[${sourceLabel}]: Hãy đả xuất 1 lá [Sát], nếu không bạn sẽ chịu 1 Sát thương từ ${opponent.displayName}.`,
    timeoutSeconds: state.config.responseTimeoutSeconds,
    minCards: 1,
    maxCards: 1,
    allowedCardIds: Array.from(allAllowed),
    canCancel: true,
    meta: {
      opponentSeat,
      sourceLabel,
      viewAsSpecs: viewAs,
    },
  };
}

function isNullificationKind(kind: CardKind): boolean {
  return kind === "scroll_nullification" || kind === "scroll_nullification_gz";
}

function getEffectiveSeatGender(player: PlayerState): "male" | "female" | "unknown" {
  if (player.primary?.revealed && player.primary.gender && player.primary.gender !== "unknown") {
    return player.primary.gender;
  }
  if (player.deputy?.revealed && player.deputy.gender && player.deputy.gender !== "unknown") {
    return player.deputy.gender;
  }
  return player.primary?.gender ?? player.deputy?.gender ?? "unknown";
}

function buildNullificationPrompt(
  state: GameState,
  responderSeat: number,
  scrollLabel: string,
  targetSeat: number,
  currentlyCanceled: boolean,
  amazingGraceCards?: Array<{
    card: CardInstance;
    takenBySeat?: number;
    takenByName?: string;
  }>
): PendingPrompt | null {
  const responder = state.players[responderSeat];
  const target = state.players[targetSeat];
  if (!responder?.alive || !target) return null;

  const nullIds = getUsableHandCards(responder)
    .filter((c) => isNullificationKind(c.kind))
    .map((c) => c.instanceId);
  if (nullIds.length === 0) return null;

  return {
    id: nextId(state, "prompt"),
    type: "respond_nullification",
    seatIndex: responderSeat,
    message: currentlyCanceled
      ? `[${scrollLabel}] lên ${target.displayName} đang bị vô hiệu — dùng [Vô Giải Khả Kích] để phản vô hiệu?`
      : `Dùng [Vô Giải Khả Kích] để vô hiệu hóa [${scrollLabel}] đối với ${target.displayName}?`,
    timeoutSeconds:
      state.config.responseTimeoutSeconds === 0
        ? 0
        : Math.min(20, state.config.responseTimeoutSeconds),
    minCards: 1,
    maxCards: 1,
    allowedCardIds: nullIds,
    canCancel: true,
    meta: {
      targetSeat,
      currentlyCanceled,
      scrollLabel,
      ...(amazingGraceCards ? { amazingGraceCards } : {}),
    },
  };
}

function anyAlivePlayerHasNullification(state: GameState): boolean {
  return state.players.some(
    (p) =>
      p.alive &&
      getUsableHandCards(p).some((c) => isNullificationKind(c.kind))
  );
}

function buildPlayPhasePrompt(
  state: GameState,
  seatIndex: number,
  registry: SkillRegistry
): PendingPrompt {
  const avail = getPlayPhaseAvailability(state, seatIndex, registry);
  const player = state.players[seatIndex];
  const hasWoodenOx = player?.equip.treasure?.kind === "equip_wooden_ox";
  const oxStored = player?.specialPiles.wooden_ox ?? [];
  const woodenOxMeta = hasWoodenOx
    ? {
        usable:
          (player.skillUsesThisPhase["equip_wooden_ox"] ?? 0) < 1 &&
          player.hand.length > 0 &&
          oxStored.length < 5,
        storedCount: oxStored.length,
        transferableSeats: state.players
          .filter(
            (p) =>
              p.alive && p.seatIndex !== seatIndex && p.equip.treasure === null
          )
          .map((p) => p.seatIndex),
      }
    : undefined;

  return {
    id: nextId(state, "prompt"),
    type: "play_phase",
    seatIndex,
    message: "Giai đoạn ra bài — hãy sử dụng bài, trang bị, kỹ năng, tiêu ký hoặc kết thúc lượt.",
    timeoutSeconds: state.config.turnTimeoutSeconds,
    allowedCardIds: avail.playableCardIds,
    canCancel: false,
    meta: {
      cardTargets: avail.cardTargets,
      recastableCardIds: avail.recastableCardIds,
      viewAsSpecs: avail.viewAsSpecs,
      activeSkills: avail.activeSkills,
      woodenOx: woodenOxMeta,
    },
  };
}

function eliminatePlayer(
  state: GameState,
  deadSeat: number,
  killerSeat: number | null,
  registry: SkillRegistry = DEFAULT_REGISTRY
): void {
  const victim = state.players[deadSeat];
  if (!victim || !victim.alive) return;
  victim.alive = false;

  if (victim.primary) victim.primary.revealed = true;
  if (victim.deputy) victim.deputy.revealed = true;

  // Determine victim's true faction upon death (reveal true faction if hidden!)
  let victimTrueFaction: FactionCode = victim.faction;
  if (victimTrueFaction === "hidden") {
    victimTrueFaction =
      victim.primary?.faction ?? victim.deputy?.faction ?? "hidden";
    if (victimTrueFaction !== "hidden") {
      victim.faction = victimTrueFaction;
    }
  }

  const toDiscard: string[] = [
    ...victim.hand.map((c) => c.instanceId),
    ...(victim.equip.weapon ? [victim.equip.weapon.instanceId] : []),
    ...(victim.equip.armor ? [victim.equip.armor.instanceId] : []),
    ...(victim.equip.horse_plus ? [victim.equip.horse_plus.instanceId] : []),
    ...(victim.equip.horse_minus ? [victim.equip.horse_minus.instanceId] : []),
    ...(victim.equip.treasure ? [victim.equip.treasure.instanceId] : []),
    ...victim.judge.map((c) => c.instanceId),
  ];
  for (const pile of Object.values(victim.specialPiles)) {
    for (const c of pile) toDiscard.push(c.instanceId);
  }
  for (const cid of toDiscard) {
    moveCardToDiscard(state, cid);
  }

  appendLog(
    state,
    "damage",
    `${victim.displayName} đã tử trận${killerSeat !== null ? ` dưới tay ${state.players[killerSeat].displayName}` : ""}!`,
    { actorSeat: killerSeat ?? undefined, targetSeat: deadSeat }
  );
  pushVisualEvent(state, {
    kind: "death",
    actorSeat: deadSeat,
    generalId: victim.primary?.generalId ?? victim.deputy?.generalId,
  });

  // GuoZhan Kill Reward / Penalty (Thưởng / Phạt tiêu diệt)
  if (
    state.config.mode === "guozhan" &&
    killerSeat !== null &&
    killerSeat !== deadSeat
  ) {
    const killer = state.players[killerSeat];
    if (killer?.alive) {
      const primitives = createPrimitives(state, registry);
      const isRegularFaction = (f: FactionCode): boolean =>
        f === "wei" || f === "shu" || f === "wu" || f === "qun";

      if (killer.faction === "careerist") {
        // Dã Tâm Gia (vô thế lực): giết bất kỳ ai đều rút 3 lá
        appendLog(
          state,
          "skill",
          `🏆 Thưởng Quốc Chiến (Dã Tâm Gia): ${killer.displayName} tiêu diệt ${victim.displayName} → rút 3 lá bài!`,
          { actorSeat: killerSeat, targetSeat: deadSeat }
        );
        primitives.drawCards(killerSeat, 3, "Thưởng Dã Tâm Gia tiêu diệt");
      } else if (
        isRegularFaction(killer.faction) &&
        killer.faction === victimTrueFaction
      ) {
        // Phạt giết đồng minh cùng thế lực: bỏ hết bài trên tay VÀ trong khu trang bị
        const killerCardsToDrop: string[] = [
          ...killer.hand.map((c) => c.instanceId),
          ...(killer.equip.weapon ? [killer.equip.weapon.instanceId] : []),
          ...(killer.equip.armor ? [killer.equip.armor.instanceId] : []),
          ...(killer.equip.horse_plus ? [killer.equip.horse_plus.instanceId] : []),
          ...(killer.equip.horse_minus ? [killer.equip.horse_minus.instanceId] : []),
          ...(killer.equip.treasure ? [killer.equip.treasure.instanceId] : []),
        ];
        appendLog(
          state,
          "damage",
          `⚖ Phạt Quốc Chiến: ${killer.displayName} tiêu diệt đồng minh cùng phe [${FACTION_LABELS[killer.faction]}] (${victim.displayName}) → bỏ toàn bộ bài trên tay và trang bị!`,
          { actorSeat: killerSeat, targetSeat: deadSeat }
        );
        if (killerCardsToDrop.length > 0) {
          primitives.discardCards(
            killerSeat,
            killerCardsToDrop,
            "Phạt tiêu diệt đồng minh"
          );
        }
      } else {
        // Người giết khác thế lực (hoặc người giết đang Chưa lộ / Ẩn — vô thế lực):
        // Rút X lá (X = số người cùng thế lực với nạn nhân, tính cả nạn nhân vừa chết; tối thiểu 1)
        const xDraw = isRegularFaction(victimTrueFaction)
          ? 1 +
            state.players.filter(
              (p) => p.alive && p.faction === victimTrueFaction
            ).length
          : 1;
        appendLog(
          state,
          "skill",
          `🏆 Thưởng Quốc Chiến: ${killer.displayName} tiêu diệt ${victim.displayName} (${FACTION_LABELS[victimTrueFaction]}) → rút ${xDraw} lá bài!`,
          { actorSeat: killerSeat, targetSeat: deadSeat }
        );
        primitives.drawCards(killerSeat, xDraw, "Thưởng Quốc Chiến tiêu diệt");
      }
    }
  }

  checkVictory(state);
}

function resetPerTargetUseFlags(
  frame: Extract<ResolutionFrame, { kind: "use_card_resolve" }>
): void {
  frame.targetNullifiedChecked = undefined;
  frame.nullified = undefined;
  frame.borrowVictimSeat = undefined;
  frame.borrowSlashAsked = undefined;
  frame.fireAttackRevealedCardId = undefined;
  frame.fireAttackDiscardAsked = undefined;
  frame.huongLacChecked = undefined;
  frame.fanTried = undefined;
  frame.doubleSwordsTried = undefined;
  frame.doubleSwordsChoice = undefined;
  frame.baguaTried = undefined;
  frame.axeTried = undefined;
  frame.iceSwordTried = undefined;
  frame.iceSwordAccepted = undefined;
  frame.scrollChoice = undefined;
  frame.dodgesNeeded = undefined;
  frame.dodged = undefined;
  frame.slashed = undefined;
}

export function advanceEngine(
  state: GameState,
  registry: SkillRegistry = DEFAULT_REGISTRY
): GameState {
  const primitives = createPrimitives(state, registry);

  while (state.status === "playing" && !state.pendingPrompt) {
    if (checkVictory(state)) break;

    state.stackOpsInCurrentAction += 1;
    if (state.stackOpsInCurrentAction > MAX_STACK_OPS_PER_ACTION) {
      appendLog(
        state,
        "stack",
        `Cảnh báo: Ngăn xếp đạt giới hạn ${MAX_STACK_OPS_PER_ACTION} bước — tự ngắt để chống vòng lặp vô hạn.`
      );
      state.stack = [];
      while (state.limbo.length > 0) {
        const entry = state.limbo.pop()!;
        state.discardPile.push(entry.card);
      }
      const nextSeat = findNextAliveSeat(state, state.activeSeatIndex);
      state.activeSeatIndex = nextSeat;
      state.stack.push({ kind: "turn_step", seatIndex: nextSeat, phase: "prepare" });
      break;
    }

    if (state.stack.length === 0) {
      state.stack.push({
        kind: "turn_step",
        seatIndex: state.activeSeatIndex,
        phase: "prepare",
      });
    }

    const frame = state.stack[state.stack.length - 1];

    switch (frame.kind) {
      case "trigger_queue": {
        if (frame.cursor >= frame.candidates.length) {
          state.stack.pop();
          break;
        }
        const cand = frame.candidates[frame.cursor];
        frame.cursor += 1;
        const player = state.players[cand.seatIndex];
        const skill = registry.get(cand.skillId);
        if (!player?.alive || !skill || !skill.onTrigger) break;
        if (!isSkillActiveInSlot(state, player, skill, cand.slot, frame.timing).allowed) {
          break;
        }

        const payload: TriggerEventPayload = {
          timing: frame.timing,
          ...frame.eventData,
        };
        const switchState = getSkillSwitchState(player, cand.skillId);
        const stillValid = skill.canTrigger
          ? skill.canTrigger({
              state,
              seatIndex: cand.seatIndex,
              player,
              skillId: cand.skillId,
              slot: cand.slot,
              switchState,
              primitives,
              event: payload,
            })
          : true;
        if (!stillValid) break;

        const compulsory =
          isCompulsorySkill(skill) ||
          Boolean(skill.isCompulsoryForTiming?.(payload.timing));
        const slotObj = cand.slot === "primary" ? player.primary : player.deputy;
        const slotRevealed =
          state.config.mode !== "guozhan" || Boolean(slotObj?.revealed);

        if (compulsory && slotRevealed) {
          const tagRes = recordSkillTagExecution(player, skill);
          pushVisualEvent(state, {
            kind: "skill_trigger",
            actorSeat: cand.seatIndex,
            skillId: skill.id,
            label: skill.name,
          });
          appendLog(
            state,
            "skill",
            `${player.displayName} ${tagRes.awakened ? "⚡ GIÁC TỈNH" : "tự động kích hoạt Tỏa Định Kỹ"} [${skill.name}]${
              tagRes.flippedSwitchTo
                ? ` (Chuyển Hoán → ${tagRes.flippedSwitchTo === "yang" ? "Dương" : "Âm"})`
                : ""
            }.`,
            { actorSeat: cand.seatIndex }
          );
          skill.onTrigger({
            state,
            seatIndex: cand.seatIndex,
            player,
            skillId: cand.skillId,
            slot: cand.slot,
            switchState,
            primitives,
            event: payload,
          });
        } else {
          const slotLabel = cand.slot === "primary" ? "Chủ tướng" : "Phó tướng";
          const revealPrefix =
            compulsory && !slotRevealed
              ? `Mở ${slotLabel} [${slotObj?.name ?? "Tướng"}] để kích hoạt Tỏa Định Kỹ `
              : "";
          state.pendingPrompt = {
            id: nextId(state, "prompt"),
            type: "confirm_skill",
            seatIndex: cand.seatIndex,
            skillId: skill.id,
            skillName: skill.name,
            message: `${revealPrefix}[${skill.name}]: ${skill.description}`,
            timeoutSeconds: state.config.responseTimeoutSeconds,
            canCancel: true,
            meta: {
              slot: cand.slot,
              timing: frame.timing,
              eventData: frame.eventData,
            },
          };
        }
        break;
      }

      case "skill_effect_followup": {
        const player = state.players[frame.seatIndex];
        const skill = registry.get(frame.skillId);
        if (!player?.alive || !skill) {
          state.stack.pop();
          break;
        }
        if (frame.skillId === "cuong_liet" && frame.step === "resolve") {
          const sourceSeat = frame.payload.sourceSeat as number | undefined;
          const judgeCardId = frame.payload.judgeCardId as string | undefined;
          const judgeCard = judgeCardId ? state.allCardsById[judgeCardId] : undefined;
          state.stack.pop();
          if (
            sourceSeat !== undefined &&
            state.players[sourceSeat]?.alive &&
            judgeCard &&
            judgeCard.suit !== "heart"
          ) {
            appendLog(
              state,
              "skill",
              `[Cương Liệt]: Phán xét ${formatCardLabel(judgeCard)} không phải ♥ — gây 1 Sát thương phản đòn lên ${state.players[sourceSeat].displayName}!`,
              { actorSeat: frame.seatIndex, targetSeat: sourceSeat }
            );
            primitives.dealDamage(frame.seatIndex, sourceSeat, 1, "normal", []);
          } else {
            appendLog(
              state,
              "skill",
              `[Cương Liệt]: Phán xét ra ♥ — không gây sát thương.`,
              { actorSeat: frame.seatIndex }
            );
          }
          break;
        }
        if (frame.skillId === "di_ke" && frame.step === "distribute") {
          const remainingIds = (
            (frame.payload.remainingIds as string[]) ?? []
          ).filter((cid) => player.hand.some((c) => c.instanceId === cid));
          const otherAlive = state.players
            .filter((p) => p.alive && p.seatIndex !== frame.seatIndex)
            .map((p) => p.seatIndex);
          if (remainingIds.length === 0 || otherAlive.length === 0) {
            state.stack.pop();
            break;
          }
          state.pendingPrompt = {
            id: nextId(state, "prompt"),
            type: "choose_cards_and_target",
            seatIndex: frame.seatIndex,
            skillId: "di_ke",
            skillName: "Di Kế",
            message:
              "[Di Kế]: Chọn 1–2 lá vừa rút và 1 người chơi khác để giao bài, hoặc bấm Hủy để giữ lại.",
            timeoutSeconds: state.config.responseTimeoutSeconds,
            minCards: 1,
            maxCards: remainingIds.length,
            allowedCardIds: remainingIds,
            allowedTargetSeats: otherAlive,
            canCancel: true,
          };
        } else {
          state.stack.pop();
        }
        break;
      }

      case "bagua_judge_check": {
        if (frame.stage === "start") {
          const judge: JudgeContext = {
            id: nextId(state, "judge"),
            seatIndex: frame.seatIndex,
            reason: "Bát Quái Trận",
            cardId: null,
            claimed: false,
          };
          frame.judgeId = judge.id;
          frame.stage = "evaluate";
          state.stack.push({
            kind: "judge_resolve",
            judge,
            stage: "flip",
          });
        } else {
          state.stack.pop();
          const suit = judgeSuitCache.get(frame.judgeId);
          judgeSuitCache.delete(frame.judgeId);
          const isRed = suit ? getCardColor(suit) === "red" : false;

          // Find underlying use_card_resolve frame
          for (let i = state.stack.length - 1; i >= 0; i -= 1) {
            const under = state.stack[i];
            if (under.kind === "use_card_resolve") {
              if (isRed) {
                if ((under.dodgesNeeded ?? 1) > 1) {
                  under.dodgesNeeded = (under.dodgesNeeded ?? 1) - 1;
                  under.baguaTried = false;
                  appendLog(
                    state,
                    "skill",
                    `[Bát Quái Trận / Bát Trận] phán xét màu Đỏ — ${state.players[frame.seatIndex].displayName} xem như đã đả xuất 1 lá [Thiểm] (còn cần ${under.dodgesNeeded} lá [Thiểm])!`,
                    { actorSeat: frame.seatIndex }
                  );
                } else {
                  under.dodged = true;
                  appendLog(
                    state,
                    "skill",
                    `[Bát Quái Trận / Bát Trận] phán xét màu Đỏ — ${state.players[frame.seatIndex].displayName} xem như đã đả xuất [Thiểm]!`,
                    { actorSeat: frame.seatIndex }
                  );
                }
              } else {
                appendLog(
                  state,
                  "judge",
                  `[Bát Quái Trận / Bát Trận] phán xét màu Đen — không có hiệu lực.`,
                  { actorSeat: frame.seatIndex }
                );
              }
              break;
            }
          }
        }
        break;
      }

      case "judge_resolve": {
        const { judge } = frame;
        const owner = state.players[judge.seatIndex];
        if (!owner?.alive) {
          state.stack.pop();
          break;
        }
        if (frame.stage === "flip") {
          const { cards, reshuffled } = drawFromDeck(state, 1);
          if (reshuffled) {
            appendLog(state, "system", "Chồng bài rút đã hết — xào lại chồng bài bỏ.");
          }
          const topCard = cards[0];
          if (!topCard) {
            state.stack.pop();
            break;
          }
          judge.cardId = topCard.instanceId;
          judge.resultSuit = topCard.suit;
          judge.resultRank = topCard.rank;
          judgeSuitCache.set(judge.id, topCard.suit);
          if (state.stack.length >= 2) {
            const under = state.stack[state.stack.length - 2];
            if (
              under.kind === "skill_effect_followup" &&
              under.skillId === "cuong_liet"
            ) {
              under.payload.judgeCardId = topCard.instanceId;
            }
          }

          state.limbo.push({
            card: topCard,
            actorSeat: judge.seatIndex,
            targetSeats: [judge.seatIndex],
            label: `Phán xét (${judge.reason})`,
          });
          recordTurnCenterCards(state, [topCard], judge.seatIndex, "Phán xét", [], true);
          pushVisualEvent(state, {
            kind: "judge_card",
            actorSeat: judge.seatIndex,
            targetSeats: [judge.seatIndex],
            cards: [{ ...topCard }],
            count: 1,
            label: `Phán xét (${judge.reason})`,
          });
          appendLog(
            state,
            "judge",
            `${owner.displayName} mở phán xét (${judge.reason}): kết quả ${formatCardLabel(topCard)}.`,
            { actorSeat: judge.seatIndex, cardIds: [topCard.instanceId] }
          );
          frame.stage = "before_effective";
          enqueueTriggers(
            state,
            "judge_before_effective",
            { seatIndex: judge.seatIndex, judge },
            registry
          );
        } else if (frame.stage === "before_effective") {
          // Record finalized judge result into any waiting flow_resume or cuong_liet frame
          for (let i = state.stack.length - 2; i >= 0; i -= 1) {
            const under = state.stack[i];
            if (
              under.kind === "skill_effect_followup" &&
              under.skillId === "cuong_liet"
            ) {
              under.payload.judgeCardId = judge.cardId;
              break;
            }
            if (under.kind === "flow_resume") {
              under.vars.$judge = {
                cardId: judge.cardId,
                suit: judge.resultSuit,
                rank: judge.resultRank,
                color: judge.resultSuit ? getCardColor(judge.resultSuit) : undefined,
              };
              break;
            }
          }
          // Built-in Cẩm Nang Thời Gian (Lạc Bất Tư Thục, Binh Lương Thốn Đoạn, Thiểm Điện) + custom delayed scrolls!
          if (judge.delayedCard) {
            const dCard = judge.delayedCard;
            const delayedHook = getCustomCardEffect(dCard.kind);
            if (delayedHook?.onResolveTarget) {
              delayedHook.onResolveTarget({
                state,
                actorSeat: judge.seatIndex,
                targetSeat: judge.seatIndex,
                cardIds: [dCard.instanceId],
                primitives,
              });
              moveCardToDiscard(state, dCard.instanceId);
            } else if (dCard.kind === "scroll_indulgence") {
              if (judge.resultSuit !== "heart") {
                primitives.skipPhase(judge.seatIndex, "play", "Lạc Bất Tư Thục");
              } else {
                appendLog(
                  state,
                  "judge",
                  `[Lạc Bất Tư Thục] phán xét ra ♥ Cơ — ${owner.displayName} không bị ảnh hưởng!`,
                  { actorSeat: judge.seatIndex }
                );
              }
              moveCardToDiscard(state, dCard.instanceId);
            } else if (dCard.kind === "scroll_supply_shortage") {
              if (judge.resultSuit !== "club") {
                primitives.skipPhase(judge.seatIndex, "draw", "Binh Lương Thốn Đoạn");
              } else {
                appendLog(
                  state,
                  "judge",
                  `[Binh Lương Thốn Đoạn] phán xét ra ♣ Tép — ${owner.displayName} không bị ảnh hưởng!`,
                  { actorSeat: judge.seatIndex }
                );
              }
              moveCardToDiscard(state, dCard.instanceId);
            } else if (dCard.kind === "scroll_lightning") {
              const hit =
                judge.resultSuit === "spade" &&
                (judge.resultRank ?? 0) >= 2 &&
                (judge.resultRank ?? 0) <= 9;
              if (hit) {
                pushVisualEvent(state, {
                  kind: "lightning_strike",
                  actorSeat: judge.seatIndex,
                  targetSeats: [judge.seatIndex],
                  label: `Thiểm Điện (♠${judge.resultRank})`,
                  amount: 3,
                  element: "thunder",
                });
                appendLog(
                  state,
                  "damage",
                  `⚡ [Thiểm Điện] đánh trúng ${owner.displayName} (♠${judge.resultRank}) — gây 3 Sát thương Lôi!`,
                  { targetSeat: judge.seatIndex }
                );
                primitives.dealDamage(null, judge.seatIndex, 3, "thunder", [
                  dCard.instanceId,
                ]);
                moveCardToDiscard(state, dCard.instanceId);
              } else {
                // Pass [Thiểm Điện] clockwise to next alive player without [Thiểm Điện]
                const cw = getClockwiseSeatsStartingFrom(state, judge.seatIndex).filter(
                  (s) => s !== judge.seatIndex
                );
                const nextSeat = cw.find(
                  (s) => !state.players[s].judge.some((j) => j.kind === "scroll_lightning")
                );
                if (nextSeat !== undefined) {
                  moveCardToJudge(state, dCard.instanceId, nextSeat);
                  appendLog(
                    state,
                    "judge",
                    `[Thiểm Điện] không trúng — chuyển sang khu phán xét của ${state.players[nextSeat].displayName}.`,
                    { actorSeat: judge.seatIndex, targetSeat: nextSeat }
                  );
                } else {
                  moveCardToDiscard(state, dCard.instanceId);
                }
              }
            } else {
              moveCardToDiscard(state, dCard.instanceId);
            }
          }
          frame.stage = "after_trigger";
          enqueueTriggers(
            state,
            "after_judge_resolved",
            { seatIndex: judge.seatIndex, judge },
            registry
          );
        } else if (frame.stage === "after_trigger") {
          frame.stage = "cleanup";
        } else {
          if (judge.cardId) {
            const stillInLimbo = state.limbo.some(
              (e) => e.card.instanceId === judge.cardId
            );
            if (stillInLimbo) {
              moveCardToDiscard(state, judge.cardId);
            }
          }
          state.stack.pop();
        }
        break;
      }

      case "scry_resolve": {
        const scryPlayer = state.players[frame.seatIndex];
        if (!scryPlayer?.alive || frame.cardIds.length === 0) {
          for (const cid of frame.cardIds) moveCardToTopOfDeck(state, cid);
          state.stack.pop();
          break;
        }
        const cards = frame.cardIds
          .map((cid) => state.allCardsById[cid])
          .filter((c): c is CardInstance => Boolean(c));
        state.pendingPrompt = {
          id: nextId(state, "prompt"),
          type: "scry_cards",
          seatIndex: frame.seatIndex,
          message: `[${frame.reason}]: Xếp ${cards.length} lá lên ĐẦU hoặc ĐÁY chồng bài rút.`,
          timeoutSeconds: state.config.responseTimeoutSeconds,
          scryCards: cards.map((c) => ({ ...c })),
          canCancel: false,
        };
        break;
      }

      case "pindian_resolve": {
        const a = state.players[frame.initiatorSeat];
        const b = state.players[frame.targetSeat];
        if (!a?.alive || !b?.alive) {
          if (frame.initiatorCardId) moveCardToDiscard(state, frame.initiatorCardId);
          if (frame.targetCardId) moveCardToDiscard(state, frame.targetCardId);
          state.stack.pop();
          break;
        }
        const submitted: number[] = [];
        if (frame.initiatorCardId) submitted.push(frame.initiatorSeat);
        if (frame.targetCardId) submitted.push(frame.targetSeat);

        if (submitted.length < 2) {
          const nextPicker = !frame.initiatorCardId
            ? frame.initiatorSeat
            : frame.targetSeat;
          const picker = state.players[nextPicker];
          state.pendingPrompt = {
            id: nextId(state, "prompt"),
            type: "pindian_pick",
            seatIndex: nextPicker,
            message: `[${frame.reason}] Đấu điểm với ${nextPicker === frame.initiatorSeat ? b.displayName : a.displayName}: chọn 1 lá bài trên tay để so điểm!`,
            timeoutSeconds: state.config.responseTimeoutSeconds,
            minCards: 1,
            maxCards: 1,
            allowedCardIds: picker.hand.map((c) => c.instanceId),
            pindianInitiatorSeat: frame.initiatorSeat,
            pindianTargetSeat: frame.targetSeat,
            pindianSubmittedSeats: submitted,
            canCancel: false,
          };
          break;
        }

        // Both picked -> reveal and compare ranks!
        const cardA = state.allCardsById[frame.initiatorCardId!];
        const cardB = state.allCardsById[frame.targetCardId!];
        const won = (cardA?.rank ?? 0) > (cardB?.rank ?? 0);
        if (cardA) moveCardToDiscard(state, cardA.instanceId);
        if (cardB) moveCardToDiscard(state, cardB.instanceId);
        if (cardA && cardB) {
          recordTurnCenterCards(state, [cardA, cardB], frame.initiatorSeat, "Đấu điểm", [frame.targetSeat]);
          pushVisualEvent(state, {
            kind: "pindian",
            actorSeat: frame.initiatorSeat,
            targetSeats: [frame.targetSeat],
            cards: [{ ...cardA }, { ...cardB }],
            label: won ? "Đấu điểm THẮNG" : "Đấu điểm THUA",
          });
        }
        appendLog(
          state,
          "action",
          `Đấu điểm (${frame.reason}): ${a.displayName} (${cardA ? formatCardLabel(cardA) : "?"}) vs ${b.displayName} (${cardB ? formatCardLabel(cardB) : "?"}) → ${a.displayName} ${won ? "THẮNG" : "THUA"}!`,
          { actorSeat: frame.initiatorSeat, targetSeat: frame.targetSeat }
        );

        state.stack.pop();
        for (let i = state.stack.length - 1; i >= 0; i -= 1) {
          const under = state.stack[i];
          if (under.kind === "flow_resume") {
            under.vars.$pindian = {
              won,
              initiatorSeat: frame.initiatorSeat,
              targetSeat: frame.targetSeat,
              initiatorCard: cardA,
              targetCard: cardB,
            };
            break;
          }
        }
        enqueueTriggers(
          state,
          "pindian_resolved",
          {
            seatIndex: frame.initiatorSeat,
            targetSeat: frame.targetSeat,
            pindian: {
              initiatorSeat: frame.initiatorSeat,
              targetSeat: frame.targetSeat,
              won,
              initiatorCard: cardA,
              targetCard: cardB,
            },
          },
          registry
        );
        break;
      }

      case "flow_resume": {
        runFlowResumeFrame(state, frame, primitives, registry);
        break;
      }

      case "nullification_window": {
        let prompted = false;
        while (frame.askCursor < frame.askOrder.length) {
          const seat = frame.askOrder[frame.askCursor];
          frame.askCursor += 1;
          const prompt = buildNullificationPrompt(
            state,
            seat,
            frame.scrollLabel,
            frame.targetSeat,
            frame.canceled,
            frame.amazingGraceCards
          );
          if (prompt) {
            state.pendingPrompt = prompt;
            prompted = true;
            break;
          }
        }
        if (!prompted) {
          const wasCanceled = frame.canceled;
          const usedGzNullify = frame.lastNullifyKind === "scroll_nullification_gz";
          const targetPlayer = state.players[frame.targetSeat];
          state.stack.pop();
          for (let i = state.stack.length - 1; i >= 0; i -= 1) {
            const under = state.stack[i];
            if (under.kind === "use_card_resolve") {
              under.nullified = wasCanceled;
              if (
                wasCanceled &&
                usedGzNullify &&
                targetPlayer &&
                targetPlayer.faction !== "hidden" &&
                targetPlayer.faction !== "careerist"
              ) {
                under.nullifiedFactions = [
                  ...(under.nullifiedFactions ?? []),
                  targetPlayer.faction,
                ];
                appendLog(
                  state,
                  "action",
                  `[Vô Giải Khả Kích · Quốc] vô hiệu hóa [${under.virtualKind === "scroll_savage" ? "Nam Man" : CARD_DEFINITIONS[under.virtualKind]?.name ?? under.virtualKind}] đối với toàn bộ thế lực ${FACTION_LABELS[targetPlayer.faction]}!`,
                  { targetSeat: frame.targetSeat }
                );
              }
              break;
            }
          }
        }
        break;
      }

      case "duel_resolve": {
        const responder = state.players[frame.responderSeat];
        const other = state.players[frame.otherSeat];
        if (!responder?.alive || !other?.alive) {
          state.stack.pop();
          break;
        }
        const prompt = buildSlashPrompt(
          state,
          frame.otherSeat,
          frame.responderSeat,
          "Quyết Đấu",
          registry
        );
        if (prompt) {
          state.pendingPrompt = prompt;
          break;
        }
        // Responder has no Slash -> takes 1 damage from otherSeat
        state.stack.pop();
        primitives.dealDamage(
          frame.otherSeat,
          frame.responderSeat,
          1,
          "normal",
          frame.sourceCardIds
        );
        break;
      }

      case "dying_resolve": {
        const dyingPlayer = state.players[frame.dyingSeat];
        if (!dyingPlayer || !dyingPlayer.alive || dyingPlayer.hp > 0) {
          state.stack.pop();
          break;
        }

        let prompted = false;
        while (frame.askCursor < frame.askOrder.length) {
          const responderSeat = frame.askOrder[frame.askCursor];
          frame.askCursor += 1;
          const prompt = buildDyingPrompt(
            state,
            frame.dyingSeat,
            responderSeat,
            registry
          );
          if (prompt) {
            state.pendingPrompt = prompt;
            prompted = true;
            break;
          }
        }

        if (!prompted) {
          state.stack.pop();
          if (dyingPlayer.hp <= 0) {
            eliminatePlayer(state, frame.dyingSeat, frame.sourceSeat, registry);
          }
        }
        break;
      }

      case "damage_resolve": {
        const { damage } = frame;
        const target = state.players[damage.targetSeat];
        if (!target?.alive || damage.prevented || damage.amount <= 0) {
          state.stack.pop();
          break;
        }

        if (frame.stage === "before") {
          frame.stage = "inflicting";
          enqueueTriggers(
            state,
            "damage_before",
            { seatIndex: damage.targetSeat, damage },
            registry
          );
        } else if (frame.stage === "inflicting") {
          frame.stage = "apply_hp";
          // [Đằng Giáp]: Fire damage taken is increased by +1!
          if (
            !damage.armorIgnored &&
            damage.element === "fire" &&
            target.equip.armor?.kind === "equip_vine_armor"
          ) {
            damage.amount += 1;
            appendLog(
              state,
              "skill",
              `[Đằng Giáp] của ${target.displayName} gặp Sát thương Hỏa — sát thương tăng thêm +1 (thành ${damage.amount})!`,
              { targetSeat: damage.targetSeat }
            );
          }
          // [Danh Sĩ] (Khổng Dung): -1 damage if source has an unrevealed general!
          if (
            damage.sourceSeat !== null &&
            damage.amount > 0 &&
            hasRevealedSkill(target, "danh_si")
          ) {
            const srcP = state.players[damage.sourceSeat];
            const srcHasHidden =
              Boolean(srcP?.primary && !srcP.primary.revealed) ||
              Boolean(srcP?.deputy && !srcP.deputy.revealed);
            if (srcHasHidden) {
              damage.amount = Math.max(0, damage.amount - 1);
              appendLog(
                state,
                "skill",
                `[Danh Sĩ] của ${target.displayName} giảm 1 Sát thương từ nguồn có tướng úp!`,
                { targetSeat: damage.targetSeat }
              );
            }
          }
          // [Bạch Ngân Sư Tử]: Cap any damage > 1 down to 1!
          if (
            !damage.armorIgnored &&
            damage.amount > 1 &&
            target.equip.armor?.kind === "equip_silver_lion"
          ) {
            damage.amount = 1;
            appendLog(
              state,
              "skill",
              `[Bạch Ngân Sư Tử] của ${target.displayName} giảm lượng Sát thương xuống còn 1!`,
              { targetSeat: damage.targetSeat }
            );
          }
          enqueueTriggers(
            state,
            "damage_inflicting",
            { seatIndex: damage.targetSeat, damage },
            registry
          );
        } else if (frame.stage === "apply_hp") {
          if (damage.prevented || damage.amount <= 0) {
            state.stack.pop();
            break;
          }
          // [Hoành Trí] (Xích): Fire or Thunder damage unchains target and queues propagation!
          if (
            target.chained &&
            (damage.element === "fire" || damage.element === "thunder")
          ) {
            target.chained = false;
            pushVisualEvent(state, {
              kind: "chained",
              actorSeat: damage.targetSeat,
              label: "Gỡ Hoành Trí (truyền ST)",
            });
            appendLog(
              state,
              "damage",
              `⛓ [Hoành Trí] của ${target.displayName} bị kích nổ bởi Sát thương ${damage.element === "fire" ? "Hỏa" : "Lôi"}!`,
              { targetSeat: damage.targetSeat }
            );
            if (!damage.isChainPropagation) {
              frame.triggerChainPropagation = true;
            }
          }
          target.hp = Math.floor(target.hp - damage.amount);
          pushVisualEvent(state, {
            kind: "damage",
            actorSeat: damage.sourceSeat ?? damage.targetSeat,
            targetSeats: [damage.targetSeat],
            amount: damage.amount,
            element: damage.element,
          });
          const elText =
            damage.element === "fire"
              ? " Hỏa"
              : damage.element === "thunder"
                ? " Lôi"
                : "";
          appendLog(
            state,
            "damage",
            `${target.displayName} chịu ${damage.amount} Sát thương${elText}${
              damage.sourceSeat !== null
                ? ` từ ${state.players[damage.sourceSeat].displayName}`
                : ""
            } (còn ${target.hp}/${target.hpMax} sinh lực).`,
            {
              actorSeat: damage.sourceSeat ?? undefined,
              targetSeat: damage.targetSeat,
            }
          );
          frame.remainingAfterTriggers = Math.max(1, Math.floor(damage.amount));
          frame.stage = "check_dying";
          if (target.hp <= 0) {
            pushVisualEvent(state, {
              kind: "dying",
              actorSeat: damage.targetSeat,
            });
            state.stack.push({
              kind: "dying_resolve",
              dyingSeat: damage.targetSeat,
              sourceSeat: damage.sourceSeat,
              askOrder: getClockwiseSeatsStartingFrom(
                state,
                state.activeSeatIndex
              ),
              askCursor: 0,
            });
          }
        } else if (frame.stage === "check_dying") {
          if (!target.alive) {
            state.stack.pop();
            break;
          }
          frame.stage = "after";
        } else {
          // Post-hit Slash Weapons ([Kỳ Lân Cung], [Tam Tiêm Lưỡng Nhận Đao])
          if (!frame.weaponPostHitTried && damage.fromSlash && damage.sourceSeat !== null) {
            frame.weaponPostHitTried = true;
            const attacker = state.players[damage.sourceSeat];
            if (attacker?.alive && target.alive) {
              // [Kỳ Lân Cung]: discard 1 horse from target
              if (
                attacker.equip.weapon?.kind === "equip_qilin_bow" &&
                (target.equip.horse_plus || target.equip.horse_minus)
              ) {
                const horse = target.equip.horse_plus ?? target.equip.horse_minus;
                if (horse) {
                  primitives.discardCards(
                    damage.targetSeat,
                    [horse.instanceId],
                    "Kỳ Lân Cung"
                  );
                }
              }
              // [Tam Tiêm Lưỡng Nhận Đao]: 2-step interactive: Confirm -> Pick 1 hand card -> Click 1 neighbor target on table!
              if (
                attacker.equip.weapon?.kind === "equip_triblade" &&
                attacker.hand.length > 0
              ) {
                const neighbors = state.players.filter(
                  (p) =>
                    p.alive &&
                    p.seatIndex !== damage.targetSeat &&
                    p.seatIndex !== damage.sourceSeat &&
                    getSeatDistance(state, damage.targetSeat, p.seatIndex) <= 1
                );
                if (neighbors.length > 0) {
                  state.pendingPrompt = {
                    id: nextId(state, "prompt"),
                    type: "confirm_skill",
                    seatIndex: damage.sourceSeat,
                    skillId: "equip_triblade",
                    skillName: "Tam Tiêm Lưỡng Nhận Đao",
                    message: `[Tam Tiêm Lưỡng Nhận Đao]: Phát động bỏ 1 lá trên tay để gây 1 Sát thương cho 1 người chơi ở cự ly 1 từ ${target.displayName}?`,
                    timeoutSeconds: state.config.responseTimeoutSeconds,
                    canCancel: true,
                    meta: {
                      kind: "equip_triblade_confirm",
                      slashTargetSeat: damage.targetSeat,
                      slashTargetName: target.displayName,
                      neighborSeats: neighbors.map((n) => n.seatIndex),
                    },
                  };
                  break;
                }
              }
            }
          }

          if (frame.remainingAfterTriggers > 0 && target.alive) {
            const totalHits = Math.max(1, Math.floor(damage.amount));
            const hitIndex = totalHits - frame.remainingAfterTriggers + 1;
            frame.remainingAfterTriggers -= 1;
            enqueueTriggers(
              state,
              "after_damage_taken",
              { seatIndex: damage.targetSeat, damage, damageTriggerIndex: hitIndex },
              registry
            );
            if (damage.sourceSeat !== null && state.players[damage.sourceSeat]?.alive) {
              enqueueTriggers(
                state,
                "after_damage_dealt",
                {
                  seatIndex: damage.sourceSeat,
                  targetSeat: damage.targetSeat,
                  damage,
                  damageTriggerIndex: hitIndex,
                },
                registry
              );
            }
          } else {
            const shouldChain = Boolean(frame.triggerChainPropagation);
            const chainElement = damage.element;
            const chainAmount = damage.amount;
            const chainSource = damage.sourceSeat;
            const originSeat = damage.targetSeat;
            state.stack.pop();

            // Propagate elemental chain damage clockwise to all other alive Hoành Trí seats!
            if (shouldChain && (chainElement === "fire" || chainElement === "thunder")) {
              const chainedOthers = getClockwiseSeatsStartingFrom(state, originSeat).filter(
                (s) => s !== originSeat && state.players[s].alive && state.players[s].chained
              );
              for (let i = chainedOthers.length - 1; i >= 0; i -= 1) {
                const cSeat = chainedOthers[i];
                state.stack.push({
                  kind: "damage_resolve",
                  damage: {
                    id: nextId(state, "dmg"),
                    sourceSeat: chainSource,
                    targetSeat: cSeat,
                    amount: chainAmount,
                    element: chainElement,
                    sourceCardIds: [],
                    isChainPropagation: true,
                  },
                  stage: "before",
                  remainingAfterTriggers: 0,
                });
              }
            }
          }
        }
        break;
      }

      case "dismantle_pick": {
        const target = state.players[frame.targetSeat];
        if (!target?.alive || getPlayerZoneCardCount(state, frame.targetSeat).total === 0) {
          state.stack.pop();
          break;
        }
        const equipSlots: Array<{ slot: EquipSlot; card: CardInstance }> = [];
        for (const s of [
          "weapon",
          "armor",
          "horse_plus",
          "horse_minus",
          "treasure",
        ] as EquipSlot[]) {
          const eq = target.equip[s];
          if (eq) equipSlots.push({ slot: s, card: eq });
        }
        const isSnatch = frame.mode === "obtain";
        state.pendingPrompt = {
          id: nextId(state, "prompt"),
          type: "choose_dismantle_card",
          seatIndex: frame.actorSeat,
          message: isSnatch
            ? `[Thuận Thủ Khiên Dương]: Chọn 1 lá bài của ${target.displayName} để thu lấy.`
            : `[Quá Hà Sách Kiều]: Chọn 1 lá bài của ${target.displayName} để bỏ.`,
          timeoutSeconds: state.config.responseTimeoutSeconds,
          dismantleTargetSeat: frame.targetSeat,
          dismantleHandCount: target.hand.length,
          dismantleEquipSlots: equipSlots,
          dismantleJudgeCards: [...target.judge],
          canCancel: false,
          meta: { mode: frame.mode ?? "discard" },
        };
        break;
      }

      case "use_card_resolve": {
        const actor = state.players[frame.actorSeat];
        const def = CARD_DEFINITIONS[frame.virtualKind];

        if (frame.stage === "declared") {
          frame.stage = "resolve_targets";
          enqueueTriggers(
            state,
            "card_used",
            {
              seatIndex: frame.actorSeat,
              cardIds: frame.cardIds,
              virtualKind: frame.virtualKind,
              viaSkillId: frame.viaSkillId,
              targetSeat: frame.targetSeats[0],
              targetSeats: [...frame.targetSeats],
            },
            registry
          );
          break;
        }

        if (frame.stage === "resolve_targets") {
          if (frame.currentTargetIdx >= frame.targetSeats.length) {
            frame.stage = "cleanup";
            break;
          }
          const targetSeat = frame.targetSeats[frame.currentTargetIdx];
          const target = state.players[targetSeat];

          if (!target?.alive) {
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          // 1. Equipment cards: move from Limbo into actor.equip[slot] (discarding any replaced piece!)
          if (def.category === "equipment" && def.equipSlot) {
            const eqCard = extractCardById(state, frame.cardIds[0]);
            if (eqCard) {
              const prev = actor.equip[def.equipSlot];
              if (prev) {
                const hadHandBefore = actor.hand.length > 0;
                if (def.equipSlot === "treasure") {
                  flushWoodenOxCardsToDiscard(state, actor);
                }
                actor.equip[def.equipSlot] = null;
                state.discardPile.push(prev);
                appendLog(
                  state,
                  "action",
                  `${actor.displayName} tháo bỏ trang bị cũ ${formatCardLabel(prev)}.`,
                  { actorSeat: frame.actorSeat, cardIds: [prev.instanceId] }
                );
                if (prev.kind === "equip_silver_lion" && actor.alive && actor.hp < actor.hpMax) {
                  primitives.recoverHp(frame.actorSeat, 1, "Bạch Ngân Sư Tử");
                }
                enqueueTriggers(
                  state,
                  "cards_lost",
                  {
                    lostFromSeat: frame.actorSeat,
                    lostCardIds: [prev.instanceId],
                    lostEquipCount: 1,
                    hadHandBefore,
                  },
                  registry
                );
              }
              actor.equip[def.equipSlot] = eqCard;
              pushVisualEvent(state, {
                kind: "equip_card",
                actorSeat: frame.actorSeat,
                equipSlot: def.equipSlot,
                cards: [{ ...eqCard }],
              });
            }
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          // 1.5 Delayed Scroll cards (e.g. Lạc Bất Tư Thục, Binh Lương Thốn Đoạn, Thiểm Điện):
          // Move from Limbo into target's judge zone to resolve on target's next Judge phase!
          if (def.isDelayedScroll && frame.cardIds[0]) {
            moveCardToJudge(state, frame.cardIds[0], targetSeat);
            appendLog(
              state,
              "action",
              `${actor.displayName} đặt [${def.name}] vào khu phán xét của ${target.displayName}.`,
              { actorSeat: frame.actorSeat, targetSeat, cardIds: [frame.cardIds[0]] }
            );
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          // [Duy Mạc] (Giả Hủ): Black Scrolls have no effect on Giả Hủ!
          if (
            def.category === "scroll" &&
            hasRevealedSkill(target, "duy_mac") &&
            frame.virtualSuit &&
            getCardColor(frame.virtualSuit) === "black"
          ) {
            appendLog(
              state,
              "skill",
              `[Duy Mạc] của ${target.displayName} vô hiệu hóa Cẩm Nang màu Đen [${def.name}]!`,
              { targetSeat }
            );
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          // 1.8 [Ngũ Cốc Phong Đăng] opens N cards BEFORE the very first Nullification Window
          // so every player sees the pool while deciding whether to nullify!
          if (frame.virtualKind === "scroll_amazing_grace" && !frame.amazingGracePool) {
            const need = frame.targetSeats.filter((s) => state.players[s]?.alive).length;
            const { cards: drawn } = drawFromDeck(state, need);
            frame.amazingGracePool = drawn.map((c) => c.instanceId);
            frame.amazingGraceCards = drawn.map((c) => ({ card: { ...c } }));
            for (const c of drawn) {
              state.limbo.push({
                card: c,
                actorSeat: frame.actorSeat,
                targetSeats: [],
                label: "Ngũ Cốc Phong Đăng",
              });
            }
            appendLog(
              state,
              "action",
              `[Ngũ Cốc Phong Đăng] mở ${drawn.length} lá: ${drawn.map(formatCardLabel).join(", ")}.`,
              { actorSeat: frame.actorSeat }
            );
          }

          // 2. Scroll Nullification Window ([Vô Giải Khả Kích] / [Vô Giải Khả Kích · Quốc]) before ANY scroll takes effect on target!
          if (def.category === "scroll") {
            if (
              frame.nullifiedFactions?.includes(target.faction) &&
              target.faction !== "hidden" &&
              target.faction !== "careerist"
            ) {
              appendLog(
                state,
                "action",
                `[${def.name}] đối với ${target.displayName} tự động bị vô hiệu do [Vô Giải Khả Kích · Quốc] (thế lực ${FACTION_LABELS[target.faction]})!`,
                { targetSeat }
              );
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }
            if (!frame.targetNullifiedChecked) {
              frame.targetNullifiedChecked = true;
              if (anyAlivePlayerHasNullification(state)) {
                state.stack.push({
                  kind: "nullification_window",
                  scrollKind: frame.virtualKind,
                  scrollLabel: def.name,
                  targetSeat,
                  canceled: false,
                  askOrder: getClockwiseSeatsStartingFrom(
                    state,
                    state.activeSeatIndex
                  ),
                  askCursor: 0,
                  ...(frame.amazingGraceCards
                    ? {
                        amazingGraceCards: frame.amazingGraceCards.map((entry) => ({
                          ...entry,
                          card: { ...entry.card },
                        })),
                      }
                    : {}),
                });
                break;
              }
            }
            if (frame.nullified) {
              appendLog(
                state,
                "action",
                `[${def.name}] đối với ${target.displayName} đã bị [Vô Giải Khả Kích] vô hiệu hóa!`,
                { targetSeat }
              );
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }
          }

          // Custom / Studio-overridden playing card effect hook (DSL or Sandbox JS)
          const customHook = getCustomCardEffect(frame.virtualKind);
          if (customHook?.onResolveTarget) {
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            customHook.onResolveTarget({
              state,
              actorSeat: frame.actorSeat,
              targetSeat,
              cardIds: frame.cardIds,
              primitives,
            });
            break;
          }

          // 3. Slash resolution (Chu Tước Vũ Phiến, Thanh Hồng Kiếm, Nhân Vương Thuẫn, Đằng Giáp, Bát Quái Trận, Quán Thạch Phủ!)
          if (isSlashKind(frame.virtualKind)) {
            // Optional [Chu Tước Vũ Phiến]: convert Normal Slash -> Fire Slash!
            if (
              frame.virtualKind === "slash_normal" &&
              actor.equip.weapon?.kind === "equip_zhuque_fan" &&
              !frame.fanTried
            ) {
              frame.fanTried = true;
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "confirm_skill",
                seatIndex: frame.actorSeat,
                skillId: "equip_zhuque_fan",
                skillName: "Chu Tước Vũ Phiến",
                message:
                  "[Chu Tước Vũ Phiến]: Chuyển lá [Sát] Thường này thành [Sát Hỏa]?",
                timeoutSeconds: state.config.responseTimeoutSeconds,
                canCancel: true,
              };
              break;
            }

            // [Thư Hùng Song Cổ Kiếm]: Opposite-gender target chooses discard 1 HAND card OR let attacker draw 1!
            if (
              actor.equip.weapon?.kind === "equip_double_swords" &&
              !frame.doubleSwordsTried
            ) {
              const gA = getEffectiveSeatGender(actor);
              const gB = getEffectiveSeatGender(target);
              const opposite =
                (gA === "male" && gB === "female") ||
                (gA === "female" && gB === "male");
              frame.doubleSwordsTried = true;
              if (opposite) {
                if (target.hand.length === 0) {
                  primitives.drawCards(frame.actorSeat, 1, "Thư Hùng Song Cổ Kiếm");
                } else {
                  state.pendingPrompt = {
                    id: nextId(state, "prompt"),
                    type: "choose_option",
                    seatIndex: targetSeat,
                    skillId: "equip_double_swords",
                    message: `[Thư Hùng Song Cổ Kiếm] của ${actor.displayName}: Hãy chọn 1 hạng mục:`,
                    timeoutSeconds: state.config.responseTimeoutSeconds,
                    options: [
                      {
                        id: "ds_discard_hand",
                        label: "Bỏ 1 lá bài trên tay của bạn",
                      },
                      {
                        id: "ds_let_draw",
                        label: `Để ${actor.displayName} rút 1 lá bài`,
                      },
                    ],
                    canCancel: false,
                    meta: { kind: "equip_double_swords", actorSeat: frame.actorSeat },
                  };
                  break;
                }
              }
            }

            const ignoreArmor = actor.equip.weapon?.kind === "equip_qinggang";
            const slashSuit = frame.virtualSuit;

            if (
              !ignoreArmor &&
              target.equip.armor?.kind === "equip_renwang" &&
              slashSuit &&
              getCardColor(slashSuit) === "black"
            ) {
              appendLog(
                state,
                "skill",
                `${target.displayName} kích hoạt [Nhân Vương Thuẫn] — vô hiệu hóa [${def.name}] màu Đen!`,
                { actorSeat: targetSeat }
              );
              if (actor.alcoholBuffActive) actor.alcoholBuffActive = false;
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }

            if (
              !ignoreArmor &&
              target.equip.armor?.kind === "equip_vine_armor" &&
              frame.virtualKind === "slash_normal"
            ) {
              appendLog(
                state,
                "skill",
                `${target.displayName} kích hoạt [Đằng Giáp] — vô hiệu hóa [Sát] Thường!`,
                { actorSeat: targetSeat }
              );
              if (actor.alcoholBuffActive) actor.alcoholBuffActive = false;
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }

            if (!frame.huongLacChecked) {
              frame.huongLacChecked = true;
              const huongLacEntry = getAllPlayerSkillEntries(target, true).find(
                (e) =>
                  e.skillId === "huong_lac" &&
                  !target.disabledSkillIds.includes("huong_lac")
              );
              if (huongLacEntry) {
                primitives.revealGeneral(targetSeat, huongLacEntry.slot);
                const basicHand = actor.hand.filter(
                  (c) => CARD_DEFINITIONS[c.kind].category === "basic"
                );
                if (basicHand.length === 0) {
                  appendLog(
                    state,
                    "skill",
                    `${target.displayName} kích hoạt [Hưởng Lạc]: ${actor.displayName} không có lá [Cơ Bản] để bỏ → [Sát] vô hiệu!`,
                    { actorSeat: targetSeat, targetSeat: frame.actorSeat }
                  );
                  resetPerTargetUseFlags(frame);
                  frame.currentTargetIdx += 1;
                  break;
                }
                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "discard_phase",
                  seatIndex: frame.actorSeat,
                  skillId: "huong_lac",
                  skillName: "Hưởng Lạc",
                  message: `[Hưởng Lạc] (${target.displayName}): Bỏ 1 lá [Cơ Bản] trên tay, nếu không [Sát] này vô hiệu!`,
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  minCards: 1,
                  maxCards: 1,
                  allowedCardIds: basicHand.map((c) => c.instanceId),
                  canCancel: true,
                  meta: {
                    kind: "huong_lac_discard",
                    targetSeat,
                  },
                };
                break;
              }
            }

            if (frame.dodgesNeeded === undefined) {
              const voSongEntry = getAllPlayerSkillEntries(actor, true).find(
                (e) => e.skillId === "vo_song"
              );
              if (voSongEntry) {
                primitives.revealGeneral(frame.actorSeat, voSongEntry.slot);
                frame.dodgesNeeded = 2;
                appendLog(
                  state,
                  "skill",
                  `${actor.displayName} kích hoạt [Vô Song]: ${target.displayName} cần đả xuất liên tiếp 2 lá [Thiểm]!`,
                  { actorSeat: frame.actorSeat, targetSeat }
                );
              } else {
                frame.dodgesNeeded = 1;
              }
            }

            if (frame.dodged === undefined) {
              const batTranEntry =
                target.equip.armor === null
                  ? getAllPlayerSkillEntries(target, true).find(
                      (e) => e.skillId === "bat_tran"
                    )
                  : undefined;
              const hasBaguaEquip = target.equip.armor?.kind === "equip_bagua";
              const hasBaguaOrBatTran = hasBaguaEquip || Boolean(batTranEntry);
              if (!ignoreArmor && hasBaguaOrBatTran && !frame.baguaTried) {
                frame.baguaTried = true;
                const armorSkillName = hasBaguaEquip
                  ? "Bát Quái Trận"
                  : "Bát Trận";
                const revealSlot =
                  !hasBaguaEquip && batTranEntry
                    ? (batTranEntry.slot === "primary"
                        ? !target.primary?.revealed
                        : !target.deputy?.revealed)
                      ? batTranEntry.slot
                      : undefined
                    : undefined;
                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "confirm_skill",
                  seatIndex: targetSeat,
                  skillId: "equip_bagua",
                  skillName: armorSkillName,
                  message: revealSlot
                    ? `[${armorSkillName}]: Lật mở tướng và mở phán xét (nếu kết quả màu Đỏ xem như đã đả xuất [Thiểm])?`
                    : `[${armorSkillName}]: Mở phán xét (nếu kết quả màu Đỏ xem như đã đả xuất [Thiểm])?`,
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  canCancel: true,
                  meta: {
                    armorSkillName,
                    ...(revealSlot ? { revealSlot } : {}),
                  },
                };
                break;
              }

              const dodgePrompt = buildDodgePrompt(
                state,
                frame.actorSeat,
                targetSeat,
                frame.virtualKind,
                registry
              );
              if (dodgePrompt) {
                state.pendingPrompt = dodgePrompt;
                break;
              }
              frame.dodged = false;
            }

            // [Vô Song] multi-dodge: first Dodge only lowers remaining dodgesNeeded from 2 -> 1!
            if (frame.dodged && (frame.dodgesNeeded ?? 1) > 1) {
              frame.dodgesNeeded = (frame.dodgesNeeded ?? 1) - 1;
              frame.dodged = undefined;
              frame.baguaTried = undefined;
              appendLog(
                state,
                "skill",
                `[Vô Song]: ${target.displayName} đã né 1 lần, vẫn cần thêm ${frame.dodgesNeeded} lá [Thiểm]!`,
                { targetSeat }
              );
              break;
            }

            // Optional [Quán Thạch Phủ]: when Slash is dodged, discard 2 other cards to force damage!
            if (
              frame.dodged &&
              actor.equip.weapon?.kind === "equip_guanshi_axe" &&
              !frame.axeTried
            ) {
              const discardableIds: string[] = [
                ...actor.hand.map((c) => c.instanceId),
                ...(actor.equip.armor ? [actor.equip.armor.instanceId] : []),
                ...(actor.equip.horse_plus ? [actor.equip.horse_plus.instanceId] : []),
                ...(actor.equip.horse_minus ? [actor.equip.horse_minus.instanceId] : []),
                ...(actor.equip.treasure ? [actor.equip.treasure.instanceId] : []),
              ];
              if (discardableIds.length >= 2) {
                frame.axeTried = true;
                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "choose_axe_discard",
                  seatIndex: frame.actorSeat,
                  skillId: "equip_guanshi_axe",
                  skillName: "Quán Thạch Phủ",
                  message: `[Quán Thạch Phủ]: Chọn bỏ 2 lá bài (trên tay hoặc trang bị khác) để buộc [${def.name}] vẫn gây sát thương lên ${target.displayName}?`,
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  minCards: 2,
                  maxCards: 2,
                  allowedCardIds: discardableIds,
                  canCancel: true,
                  meta: { targetSeat },
                };
                break;
              }
            }

            if (frame.dodged) {
              appendLog(
                state,
                "action",
                `${target.displayName} đã né tránh thành công [${def.name}]!`
              );
              if (actor.alcoholBuffActive) actor.alcoholBuffActive = false;
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }

            // [Hàn Băng Kiếm]: Before dealing Slash damage to target with cards, offer to prevent damage and discard up to 2 cards!
            if (
              actor.equip.weapon?.kind === "equip_ice_sword" &&
              !frame.iceSwordTried &&
              getPlayerZoneCardCount(state, targetSeat).total > 0
            ) {
              frame.iceSwordTried = true;
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "confirm_skill",
                seatIndex: frame.actorSeat,
                skillId: "equip_ice_sword",
                skillName: "Hàn Băng Kiếm",
                message: `[Hàn Băng Kiếm]: Chặn Sát thương này để bỏ tối đa 2 lá bài của ${target.displayName}?`,
                timeoutSeconds: state.config.responseTimeoutSeconds,
                canCancel: true,
              };
              break;
            }

            if (frame.iceSwordAccepted) {
              if (actor.alcoholBuffActive) actor.alcoholBuffActive = false;
              const targetPool: string[] = [
                ...([
                  target.equip.weapon,
                  target.equip.armor,
                  target.equip.horse_plus,
                  target.equip.horse_minus,
                  target.equip.treasure,
                ]
                  .filter((c): c is CardInstance => Boolean(c))
                  .map((c) => c.instanceId)),
                ...target.hand.map((c) => c.instanceId),
              ];
              const toDrop = targetPool.slice(0, 2);
              if (toDrop.length > 0) {
                primitives.discardCards(targetSeat, toDrop, "Hàn Băng Kiếm");
              }
              appendLog(
                state,
                "skill",
                `${actor.displayName} phát động [Hàn Băng Kiếm] — chặn Sát thương và bỏ ${toDrop.length} lá bài của ${target.displayName}!`,
                { actorSeat: frame.actorSeat, targetSeat }
              );
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }

            const baseAmount = 1 + (actor.alcoholBuffActive ? 1 : 0);
            if (actor.alcoholBuffActive) actor.alcoholBuffActive = false;
            const element: DamageElement = def.element ?? "normal";
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            const slashDmg: DamageContext = {
              id: nextId(state, "dmg"),
              sourceSeat: frame.actorSeat,
              targetSeat,
              amount: baseAmount,
              element,
              sourceCardIds: frame.cardIds,
              armorIgnored: ignoreArmor,
              fromSlash: true,
            };
            state.stack.push({
              kind: "damage_resolve",
              damage: slashDmg,
              stage: "before",
              remainingAfterTriggers: 0,
            });
            break;
          }

          if (frame.virtualKind === "peach") {
            primitives.recoverHp(targetSeat, 1, "Đào");
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "alcohol") {
            actor.alcoholBuffActive = true;
            appendLog(
              state,
              "action",
              `${actor.displayName} uống [Tửu] — lá [Sát] kế tiếp trong lượt này tăng +1 Sát thương!`,
              { actorSeat: frame.actorSeat }
            );
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "dismantle") {
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            state.stack.push({
              kind: "dismantle_pick",
              actorSeat: frame.actorSeat,
              targetSeat,
              sourceCardIds: frame.cardIds,
              mode: "discard",
            });
            break;
          }

          if (frame.virtualKind === "scroll_snatch") {
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            state.stack.push({
              kind: "dismantle_pick",
              actorSeat: frame.actorSeat,
              targetSeat,
              sourceCardIds: frame.cardIds,
              mode: "obtain",
            });
            break;
          }

          if (frame.virtualKind === "scroll_peach_garden") {
            if (target.hp < target.hpMax) {
              primitives.recoverHp(targetSeat, 1, "Đào Viên Kết Nghĩa");
            }
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "scroll_ex_nihilo") {
            primitives.drawCards(targetSeat, 2, "Vô Trung Sinh Hữu");
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "scroll_duel") {
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            state.stack.push({
              kind: "duel_resolve",
              initiatorSeat: frame.actorSeat,
              targetSeat,
              responderSeat: targetSeat,
              otherSeat: frame.actorSeat,
              sourceCardIds: frame.cardIds,
            });
            break;
          }

          if (frame.virtualKind === "scroll_savage") {
            if (target.equip.armor?.kind === "equip_vine_armor") {
              appendLog(
                state,
                "skill",
                `${target.displayName} kích hoạt [Đằng Giáp] — vô hiệu hóa [Nam Man Xâm Nhập]!`,
                { actorSeat: targetSeat }
              );
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }
            if (frame.slashed === undefined) {
              const slashPrompt = buildSlashPrompt(
                state,
                frame.actorSeat,
                targetSeat,
                "Nam Man Xâm Nhập",
                registry
              );
              if (slashPrompt) {
                state.pendingPrompt = slashPrompt;
                break;
              }
              frame.slashed = false;
            }
            const didSlash = frame.slashed;
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            if (!didSlash) {
              primitives.dealDamage(
                frame.actorSeat,
                targetSeat,
                1,
                "normal",
                frame.cardIds
              );
            }
            break;
          }

          if (frame.virtualKind === "scroll_archery") {
            if (target.equip.armor?.kind === "equip_vine_armor") {
              appendLog(
                state,
                "skill",
                `${target.displayName} kích hoạt [Đằng Giáp] — vô hiệu hóa [Vạn Tiễn Tề Phát]!`,
                { actorSeat: targetSeat }
              );
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }
            if (frame.dodged === undefined) {
              const batTranEntry =
                target.equip.armor === null
                  ? getAllPlayerSkillEntries(target, true).find(
                      (e) => e.skillId === "bat_tran"
                    )
                  : undefined;
              const hasBaguaEquip = target.equip.armor?.kind === "equip_bagua";
              if ((hasBaguaEquip || Boolean(batTranEntry)) && !frame.baguaTried) {
                frame.baguaTried = true;
                const armorSkillName = hasBaguaEquip
                  ? "Bát Quái Trận"
                  : "Bát Trận";
                const revealSlot =
                  !hasBaguaEquip && batTranEntry
                    ? (batTranEntry.slot === "primary"
                        ? !target.primary?.revealed
                        : !target.deputy?.revealed)
                      ? batTranEntry.slot
                      : undefined
                    : undefined;
                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "confirm_skill",
                  seatIndex: targetSeat,
                  skillId: "equip_bagua",
                  skillName: armorSkillName,
                  message: revealSlot
                    ? `[${armorSkillName}]: Lật mở tướng và mở phán xét để né [Vạn Tiễn Tề Phát] (Đỏ = Thiểm)?`
                    : `[${armorSkillName}]: Mở phán xét để né [Vạn Tiễn Tề Phát] (Đỏ = Thiểm)?`,
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  canCancel: true,
                  meta: {
                    armorSkillName,
                    ...(revealSlot ? { revealSlot } : {}),
                  },
                };
                break;
              }
              const dodgePrompt = buildDodgePrompt(
                state,
                frame.actorSeat,
                targetSeat,
                "scroll_archery",
                registry
              );
              if (dodgePrompt) {
                state.pendingPrompt = dodgePrompt;
                break;
              }
              frame.dodged = false;
            }
            const didDodge = frame.dodged;
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            if (!didDodge) {
              primitives.dealDamage(
                frame.actorSeat,
                targetSeat,
                1,
                "normal",
                frame.cardIds
              );
            }
            break;
          }

          // 4. New GuoZhan Normal Scrolls (Ngũ Cốc, Dĩ Dật, Tá Đao, Thiết Tác, Hỏa Công, Tri Kỷ, Viễn Giao)
          if (frame.virtualKind === "scroll_amazing_grace") {
            if (!frame.amazingGracePool) {
              const need = frame.targetSeats.filter((s) => state.players[s]?.alive).length;
              const { cards: drawn } = drawFromDeck(state, need);
              frame.amazingGracePool = drawn.map((c) => c.instanceId);
              frame.amazingGraceCards = drawn.map((c) => ({ card: { ...c } }));
              for (const c of drawn) {
                state.limbo.push({
                  card: c,
                  actorSeat: frame.actorSeat,
                  targetSeats: [],
                  label: "Ngũ Cốc Phong Đăng",
                });
              }
              appendLog(
                state,
                "action",
                `[Ngũ Cốc Phong Đăng] mở ${drawn.length} lá: ${drawn.map(formatCardLabel).join(", ")}.`,
                { actorSeat: frame.actorSeat }
              );
            }
            const remaining = (frame.amazingGracePool ?? []).filter((cid) =>
              state.limbo.some((e) => e.card.instanceId === cid)
            );
            frame.amazingGracePool = remaining;
            if (remaining.length > 0) {
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "choose_option",
                seatIndex: targetSeat,
                message: `[Ngũ Cốc Phong Đăng]: Lượt ${target.displayName} chọn thu 1 lá bài!`,
                timeoutSeconds: state.config.responseTimeoutSeconds,
                options: remaining.map((cid) => {
                  const c = state.allCardsById[cid];
                  return {
                    id: `ag_pick_${cid}`,
                    label: c ? formatCardLabel(c) : cid,
                  };
                }),
                canCancel: false,
                meta: {
                  kind: "amazing_grace",
                  cards: (frame.amazingGraceCards ?? []).map((entry) => ({
                    ...entry,
                    card: { ...entry.card },
                  })),
                  pickerName: target.displayName,
                  pickerSeat: targetSeat,
                },
              };
              break;
            }
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "scroll_await_exhausted") {
            primitives.drawCards(targetSeat, 2, "Dĩ Dật Đãi Lao");
            const equipCards = (
              ["weapon", "armor", "horse_plus", "horse_minus", "treasure"] as const
            )
              .map((s) => target.equip[s])
              .filter((c): c is CardInstance => Boolean(c));
            const allDiscardable = [...target.hand, ...equipCards];
            const dropCount = Math.min(2, allDiscardable.length);
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            if (dropCount > 0) {
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "discard_phase",
                seatIndex: targetSeat,
                message: `[Dĩ Dật Đãi Lao]: Chọn bỏ ${dropCount} lá bài (trên tay hoặc khu trang bị).`,
                timeoutSeconds: state.config.responseTimeoutSeconds,
                minCards: dropCount,
                maxCards: dropCount,
                allowedCardIds: allDiscardable.map((c) => c.instanceId),
                canCancel: false,
                meta: { kind: "scroll_discard", label: "Dĩ Dật Đãi Lao" },
              };
            }
            break;
          }

          if (frame.virtualKind === "scroll_befriend_distant") {
            primitives.drawCards(targetSeat, 1, "Viễn Giao Cận Công");
            primitives.drawCards(frame.actorSeat, 3, "Viễn Giao Cận Công");
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "scroll_iron_chain") {
            primitives.setChained(targetSeat, !target.chained, "Thiết Tác Liên Hoàn");
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "scroll_know_enemy") {
            const opts: PromptOption[] = [];
            if (target.hand.length > 0) {
              opts.push({
                id: "ke_view_hand",
                label: `Xem bài trên tay ${target.displayName} (${target.hand.length} lá)`,
              });
            }
            if (target.primary && !target.primary.revealed) {
              opts.push({ id: "ke_peek_primary", label: `Xem Chủ tướng úp của ${target.displayName}` });
            }
            if (target.deputy && !target.deputy.revealed) {
              opts.push({ id: "ke_peek_deputy", label: `Xem Phó tướng úp của ${target.displayName}` });
            }
            if (opts.length > 0 && !frame.scrollChoice) {
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "choose_option",
                seatIndex: frame.actorSeat,
                message: `[Tri Kỷ Tri Bỉ]: Chọn thông tin muốn kiểm tra của ${target.displayName}:`,
                timeoutSeconds: state.config.responseTimeoutSeconds,
                options: opts,
                canCancel: false,
                meta: { kind: "know_enemy", targetSeat },
              };
              break;
            }
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "scroll_fire_attack") {
            if (target.hand.length === 0) {
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }
            // Step 1: Target chooses 1 hand card to reveal (card stays in hand!)
            if (!frame.fireAttackRevealedCardId) {
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "discard_phase",
                seatIndex: targetSeat,
                message: `[Hỏa Công] của ${actor.displayName}: Chọn 1 lá bài trên tay để mở!`,
                timeoutSeconds: state.config.responseTimeoutSeconds,
                minCards: 1,
                maxCards: 1,
                allowedCardIds: target.hand.map((c) => c.instanceId),
                canCancel: false,
                meta: { kind: "fire_attack_reveal", casterSeat: frame.actorSeat },
              };
              break;
            }
            // Step 2: Caster sees revealed card and chooses whether to discard 1 matching-suit hand card!
            const revealed = state.allCardsById[frame.fireAttackRevealedCardId];
            if (revealed && !frame.fireAttackDiscardAsked) {
              frame.fireAttackDiscardAsked = true;
              const matchingIds = actor.hand
                .filter((c) => c.suit === revealed.suit)
                .map((c) => c.instanceId);
              if (matchingIds.length > 0) {
                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "discard_phase",
                  seatIndex: frame.actorSeat,
                  message: `[Hỏa Công]: ${target.displayName} vừa mở ${formatCardLabel(revealed)} — chọn bỏ 1 lá chất ${formatSuitSymbol(revealed.suit)} trên tay để gây 1 Sát thương Hỏa (hoặc bấm Bỏ qua)!`,
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  minCards: 1,
                  maxCards: 1,
                  allowedCardIds: matchingIds,
                  canCancel: true,
                  meta: {
                    kind: "fire_attack_discard",
                    targetSeat,
                    revealedCard: { ...revealed },
                  },
                };
                break;
              }
              appendLog(
                state,
                "action",
                `${actor.displayName} không có lá bài chất ${formatSuitSymbol(revealed.suit)} trên tay — [Hỏa Công] không gây Sát thương.`,
                { actorSeat: frame.actorSeat, targetSeat }
              );
            }
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          if (frame.virtualKind === "scroll_borrow_sword") {
            if (!target.equip.weapon) {
              resetPerTargetUseFlags(frame);
              frame.currentTargetIdx += 1;
              break;
            }
            // Step 1: Caster (YOU!) chooses Victim B within Weapon Holder A's attack range!
            if (frame.borrowVictimSeat === undefined) {
              const theirRange = getAttackRange(state, targetSeat);
              const theirOffense = getEffectiveOffenseDistanceDelta(
                state,
                targetSeat,
                registry,
                true
              );
              const validVictims = state.players
                .filter(
                  (v) =>
                    v.alive &&
                    v.seatIndex !== targetSeat &&
                    Math.max(1, getSeatDistance(state, targetSeat, v.seatIndex) + theirOffense) <= theirRange &&
                    !isCardForbiddenOnTarget(state, targetSeat, v.seatIndex, "slash_normal")
                )
                .map((v) => v.seatIndex);
              if (validVictims.length === 0) {
                resetPerTargetUseFlags(frame);
                frame.currentTargetIdx += 1;
                break;
              }
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "pick_target",
                seatIndex: frame.actorSeat,
                message: `[Tá Đao Sát Nhân]: Chọn 1 mục tiêu trong tầm đánh của ${target.displayName} để lệnh họ sử dụng [Sát]!`,
                timeoutSeconds: state.config.responseTimeoutSeconds,
                allowedTargetSeats: validVictims,
                minTargets: 1,
                maxTargets: 1,
                canCancel: false,
                meta: { kind: "borrow_sword_victim", weaponHolderSeat: targetSeat },
              };
              break;
            }

            // Step 2: Weapon Holder A responds with a REAL [Sát] on Victim B, OR hands over Weapon!
            const victimSeat = frame.borrowVictimSeat;
            const victim = state.players[victimSeat];
            if (!frame.borrowSlashAsked && victim?.alive) {
              frame.borrowSlashAsked = true;
              const slashPrompt = buildSlashPrompt(
                state,
                frame.actorSeat,
                targetSeat,
                `Tá Đao Sát Nhân → ${victim.displayName}`,
                registry
              );
              if (slashPrompt) {
                const wName = CARD_DEFINITIONS[target.equip.weapon.kind]?.name ?? "Vũ Khí";
                slashPrompt.message = `[Tá Đao Sát Nhân]: Sử dụng [Sát] lên ${victim.displayName}, hoặc bấm Bỏ qua để giao [${wName}] cho ${actor.displayName}!`;
                slashPrompt.meta = {
                  ...(slashPrompt.meta ?? {}),
                  kind: "borrow_sword_slash",
                  victimSeat,
                  casterSeat: frame.actorSeat,
                };
                state.pendingPrompt = slashPrompt;
                break;
              }
            }

            // If A had no Slash or passed -> hand over Weapon to Caster!
            if (target.equip.weapon) {
              primitives.moveCardsToHand(
                [target.equip.weapon.instanceId],
                frame.actorSeat,
                "Tá Đao Sát Nhân"
              );
            }
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            break;
          }

          resetPerTargetUseFlags(frame);
          frame.currentTargetIdx += 1;
          break;
        }

        // Discard any leftover unchosen Ngũ Cốc Phong Đăng cards in limbo!
        if (frame.amazingGracePool) {
          for (const cid of frame.amazingGracePool) {
            if (state.limbo.some((e) => e.card.instanceId === cid)) {
              moveCardToDiscard(state, cid);
            }
          }
        }

        for (const cid of frame.cardIds) {
          if (state.limbo.some((e) => e.card.instanceId === cid)) {
            moveCardToDiscard(state, cid);
          }
        }
        state.stack.pop();
        break;
      }

      case "turn_step": {
        const player = state.players[frame.seatIndex];
        if (!player?.alive) {
          state.stack.pop();
          const nextSeat = findNextAliveSeat(state, frame.seatIndex);
          state.activeSeatIndex = nextSeat;
          state.stack.push({
            kind: "turn_step",
            seatIndex: nextSeat,
            phase: "prepare",
          });
          break;
        }

        state.currentPhase = frame.phase;

        if (frame.phase === "prepare") {
          // If player is flipped over (Đặt chồng tướng), flip back upright & skip this turn!
          if (!frame.revealAsked && player.flippedOver) {
            player.flippedOver = false;
            appendLog(
              state,
              "system",
              `${player.displayName} khôi phục võ tướng (lật lại từ Đặt chồng tướng) và bỏ qua lượt này.`,
              { actorSeat: frame.seatIndex }
            );
            frame.phase = "finish";
            break;
          }

          // GuoZhan turn-start reveal prompt BEFORE prepare phase triggers
          if (!frame.revealAsked) {
            frame.revealAsked = true;
            state.turnCenterCards = [];
            player.skippedPhases = [];
            player.slashUsedThisTurn = 0;
            player.alcoholUsedThisTurn = 0;
            player.alcoholBuffActive = false;
            player.suitsUsedThisTurn = [];
            player.categoriesUsedThisTurn = [];
            player.colorsUsedThisTurn = [];
            player.skillUsesThisTurn = {};
            player.skillUsesThisPhase = {};
            appendLog(
              state,
              "system",
              `— Vòng ${state.round}: Lượt của ${player.displayName} (Ghế ${player.seatIndex + 1}) —`,
              { actorSeat: frame.seatIndex }
            );

            if (state.config.mode === "guozhan") {
              const primaryHidden = Boolean(
                player.primary && !player.primary.revealed
              );
              const deputyHidden = Boolean(
                player.deputy && !player.deputy.revealed
              );
              if (primaryHidden || deputyHidden) {
                const options: Array<{
                  id: string;
                  label: string;
                  description?: string;
                }> = [];
                if (primaryHidden && player.primary) {
                  options.push({
                    id: "reveal_primary",
                    label: `Mở Chủ tướng (${player.primary.name})`,
                    description: "Lật mở Chủ tướng ngay đầu lượt",
                  });
                }
                if (deputyHidden && player.deputy) {
                  options.push({
                    id: "reveal_deputy",
                    label: `Mở Phó tướng (${player.deputy.name})`,
                    description: "Lật mở Phó tướng ngay đầu lượt",
                  });
                }
                if (primaryHidden && deputyHidden && player.primary && player.deputy) {
                  options.push({
                    id: "reveal_both",
                    label: "Mở cả 2 tướng",
                    description: `Lật mở [${player.primary.name}] & [${player.deputy.name}]`,
                  });
                }
                options.push({
                  id: "reveal_none",
                  label: "Không mở",
                  description: "Giữ kín tướng và tiếp tục lượt",
                });

                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "choose_option",
                  seatIndex: frame.seatIndex,
                  message:
                    "Đầu lượt Quốc Chiến — bạn có muốn lật mở Chủ tướng hoặc Phó tướng không?",
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  options,
                  canCancel: false,
                  meta: { kind: "turn_start_reveal" },
                };
                break;
              }
            }
          }

          if (!frame.turnStartEmitted) {
            frame.turnStartEmitted = true;
            enqueueTriggers(
              state,
              "turn_start",
              { seatIndex: frame.seatIndex },
              registry
            );
            break;
          }

          frame.phase = "judge";
          enqueueTriggers(
            state,
            "phase_prepare",
            { seatIndex: frame.seatIndex },
            registry
          );
        } else if (frame.phase === "judge") {
          if (player.skippedPhases.includes("judge")) {
            frame.phase = "draw";
          } else {
            if (!frame.judgeStartEmitted) {
              frame.judgeStartEmitted = true;
              enqueueTriggers(
                state,
                "phase_judge_start",
                { seatIndex: frame.seatIndex },
                registry
              );
              break;
            }
            if (player.judge.length > 0) {
              const delayCard = player.judge.pop()!;
              // Keep in limbo until judge_resolve decides whether to discard or pass [Thiểm Điện] clockwise!
              state.limbo.push({
                card: delayCard,
                actorSeat: frame.seatIndex,
                targetSeats: [frame.seatIndex],
                label: formatCardLabel(delayCard),
              });
              primitives.startJudge(
                frame.seatIndex,
                formatCardLabel(delayCard),
                delayCard
              );
            } else {
              frame.phase = "draw";
              enqueueTriggers(
                state,
                "phase_judge",
                { seatIndex: frame.seatIndex },
                registry
              );
            }
          }
        } else if (frame.phase === "draw") {
          if (player.skippedPhases.includes("draw")) {
            frame.phase = "play";
          } else {
            if (!frame.drawStartEmitted) {
              frame.drawStartEmitted = true;
              enqueueTriggers(
                state,
                "phase_draw_start",
                { seatIndex: frame.seatIndex },
                registry
              );
              enqueueTriggers(
                state,
                "phase_draw",
                { seatIndex: frame.seatIndex },
                registry
              );
              break;
            }
            // Re-check if a phase_draw_start / phase_draw skill skipped draw phase!
            if (player.skippedPhases.includes("draw")) {
              frame.phase = "play";
              break;
            }
            const drawCount = 2;
            primitives.drawCards(frame.seatIndex, drawCount, "Giai đoạn rút bài");
            frame.phase = "play";
            // LIFO stack: push play_start first, then draw_end on top so draw_end resolves BEFORE play_start!
            enqueueTriggers(
              state,
              "phase_play_start",
              { seatIndex: frame.seatIndex },
              registry
            );
            enqueueTriggers(
              state,
              "phase_draw_end",
              { seatIndex: frame.seatIndex },
              registry
            );
          }
        } else if (frame.phase === "play") {
          if (player.skippedPhases.includes("play")) {
            frame.phase = "discard";
          } else {
            state.pendingPrompt = buildPlayPhasePrompt(
              state,
              frame.seatIndex,
              registry
            );
          }
        } else if (frame.phase === "discard") {
          if (player.skippedPhases.includes("discard")) {
            frame.phase = "finish";
          } else {
            if (!frame.discardStartEmitted) {
              frame.discardStartEmitted = true;
              enqueueTriggers(
                state,
                "phase_discard_start",
                { seatIndex: frame.seatIndex },
                registry
              );
              break;
            }
            const limit = getHandLimit(state, frame.seatIndex);
            const excess = player.hand.length - limit;
            if (excess > 0) {
              state.pendingPrompt = {
                id: nextId(state, "prompt"),
                type: "discard_phase",
                seatIndex: frame.seatIndex,
                message: `Giai đoạn bỏ bài: bạn đang giữ ${player.hand.length}/${limit} lá — hãy chọn bỏ ${excess} lá.`,
                timeoutSeconds: state.config.responseTimeoutSeconds,
                minCards: excess,
                maxCards: excess,
                allowedCardIds: player.hand.map((c) => c.instanceId),
                canCancel: false,
              };
            } else {
              frame.phase = "finish";
              enqueueTriggers(
                state,
                "phase_discard_end",
                { seatIndex: frame.seatIndex, discardedCardIds: frame.discardedCardsInPhase ?? [] },
                registry
              );
            }
          }
        } else if (frame.phase === "finish") {
          state.modifiers = state.modifiers.filter(
            (m) => m.expires !== "end_of_turn"
          );
          player.alcoholBuffActive = false;
          player.skippedPhases = [];
          state.stack.pop();

          // Check if any player has a queued extra turn (e.g. Phóng Quyền)
          const extraOwner = state.players.find(
            (p) => p.alive && (p.extraTurnsQueued ?? 0) > 0
          );
          let nextSeat: number;
          if (extraOwner) {
            extraOwner.extraTurnsQueued -= 1;
            nextSeat = extraOwner.seatIndex;
            appendLog(
              state,
              "system",
              `⚡ Bắt đầu lượt chơi thêm của ${extraOwner.displayName}!`,
              { actorSeat: nextSeat }
            );
          } else {
            nextSeat = findNextAliveSeat(state, frame.seatIndex);
            if (nextSeat <= frame.seatIndex) {
              state.round += 1;
              state.modifiers = state.modifiers.filter(
                (m) => m.expires !== "end_of_round"
              );
            }
          }
          state.activeSeatIndex = nextSeat;
          state.stack.push({
            kind: "turn_step",
            seatIndex: nextSeat,
            phase: "prepare",
          });
          // LIFO: push turn_end first, then phase_finish on top so phase_finish resolves BEFORE turn_end!
          enqueueTriggers(
            state,
            "turn_end",
            { seatIndex: frame.seatIndex },
            registry
          );
          enqueueTriggers(
            state,
            "phase_finish",
            { seatIndex: frame.seatIndex },
            registry
          );
        }
        break;
      }
    }
  }

  return state;
}

export function createMatch(
  options: CreateMatchOptions,
  registry: SkillRegistry = DEFAULT_REGISTRY
): GameState {
  const catalog =
    options.generalCatalog && options.generalCatalog.length > 0
      ? options.generalCatalog
      : DEFAULT_OFFICIAL_GENERALS;

  const config: GameConfig = {
    mode: options.config.mode ?? "guozhan",
    seatCount: options.seats.length,
    seed: options.config.seed ?? Date.now(),
    debugMode: options.config.debugMode ?? false,
    draftPoolSize: options.config.draftPoolSize ?? 7,
    mulliganLimit: Math.max(
      0,
      Math.min(
        5,
        options.config.mulliganLimit ?? (options.presetGenerals ? 0 : 1)
      )
    ),
    draftTimeoutSeconds: options.config.draftTimeoutSeconds ?? 120,
    turnTimeoutSeconds: options.config.turnTimeoutSeconds ?? 60,
    responseTimeoutSeconds: options.config.responseTimeoutSeconds ?? 30,
  };

  const rng = createRng(config.seed);
  const deck = options.customDeck
    ? options.customDeck.map((c) => ({ ...c }))
    : buildDeckV1();
  shuffleInPlace(deck, rng);

  const allCardsById: Record<string, CardInstance> = {};
  for (const card of deck) {
    allCardsById[card.instanceId] = card;
  }

  const players: PlayerState[] = options.seats.map((seat, idx) => ({
    seatIndex: idx,
    playerId: seat.playerId,
    displayName: seat.displayName,
    avatarUrl: seat.avatarUrl ?? null,
    isBot: seat.isBot,
    isDelegated: false,
    alive: true,
    identity:
      config.mode === "identity"
        ? idx === 0
          ? "lord"
          : idx % 2 === 1
            ? "rebel"
            : "loyalist"
        : undefined,
    faction: "hidden",
    primary: null,
    deputy: null,
    hp: 4,
    hpMax: 4,
    hasHalfHp: false,
    amDuongNguAwarded: false,
    chauLienAwarded: false,
    flippedOver: false,
    chained: false,
    hand: [],
    equip: {
      weapon: null,
      armor: null,
      horse_plus: null,
      horse_minus: null,
      treasure: null,
    },
    judge: [],
    specialPiles: {},
    generalPileMeta: {},
    marks: {},
    peekedSlots: [],
    skippedPhases: [],
    extraTurnsQueued: 0,
    disabledSkillIds: [],
    slashUsedThisTurn: 0,
    alcoholUsedThisTurn: 0,
    alcoholBuffActive: false,
    skillUsesThisTurn: {},
    skillUsesThisPhase: {},
    skillUsesThisGame: {},
    skillSwitchStates: {},
  }));

  const state: GameState = {
    id: options.id,
    config,
    status: "drafting",
    winnerFaction: null,
    winnerSeats: [],
    round: 1,
    activeSeatIndex: 0,
    currentPhase: "prepare",
    firstRevealAwarded: false,
    rng,
    allCardsById,
    drawPile: deck,
    discardPile: [],
    limbo: [],
    turnCenterCards: [],
    players,
    stack: [],
    stackOpsInCurrentAction: 0,
    pendingPrompt: null,
    modifiers: [],
    logs: [],
    nextLogId: 0,
    nextEventId: 0,
    visualEvents: [],
    nextVisualEventId: 0,
    actionHistory: [],
    generalCatalog: catalog,
  };

  if (options.presetGenerals) {
    for (const p of state.players) {
      const preset = options.presetGenerals[p.seatIndex];
      const primary =
        catalog.find((g) => g.id === preset?.primaryId) ?? catalog[0];
      const deputy =
        config.mode === "guozhan"
          ? catalog.find((g) => g.id === preset?.deputyId) ??
            catalog.find((g) => canPairInGuoZhan(primary, g)) ??
            catalog[1]
          : null;
      applyGeneralPairToPlayer(
        state,
        p.seatIndex,
        primary,
        deputy,
        Boolean(preset?.reveal)
      );
    }
    startMatchPlay(state, registry);
  } else {
    // Filter out generals imported from Archive that still have uncoded skills unless explicitly allowed
    const playableCatalog = catalog.filter(
      (g) => !g.hasUncodedSkills || Boolean(g.allowIncompletePlay)
    );
    const dealCatalog =
      playableCatalog.length >= Math.max(4, options.seats.length * 2)
        ? playableCatalog
        : catalog;
    const draftPools = generateDraftPools(state, dealCatalog, config.draftPoolSize);
    state.pendingPrompt = {
      id: nextId(state, "prompt"),
      type: "draft_generals",
      seatIndex: -1,
      message:
        config.mode === "guozhan"
          ? "Chọn Chủ tướng và Phó tướng cùng thế lực."
          : "Chọn Võ tướng xuất chiến.",
      timeoutSeconds: config.draftTimeoutSeconds,
      draftPools,
      draftSelections: {},
      canCancel: false,
    };
    appendLog(state, "system", "Bắt đầu giai đoạn chọn tướng!");
  }

  return state;
}

function startMatchPlay(state: GameState, registry: SkillRegistry): void {
  state.status = "playing";
  state.pendingPrompt = null;
  const primitives = createPrimitives(state, registry);

  for (const p of state.players) {
    primitives.drawCards(p.seatIndex, 4, "Phát bài khởi đầu");
  }

  appendLog(
    state,
    "system",
    `Trận đấu ${state.config.mode === "guozhan" ? "Quốc Chiến" : "Vương Triều"} chính thức bắt đầu!`
  );

  if (state.config.mulliganLimit > 0) {
    const mulliganRemaining: Record<number, number> = {};
    const mulliganReady: Record<number, boolean> = {};
    for (const p of state.players) {
      mulliganRemaining[p.seatIndex] = state.config.mulliganLimit;
      mulliganReady[p.seatIndex] = false;
    }
    state.pendingPrompt = {
      id: nextId(state, "prompt"),
      type: "mulligan_hand",
      seatIndex: -1,
      message: `Kiểm tra 4 lá bài khởi đầu — mỗi người được xào lại tối đa ${state.config.mulliganLimit} lần trước khi bắt đầu.`,
      timeoutSeconds: state.config.responseTimeoutSeconds,
      mulliganRemaining,
      mulliganReady,
      canCancel: false,
    };
    appendLog(
      state,
      "system",
      `Giai đoạn xào lại bài khởi đầu (tối đa ${state.config.mulliganLimit} lần mỗi người).`
    );
    return;
  }

  state.stack.push({
    kind: "turn_step",
    seatIndex: 0,
    phase: "prepare",
  });
  advanceEngine(state, registry);
}

function findActorHandOrEquipCard(
  actor: PlayerState,
  cid: string
): CardInstance | undefined {
  const inHand = actor.hand.find((c) => c.instanceId === cid);
  if (inHand) return inHand;
  const inOx = (actor.specialPiles.wooden_ox ?? []).find(
    (c) => c.instanceId === cid
  );
  if (inOx) return inOx;
  const equipSlots: EquipSlot[] = [
    "weapon",
    "armor",
    "horse_plus",
    "horse_minus",
    "treasure",
  ];
  for (const s of equipSlots) {
    if (actor.equip[s]?.instanceId === cid) {
      return actor.equip[s]!;
    }
  }
  return undefined;
}

export function applyAction(
  prevState: GameState,
  action: GameAction,
  registry: SkillRegistry = DEFAULT_REGISTRY
): ActionResult {
  const state = cloneState(prevState);
  state.stackOpsInCurrentAction = 0;

  if (action.type === "toggle_delegate") {
    const p = state.players[action.seatIndex];
    if (!p) return { ok: false, error: "Ghế không hợp lệ", state: prevState };
    p.isDelegated = action.delegated;
    appendLog(
      state,
      "system",
      `${p.displayName} ${action.delegated ? "bật chế độ Ủy thác (Bot đánh thay)" : "tắt chế độ Ủy thác"}.`
    );
    return { ok: true, state };
  }

  state.actionHistory.push({
    index: state.actionHistory.length,
    action,
  });

  const primitives = createPrimitives(state, registry);

  // Debug actions
  if (action.type.startsWith("debug_")) {
    if (!state.config.debugMode) {
      return {
        ok: false,
        error: "Phòng này không bật Chế độ Test (Debug Mode).",
        state: prevState,
      };
    }
    if (action.type === "debug_give_card") {
      const found =
        state.drawPile.find((c) => c.kind === action.cardKind) ??
        state.discardPile.find((c) => c.kind === action.cardKind) ??
        state.players
          .flatMap((p) => p.hand)
          .find((c) => c.kind === action.cardKind);
      if (!found) {
        return {
          ok: false,
          error: `Không còn lá [${CARD_DEFINITIONS[action.cardKind].name}] trong chồng rút/bỏ.`,
          state: prevState,
        };
      }
      if (action.destination === "top_of_deck") {
        moveCardToTopOfDeck(state, found.instanceId);
        appendLog(
          state,
          "debug",
          `[Test] Đặt ${formatCardLabel(found)} lên đỉnh chồng bài rút.`
        );
      } else {
        moveCardToHand(state, found.instanceId, action.targetSeat);
        appendLog(
          state,
          "debug",
          `[Test] Đưa ${formatCardLabel(found)} lên tay ${state.players[action.targetSeat].displayName}.`
        );
      }
      if (state.pendingPrompt?.type === "play_phase") {
        state.pendingPrompt = buildPlayPhasePrompt(
          state,
          state.pendingPrompt.seatIndex,
          registry
        );
      }
      return { ok: true, state };
    }

    if (action.type === "debug_set_generals") {
      const primary = state.generalCatalog.find((g) => g.id === action.primaryId);
      const deputy = action.deputyId
        ? state.generalCatalog.find((g) => g.id === action.deputyId) ?? null
        : null;
      if (!primary) {
        return { ok: false, error: "Không tìm thấy tướng.", state: prevState };
      }
      applyGeneralPairToPlayer(
        state,
        action.targetSeat,
        primary,
        deputy,
        action.reveal ?? true
      );
      appendLog(
        state,
        "debug",
        `[Test] Đổi tướng Ghế ${action.targetSeat + 1} thành ${primary.name}${deputy ? ` / ${deputy.name}` : ""}.`
      );
      if (state.pendingPrompt?.type === "play_phase") {
        state.pendingPrompt = buildPlayPhasePrompt(
          state,
          state.pendingPrompt.seatIndex,
          registry
        );
      }
      return { ok: true, state };
    }

    if (action.type === "debug_trigger_judge") {
      state.pendingPrompt = null;
      primitives.startJudge(
        action.targetSeat,
        action.reason ?? "Kiểm thử Phán Xét"
      );
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (action.type === "debug_adjust_hp") {
      const target = state.players[action.targetSeat];
      if (!target?.alive) {
        return { ok: false, error: "Mục tiêu không còn sống.", state: prevState };
      }
      if (action.delta > 0) {
        primitives.recoverHp(action.targetSeat, action.delta, "Debug");
      } else if (action.delta < 0) {
        state.pendingPrompt = null;
        primitives.loseHp(action.targetSeat, Math.abs(action.delta), "Debug");
        advanceEngine(state, registry);
      }
      return { ok: true, state };
    }

    if (action.type === "debug_add_mark") {
      primitives.addMark(action.targetSeat, action.mark, action.delta);
      return { ok: true, state };
    }
  }

  if (state.status === "finished") {
    return { ok: false, error: "Trận đấu đã kết thúc.", state: prevState };
  }

  const prompt = state.pendingPrompt;
  if (!prompt) {
    return { ok: false, error: "Không có hành động nào đang chờ.", state: prevState };
  }

  // Draft Phase
  if (action.type === "submit_draft") {
    if (prompt.type !== "draft_generals") {
      return { ok: false, error: "Không phải giai đoạn chọn tướng.", state: prevState };
    }
    const pool = prompt.draftPools?.[action.seatIndex] ?? state.generalCatalog;
    const primary =
      pool.find((g) => g.id === action.primaryId) ??
      (state.config.debugMode
        ? state.generalCatalog.find((g) => g.id === action.primaryId)
        : undefined);
    if (!primary) {
      return { ok: false, error: "Chủ tướng không hợp lệ.", state: prevState };
    }

    let deputy: GeneralVariant | null = null;
    if (state.config.mode === "guozhan") {
      deputy =
        pool.find((g) => g.id === action.deputyId) ??
        (state.config.debugMode
          ? state.generalCatalog.find((g) => g.id === action.deputyId)
          : undefined) ??
        null;
      if (!deputy || !canPairInGuoZhan(primary, deputy)) {
        return {
          ok: false,
          error: "Chủ tướng và Phó tướng phải khác nhau và cùng thế lực.",
          state: prevState,
        };
      }
    }

    const pickedNames = new Set(
      [primary.name, deputy?.name]
        .filter((n): n is string => Boolean(n))
        .map((n) => n.trim().toLowerCase())
    );
    const takenNames = new Set<string>(pickedNames);
    for (const other of state.players) {
      if (other.seatIndex === action.seatIndex) continue;
      if (other.primary?.name) takenNames.add(other.primary.name.trim().toLowerCase());
      if (other.deputy?.name) takenNames.add(other.deputy.name.trim().toLowerCase());
    }

    for (const other of state.players) {
      if (other.seatIndex === action.seatIndex) continue;
      const otherNames = [other.primary?.name, other.deputy?.name]
        .filter((n): n is string => Boolean(n))
        .map((n) => n.trim().toLowerCase());
      if (!otherNames.some((n) => pickedNames.has(n))) continue;

      // In Test/Debug mode, automatically reassign a colliding Bot so human testers can pick ANY general freely!
      if (state.config.debugMode && other.isBot) {
        const available = state.generalCatalog.filter(
          (g) => !takenNames.has(g.name.trim().toLowerCase())
        );
        let newPrimary: GeneralVariant | null = null;
        let newDeputy: GeneralVariant | null = null;
        if (state.config.mode === "guozhan") {
          for (let i = 0; i < available.length && !newPrimary; i += 1) {
            for (let j = i + 1; j < available.length; j += 1) {
              if (canPairInGuoZhan(available[i], available[j])) {
                newPrimary = available[i];
                newDeputy = available[j];
                break;
              }
            }
          }
        } else {
          newPrimary = available[0] ?? null;
        }
        if (newPrimary) {
          takenNames.add(newPrimary.name.trim().toLowerCase());
          if (newDeputy) takenNames.add(newDeputy.name.trim().toLowerCase());
          prompt.draftSelections = {
            ...(prompt.draftSelections ?? {}),
            [other.seatIndex]: {
              primaryId: newPrimary.id,
              deputyId: newDeputy?.id ?? null,
            },
          };
          applyGeneralPairToPlayer(state, other.seatIndex, newPrimary, newDeputy, false);
          continue;
        }
      }

      return {
        ok: false,
        error: "Tướng này đã được người chơi khác chọn — mỗi tướng là độc nhất.",
        state: prevState,
      };
    }

    prompt.draftSelections = {
      ...(prompt.draftSelections ?? {}),
      [action.seatIndex]: {
        primaryId: primary.id,
        deputyId: deputy?.id ?? null,
      },
    };
    applyGeneralPairToPlayer(state, action.seatIndex, primary, deputy, false);

    const allDone = state.players.every(
      (p) => Boolean(prompt.draftSelections?.[p.seatIndex])
    );
    if (allDone) {
      startMatchPlay(state, registry);
    }
    return { ok: true, state };
  }

  // Opening Hand Mulligan Phase
  if (action.type === "mulligan_hand") {
    if (prompt.type !== "mulligan_hand") {
      return {
        ok: false,
        error: "Không phải giai đoạn xào lại bài khởi đầu.",
        state: prevState,
      };
    }
    const targetPlayer = state.players[action.seatIndex];
    if (!targetPlayer) {
      return { ok: false, error: "Ghế không hợp lệ.", state: prevState };
    }
    const readyMap = { ...(prompt.mulliganReady ?? {}) };
    const remMap = { ...(prompt.mulliganRemaining ?? {}) };
    if (readyMap[action.seatIndex]) {
      return { ok: false, error: "Bạn đã giữ bài và sẵn sàng rồi.", state: prevState };
    }

    if (action.action === "redraw") {
      const rem = remMap[action.seatIndex] ?? 0;
      if (rem <= 0) {
        return { ok: false, error: "Bạn đã hết lượt xào lại bài.", state: prevState };
      }
      const handCount = targetPlayer.hand.length || 4;
      const returned = targetPlayer.hand.splice(0, targetPlayer.hand.length);
      for (const c of returned) {
        state.drawPile.push(c);
      }
      shuffleInPlace(state.drawPile, state.rng);
      primitives.drawCards(action.seatIndex, handCount, "Xào lại bài khởi đầu");
      remMap[action.seatIndex] = rem - 1;
      if (rem - 1 <= 0) {
        readyMap[action.seatIndex] = true;
      }
      appendLog(
        state,
        "action",
        `${targetPlayer.displayName} đã xào lại bài khởi đầu (còn ${rem - 1} lần).`,
        { actorSeat: action.seatIndex }
      );
    } else {
      readyMap[action.seatIndex] = true;
    }

    prompt.mulliganRemaining = remMap;
    prompt.mulliganReady = readyMap;

    const allReady = state.players.every((p) => Boolean(readyMap[p.seatIndex]));
    if (allReady) {
      state.pendingPrompt = null;
      state.stack.push({
        kind: "turn_step",
        seatIndex: 0,
        phase: "prepare",
      });
      advanceEngine(state, registry);
    }
    return { ok: true, state };
  }

  if (prompt.seatIndex !== action.seatIndex) {
    return {
      ok: false,
      error: "Hiện chưa đến lượt phản hồi của bạn.",
      state: prevState,
    };
  }

  const actor = state.players[action.seatIndex];

  if (action.type === "reveal_general") {
    if (prompt.type !== "play_phase") {
      return {
        ok: false,
        error: "Chỉ có thể chủ động lật tướng trong giai đoạn ra bài.",
        state: prevState,
      };
    }
    state.pendingPrompt = null;
    primitives.revealGeneral(action.seatIndex, action.slot);
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  // Interactive GuoZhan Markers ([Âm Dương Ngư], [Tiên Phong], [Châu Liên Hợp Bích])
  if (action.type === "use_marker") {
    if (prompt.type !== "play_phase") {
      return {
        ok: false,
        error: "Chỉ có thể sử dụng tiêu ký trong giai đoạn ra bài.",
        state: prevState,
      };
    }
    const count = actor.marks[action.marker] ?? 0;
    if (count <= 0) {
      return { ok: false, error: "Bạn không có tiêu ký này.", state: prevState };
    }

    state.pendingPrompt = null;
    primitives.addMark(action.seatIndex, action.marker, -1);

    if (action.marker === "am_duong_ngu") {
      if (action.optionId === "hand_limit") {
        primitives.addModifier({
          sourceSeat: action.seatIndex,
          targetSeat: action.seatIndex,
          type: "hand_limit_delta",
          value: 2,
          expires: "end_of_turn",
        });
        appendLog(
          state,
          "skill",
          `${actor.displayName} bỏ [Âm Dương Ngư]: giới hạn trữ bài trên tay lượt này +2!`,
          { actorSeat: action.seatIndex }
        );
      } else {
        primitives.drawCards(action.seatIndex, 1, "Âm Dương Ngư");
      }
    } else if (action.marker === "tien_phong") {
      const missing = Math.max(0, 4 - actor.hand.length);
      if (missing > 0) {
        primitives.drawCards(action.seatIndex, missing, "Tiên Phong rút đủ 4 lá");
      }
      // Privately peek 1 unrevealed opponent general slot
      let peekTarget: { targetSeat: number; slot: "primary" | "deputy" } | null = null;
      if (
        action.targetSeat !== undefined &&
        action.targetSeat !== action.seatIndex &&
        state.players[action.targetSeat]?.alive
      ) {
        const opp = state.players[action.targetSeat];
        const slot =
          action.slot && opp[action.slot] && !opp[action.slot]!.revealed
            ? action.slot
            : opp.primary && !opp.primary.revealed
              ? "primary"
              : opp.deputy && !opp.deputy.revealed
                ? "deputy"
                : null;
        if (slot) peekTarget = { targetSeat: action.targetSeat, slot };
      }
      if (!peekTarget) {
        for (const opp of state.players) {
          if (!opp.alive || opp.seatIndex === action.seatIndex) continue;
          if (
            opp.primary &&
            !opp.primary.revealed &&
            !actor.peekedSlots.some(
              (pk) => pk.targetSeat === opp.seatIndex && pk.slot === "primary"
            )
          ) {
            peekTarget = { targetSeat: opp.seatIndex, slot: "primary" };
            break;
          }
          if (
            opp.deputy &&
            !opp.deputy.revealed &&
            !actor.peekedSlots.some(
              (pk) => pk.targetSeat === opp.seatIndex && pk.slot === "deputy"
            )
          ) {
            peekTarget = { targetSeat: opp.seatIndex, slot: "deputy" };
            break;
          }
        }
      }
      if (peekTarget) {
        actor.peekedSlots.push(peekTarget);
        appendLog(
          state,
          "skill",
          `${actor.displayName} dùng [Tiên Phong] dò xét 1 tướng đang úp của ${state.players[peekTarget.targetSeat].displayName}!`,
          { actorSeat: action.seatIndex, targetSeat: peekTarget.targetSeat }
        );
      } else if (missing === 0) {
        appendLog(
          state,
          "skill",
          `${actor.displayName} phát động [Tiên Phong].`,
          { actorSeat: action.seatIndex }
        );
      }
    } else if (action.marker === "chau_lien") {
      if (action.optionId === "recover" && actor.hp < actor.hpMax) {
        primitives.recoverHp(action.seatIndex, 1, "Châu Liên Hợp Bích");
      } else {
        primitives.drawCards(action.seatIndex, 2, "Châu Liên Hợp Bích");
      }
    }

    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "end_play_phase") {
    if (prompt.type !== "play_phase") {
      return { ok: false, error: "Không thể kết thúc lượt lúc này.", state: prevState };
    }
    const topTurn = state.stack[state.stack.length - 1];
    if (topTurn && topTurn.kind === "turn_step") {
      topTurn.phase = "discard";
    }
    state.pendingPrompt = null;
    enqueueTriggers(
      state,
      "phase_play_end",
      { seatIndex: action.seatIndex },
      registry
    );
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "wooden_ox_action") {
    if (prompt.type !== "play_phase") {
      return {
        ok: false,
        error: "Chỉ có thể dùng [Mộc Ngưu Lưu Mã] trong giai đoạn ra bài.",
        state: prevState,
      };
    }
    if (actor.equip.treasure?.kind !== "equip_wooden_ox") {
      return {
        ok: false,
        error: "Bạn chưa trang bị [Mộc Ngưu Lưu Mã].",
        state: prevState,
      };
    }
    if ((actor.skillUsesThisPhase["equip_wooden_ox"] ?? 0) >= 1) {
      return {
        ok: false,
        error: "Mỗi giai đoạn ra bài chỉ dùng [Mộc Ngưu Lưu Mã] 1 lần.",
        state: prevState,
      };
    }
    const oxPile = actor.specialPiles.wooden_ox ?? [];
    if (oxPile.length >= 5) {
      return {
        ok: false,
        error: "[Mộc Ngưu Lưu Mã] đã chứa tối đa 5 lá bài.",
        state: prevState,
      };
    }
    const card = actor.hand.find((c) => c.instanceId === action.cardId);
    if (!card) {
      return {
        ok: false,
        error: "Hãy chọn 1 lá bài trên tay để đặt dưới [Mộc Ngưu Lưu Mã].",
        state: prevState,
      };
    }

    const hadHandBefore = actor.hand.length > 0;
    actor.skillUsesThisPhase["equip_wooden_ox"] =
      (actor.skillUsesThisPhase["equip_wooden_ox"] ?? 0) + 1;
    moveCardToSpecialPile(state, card.instanceId, action.seatIndex, "wooden_ox");

    appendLog(
      state,
      "skill",
      `${actor.displayName} đặt 1 lá bài úp dưới [Mộc Ngưu Lưu Mã] (hiện có ${actor.specialPiles.wooden_ox.length} lá).`,
      { actorSeat: action.seatIndex }
    );

    let transferredOxTreasure: CardInstance | null = null;
    if (
      action.targetSeat !== undefined &&
      action.targetSeat !== action.seatIndex
    ) {
      const receiver = state.players[action.targetSeat];
      if (receiver?.alive && receiver.equip.treasure === null) {
        const oxTreasure = actor.equip.treasure;
        transferredOxTreasure = oxTreasure;
        actor.equip.treasure = null;
        receiver.equip.treasure = oxTreasure;
        const movingCards = actor.specialPiles.wooden_ox ?? [];
        actor.specialPiles.wooden_ox = [];
        receiver.specialPiles.wooden_ox = [
          ...(receiver.specialPiles.wooden_ox ?? []),
          ...movingCards,
        ];
        pushVisualEvent(state, {
          kind: "equip_card",
          actorSeat: action.targetSeat,
          equipSlot: "treasure",
          cards: oxTreasure ? [{ ...oxTreasure }] : [],
          label: "Chuyển Mộc Ngưu",
        });
        appendLog(
          state,
          "skill",
          `${actor.displayName} chuyển [Mộc Ngưu Lưu Mã] (kèm ${movingCards.length} lá bài) sang cho ${receiver.displayName}!`,
          { actorSeat: action.seatIndex, targetSeat: action.targetSeat }
        );
      }
    }

    state.pendingPrompt = null;
    enqueueTriggers(
      state,
      "cards_lost",
      {
        lostFromSeat: action.seatIndex,
        lostCardIds: transferredOxTreasure
          ? [card.instanceId, transferredOxTreasure.instanceId]
          : [card.instanceId],
        lostEquipCount: transferredOxTreasure ? 1 : 0,
        hadHandBefore,
      },
      registry
    );
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "play_card") {
    if (prompt.type !== "play_phase") {
      return { ok: false, error: "Hiện không phải giai đoạn ra bài.", state: prevState };
    }
    if (action.cardIds.length === 0) {
      return { ok: false, error: "Bạn chưa chọn lá bài nào.", state: prevState };
    }

    const cards = action.cardIds
      .map((cid) =>
        action.viaSkillId
          ? findActorHandOrEquipCard(actor, cid)
          : getUsableHandCards(actor).find((c) => c.instanceId === cid)
      )
      .filter((c): c is CardInstance => Boolean(c));
    if (cards.length !== action.cardIds.length) {
      return { ok: false, error: "Lá bài không có trên tay bạn.", state: prevState };
    }

    if (action.recast && !action.viaSkillId && cards.length === 1 && isRecastableCard(cards[0].kind)) {
      const card = cards[0];
      const defRecast = CARD_DEFINITIONS[card.kind];
      state.pendingPrompt = null;
      recordTurnCenterCards(state, [card], action.seatIndex, `Trọng chú ${defRecast.name}`);
      primitives.recastCard(action.seatIndex, card.instanceId, `Trọng chú ${defRecast.name}`);
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    let virtualKind: CardKind = cards[0].kind;
    if (action.viaSkillId) {
      const specs = getPlayerViewAsSpecs(
        state,
        action.seatIndex,
        "play_phase",
        registry
      );
      const spec = specs.find(
        (s) =>
          s.skillId === action.viaSkillId &&
          (!action.asKind || s.asKind === action.asKind)
      );
      if (
        !spec ||
        cards.length < spec.minCards ||
        cards.length > spec.maxCards ||
        !cards.every((c) => spec.allowedCardIds.includes(c.instanceId))
      ) {
        return {
          ok: false,
          error: "Kỹ năng chuyển hóa bài không hợp lệ.",
          state: prevState,
        };
      }
      if (
        action.viaSkillId === "luan_kich" &&
        (cards.length !== 2 || cards[0].suit !== cards[1].suit)
      ) {
        return {
          ok: false,
          error: "[Loạn Kích] yêu cầu 2 lá bài cùng chất.",
          state: prevState,
        };
      }
      virtualKind = spec.asKind;
      const ownerEntry = getAllPlayerSkillEntries(actor, true).find(
        (e) => e.skillId === action.viaSkillId
      );
      if (ownerEntry) {
        primitives.revealGeneral(action.seatIndex, ownerEntry.slot);
      }
    }

    const def = CARD_DEFINITIONS[virtualKind];
    const legalTargets = getLegalTargetsForCard(
      state,
      action.seatIndex,
      virtualKind,
      registry
    );

    const isAutoSelfOrAoe =
      def.isAoeScroll ||
      def.category === "equipment" ||
      virtualKind === "peach" ||
      virtualKind === "alcohol" ||
      virtualKind === "scroll_ex_nihilo" ||
      virtualKind === "scroll_lightning";

    const targetSeats = def.isAoeScroll
      ? legalTargets
      : action.targetSeats.length > 0
        ? action.targetSeats
        : isAutoSelfOrAoe && legalTargets.length === 1
          ? [legalTargets[0]]
          : [];

    if (
      targetSeats.length === 0 ||
      !targetSeats.every((t) => legalTargets.includes(t))
    ) {
      return {
        ok: false,
        error: "Mục tiêu sử dụng lá bài không hợp lệ.",
        state: prevState,
      };
    }

    // Auto-reveal Trương Phi [Bào Hao] or Mã Siêu/Bàng Đức [Mã Thuật] when needed
    if (isSlashKind(virtualKind)) {
      if (actor.slashUsedThisTurn >= getSlashLimit(state, action.seatIndex)) {
        const baoHaoEntry = getAllPlayerSkillEntries(actor, true).find(
          (e) => e.skillId === "bao_hao"
        );
        if (baoHaoEntry) primitives.revealGeneral(action.seatIndex, baoHaoEntry.slot);
      }
      const rawDist = getSeatDistance(state, action.seatIndex, targetSeats[0]);
      if (rawDist > getAttackRange(state, action.seatIndex)) {
        const maThuatEntry = getAllPlayerSkillEntries(actor, true).find(
          (e) => e.skillId === "ma_thuat"
        );
        if (maThuatEntry) primitives.revealGeneral(action.seatIndex, maThuatEntry.slot);
      }
      actor.slashUsedThisTurn += 1;
    } else if (virtualKind === "alcohol") {
      actor.alcoholUsedThisTurn += 1;
    }

    const hadHandBefore = actor.hand.length > 0;
    const equipIdsBeforePlay = new Set(
      (
        ["weapon", "armor", "horse_plus", "horse_minus", "treasure"] as EquipSlot[]
      )
        .map((s) => actor.equip[s]?.instanceId)
        .filter((id): id is string => Boolean(id))
    );
    const lostEquipCountPlay = cards.filter((c) =>
      equipIdsBeforePlay.has(c.instanceId)
    ).length;
    const viaName =
      action.viaSkillId === "equip_serpent_spear"
        ? "Trượng Bát Xà Mâu"
        : action.viaSkillId
          ? registry.get(action.viaSkillId)?.name ?? action.viaSkillId
          : undefined;
    const actionLabel = viaName
      ? `${viaName} → ${def.name}`
      : def.category === "equipment"
        ? `Trang bị ${def.name}`
        : def.name;

    for (const c of cards) {
      moveCardToLimbo(state, c.instanceId, {
        actorSeat: action.seatIndex,
        targetSeats,
        label: actionLabel,
        virtualKind,
      });
    }

    if (def.category !== "equipment") {
      recordTurnCenterCards(
        state,
        cards,
        action.seatIndex,
        actionLabel,
        targetSeats
      );
    }

    pushVisualEvent(state, {
      kind: def.category === "equipment" ? "equip_card" : "play_card",
      actorSeat: action.seatIndex,
      targetSeats,
      cards: cards.map((c) => ({ ...c })),
      count: cards.length,
      virtualKind,
      equipSlot: def.equipSlot,
      skillId: action.viaSkillId,
      label: actionLabel,
    });

    const targetNames = targetSeats
      .map((s) => state.players[s].displayName)
      .join(", ");
    appendLog(
      state,
      "action",
      `${actor.displayName} ${
        def.category === "equipment"
          ? `trang bị ${cards.map(formatCardLabel).join(", ")}`
          : viaName
            ? `phát động [${viaName}] xem ${cards.map(formatCardLabel).join(", ")} như [${def.name}]`
            : `sử dụng ${cards.map(formatCardLabel).join(", ")}`
      }${
        def.isAoeScroll
          ? " lên toàn bộ chiến trường"
          : targetSeats[0] !== action.seatIndex
            ? ` nhắm vào ${targetNames}`
            : ""
      }.`,
      {
        actorSeat: action.seatIndex,
        targetSeat: targetSeats[0],
        cardIds: cards.map((c) => c.instanceId),
      }
    );

    state.pendingPrompt = null;

    // Compute effective suit for multi-card ViewAs (e.g., Trượng Bát Xà Mâu):
    // same color -> keeps color; mixed red+black -> colorless (undefined) so Nhân Vương Thuẫn won't falsely block!
    const computedVirtualSuit =
      cards.length === 1
        ? cards[0].suit
        : cards.every((c) => getCardColor(c.suit) === "red")
          ? "heart"
          : cards.every((c) => getCardColor(c.suit) === "black")
            ? "spade"
            : undefined;

    state.stack.push({
      kind: "use_card_resolve",
      actorSeat: action.seatIndex,
      cardIds: cards.map((c) => c.instanceId),
      virtualKind,
      virtualSuit: computedVirtualSuit,
      virtualRank: cards.length === 1 ? cards[0].rank : undefined,
      targetSeats,
      currentTargetIdx: 0,
      viaSkillId: action.viaSkillId,
      stage: "declared",
    });

    enqueueTriggers(
      state,
      "cards_lost",
      {
        lostFromSeat: action.seatIndex,
        lostCardIds: cards.map((c) => c.instanceId),
        lostEquipCount: lostEquipCountPlay,
        hadHandBefore,
      },
      registry
    );

    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "activate_skill") {
    if (prompt.type !== "play_phase") {
      return { ok: false, error: "Hiện không thể phát động kỹ năng chủ động.", state: prevState };
    }
    const skill = registry.get(action.skillId);
    const entry = getAllPlayerSkillEntries(actor, true).find(
      (e) => e.skillId === action.skillId
    );
    if (!skill || !entry || !skill.canActivateInPlayPhase || !skill.onActivateInPlayPhase) {
      return { ok: false, error: "Kỹ năng không hợp lệ.", state: prevState };
    }
    const tagCheck = isSkillActiveInSlot(state, actor, skill, entry.slot);
    if (!tagCheck.allowed) {
      return {
        ok: false,
        error: tagCheck.reason ?? "Kỹ năng không thể kích hoạt do quy tắc nhãn kỹ năng.",
        state: prevState,
      };
    }
    const check = skill.canActivateInPlayPhase(state, action.seatIndex);
    if (!check.usable) {
      return {
        ok: false,
        error: check.reason ?? "Không thể dùng kỹ năng này lúc này.",
        state: prevState,
      };
    }
    const cardIds = action.cardIds ?? [];
    const targetSeats = action.targetSeats ?? [];
    const maxCards = check.maxCards ?? check.discardCount;
    if (cardIds.length < check.discardCount || (maxCards > 0 && cardIds.length > maxCards)) {
      return {
        ok: false,
        error:
          maxCards > check.discardCount
            ? `Cần chọn từ ${check.discardCount} đến ${maxCards} lá bài để phát động [${skill.name}].`
            : `Cần chọn ${check.discardCount} lá bài để phát động [${skill.name}].`,
        state: prevState,
      };
    }
    if (
      cardIds.length > 0 &&
      check.allowedCardIds.length > 0 &&
      !cardIds.every((cid) => check.allowedCardIds.includes(cid))
    ) {
      return {
        ok: false,
        error: `Có lá bài không thỏa điều kiện chi phí của [${skill.name}].`,
        state: prevState,
      };
    }
    if (cardIds.length >= 2 && check.multiCardRule && check.multiCardRule !== "any") {
      const picked = cardIds
        .map((cid) => state.allCardsById[cid])
        .filter((c): c is CardInstance => Boolean(c));
      if (picked.length === cardIds.length) {
        if (check.multiCardRule === "same_suit") {
          const s0 = picked[0].suit;
          if (!picked.every((c) => c.suit === s0)) {
            return { ok: false, error: `[${skill.name}] yêu cầu các lá bài cùng chất.`, state: prevState };
          }
        } else if (check.multiCardRule === "diff_suit") {
          const suits = new Set(picked.map((c) => c.suit));
          if (suits.size !== picked.length) {
            return { ok: false, error: `[${skill.name}] yêu cầu các lá bài khác chất nhau.`, state: prevState };
          }
        } else if (check.multiCardRule === "same_color") {
          const c0 = getCardColor(picked[0].suit);
          if (!picked.every((c) => getCardColor(c.suit) === c0)) {
            return { ok: false, error: `[${skill.name}] yêu cầu các lá bài cùng màu.`, state: prevState };
          }
        } else if (check.multiCardRule === "diff_color") {
          const colors = new Set(picked.map((c) => getCardColor(c.suit)));
          if (colors.size < 2) {
            return { ok: false, error: `[${skill.name}] yêu cầu các lá bài khác màu nhau.`, state: prevState };
          }
        }
      }
    }
    const minTargets =
      check.minTargets ?? (check.allowedTargetSeats.length > 0 ? 1 : 0);
    const maxTargets =
      check.maxTargets ?? (check.allowedTargetSeats.length > 0 ? 1 : 0);
    if (
      minTargets > 0 &&
      (targetSeats.length < minTargets ||
        targetSeats.length > Math.max(minTargets, maxTargets) ||
        !targetSeats.every((t) => check.allowedTargetSeats.includes(t)))
    ) {
      return {
        ok: false,
        error: `Cần chọn ${minTargets === maxTargets ? minTargets : `${minTargets}–${maxTargets}`} mục tiêu hợp lệ cho [${skill.name}].`,
        state: prevState,
      };
    }

    state.pendingPrompt = null;
    const switchState = getSkillSwitchState(actor, skill.id);
    const tagRes = recordSkillTagExecution(actor, skill);
    primitives.revealGeneral(action.seatIndex, entry.slot);
    pushVisualEvent(state, {
      kind: "skill_trigger",
      actorSeat: action.seatIndex,
      skillId: skill.id,
      label: skill.name,
    });
    appendLog(
      state,
      "skill",
      `${actor.displayName} phát động [${skill.name}]${
        targetSeats.length > 0
          ? ` lên ${targetSeats.map((s) => state.players[s].displayName).join(", ")}`
          : ""
      }${
        tagRes.flippedSwitchTo
          ? ` (Chuyển Hoán → ${tagRes.flippedSwitchTo === "yang" ? "Dương" : "Âm"})`
          : ""
      }.`,
      { actorSeat: action.seatIndex, targetSeat: targetSeats[0] }
    );
    skill.onActivateInPlayPhase(
      {
        state,
        seatIndex: action.seatIndex,
        player: actor,
        skillId: skill.id,
        slot: entry.slot,
        switchState,
        primitives,
      },
      { cardIds, targetSeats, optionId: action.optionId }
    );

    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "respond_cards") {
    if (prompt.type === "discard_phase") {
      // Special Case A: [Hỏa Công] Step 1 — Target reveals 1 hand card (stays in hand!)
      if (prompt.meta?.kind === "fire_attack_reveal") {
        const cid = action.cardIds[0];
        const card = actor.hand.find((c) => c.instanceId === cid);
        if (!card) {
          return { ok: false, error: "Hãy chọn 1 lá bài trên tay để mở.", state: prevState };
        }
        state.pendingPrompt = null;
        const topUse = state.stack[state.stack.length - 1];
        if (topUse && topUse.kind === "use_card_resolve") {
          topUse.fireAttackRevealedCardId = cid;
        }
        recordTurnCenterCards(state, [card], action.seatIndex, "Mở (Hỏa Công)");
        appendLog(
          state,
          "action",
          `[Hỏa Công]: ${actor.displayName} mở ${formatCardLabel(card)}.`,
          { actorSeat: action.seatIndex, cardIds: [cid] }
        );
        advanceEngine(state, registry);
        return { ok: true, state };
      }

      // Special Case A2: [Hưởng Lạc] — Slash caster must discard 1 Basic card or Slash is nullified
      if (prompt.meta?.kind === "huong_lac_discard") {
        state.pendingPrompt = null;
        const topUse = state.stack[state.stack.length - 1];
        const tgtSeat = Number(prompt.meta.targetSeat);
        const tgtPlayer = state.players[tgtSeat];
        if (action.pass || action.cardIds.length === 0) {
          appendLog(
            state,
            "skill",
            `[Hưởng Lạc]: ${actor.displayName} không bỏ lá [Cơ Bản] → [Sát] lên ${tgtPlayer?.displayName ?? "mục tiêu"} vô hiệu!`,
            { actorSeat: tgtSeat, targetSeat: action.seatIndex }
          );
          if (topUse && topUse.kind === "use_card_resolve") {
            resetPerTargetUseFlags(topUse);
            topUse.currentTargetIdx += 1;
          }
          advanceEngine(state, registry);
          return { ok: true, state };
        }
        primitives.discardCards(action.seatIndex, action.cardIds, "Hưởng Lạc");
        appendLog(
          state,
          "skill",
          `${actor.displayName} bỏ 1 lá [Cơ Bản] cho [Hưởng Lạc] — [Sát] tiếp tục có hiệu lực!`,
          { actorSeat: action.seatIndex, targetSeat: tgtSeat }
        );
        advanceEngine(state, registry);
        return { ok: true, state };
      }

      // Special Case B: [Hỏa Công] Step 2 — Caster optionally discards 1 matching-suit hand card to deal 1 Fire damage!
      if (prompt.meta?.kind === "fire_attack_discard") {
        state.pendingPrompt = null;
        const topUse = state.stack[state.stack.length - 1];
        const tgtSeat = Number(prompt.meta.targetSeat);
        if (action.pass || action.cardIds.length === 0) {
          appendLog(
            state,
            "action",
            `${actor.displayName} chọn không bỏ bài cho [Hỏa Công].`,
            { actorSeat: action.seatIndex }
          );
          if (topUse && topUse.kind === "use_card_resolve") {
            resetPerTargetUseFlags(topUse);
            topUse.currentTargetIdx += 1;
          }
          advanceEngine(state, registry);
          return { ok: true, state };
        }
        const cid = action.cardIds[0];
        if (!prompt.allowedCardIds?.includes(cid)) {
          return { ok: false, error: "Lá bài bỏ phải cùng chất với lá mục tiêu vừa mở.", state: prevState };
        }
        primitives.discardCards(action.seatIndex, [cid], "Hỏa Công");
        const srcCardIds =
          topUse && topUse.kind === "use_card_resolve" ? topUse.cardIds : [];
        if (topUse && topUse.kind === "use_card_resolve") {
          resetPerTargetUseFlags(topUse);
          topUse.currentTargetIdx += 1;
        }
        primitives.dealDamage(action.seatIndex, tgtSeat, 1, "fire", srcCardIds);
        advanceEngine(state, registry);
        return { ok: true, state };
      }

      // Special Case C: Interactive Cost Payment inside Flow v2 Trigger / Timed Active (e.g. [Khỏa Y] discard 1 at phase_draw_end!)
      if (prompt.meta?.kind === "flow_pay_cost") {
        state.pendingPrompt = null;
        const topFlow = state.stack[state.stack.length - 1];
        if (!topFlow || topFlow.kind !== "flow_resume") {
          advanceEngine(state, registry);
          return { ok: true, state };
        }
        if (action.pass || action.cardIds.length === 0) {
          state.stack.pop();
          advanceEngine(state, registry);
          return { ok: true, state };
        }
        const minC = prompt.minCards ?? 1;
        const maxC = prompt.maxCards ?? minC;
        const allowed = new Set(prompt.allowedCardIds ?? []);
        if (
          action.cardIds.length < minC ||
          action.cardIds.length > maxC ||
          !action.cardIds.every((cid) => allowed.has(cid))
        ) {
          return {
            ok: false,
            error: `Lá bài trả chi phí không hợp lệ (cần chọn ${minC}${maxC > minC ? `–${maxC}` : ""} lá phù hợp).`,
            state: prevState,
          };
        }
        const costMeta = (prompt.meta.cost ?? {}) as {
          cardAction?: "discard" | "give_to_target" | "show" | "put_on_general" | "recast";
          pileKey?: string;
          pileLabel?: string;
          loseHp?: number;
          loseMaxHp?: number;
          flipOver?: boolean;
          chainSelf?: boolean;
          hideGeneral?: "primary" | "deputy";
          spendMark?: { mark: string; amount: number };
        };
        const label = String(prompt.meta.label ?? topFlow.skillId);
        const hadHandBefore = actor.hand.length > 0;
        const cAct = costMeta.cardAction ?? "discard";
        if (cAct === "discard") {
          primitives.discardCards(action.seatIndex, action.cardIds, label);
        } else if (cAct === "recast") {
          for (const cid of action.cardIds) primitives.recastCard(action.seatIndex, cid, label);
        } else if (cAct === "put_on_general") {
          primitives.putOnGeneralPile(
            action.seatIndex,
            costMeta.pileKey || topFlow.skillId,
            costMeta.pileLabel || label,
            action.cardIds,
            "public"
          );
        } else if (cAct === "show") {
          const shown = action.cardIds
            .map((cid) => state.allCardsById[cid])
            .filter((c): c is CardInstance => Boolean(c));
          recordTurnCenterCards(state, shown, action.seatIndex, `Mở (${label})`);
        }
        if (costMeta.loseHp && costMeta.loseHp > 0) {
          primitives.loseHp(action.seatIndex, costMeta.loseHp, label);
        }
        if (costMeta.loseMaxHp && costMeta.loseMaxHp > 0) {
          primitives.changeMaxHp(action.seatIndex, -costMeta.loseMaxHp, label);
        }
        if (costMeta.flipOver) {
          primitives.flipOver(action.seatIndex, label);
        }
        if (costMeta.chainSelf) {
          primitives.setChained(action.seatIndex, true, label);
        }
        if (costMeta.hideGeneral) {
          primitives.hideGeneral(action.seatIndex, costMeta.hideGeneral, label);
        }
        if (costMeta.spendMark && costMeta.spendMark.amount > 0) {
          primitives.addMark(action.seatIndex, costMeta.spendMark.mark, -costMeta.spendMark.amount);
        }
        topFlow.vars.$cost = [...action.cardIds];
        topFlow.vars.$cost_emptied_hand = hadHandBefore && actor.hand.length === 0;
        advanceEngine(state, registry);
        return { ok: true, state };
      }

      // Special Case D: [Tam Tiêm Lưỡng Nhận Đao] Step 2a — pick 1 hand card to discard, then Step 2b pick neighbor target on table!
      if (prompt.meta?.kind === "equip_triblade_discard") {
        state.pendingPrompt = null;
        if (action.pass || action.cardIds.length === 0) {
          advanceEngine(state, registry);
          return { ok: true, state };
        }
        const cid = action.cardIds[0];
        const allowed = new Set(prompt.allowedCardIds ?? []);
        if (
          action.cardIds.length !== 1 ||
          !allowed.has(cid) ||
          !actor.hand.some((c) => c.instanceId === cid)
        ) {
          return {
            ok: false,
            error: "Hãy chọn đúng 1 lá trên tay để bỏ cho [Tam Tiêm Lưỡng Nhận Đao].",
            state: prevState,
          };
        }
        const rawNeighbors = (prompt.meta.neighborSeats as number[] | undefined) ?? [];
        const aliveNeighbors = rawNeighbors.filter(
          (s) => state.players[s]?.alive && s !== action.seatIndex
        );
        if (aliveNeighbors.length === 0) {
          advanceEngine(state, registry);
          return { ok: true, state };
        }
        const slashTargetName = String(prompt.meta.slashTargetName ?? "mục tiêu");
        state.pendingPrompt = {
          id: nextId(state, "prompt"),
          type: "pick_target",
          seatIndex: action.seatIndex,
          skillId: "equip_triblade",
          skillName: "Tam Tiêm Lưỡng Nhận Đao",
          message: `[Tam Tiêm Lưỡng Nhận Đao] (Bước 2/2): Chọn 1 người chơi ở cự ly 1 từ ${slashTargetName} trên bàn để gây 1 Sát thương.`,
          timeoutSeconds: state.config.responseTimeoutSeconds,
          minTargets: 1,
          maxTargets: 1,
          allowedTargetSeats: aliveNeighbors,
          canCancel: true,
          meta: {
            kind: "equip_triblade_target",
            discardCardId: cid,
            slashTargetSeat: prompt.meta.slashTargetSeat,
          },
        };
        return { ok: true, state };
      }

      const needed = prompt.minCards ?? 1;
      if (action.cardIds.length !== needed) {
        return {
          ok: false,
          error: `Bạn phải bỏ đúng ${needed} lá bài.`,
          state: prevState,
        };
      }
      state.pendingPrompt = null;
      const discardReason =
        typeof prompt.meta?.label === "string"
          ? prompt.meta.label
          : "Giai đoạn bỏ bài";
      primitives.discardCards(action.seatIndex, action.cardIds, discardReason);
      if (prompt.meta?.kind !== "scroll_discard") {
        const topTurn = state.stack[state.stack.length - 1];
        if (topTurn && topTurn.kind === "turn_step") {
          topTurn.discardedCardsInPhase = [...action.cardIds];
          topTurn.phase = "finish";
          enqueueTriggers(
            state,
            "phase_discard_end",
            { seatIndex: action.seatIndex, discardedCardIds: [...action.cardIds] },
            registry
          );
        }
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.type === "respond_nullification") {
      const top = state.stack[state.stack.length - 1];
      if (!top || top.kind !== "nullification_window") {
        return { ok: false, error: "Trạng thái Vô Giải không khớp.", state: prevState };
      }
      state.pendingPrompt = null;
      if (!action.pass && action.cardIds.length > 0) {
        const cid = action.cardIds[0];
        const card = getUsableHandCards(actor).find(
          (c) => c.instanceId === cid && isNullificationKind(c.kind)
        );
        if (!card) {
          return { ok: false, error: "Lá [Vô Giải Khả Kích] không hợp lệ.", state: prevState };
        }
        const hadHandBefore = actor.hand.length > 0;
        moveCardToDiscard(state, cid);
        top.canceled = !top.canceled;
        top.lastNullifyKind = card.kind;
        // Reset askCursor so opponents can counter-nullify on the LIFO stack!
        top.askCursor = 0;
        recordTurnCenterCards(
          state,
          [card],
          action.seatIndex,
          top.canceled ? "Vô Giải Khả Kích" : "Phản Vô Giải",
          [top.targetSeat]
        );
        pushVisualEvent(state, {
          kind: "respond_card",
          actorSeat: action.seatIndex,
          targetSeats: [top.targetSeat],
          cards: [{ ...card }],
          count: 1,
          virtualKind: "scroll_nullification",
          label: "Vô Giải Khả Kích",
        });
        appendLog(
          state,
          "action",
          `${actor.displayName} sử dụng ${formatCardLabel(card)} (${
            top.canceled ? "vô hiệu hóa" : "phản vô hiệu"
          } [${top.scrollLabel}] lên ${state.players[top.targetSeat].displayName})!`,
          { actorSeat: action.seatIndex, targetSeat: top.targetSeat, cardIds: [cid] }
        );
        enqueueTriggers(
          state,
          "cards_lost",
          {
            lostFromSeat: action.seatIndex,
            lostCardIds: [cid],
            hadHandBefore,
          },
          registry
        );
        // Emit card_used (pushed on top of LIFO stack) so [Tập Trí] & normal-scroll triggers fire on [Vô Giải Khả Kích]!
        enqueueTriggers(
          state,
          "card_used",
          {
            seatIndex: action.seatIndex,
            cardIds: [cid],
            virtualKind: card.kind,
            targetSeat: top.targetSeat,
            targetSeats: [top.targetSeat],
          },
          registry
        );
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.type === "choose_axe_discard") {
      const top = state.stack[state.stack.length - 1];
      if (!top || top.kind !== "use_card_resolve") {
        return { ok: false, error: "Trạng thái Quán Thạch Phủ không khớp.", state: prevState };
      }
      state.pendingPrompt = null;
      if (!action.pass && action.cardIds.length === 2) {
        const unique = Array.from(new Set(action.cardIds));
        const valid =
          unique.length === 2 &&
          unique.every((cid) => prompt.allowedCardIds?.includes(cid));
        if (!valid) {
          return {
            ok: false,
            error: "Cần chọn đúng 2 lá bài hợp lệ cho [Quán Thạch Phủ].",
            state: prevState,
          };
        }
        // If discarding own Mộc Ngưu Lưu Mã for Quán Thạch Phủ, flush stored cards
        if (
          actor.equip.treasure &&
          unique.includes(actor.equip.treasure.instanceId)
        ) {
          flushWoodenOxCardsToDiscard(state, actor);
        }
        primitives.discardCards(action.seatIndex, unique, "Quán Thạch Phủ");
        top.dodged = false;
        appendLog(
          state,
          "skill",
          `${actor.displayName} kích hoạt [Quán Thạch Phủ] bỏ 2 lá — buộc [Sát] vẫn gây sát thương!`,
          { actorSeat: action.seatIndex }
        );
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.type === "respond_slash") {
      const top = state.stack[state.stack.length - 1];
      if (!top || (top.kind !== "duel_resolve" && top.kind !== "use_card_resolve")) {
        return { ok: false, error: "Trạng thái đả xuất [Sát] không khớp.", state: prevState };
      }
      state.pendingPrompt = null;

      // Special Case: [Tá Đao Sát Nhân] real [Sát] response on chosen Victim B!
      if (prompt.meta?.kind === "borrow_sword_slash" && top.kind === "use_card_resolve") {
        const victimSeat = Number(prompt.meta.victimSeat);
        if (action.pass || action.cardIds.length === 0) {
          // Hand over weapon on resume
          advanceEngine(state, registry);
          return { ok: true, state };
        }
        const unique = Array.from(new Set(action.cardIds));
        let playedCards: CardInstance[] = [];
        let slashKind: CardKind = "slash_normal";
        let viaSkillId: string | undefined;

        if (unique.length === 2 && actor.equip.weapon?.kind === "equip_serpent_spear") {
          const usable = getUsableHandCards(actor);
          playedCards = unique
            .map((cid) => usable.find((c) => c.instanceId === cid))
            .filter((c): c is CardInstance => Boolean(c));
          if (playedCards.length !== 2) {
            return { ok: false, error: "[Trượng Bát Xà Mâu] cần 2 lá bài trên tay.", state: prevState };
          }
          viaSkillId = "equip_serpent_spear";
        } else {
          const cid = unique[0];
          if (!prompt.allowedCardIds?.includes(cid)) {
            return { ok: false, error: "Lá bài này không thể dùng như [Sát].", state: prevState };
          }
          const card = findActorHandOrEquipCard(actor, cid);
          if (!card) {
            return { ok: false, error: "Lá bài không có trên tay.", state: prevState };
          }
          playedCards = [card];
          const fromHandOrOx = getUsableHandCards(actor).some((c) => c.instanceId === cid);
          if (fromHandOrOx && isSlashKind(card.kind)) {
            slashKind = card.kind;
          } else {
            viaSkillId =
              action.viaSkillId ??
              getPlayerViewAsSpecs(state, action.seatIndex, "respond_slash", registry).find(
                (s) => s.minCards === 1 && s.allowedCardIds.includes(cid)
              )?.skillId;
            if (!viaSkillId) {
              return { ok: false, error: "Cần kỹ năng chuyển hóa để dùng lá này như [Sát].", state: prevState };
            }
          }
        }

        const hadHandBefore = actor.hand.length > 0;
        for (const c of playedCards) {
          moveCardToLimbo(state, c.instanceId, {
            actorSeat: action.seatIndex,
            targetSeats: [victimSeat],
            label: "Tá Đao → Sát",
            virtualKind: slashKind,
          });
        }
        recordTurnCenterCards(state, playedCards, action.seatIndex, "Tá Đao → Sát", [victimSeat]);
        pushVisualEvent(state, {
          kind: "play_card",
          actorSeat: action.seatIndex,
          targetSeats: [victimSeat],
          cards: playedCards.map((c) => ({ ...c })),
          count: playedCards.length,
          virtualKind: slashKind,
          skillId: viaSkillId,
          label: "Tá Đao → Sát",
        });
        appendLog(
          state,
          "action",
          `${actor.displayName} (Tá Đao Sát Nhân) sử dụng ${playedCards.map(formatCardLabel).join(", ")} nhắm vào ${state.players[victimSeat]?.displayName}!`,
          { actorSeat: action.seatIndex, targetSeat: victimSeat, cardIds: playedCards.map((c) => c.instanceId) }
        );

        // Finish Tá Đao target & push REAL [Sát] resolution onto stack so victimSeat gets Dodge/Armor/etc.!
        resetPerTargetUseFlags(top);
        top.currentTargetIdx += 1;
        state.stack.push({
          kind: "use_card_resolve",
          actorSeat: action.seatIndex,
          cardIds: playedCards.map((c) => c.instanceId),
          virtualKind: slashKind,
          virtualSuit: playedCards.length === 1 ? playedCards[0].suit : undefined,
          virtualRank: playedCards.length === 1 ? playedCards[0].rank : undefined,
          targetSeats: [victimSeat],
          currentTargetIdx: 0,
          viaSkillId,
          stage: "declared",
        });
        enqueueTriggers(
          state,
          "cards_lost",
          {
            lostFromSeat: action.seatIndex,
            lostCardIds: playedCards.map((c) => c.instanceId),
            hadHandBefore,
          },
          registry
        );
        advanceEngine(state, registry);
        return { ok: true, state };
      }

      if (action.pass || action.cardIds.length === 0) {
        if (top.kind === "duel_resolve") {
          state.stack.pop();
          primitives.dealDamage(
            top.otherSeat,
            top.responderSeat,
            1,
            "normal",
            top.sourceCardIds
          );
        } else {
          top.slashed = false;
        }
      } else if (
        action.cardIds.length === 2 &&
        actor.equip.weapon?.kind === "equip_serpent_spear"
      ) {
        const unique = Array.from(new Set(action.cardIds));
        const usable = getUsableHandCards(actor);
        const cards = unique
          .map((cid) => usable.find((c) => c.instanceId === cid))
          .filter((c): c is CardInstance => Boolean(c));
        if (cards.length !== 2) {
          return {
            ok: false,
            error: "[Trượng Bát Xà Mâu] cần 2 lá bài trên tay.",
            state: prevState,
          };
        }
        const hadHandBefore = actor.hand.length > 0;
        for (const c of cards) moveCardToDiscard(state, c.instanceId);
        recordTurnCenterCards(
          state,
          cards,
          action.seatIndex,
          "Trượng Bát Xà Mâu → Sát"
        );
        pushVisualEvent(state, {
          kind: "respond_card",
          actorSeat: action.seatIndex,
          cards: cards.map((c) => ({ ...c })),
          count: 2,
          virtualKind: "slash_normal",
          label: "Trượng Bát Xà Mâu → Sát",
        });
        appendLog(
          state,
          "skill",
          `${actor.displayName} kích hoạt [Trượng Bát Xà Mâu] đả xuất ${cards.map(formatCardLabel).join(", ")} như [Sát]!`,
          { actorSeat: action.seatIndex, cardIds: unique }
        );
        if (top.kind === "duel_resolve") {
          const prevResponder = top.responderSeat;
          top.responderSeat = top.otherSeat;
          top.otherSeat = prevResponder;
        } else {
          top.slashed = true;
        }
        enqueueTriggers(
          state,
          "cards_lost",
          {
            lostFromSeat: action.seatIndex,
            lostCardIds: unique,
            hadHandBefore,
          },
          registry
        );
      } else {
        const cid = action.cardIds[0];
        if (!prompt.allowedCardIds?.includes(cid)) {
          return { ok: false, error: "Lá bài này không thể đả xuất như [Sát].", state: prevState };
        }
        const card = findActorHandOrEquipCard(actor, cid);
        if (!card) {
          return { ok: false, error: "Lá bài không có trên tay.", state: prevState };
        }
        const fromHandOrOx = getUsableHandCards(actor).some(
          (c) => c.instanceId === cid
        );
        let via: string | undefined;
        if (!fromHandOrOx || !isSlashKind(card.kind)) {
          via =
            action.viaSkillId ??
            getPlayerViewAsSpecs(
              state,
              action.seatIndex,
              "respond_slash",
              registry
            ).find((s) => s.minCards === 1 && s.allowedCardIds.includes(cid))
              ?.skillId;
          if (!via) {
            return { ok: false, error: "Cần kỹ năng chuyển hóa để dùng lá này như [Sát].", state: prevState };
          }
          const entry = getAllPlayerSkillEntries(actor, true).find(
            (e) => e.skillId === via
          );
          if (entry) primitives.revealGeneral(action.seatIndex, entry.slot);
          appendLog(
            state,
            "skill",
            `${actor.displayName} phát động [${registry.get(via)?.name}] đả xuất ${formatCardLabel(card)} như [Sát]!`,
            { actorSeat: action.seatIndex, cardIds: [cid] }
          );
        } else {
          appendLog(
            state,
            "action",
            `${actor.displayName} đả xuất ${formatCardLabel(card)}!`,
            { actorSeat: action.seatIndex, cardIds: [cid] }
          );
        }

        const hadHandBefore = actor.hand.length > 0;
        moveCardToDiscard(state, cid);
        recordTurnCenterCards(state, [card], action.seatIndex, "Đả xuất Sát");
        pushVisualEvent(state, {
          kind: "respond_card",
          actorSeat: action.seatIndex,
          cards: [{ ...card }],
          count: 1,
          virtualKind: "slash_normal",
          skillId: via,
          label: "Sát",
        });

        if (top.kind === "duel_resolve") {
          const prevResponder = top.responderSeat;
          top.responderSeat = top.otherSeat;
          top.otherSeat = prevResponder;
        } else {
          top.slashed = true;
        }

        enqueueTriggers(
          state,
          "cards_lost",
          {
            lostFromSeat: action.seatIndex,
            lostCardIds: [cid],
            hadHandBefore,
          },
          registry
        );
      }

      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.type === "respond_dodge") {
      const top = state.stack[state.stack.length - 1];
      if (!top || top.kind !== "use_card_resolve") {
        return { ok: false, error: "Trạng thái ngăn xếp không khớp.", state: prevState };
      }
      state.pendingPrompt = null;
      if (action.pass || action.cardIds.length === 0) {
        top.dodged = false;
      } else {
        const cid = action.cardIds[0];
        if (!prompt.allowedCardIds?.includes(cid)) {
          return { ok: false, error: "Lá bài không dùng để né được.", state: prevState };
        }
        const card = findActorHandOrEquipCard(actor, cid);
        if (!card) {
          return { ok: false, error: "Lá bài không có trên tay.", state: prevState };
        }
        const fromHand = getUsableHandCards(actor).some((c) => c.instanceId === cid);
        let via: string | undefined;
        if (!fromHand || card.kind !== "dodge") {
          via =
            action.viaSkillId ??
            getPlayerViewAsSpecs(
              state,
              action.seatIndex,
              "respond_dodge",
              registry
            ).find((s) => s.allowedCardIds.includes(cid))?.skillId;
          if (!via) {
            return { ok: false, error: "Cần kỹ năng chuyển hóa để dùng lá này như [Thiểm].", state: prevState };
          }
          const entry = getAllPlayerSkillEntries(actor, true).find(
            (e) => e.skillId === via
          );
          if (entry) primitives.revealGeneral(action.seatIndex, entry.slot);
          appendLog(
            state,
            "skill",
            `${actor.displayName} phát động [${registry.get(via)?.name}] đả xuất ${formatCardLabel(card)} như [Thiểm]!`,
            { actorSeat: action.seatIndex, cardIds: [cid] }
          );
        } else {
          appendLog(
            state,
            "action",
            `${actor.displayName} đả xuất ${formatCardLabel(card)}!`,
            { actorSeat: action.seatIndex, cardIds: [cid] }
          );
        }
        const hadHandBefore = actor.hand.length > 0;
        moveCardToDiscard(state, cid);
        recordTurnCenterCards(state, [card], action.seatIndex, "Đả xuất Thiểm");
        pushVisualEvent(state, {
          kind: "respond_card",
          actorSeat: action.seatIndex,
          cards: [{ ...card }],
          count: 1,
          virtualKind: "dodge",
          skillId: via,
          label: "Thiểm",
        });
        top.dodged = true;
        if (
          top.viaSkillId === "luan_kich" &&
          top.actorSeat !== action.seatIndex &&
          actor.faction !== "hidden" &&
          actor.faction !== "careerist" &&
          state.players[top.actorSeat]?.faction === actor.faction
        ) {
          primitives.drawCards(action.seatIndex, 1, "Loạn Kích (đồng minh hưởng ứng)");
        }
        enqueueTriggers(
          state,
          "card_responded",
          {
            seatIndex: action.seatIndex,
            cardIds: [cid],
            virtualKind: "dodge",
            viaSkillId: via,
          },
          registry
        );
        enqueueTriggers(
          state,
          "cards_lost",
          {
            lostFromSeat: action.seatIndex,
            lostCardIds: [cid],
            hadHandBefore,
          },
          registry
        );
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.type === "respond_dying") {
      const top = state.stack[state.stack.length - 1];
      if (!top || top.kind !== "dying_resolve") {
        return { ok: false, error: "Trạng thái hấp hối không khớp.", state: prevState };
      }
      state.pendingPrompt = null;
      if (!action.pass && action.cardIds.length > 0) {
        const cid = action.cardIds[0];
        if (!prompt.allowedCardIds?.includes(cid)) {
          return { ok: false, error: "Lá bài không thể cứu hấp hối.", state: prevState };
        }
        const card = findActorHandOrEquipCard(actor, cid);
        if (!card) {
          return { ok: false, error: "Lá bài không có trên tay.", state: prevState };
        }
        const fromHand = getUsableHandCards(actor).some((c) => c.instanceId === cid);
        const isSelfAlcohol =
          fromHand &&
          top.dyingSeat === action.seatIndex &&
          card.kind === "alcohol";
        let via: string | undefined;
        if (!fromHand || (card.kind !== "peach" && !isSelfAlcohol)) {
          via =
            action.viaSkillId ??
            getPlayerViewAsSpecs(
              state,
              action.seatIndex,
              "respond_dying",
              registry
            ).find((s) => s.allowedCardIds.includes(cid))?.skillId;
          if (!via) {
            return { ok: false, error: "Lá bài này không thể dùng làm [Đào].", state: prevState };
          }
          const entry = getAllPlayerSkillEntries(actor, true).find(
            (e) => e.skillId === via
          );
          if (entry) primitives.revealGeneral(action.seatIndex, entry.slot);
          appendLog(
            state,
            "skill",
            `${actor.displayName} phát động [${registry.get(via)?.name}] dùng ${formatCardLabel(card)} như [Đào] cứu ${state.players[top.dyingSeat].displayName}!`,
            { actorSeat: action.seatIndex, targetSeat: top.dyingSeat }
          );
        } else {
          appendLog(
            state,
            "action",
            `${actor.displayName} sử dụng ${formatCardLabel(card)} cứu ${state.players[top.dyingSeat].displayName}!`,
            { actorSeat: action.seatIndex, targetSeat: top.dyingSeat }
          );
        }
        const hadHandBefore = actor.hand.length > 0;
        moveCardToDiscard(state, cid);
        recordTurnCenterCards(
          state,
          [card],
          action.seatIndex,
          isSelfAlcohol ? "Tửu tự cứu" : "Đào cứu",
          [top.dyingSeat]
        );
        pushVisualEvent(state, {
          kind: "respond_card",
          actorSeat: action.seatIndex,
          targetSeats: [top.dyingSeat],
          cards: [{ ...card }],
          count: 1,
          virtualKind: isSelfAlcohol ? "alcohol" : "peach",
          skillId: via,
          label: isSelfAlcohol ? "Tửu tự cứu" : "Đào cứu",
        });
        primitives.recoverHp(
          top.dyingSeat,
          1,
          isSelfAlcohol ? "Tửu tự cứu" : "Đào"
        );
        if (state.players[top.dyingSeat].hp <= 0) {
          top.askCursor = Math.max(0, top.askCursor - 1);
        }
        enqueueTriggers(
          state,
          "cards_lost",
          {
            lostFromSeat: action.seatIndex,
            lostCardIds: [cid],
            hadHandBefore,
          },
          registry
        );
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }
  }

  if (action.type === "confirm_skill") {
    if (prompt.type !== "confirm_skill" || !prompt.skillId) {
      return { ok: false, error: "Không có lời nhắc kỹ năng nào.", state: prevState };
    }
    state.pendingPrompt = null;

    // Special case: [Hàn Băng Kiếm] weapon confirm
    if (prompt.skillId === "equip_ice_sword") {
      for (let i = state.stack.length - 1; i >= 0; i -= 1) {
        const f = state.stack[i];
        if (f.kind === "use_card_resolve") {
          f.iceSwordAccepted = action.accept;
          break;
        }
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    // Special case: [Chu Tước Vũ Phiến] weapon fire-slash conversion
    if (prompt.skillId === "equip_zhuque_fan") {
      if (action.accept) {
        for (let i = state.stack.length - 1; i >= 0; i -= 1) {
          const f = state.stack[i];
          if (f.kind === "use_card_resolve") {
            f.virtualKind = "slash_fire";
            appendLog(
              state,
              "skill",
              `${actor.displayName} kích hoạt [Chu Tước Vũ Phiến] chuyển [Sát] thành [Sát Hỏa]!`,
              { actorSeat: action.seatIndex }
            );
            break;
          }
        }
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    // Special case: [Tam Tiêm Lưỡng Nhận Đao] Step 1 confirm -> Step 2a choose 1 hand card
    if (prompt.skillId === "equip_triblade") {
      if (action.accept && actor.hand.length > 0) {
        const rawNeighbors = (prompt.meta?.neighborSeats as number[] | undefined) ?? [];
        const aliveNeighbors = rawNeighbors.filter(
          (s) => state.players[s]?.alive && s !== action.seatIndex
        );
        if (aliveNeighbors.length > 0) {
          state.pendingPrompt = {
            id: nextId(state, "prompt"),
            type: "discard_phase",
            seatIndex: action.seatIndex,
            skillId: "equip_triblade",
            skillName: "Tam Tiêm Lưỡng Nhận Đao",
            message: `[Tam Tiêm Lưỡng Nhận Đao] (Bước 1/2): Chọn 1 lá trên tay để bỏ.`,
            timeoutSeconds: state.config.responseTimeoutSeconds,
            minCards: 1,
            maxCards: 1,
            allowedCardIds: actor.hand.map((c) => c.instanceId),
            canCancel: true,
            meta: {
              kind: "equip_triblade_discard",
              slashTargetSeat: prompt.meta?.slashTargetSeat,
              slashTargetName: prompt.meta?.slashTargetName,
              neighborSeats: aliveNeighbors,
            },
          };
          return { ok: true, state };
        }
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    // Special case: [Bát Quái Trận] / [Bát Trận] armor trigger
    if (prompt.skillId === "equip_bagua") {
      if (action.accept) {
        const revealSlot = prompt.meta?.revealSlot as
          | "primary"
          | "deputy"
          | undefined;
        if (revealSlot) {
          primitives.revealGeneral(action.seatIndex, revealSlot);
        }
        const label =
          String(prompt.meta?.armorSkillName ?? prompt.skillName ?? "Bát Quái Trận");
        appendLog(
          state,
          "skill",
          `${actor.displayName} kích hoạt [${label}] mở phán xét!`,
          { actorSeat: action.seatIndex }
        );
        state.stack.push({
          kind: "bagua_judge_check",
          seatIndex: action.seatIndex,
          judgeId: "",
          stage: "start",
        });
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (action.accept) {
      const skill = registry.get(prompt.skillId);
      const slot = (prompt.meta?.slot as "primary" | "deputy") ?? "primary";
      const timing = prompt.meta?.timing as TriggerTiming;
      const eventData = {
        ...((prompt.meta?.eventData as Record<string, unknown>) ?? {}),
      };
      for (let i = state.stack.length - 1; i >= 0; i -= 1) {
        const f = state.stack[i];
        if (f.kind === "damage_resolve" && eventData.damage) {
          eventData.damage = f.damage;
          break;
        }
        if (f.kind === "judge_resolve" && eventData.judge) {
          eventData.judge = f.judge;
          break;
        }
      }
      if (skill?.onTrigger) {
        const switchState = getSkillSwitchState(actor, skill.id);
        const tagRes = recordSkillTagExecution(actor, skill);
        primitives.revealGeneral(action.seatIndex, slot);
        pushVisualEvent(state, {
          kind: "skill_trigger",
          actorSeat: action.seatIndex,
          skillId: skill.id,
          label: skill.name,
        });
        appendLog(
          state,
          "skill",
          `${actor.displayName} ${tagRes.awakened ? "⚡ GIÁC TỈNH" : "phát động"} [${skill.name}]${
            tagRes.flippedSwitchTo
              ? ` (Chuyển Hoán → ${tagRes.flippedSwitchTo === "yang" ? "Dương" : "Âm"})`
              : ""
          }!`,
          { actorSeat: action.seatIndex }
        );
        skill.onTrigger({
          state,
          seatIndex: action.seatIndex,
          player: actor,
          skillId: skill.id,
          slot,
          switchState,
          primitives,
          event: { timing, ...eventData },
        });
      }
    }
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "choose_dismantle") {
    if (prompt.type !== "choose_dismantle_card") {
      return { ok: false, error: "Không có yêu cầu chọn bài bỏ.", state: prevState };
    }
    const top = state.stack[state.stack.length - 1];
    if (!top || top.kind !== "dismantle_pick") {
      return { ok: false, error: "Trạng thái Quá Hà không khớp.", state: prevState };
    }
    const target = state.players[top.targetSeat];
    let targetCardId: string | null = null;
    if (action.zone === "hand") {
      if (target.hand.length === 0) {
        return { ok: false, error: "Đối thủ không có bài trên tay.", state: prevState };
      }
      const idx =
        action.handIndex !== undefined &&
        action.handIndex >= 0 &&
        action.handIndex < target.hand.length
          ? action.handIndex
          : 0;
      targetCardId = target.hand[idx].instanceId;
    } else if (action.zone === "equip" && action.equipSlot) {
      targetCardId = target.equip[action.equipSlot]?.instanceId ?? null;
    } else if (action.zone === "judge" && action.cardId) {
      targetCardId =
        target.judge.find((c) => c.instanceId === action.cardId)?.instanceId ??
        null;
    }

    if (!targetCardId) {
      return { ok: false, error: "Lá bài chọn bỏ không tồn tại.", state: prevState };
    }

    state.pendingPrompt = null;
    state.stack.pop();
    if (top.mode === "obtain") {
      primitives.moveCardsToHand(
        [targetCardId],
        top.actorSeat,
        "Thuận Thủ Khiên Dương"
      );
    } else {
      if (target.equip.treasure?.instanceId === targetCardId) {
        flushWoodenOxCardsToDiscard(state, target);
      }
      primitives.discardCards(top.targetSeat, [targetCardId], "Quá Hà Sách Kiều");
    }
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "choose_cards_and_target") {
    if (prompt.type !== "choose_cards_and_target") {
      return { ok: false, error: "Không có yêu cầu giao bài.", state: prevState };
    }
    const top = state.stack[state.stack.length - 1];
    if (top && top.kind === "flow_resume") {
      state.pendingPrompt = null;
      top.vars.$distribute_response = {
        cardIds: action.cardIds,
        targetSeat: action.targetSeat,
        done: Boolean(action.done),
      };
      advanceEngine(state, registry);
      return { ok: true, state };
    }
    if (!top || top.kind !== "skill_effect_followup") {
      return { ok: false, error: "Trạng thái kỹ năng không khớp.", state: prevState };
    }
    const skill = registry.get(top.skillId);
    state.pendingPrompt = null;
    state.stack.pop();
    if (skill?.onFollowup) {
      const slot =
        getAllPlayerSkillEntries(actor, true).find(
          (e) => e.skillId === top.skillId
        )?.slot ?? "primary";
      skill.onFollowup(
        {
          state,
          seatIndex: action.seatIndex,
          player: actor,
          skillId: top.skillId,
          slot,
          primitives,
        },
        top.step,
        top.payload,
        {
          cardIds: action.cardIds,
          targetSeat: action.targetSeat,
          done: action.done,
        }
      );
    }
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "choose_option") {
    if (prompt.type !== "choose_option") {
      return { ok: false, error: "Không có lựa chọn đang chờ.", state: prevState };
    }
    const validOpt = prompt.options?.some((o) => o.id === action.optionId);
    if (!validOpt) {
      return { ok: false, error: "Lựa chọn không hợp lệ.", state: prevState };
    }

    state.pendingPrompt = null;

    if (prompt.meta?.kind === "turn_start_reveal") {
      if (action.optionId === "reveal_primary") {
        primitives.revealGeneral(action.seatIndex, "primary");
      } else if (action.optionId === "reveal_deputy") {
        primitives.revealGeneral(action.seatIndex, "deputy");
      } else if (action.optionId === "reveal_both") {
        primitives.revealGeneral(action.seatIndex, "primary");
        primitives.revealGeneral(action.seatIndex, "deputy");
      } else {
        appendLog(
          state,
          "system",
          `${actor.displayName} chọn giữ kín tướng đầu lượt.`,
          { actorSeat: action.seatIndex }
        );
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    const top = state.stack[state.stack.length - 1];

    // Special card / weapon choice handlers
    if (prompt.meta?.kind === "equip_double_swords") {
      const attackerSeat = Number(prompt.meta.actorSeat);
      if (action.optionId === "ds_discard_hand" && actor.hand.length > 0) {
        primitives.discardCards(
          action.seatIndex,
          [actor.hand[0].instanceId],
          "Thư Hùng Song Cổ Kiếm"
        );
      } else {
        primitives.drawCards(attackerSeat, 1, "Thư Hùng Song Cổ Kiếm");
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.meta?.kind === "amazing_grace" && top && top.kind === "use_card_resolve") {
      const pickedId = action.optionId.replace("ag_pick_", "");
      if (pickedId && state.limbo.some((e) => e.card.instanceId === pickedId)) {
        primitives.moveCardsToHand([pickedId], action.seatIndex, "Ngũ Cốc Phong Đăng");
        top.amazingGracePool = (top.amazingGracePool ?? []).filter((id) => id !== pickedId);
        const cardRec = (top.amazingGraceCards ?? []).find(
          (e) => e.card.instanceId === pickedId
        );
        if (cardRec) {
          cardRec.takenBySeat = action.seatIndex;
          cardRec.takenByName = actor.displayName;
        }
      }
      resetPerTargetUseFlags(top);
      top.currentTargetIdx += 1;
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.meta?.kind === "iron_chain" && top && top.kind === "use_card_resolve") {
      top.scrollChoice = action.optionId;
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.meta?.kind === "know_enemy" && top && top.kind === "use_card_resolve") {
      const tgtSeat = Number(prompt.meta.targetSeat);
      const tgt = state.players[tgtSeat];
      if (tgt) {
        if (action.optionId === "ke_view_hand") {
          appendLog(
            state,
            "action",
            `[Tri Kỷ Tri Bỉ]: ${actor.displayName} đã xem ${tgt.hand.length} lá trên tay ${tgt.displayName} (${tgt.hand.map(formatCardLabel).join(", ")}).`,
            { actorSeat: action.seatIndex, targetSeat: tgtSeat }
          );
        } else if (action.optionId === "ke_peek_primary" && tgt.primary) {
          if (!actor.peekedSlots.some((s) => s.targetSeat === tgtSeat && s.slot === "primary")) {
            actor.peekedSlots.push({ targetSeat: tgtSeat, slot: "primary" });
          }
          appendLog(
            state,
            "action",
            `[Tri Kỷ Tri Bỉ]: ${actor.displayName} đã xem bí mật Chủ tướng của ${tgt.displayName}.`,
            { actorSeat: action.seatIndex, targetSeat: tgtSeat }
          );
        } else if (action.optionId === "ke_peek_deputy" && tgt.deputy) {
          if (!actor.peekedSlots.some((s) => s.targetSeat === tgtSeat && s.slot === "deputy")) {
            actor.peekedSlots.push({ targetSeat: tgtSeat, slot: "deputy" });
          }
          appendLog(
            state,
            "action",
            `[Tri Kỷ Tri Bỉ]: ${actor.displayName} đã xem bí mật Phó tướng của ${tgt.displayName}.`,
            { actorSeat: action.seatIndex, targetSeat: tgtSeat }
          );
        }
      }
      resetPerTargetUseFlags(top);
      top.currentTargetIdx += 1;
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (top && top.kind === "flow_resume") {
      top.vars.$chosen_option = action.optionId;
    }

    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "submit_scry") {
    if (prompt.type !== "scry_cards") {
      return { ok: false, error: "Không có yêu cầu Quan Tinh.", state: prevState };
    }
    const top = state.stack[state.stack.length - 1];
    if (!top || top.kind !== "scry_resolve") {
      return { ok: false, error: "Trạng thái Quan Tinh không khớp.", state: prevState };
    }
    const expected = new Set(top.cardIds);
    const combined = [...action.topCardIds, ...action.bottomCardIds];
    if (
      combined.length !== expected.size ||
      !combined.every((id) => expected.has(id))
    ) {
      return { ok: false, error: "Danh sách lá xếp Quan Tinh không hợp lệ.", state: prevState };
    }
    state.pendingPrompt = null;
    state.stack.pop();
    for (const cid of action.bottomCardIds) {
      moveCardToBottomOfDeck(state, cid);
    }
    for (let i = action.topCardIds.length - 1; i >= 0; i -= 1) {
      moveCardToTopOfDeck(state, action.topCardIds[i]);
    }
    appendLog(
      state,
      "action",
      `${actor.displayName} hoàn tất [${top.reason}]: xếp ${action.topCardIds.length} lá lên đầu, ${action.bottomCardIds.length} lá xuống đáy chồng bài rút.`,
      { actorSeat: action.seatIndex }
    );
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "submit_pindian") {
    if (prompt.type !== "pindian_pick") {
      return { ok: false, error: "Không có yêu cầu Đấu điểm.", state: prevState };
    }
    const top = state.stack[state.stack.length - 1];
    if (!top || top.kind !== "pindian_resolve") {
      return { ok: false, error: "Trạng thái Đấu điểm không khớp.", state: prevState };
    }
    const card = actor.hand.find((c) => c.instanceId === action.cardId);
    if (!card) {
      return { ok: false, error: "Lá bài Đấu điểm phải nằm trên tay bạn.", state: prevState };
    }
    state.pendingPrompt = null;
    moveCardToLimbo(state, card.instanceId, {
      actorSeat: action.seatIndex,
      targetSeats: [top.initiatorSeat, top.targetSeat],
      label: "Đấu điểm",
    });
    if (action.seatIndex === top.initiatorSeat) {
      top.initiatorCardId = card.instanceId;
    } else if (action.seatIndex === top.targetSeat) {
      top.targetCardId = card.instanceId;
    }
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "modify_judge_action") {
    if (prompt.type !== "modify_judge") {
      return { ok: false, error: "Không có cửa sổ đổi lá Phán xét.", state: prevState };
    }
    state.pendingPrompt = null;
    if (!action.pass && action.cardId) {
      const ok = primitives.modifyJudgeCard(
        action.seatIndex,
        action.cardId,
        prompt.skillName
      );
      if (!ok) {
        return { ok: false, error: "Không thể đổi lá Phán xét.", state: prevState };
      }
    }
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "choose_targets") {
    if (prompt.type !== "pick_target") {
      return { ok: false, error: "Không có yêu cầu chọn mục tiêu.", state: prevState };
    }
    state.pendingPrompt = null;
    const top = state.stack[state.stack.length - 1];
    if (prompt.meta?.kind === "equip_triblade_target") {
      const discardCardId = String(prompt.meta.discardCardId ?? "");
      if (
        !action.cancel &&
        discardCardId &&
        actor.hand.some((c) => c.instanceId === discardCardId)
      ) {
        const allowed = new Set(prompt.allowedTargetSeats ?? []);
        const picked = action.targetSeats.find(
          (s) => allowed.has(s) && state.players[s]?.alive
        );
        if (picked !== undefined) {
          primitives.discardCards(
            action.seatIndex,
            [discardCardId],
            "Tam Tiêm Lưỡng Nhận Đao"
          );
          if (state.players[picked]?.alive) {
            primitives.dealDamage(action.seatIndex, picked, 1, "normal", []);
          }
        }
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }

    if (prompt.meta?.kind === "borrow_sword_victim" && top && top.kind === "use_card_resolve") {
      const allowed = new Set(prompt.allowedTargetSeats ?? []);
      const picked = action.targetSeats.find((s) => allowed.has(s));
      if (picked !== undefined) {
        top.borrowVictimSeat = picked;
        appendLog(
          state,
          "action",
          `[Tá Đao Sát Nhân]: ${actor.displayName} chỉ định ${state.players[picked]?.displayName} làm mục tiêu bị chém [Sát]!`,
          { actorSeat: action.seatIndex, targetSeat: picked }
        );
      }
      advanceEngine(state, registry);
      return { ok: true, state };
    }
    if (top && top.kind === "flow_resume") {
      if (action.cancel) {
        top.vars.$targets = [];
        top.vars.$cancelled = true;
      } else {
        const allowed = new Set(prompt.allowedTargetSeats ?? []);
        const valid = action.targetSeats.filter((s) => allowed.has(s));
        top.vars.$targets = valid;
        top.vars.$cancelled = false;
      }
    }
    advanceEngine(state, registry);
    return { ok: true, state };
  }

  return { ok: false, error: "Hành động không được hỗ trợ.", state: prevState };
}

export function computeStateHash(state: GameState): string {
  const canonical = {
    status: state.status,
    round: state.round,
    activeSeatIndex: state.activeSeatIndex,
    currentPhase: state.currentPhase,
    rng: state.rng,
    drawPile: state.drawPile.map((c) => c.instanceId),
    discardPile: state.discardPile.map((c) => c.instanceId),
    limbo: state.limbo.map((e) => e.card.instanceId),
    players: state.players.map((p) => ({
      seat: p.seatIndex,
      alive: p.alive,
      faction: p.faction,
      hp: p.hp,
      hpMax: p.hpMax,
      pRev: p.primary?.revealed ?? false,
      dRev: p.deputy?.revealed ?? false,
      hand: p.hand.map((c) => c.instanceId),
      equip: {
        w: p.equip.weapon?.instanceId ?? null,
        a: p.equip.armor?.instanceId ?? null,
        hp: p.equip.horse_plus?.instanceId ?? null,
        hm: p.equip.horse_minus?.instanceId ?? null,
        tr: p.equip.treasure?.instanceId ?? null,
      },
      marks: p.marks,
    })),
    pendingPromptType: state.pendingPrompt?.type ?? null,
    pendingSeat: state.pendingPrompt?.seatIndex ?? null,
  };
  return fnv1aHash(JSON.stringify(canonical));
}

export interface ReplayBundle {
  version: 1;
  exportedAt: string;
  matchOptions: CreateMatchOptions;
  actions: GameAction[];
  finalHash: string;
}

export function exportReplayBundle(
  state: GameState,
  initialOptions: CreateMatchOptions
): ReplayBundle {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    matchOptions: initialOptions,
    actions: state.actionHistory.map((a) => a.action),
    finalHash: computeStateHash(state),
  };
}

export function replayFromBundle(
  bundle: ReplayBundle,
  registry: SkillRegistry = DEFAULT_REGISTRY
): { state: GameState; hashMatches: boolean; actualHash: string } {
  let state = createMatch(bundle.matchOptions, registry);
  for (const act of bundle.actions) {
    const res = applyAction(state, act, registry);
    if (!res.ok) {
      throw new Error(`Replay failed at action ${act.type}: ${res.error}`);
    }
    state = res.state;
  }
  const actualHash = computeStateHash(state);
  return {
    state,
    hashMatches: actualHash === bundle.finalHash,
    actualHash,
  };
}
