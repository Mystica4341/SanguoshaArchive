import {
  CARD_DEFINITIONS,
  CLASSIC_COMPANION_PAIRS,
  FACTION_LABELS,
  buildDeckV1,
  formatCardLabel,
  getAttackRange,
  getCardColor,
  getHandLimit,
  getSeatDistance,
  getSlashLimit,
  isSlashKind,
} from "../rules/deck-v1";
import {
  type RuntimeSkill,
  type SkillPrimitives,
  type SkillRegistry,
  type TriggerEventPayload,
  type ViewAsSpec,
} from "../skills/framework";
import {
  DEFAULT_OFFICIAL_GENERALS,
  createDefaultSkillRegistry,
} from "../skills/presets/official-v1";
import { createRng, fnv1aHash, shuffleInPlace } from "./rng";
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
  ResolutionFrame,
  Suit,
  TriggerTiming,
  VisualGameEvent,
} from "./types";
import {
  drawFromDeck,
  extractCardById,
  getPlayerZoneCardCount,
  moveCardToDiscard,
  moveCardToHand,
  moveCardToLimbo,
  moveCardToSpecialPile,
  moveCardToTopOfDeck,
} from "./zones";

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
  presetGenerals?: Record<
    number,
    { primaryId: string; deputyId: string | null; reveal?: boolean }
  >;
}

const DEFAULT_REGISTRY = createDefaultSkillRegistry();

function cloneState(state: GameState): GameState {
  return structuredClone(state);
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
  const revealedNames: string[] = [];
  if (player.primary?.revealed) revealedNames.push(player.primary.name);
  if (player.deputy?.revealed) revealedNames.push(player.deputy.name);
  if (revealedNames.length > 0) return revealedNames.join(" / ");
  return player.displayName;
}

function recordTurnCenterCards(
  state: GameState,
  cards: CardInstance[],
  actorSeat: number,
  actionLabel: string,
  targetSeats: number[] = []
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
    imageUrl: variant.imageUrl ?? null,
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
  if (a.companionNames?.some((c) => c.trim().toLowerCase() === bn)) return true;
  if (b.companionNames?.some((c) => c.trim().toLowerCase() === an)) return true;
  return CLASSIC_COMPANION_PAIRS.some(([x, y]) => {
    const xl = x.toLowerCase();
    const yl = y.toLowerCase();
    return (an === xl && bn === yl) || (an === yl && bn === xl);
  });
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
    if (player.hasHalfHp) {
      player.marks.am_duong_ngu = Math.max(1, player.marks.am_duong_ngu ?? 0);
    } else {
      delete player.marks.am_duong_ngu;
    }
    if (revealNow) {
      const shared = deputy ? getSharedFactions(primary, deputy) : [primary.faction];
      player.faction = shared[0] ?? primary.faction;
      if (
        player.primary &&
        player.deputy &&
        isCompanionPair(player.primary, player.deputy)
      ) {
        player.chauLienAwarded = true;
        player.marks.chau_lien = (player.marks.chau_lien ?? 0) + 1;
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
        const dist = Math.max(
          1,
          getSeatDistance(state, actorSeat, p.seatIndex) + passiveOffense
        );
        return (
          dist <= range &&
          !isCardForbiddenOnTarget(state, actorSeat, p.seatIndex, virtualKind)
        );
      })
      .map((p) => p.seatIndex);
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
      .filter((p) => p.alive && p.seatIndex !== actorSeat)
      .map((p) => p.seatIndex);
  }

  if (virtualKind === "scroll_savage" || virtualKind === "scroll_archery") {
    return getClockwiseSeatsStartingFrom(state, actorSeat).filter(
      (s) => s !== actorSeat
    );
  }

  if (virtualKind === "scroll_peach_garden") {
    return getClockwiseSeatsStartingFrom(state, actorSeat);
  }

  // scroll_nullification is response-only
  return [];
}

