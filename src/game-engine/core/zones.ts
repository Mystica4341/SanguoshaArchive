import type {
  CardInstance,
  EquipSlot,
  GameState,
  LimboEntry,
} from "./types";
import { shuffleInPlace } from "./rng";

export interface ZoneInvariantReport {
  ok: boolean;
  totalExpected: number;
  totalFound: number;
  duplicates: string[];
  missing: string[];
  unknown: string[];
}

/**
 * Removes a card instance by unique instanceId from whichever zone currently holds it.
 * Guarantees a card never lives in two zones simultaneously.
 */
export function extractCardById(
  state: GameState,
  instanceId: string
): CardInstance | null {
  const drawIdx = state.drawPile.findIndex((c) => c.instanceId === instanceId);
  if (drawIdx !== -1) {
    return state.drawPile.splice(drawIdx, 1)[0];
  }

  const discardIdx = state.discardPile.findIndex(
    (c) => c.instanceId === instanceId
  );
  if (discardIdx !== -1) {
    return state.discardPile.splice(discardIdx, 1)[0];
  }

  const limboIdx = state.limbo.findIndex(
    (e) => e.card.instanceId === instanceId
  );
  if (limboIdx !== -1) {
    return state.limbo.splice(limboIdx, 1)[0].card;
  }

  for (const player of state.players) {
    const handIdx = player.hand.findIndex((c) => c.instanceId === instanceId);
    if (handIdx !== -1) {
      return player.hand.splice(handIdx, 1)[0];
    }

    const equipSlots: EquipSlot[] = [
      "weapon",
      "armor",
      "horse_plus",
      "horse_minus",
      "treasure",
    ];
    for (const slot of equipSlots) {
      const eq = player.equip[slot];
      if (eq && eq.instanceId === instanceId) {
        player.equip[slot] = null;
        return eq;
      }
    }

    const judgeIdx = player.judge.findIndex((c) => c.instanceId === instanceId);
    if (judgeIdx !== -1) {
      return player.judge.splice(judgeIdx, 1)[0];
    }

    for (const pileKey of Object.keys(player.specialPiles)) {
      const pile = player.specialPiles[pileKey];
      const spIdx = pile.findIndex((c) => c.instanceId === instanceId);
      if (spIdx !== -1) {
        return pile.splice(spIdx, 1)[0];
      }
    }
  }

  return null;
}

export function moveCardToDiscard(state: GameState, instanceId: string): CardInstance | null {
  const card = extractCardById(state, instanceId);
  if (!card) return null;
  state.discardPile.push(card);
  return card;
}

export function moveCardToHand(
  state: GameState,
  instanceId: string,
  seatIndex: number
): CardInstance | null {
  const player = state.players[seatIndex];
  if (!player) return null;
  const card = extractCardById(state, instanceId);
  if (!card) return null;
  player.hand.push(card);
  return card;
}

export function moveCardToLimbo(
  state: GameState,
  instanceId: string,
  meta: Omit<LimboEntry, "card">
): CardInstance | null {
  const card = extractCardById(state, instanceId);
  if (!card) return null;
  state.limbo.push({ card, ...meta });
  return card;
}

export function moveCardToSpecialPile(
  state: GameState,
  instanceId: string,
  seatIndex: number,
  pileKey: string
): CardInstance | null {
  const player = state.players[seatIndex];
  if (!player) return null;
  const card = extractCardById(state, instanceId);
  if (!card) return null;
  if (!player.specialPiles[pileKey]) {
    player.specialPiles[pileKey] = [];
  }
  player.specialPiles[pileKey].push(card);
  return card;
}

export function moveCardToTopOfDeck(
  state: GameState,
  instanceId: string
): CardInstance | null {
  const card = extractCardById(state, instanceId);
  if (!card) return null;
  // Top of deck is the END of drawPile (pop draws top)
  state.drawPile.push(card);
  return card;
}

export function moveCardToBottomOfDeck(
  state: GameState,
  instanceId: string
): CardInstance | null {
  const card = extractCardById(state, instanceId);
  if (!card) return null;
  // Bottom of deck is index 0 of drawPile
  state.drawPile.unshift(card);
  return card;
}

