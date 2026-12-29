import type {
  CardInstance,
  GameState,
  GeneralSlotState,
  PendingPrompt,
  PlayerState,
} from "./types";

export interface SanitizedPlayerView extends Omit<PlayerState, "hand"> {
  handCount: number;
  hand: CardInstance[];
  woodenOxCount: number;
}

export interface ClientGameView
  extends Omit<GameState, "drawPile" | "players" | "allCardsById" | "pendingPrompt"> {
  viewerSeat: number;
  drawPileCount: number;
  players: SanitizedPlayerView[];
  pendingPrompt: PendingPrompt | null;
}

function sanitizeGeneralSlot(
  slot: GeneralSlotState | null,
  canSeeHidden: boolean
): GeneralSlotState | null {
  if (!slot) return null;
  if (slot.revealed || canSeeHidden) {
    return { ...slot };
  }
  return {
    generalId: "hidden",
    name: "Tướng",
    title: null,
    faction: "wei",
    secondaryFaction: null,
    hp: 0,
    imageUrl: null,
    revealed: false,
    skillIds: [],
    skillsMeta: [],
  };
}

/**
 * Authoritative Server View Sanitizer:
 * Guarantees opponents NEVER receive hidden hand cards, deck order, or unrevealed GuoZhan generals
 * (except specific slots privately peeked by the viewer via [Tiên Phong]!).
 */
export function sanitizeStateForSeat(
  state: GameState,
  viewerSeat: number,
  options?: { showBotHands?: boolean }
): ClientGameView {
  const showBotHands = Boolean(state.config.debugMode && options?.showBotHands);
  const viewerPeeks =
    viewerSeat >= 0 ? (state.players[viewerSeat]?.peekedSlots ?? []) : [];

  const players: SanitizedPlayerView[] = state.players.map((p) => {
    const isSelf = p.seatIndex === viewerSeat;
    const canInspectBot = showBotHands && p.isBot;
    const canSeeHand = isSelf || canInspectBot || state.status === "finished";
    const canSeeAllHidden =
      isSelf || canInspectBot || state.status === "finished";

    const canSeePrimary =
      canSeeAllHidden ||
      viewerPeeks.some(
        (pk) => pk.targetSeat === p.seatIndex && pk.slot === "primary"
      );
    const canSeeDeputy =
      canSeeAllHidden ||
      viewerPeeks.some(
        (pk) => pk.targetSeat === p.seatIndex && pk.slot === "deputy"
      );

    const sanitizedSpecialPiles: Record<string, CardInstance[]> = {};
    for (const [k, pile] of Object.entries(p.specialPiles)) {
      if (k === "wooden_ox" && !canSeeHand) {
        sanitizedSpecialPiles[k] = [];
      } else {
        sanitizedSpecialPiles[k] = [...pile];
      }
    }

    return {
      ...p,
      specialPiles: sanitizedSpecialPiles,
      woodenOxCount: p.specialPiles.wooden_ox?.length ?? 0,
      peekedSlots: isSelf ? [...p.peekedSlots] : [],
      primary: sanitizeGeneralSlot(p.primary, canSeePrimary),
      deputy: sanitizeGeneralSlot(p.deputy, canSeeDeputy),
      handCount: p.hand.length,
      hand: canSeeHand ? [...p.hand] : [],
    };
  });

  let filteredPrompt: PendingPrompt | null = null;
  if (state.pendingPrompt) {
    const prompt = state.pendingPrompt;
    if (prompt.type === "draft_generals") {
      filteredPrompt = {
        ...prompt,
        draftPools:
          viewerSeat >= 0 && prompt.draftPools?.[viewerSeat]
            ? { [viewerSeat]: prompt.draftPools[viewerSeat] }
            : {},
        draftSelections:
          viewerSeat >= 0 && prompt.draftSelections?.[viewerSeat]
            ? { [viewerSeat]: prompt.draftSelections[viewerSeat] }
            : {},
      };
    } else if (prompt.seatIndex === viewerSeat) {
      filteredPrompt = prompt;
    } else {
      filteredPrompt = {
        id: prompt.id,
        type: prompt.type,
        seatIndex: prompt.seatIndex,
        message: `Đang chờ ${state.players[prompt.seatIndex]?.displayName ?? "người chơi"} phản hồi...`,
        skillName: prompt.skillName,
        timeoutSeconds: prompt.timeoutSeconds,
      };
    }
  }

  const sanitizedVisualEvents = state.visualEvents.map((ev) => {
    if (ev.kind === "draw_cards" || ev.kind === "transfer_cards") {
      const canSeeCards =
        ev.actorSeat === viewerSeat ||
        (ev.targetSeats?.includes(viewerSeat) ?? false) ||
        (showBotHands && state.players[ev.actorSeat]?.isBot);
      return {
        ...ev,
        cards: canSeeCards ? ev.cards : undefined,
      };
    }
    if (ev.kind === "obtain_cards" && ev.sourceZone === "hand") {
      const canSeeCards =
        ev.actorSeat === viewerSeat ||
        ev.sourceSeat === viewerSeat ||
        (showBotHands &&
          (state.players[ev.actorSeat]?.isBot ||
            (ev.sourceSeat !== undefined &&
              state.players[ev.sourceSeat]?.isBot)));
      return {
        ...ev,
        cards: canSeeCards ? ev.cards : undefined,
      };
    }
    return ev;
  });

  return {
    id: state.id,
    config: state.config,
    status: state.status,
    winnerFaction: state.winnerFaction,
    winnerSeats: state.winnerSeats,
    round: state.round,
    activeSeatIndex: state.activeSeatIndex,
    currentPhase: state.currentPhase,
    firstRevealAwarded: state.firstRevealAwarded,
    rng: state.rng,
    drawPileCount: state.drawPile.length,
    discardPile: [...state.discardPile],
    limbo: [...state.limbo],
    turnCenterCards: [...state.turnCenterCards],
    players,
    stack: [...state.stack],
    stackOpsInCurrentAction: state.stackOpsInCurrentAction,
    pendingPrompt: filteredPrompt,
    modifiers: [...state.modifiers],
    logs: [...state.logs],
    nextLogId: state.nextLogId,
    nextEventId: state.nextEventId,
    visualEvents: sanitizedVisualEvents,
    nextVisualEventId: state.nextVisualEventId,
    actionHistory: state.actionHistory,
    generalCatalog: state.generalCatalog,
    viewerSeat,
  };
}