export interface PlayPhaseAvailability {
  playableCardIds: string[];
  cardTargets: Record<string, number[]>;
  viewAsSpecs: Array<ViewAsSpec & { allowedTargets: number[] }>;
  activeSkills: Array<{
    skillId: string;
    skillName: string;
    description: string;
    usable: boolean;
    discardCount: number;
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
  const cardTargets: Record<string, number[]> = {};

  if (!player || !player.alive) {
    return { playableCardIds, cardTargets, viewAsSpecs: [], activeSkills: [] };
  }

  for (const card of getUsableHandCards(player)) {
    const targets = getLegalTargetsForCard(state, seatIndex, card.kind, registry);
    if (targets.length > 0) {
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
    const check = skill.canActivateInPlayPhase(state, seatIndex);
    activeSkills.push({
      skillId: skill.id,
      skillName: skill.name,
      description: skill.description,
      ...check,
    });
  }

  return { playableCardIds, cardTargets, viewAsSpecs, activeSkills };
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
    if (player.faction === "hidden") {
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
        player.faction = shared[0] ?? targetSlot.faction;
      } else {
        player.faction = targetSlot.faction;
      }
    }

    const slotLabel = slot === "primary" ? "Chủ tướng" : "Phó tướng";
    appendLog(
      state,
      "action",
      `${player.displayName} lật mở ${slotLabel} [${targetSlot.name}] (Thế lực ${FACTION_LABELS[player.faction]}).`,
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

    // Award [Châu Liên Hợp Bích] when BOTH companion generals are revealed!
    if (
      state.config.mode === "guozhan" &&
      !player.chauLienAwarded &&
      player.primary?.revealed &&
      player.deputy?.revealed &&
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
      const discarded: CardInstance[] = [];
      for (const cid of cardIds) {
        if (equipIdsBefore.has(cid)) lostEquipCount += 1;
        const card = moveCardToDiscard(state, cid);
        if (card) discarded.push(card);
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
      if (player.hp <= 0) {
        pushVisualEvent(state, { kind: "dying", actorSeat: seatIndex });
        state.stack.push({
          kind: "dying_resolve",
          dyingSeat: seatIndex,
          sourceSeat: null,
          askOrder: getClockwiseSeatsStartingFrom(state, state.activeSeatIndex),
          askCursor: 0,
        });
      }
    },

    startJudge: (seatIndex, reason) => {
      if (!state.players[seatIndex]?.alive) return;
      state.stack.push({
        kind: "judge_resolve",
        judge: {
          id: nextId(state, "judge"),
          seatIndex,
          reason,
          cardId: null,
          claimed: false,
        },
        stage: "flip",
      });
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
      const ok = skill.canTrigger({
        state,
        seatIndex,
        player,
        skillId: entry.skillId,
        slot: entry.slot,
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

function buildNullificationPrompt(
  state: GameState,
  responderSeat: number,
  scrollLabel: string,
  targetSeat: number,
  currentlyCanceled: boolean
): PendingPrompt | null {
  const responder = state.players[responderSeat];
  const target = state.players[targetSeat];
  if (!responder?.alive || !target) return null;

  const nullIds = getUsableHandCards(responder)
    .filter((c) => c.kind === "scroll_nullification")
    .map((c) => c.instanceId);
  if (nullIds.length === 0) return null;

  return {
    id: nextId(state, "prompt"),
    type: "respond_nullification",
    seatIndex: responderSeat,
    message: currentlyCanceled
      ? `[${scrollLabel}] lên ${target.displayName} đang bị vô hiệu — dùng [Vô Giải Khả Kích] để phản vô hiệu?`
      : `Dùng [Vô Giải Khả Kích] để vô hiệu hóa [${scrollLabel}] đối với ${target.displayName}?`,
    timeoutSeconds: Math.min(12, state.config.responseTimeoutSeconds),
    minCards: 1,
    maxCards: 1,
    allowedCardIds: nullIds,
    canCancel: true,
    meta: {
      targetSeat,
      currentlyCanceled,
      scrollLabel,
    },
  };
}

function anyAlivePlayerHasNullification(state: GameState): boolean {
  return state.players.some(
    (p) =>
      p.alive &&
      getUsableHandCards(p).some((c) => c.kind === "scroll_nullification")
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
      viewAsSpecs: avail.viewAsSpecs,
      activeSkills: avail.activeSkills,
      woodenOx: woodenOxMeta,
    },
  };
}

function eliminatePlayer(
  state: GameState,
  deadSeat: number,
  killerSeat: number | null
): void {
  const victim = state.players[deadSeat];
  if (!victim || !victim.alive) return;
  victim.alive = false;

  if (victim.primary) victim.primary.revealed = true;
  if (victim.deputy) victim.deputy.revealed = true;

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

  checkVictory(state);
}

function resetPerTargetUseFlags(
  frame: Extract<ResolutionFrame, { kind: "use_card_resolve" }>
): void {
  frame.targetNullifiedChecked = undefined;
  frame.nullified = undefined;
  frame.fanTried = undefined;
  frame.baguaTried = undefined;
  frame.axeTried = undefined;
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

        const payload: TriggerEventPayload = {
          timing: frame.timing,
          ...frame.eventData,
        };
        const stillValid = skill.canTrigger
          ? skill.canTrigger({
              state,
              seatIndex: cand.seatIndex,
              player,
              skillId: cand.skillId,
              slot: cand.slot,
              primitives,
              event: payload,
            })
          : true;
        if (!stillValid) break;

        if (skill.compulsory) {
          primitives.revealGeneral(cand.seatIndex, cand.slot);
          pushVisualEvent(state, {
            kind: "skill_trigger",
            actorSeat: cand.seatIndex,
            skillId: skill.id,
            label: skill.name,
          });
          appendLog(
            state,
            "skill",
            `${player.displayName} kích hoạt [${skill.name}].`,
            { actorSeat: cand.seatIndex }
          );
          skill.onTrigger({
            state,
            seatIndex: cand.seatIndex,
            player,
            skillId: cand.skillId,
            slot: cand.slot,
            primitives,
            event: payload,
          });
        } else {
          state.pendingPrompt = {
            id: nextId(state, "prompt"),
            type: "confirm_skill",
            seatIndex: cand.seatIndex,
            skillId: skill.id,
            skillName: skill.name,
            message: `[${skill.name}]: ${skill.description}`,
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
                under.dodged = true;
                appendLog(
                  state,
                  "skill",
                  `[Bát Quái Trận] phán xét màu Đỏ — ${state.players[frame.seatIndex].displayName} xem như đã đả xuất [Thiểm]!`,
                  { actorSeat: frame.seatIndex }
                );
              } else {
                appendLog(
                  state,
                  "judge",
                  `[Bát Quái Trận] phán xét màu Đen — không có hiệu lực.`,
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
          recordTurnCenterCards(state, [topCard], judge.seatIndex, "Phán xét");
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
            frame.canceled
          );
          if (prompt) {
            state.pendingPrompt = prompt;
            prompted = true;
            break;
          }
        }
        if (!prompted) {
          const wasCanceled = frame.canceled;
          state.stack.pop();
          for (let i = state.stack.length - 1; i >= 0; i -= 1) {
            const under = state.stack[i];
            if (under.kind === "use_card_resolve") {
              under.nullified = wasCanceled;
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
            eliminatePlayer(state, frame.dyingSeat, frame.sourceSeat);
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
          if (frame.remainingAfterTriggers > 0 && target.alive) {
            frame.remainingAfterTriggers -= 1;
            enqueueTriggers(
              state,
              "after_damage_taken",
              { seatIndex: damage.targetSeat, damage },
              registry
            );
          } else {
            state.stack.pop();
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

          // 2. Scroll Nullification Window ([Vô Giải Khả Kích]) before ANY scroll takes effect on target!
          if (def.category === "scroll") {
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
              if (
                !ignoreArmor &&
                target.equip.armor?.kind === "equip_bagua" &&
                !frame.baguaTried
              ) {
                frame.baguaTried = true;
                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "confirm_skill",
                  seatIndex: targetSeat,
                  skillId: "equip_bagua",
                  skillName: "Bát Quái Trận",
                  message:
                    "[Bát Quái Trận]: Mở phán xét (nếu kết quả màu Đỏ xem như đã đả xuất [Thiểm])?",
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  canCancel: true,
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

            const baseAmount = 1 + (actor.alcoholBuffActive ? 1 : 0);
            if (actor.alcoholBuffActive) actor.alcoholBuffActive = false;
            const element: DamageElement = def.element ?? "normal";
            resetPerTargetUseFlags(frame);
            frame.currentTargetIdx += 1;
            primitives.dealDamage(
              frame.actorSeat,
              targetSeat,
              baseAmount,
              element,
              frame.cardIds
            );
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
              if (
                target.equip.armor?.kind === "equip_bagua" &&
                !frame.baguaTried
              ) {
                frame.baguaTried = true;
                state.pendingPrompt = {
                  id: nextId(state, "prompt"),
                  type: "confirm_skill",
                  seatIndex: targetSeat,
                  skillId: "equip_bagua",
                  skillName: "Bát Quái Trận",
                  message:
                    "[Bát Quái Trận]: Mở phán xét để né [Vạn Tiễn Tề Phát] (Đỏ = Thiểm)?",
                  timeoutSeconds: state.config.responseTimeoutSeconds,
                  canCancel: true,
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

          resetPerTargetUseFlags(frame);
          frame.currentTargetIdx += 1;
          break;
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
          state.turnCenterCards = [];
          player.slashUsedThisTurn = 0;
          player.alcoholUsedThisTurn = 0;
          player.alcoholBuffActive = false;
          player.skillUsesThisTurn = {};
          player.skillUsesThisPhase = {};
          appendLog(
            state,
            "system",
            `— Vòng ${state.round}: Lượt của ${player.displayName} (Ghế ${player.seatIndex + 1}) —`,
            { actorSeat: frame.seatIndex }
          );
          frame.phase = "judge";
          enqueueTriggers(
            state,
            "phase_prepare",
            { seatIndex: frame.seatIndex },
            registry
          );
        } else if (frame.phase === "judge") {
          if (player.judge.length > 0) {
            const delayCard = player.judge.pop()!;
            moveCardToDiscard(state, delayCard.instanceId);
            primitives.startJudge(frame.seatIndex, formatCardLabel(delayCard));
          } else {
            frame.phase = "draw";
            enqueueTriggers(
              state,
              "phase_judge",
              { seatIndex: frame.seatIndex },
              registry
            );
          }
        } else if (frame.phase === "draw") {
          primitives.drawCards(frame.seatIndex, 2, "Giai đoạn rút bài");
          frame.phase = "play";
          enqueueTriggers(
            state,
            "phase_play_start",
            { seatIndex: frame.seatIndex },
            registry
          );
        } else if (frame.phase === "play") {
          state.pendingPrompt = buildPlayPhasePrompt(
            state,
            frame.seatIndex,
            registry
          );
        } else if (frame.phase === "discard") {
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
          }
        } else if (frame.phase === "finish") {
          state.modifiers = state.modifiers.filter(
            (m) => m.expires !== "end_of_turn"
          );
          player.alcoholBuffActive = false;
          state.stack.pop();

          const nextSeat = findNextAliveSeat(state, frame.seatIndex);
          if (nextSeat <= frame.seatIndex) {
            state.round += 1;
            state.modifiers = state.modifiers.filter(
              (m) => m.expires !== "end_of_round"
            );
          }
          state.activeSeatIndex = nextSeat;
          state.stack.push({
            kind: "turn_step",
            seatIndex: nextSeat,
            phase: "prepare",
          });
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
    turnTimeoutSeconds: options.config.turnTimeoutSeconds ?? 60,
    responseTimeoutSeconds: options.config.responseTimeoutSeconds ?? 20,
  };

  const rng = createRng(config.seed);
  const deck = buildDeckV1();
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
    marks: {},
    peekedSlots: [],
    slashUsedThisTurn: 0,
    alcoholUsedThisTurn: 0,
    alcoholBuffActive: false,
    skillUsesThisTurn: {},
    skillUsesThisPhase: {},
    skillUsesThisGame: {},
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
    const draftPools = generateDraftPools(state, catalog, config.draftPoolSize);
    state.pendingPrompt = {
      id: nextId(state, "prompt"),
      type: "draft_generals",
      seatIndex: -1,
      message:
        config.mode === "guozhan"
          ? "Chọn Chủ tướng và Phó tướng cùng thế lực."
          : "Chọn Võ tướng xuất chiến.",
      timeoutSeconds: 60,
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
        state.discardPile.find((c) => c.kind === action.cardKind);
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
    for (const other of state.players) {
      if (other.seatIndex === action.seatIndex) continue;
      const otherNames = [other.primary?.name, other.deputy?.name]
        .filter((n): n is string => Boolean(n))
        .map((n) => n.trim().toLowerCase());
      if (otherNames.some((n) => pickedNames.has(n))) {
        return {
          ok: false,
          error: "Tướng này đã được người chơi khác chọn — mỗi tướng là độc nhất.",
          state: prevState,
        };
      }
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

    if (
      action.targetSeat !== undefined &&
      action.targetSeat !== action.seatIndex
    ) {
      const receiver = state.players[action.targetSeat];
      if (receiver?.alive && receiver.equip.treasure === null) {
        const oxTreasure = actor.equip.treasure;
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
        lostCardIds: [card.instanceId],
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
      virtualKind === "scroll_ex_nihilo";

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
    if (cardIds.length < check.discardCount) {
      return {
        ok: false,
        error: `Cần chọn ${check.discardCount} lá bài để phát động [${skill.name}].`,
        state: prevState,
      };
    }
    if (
      check.allowedTargetSeats.length > 0 &&
      (targetSeats.length === 0 ||
        !targetSeats.every((t) => check.allowedTargetSeats.includes(t)))
    ) {
      return {
        ok: false,
        error: `Cần chọn mục tiêu hợp lệ cho [${skill.name}].`,
        state: prevState,
      };
    }

    state.pendingPrompt = null;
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
        primitives,
      },
      { cardIds, targetSeats, optionId: action.optionId }
    );

    advanceEngine(state, registry);
    return { ok: true, state };
  }

  if (action.type === "respond_cards") {
    if (prompt.type === "discard_phase") {
      const needed = prompt.minCards ?? 1;
      if (action.cardIds.length !== needed) {
        return {
          ok: false,
          error: `Bạn phải bỏ đúng ${needed} lá bài.`,
          state: prevState,
        };
      }
      state.pendingPrompt = null;
      primitives.discardCards(action.seatIndex, action.cardIds, "Giai đoạn bỏ bài");
      const topTurn = state.stack[state.stack.length - 1];
      if (topTurn && topTurn.kind === "turn_step") {
        topTurn.phase = "finish";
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
          (c) => c.instanceId === cid && c.kind === "scroll_nullification"
        );
        if (!card) {
          return { ok: false, error: "Lá [Vô Giải Khả Kích] không hợp lệ.", state: prevState };
        }
        const hadHandBefore = actor.hand.length > 0;
        moveCardToDiscard(state, cid);
        top.canceled = !top.canceled;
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

    // Special case: [Bát Quái Trận] armor trigger
    if (prompt.skillId === "equip_bagua") {
      if (action.accept) {
        appendLog(
          state,
          "skill",
          `${actor.displayName} kích hoạt [Bát Quái Trận] mở phán xét!`,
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
          `${actor.displayName} phát động [${skill.name}]!`,
          { actorSeat: action.seatIndex }
        );
        skill.onTrigger({
          state,
          seatIndex: action.seatIndex,
          player: actor,
          skillId: skill.id,
          slot,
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