export function moveCardToJudge(
  state: GameState,
  instanceId: string,
  seatIndex: number
): CardInstance | null {
  const player = state.players[seatIndex];
  if (!player) return null;
  const card = extractCardById(state, instanceId);
  if (!card) return null;
  player.judge.push(card);
  return card;
}

export function drawFromBottomOfDeck(
  state: GameState,
  count: number
): { cards: CardInstance[]; reshuffled: boolean } {
  const drawn: CardInstance[] = [];
  let reshuffled = false;

  for (let i = 0; i < count; i += 1) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) break;
      state.drawPile = state.discardPile;
      state.discardPile = [];
      shuffleInPlace(state.drawPile, state.rng);
      reshuffled = true;
    }
    const card = state.drawPile.shift();
    if (card) drawn.push(card);
  }
  return { cards: drawn, reshuffled };
}

/**
 * Draws N cards from drawPile. Automatically reshuffles discardPile (NOT limbo!)
 * using the deterministic seeded RNG when drawPile empties.
 */
export function drawFromDeck(
  state: GameState,
  count: number
): { cards: CardInstance[]; reshuffled: boolean } {
  const drawn: CardInstance[] = [];
  let reshuffled = false;

  for (let i = 0; i < count; i += 1) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) {
        break;
      }
      state.drawPile = state.discardPile;
      state.discardPile = [];
      shuffleInPlace(state.drawPile, state.rng);
      reshuffled = true;
    }
    const card = state.drawPile.pop();
    if (card) drawn.push(card);
  }

  return { cards: drawn, reshuffled };
}

export function getPlayerZoneCardCount(
  state: GameState,
  seatIndex: number
): { hand: number; equip: number; judge: number; total: number } {
  const p = state.players[seatIndex];
  if (!p) return { hand: 0, equip: 0, judge: 0, total: 0 };
  const equip =
    (p.equip.weapon ? 1 : 0) +
    (p.equip.armor ? 1 : 0) +
    (p.equip.horse_plus ? 1 : 0) +
    (p.equip.horse_minus ? 1 : 0) +
    (p.equip.treasure ? 1 : 0);
  return {
    hand: p.hand.length,
    equip,
    judge: p.judge.length,
    total: p.hand.length + equip + p.judge.length,
  };
}

/**
 * Card conservation invariant verifier:
 * Every card instance in allCardsById MUST appear in exactly ONE zone.
 */
export function verifyCardConservation(state: GameState): ZoneInvariantReport {
  const expectedIds = new Set(Object.keys(state.allCardsById));
  const seen = new Map<string, number>();

  const track = (id: string) => {
    seen.set(id, (seen.get(id) ?? 0) + 1);
  };

  for (const c of state.drawPile) track(c.instanceId);
  for (const c of state.discardPile) track(c.instanceId);
  for (const e of state.limbo) track(e.card.instanceId);

  for (const p of state.players) {
    for (const c of p.hand) track(c.instanceId);
    if (p.equip.weapon) track(p.equip.weapon.instanceId);
    if (p.equip.armor) track(p.equip.armor.instanceId);
    if (p.equip.horse_plus) track(p.equip.horse_plus.instanceId);
    if (p.equip.horse_minus) track(p.equip.horse_minus.instanceId);
    if (p.equip.treasure) track(p.equip.treasure.instanceId);
    for (const c of p.judge) track(c.instanceId);
    for (const pile of Object.values(p.specialPiles)) {
      for (const c of pile) track(c.instanceId);
    }
  }

  const duplicates: string[] = [];
  const unknown: string[] = [];
  let totalFound = 0;

  for (const [id, count] of seen.entries()) {
    totalFound += count;
    if (count > 1) duplicates.push(id);
    if (!expectedIds.has(id)) unknown.push(id);
  }

  const missing: string[] = [];
  for (const id of expectedIds) {
    if (!seen.has(id)) missing.push(id);
  }

  return {
    ok: duplicates.length === 0 && missing.length === 0 && unknown.length === 0,
    totalExpected: expectedIds.size,
    totalFound,
    duplicates,
    missing,
    unknown,
  };
}
