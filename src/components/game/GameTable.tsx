"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Bot,
  Check,
  Copy,
  Eye,
  Info,
  Layers,
  LogOut,
  Music,
  Package,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScrollText,
  Settings2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { gameAssetUrl } from "@/lib/game-assets";
import { gameAudio, type AudioSettings } from "@/lib/game-audio";
import { ScryModal } from "./ScryModal";
import {
  AmazingGraceModal,
  type AmazingGraceCardEntry,
} from "./AmazingGraceModal";
import type {
  CardInstance,
  CardKind,
  ClientGameView,
  GameAction,
  ReplayBundle,
  SanitizedPlayerView,
  ViewAsSpec,
} from "@/game-engine";
import {
  CARD_DEFINITIONS,
  FACTION_LABELS,
  getCategorySortOrder,
  getHandLimit,
} from "@/game-engine";
import type { RoomSnapshot } from "../../../game-server/protocol";
import { CardFlightLayer } from "./CardFlightLayer";
import { DiscardPileModal } from "./DiscardPileModal";
import { EventStackLog } from "./EventStackLog";
import { GeneralDraftModal } from "./GeneralDraftModal";
import { PlayerSeatFrame } from "./PlayerSeatFrame";
import { CardBack, PlayingCard } from "./PlayingCard";
import { PlayingDeckModal } from "./PlayingDeckModal";
import { TestSandboxDrawer } from "./TestSandboxDrawer";

interface GameTableProps {
  room: RoomSnapshot;
  gameView: ClientGameView;
  yourSeatIndex: number;
  isHost: boolean;
  isAdmin?: boolean;
  onAction: (action: GameAction) => void;
  onToggleShowBotHands: (next: boolean) => void;
  onResetMatch: () => void;
  onExportReplay: () => void;
  onLoadReplay: (bundle: ReplayBundle) => void;
  onLeaveRoom: () => void;
}

interface ActiveSkillMeta {
  skillId: string;
  skillName: string;
  description: string;
  usable: boolean;
  discardCount: number;
  maxCards?: number;
  minTargets?: number;
  maxTargets?: number;
  allowedCardIds: string[];
  allowedTargetSeats: number[];
  reason?: string;
}

/**
 * Horseshoe arch seat coordinates for opponents (index 0 = next turn clockwise on RIGHT flank,
 * arcing across the top RIGHT -> LEFT, ending with previous turn on LEFT flank — matching ref screenshot!).
 */
const OPPONENT_ARCH_LAYOUTS: Record<
  number,
  Array<{ leftPct: number; topPx: number }>
> = {
  1: [{ leftPct: 50, topPx: 2 }],
  2: [
    { leftPct: 75, topPx: 12 },
    { leftPct: 25, topPx: 12 },
  ],
  3: [
    { leftPct: 87, topPx: 54 },
    { leftPct: 50, topPx: 2 },
    { leftPct: 13, topPx: 54 },
  ],
  4: [
    { leftPct: 90, topPx: 66 },
    { leftPct: 65, topPx: 2 },
    { leftPct: 35, topPx: 2 },
    { leftPct: 10, topPx: 66 },
  ],
  5: [
    { leftPct: 91, topPx: 76 },
    { leftPct: 72, topPx: 14 },
    { leftPct: 50, topPx: 0 },
    { leftPct: 28, topPx: 14 },
    { leftPct: 9, topPx: 76 },
  ],
  6: [
    { leftPct: 91, topPx: 84 },
    { leftPct: 76, topPx: 22 },
    { leftPct: 59, topPx: 0 },
    { leftPct: 41, topPx: 0 },
    { leftPct: 24, topPx: 22 },
    { leftPct: 9, topPx: 84 },
  ],
  7: [
    { leftPct: 92, topPx: 92 },
    { leftPct: 79, topPx: 28 },
    { leftPct: 65, topPx: 2 },
    { leftPct: 50, topPx: 0 },
    { leftPct: 35, topPx: 2 },
    { leftPct: 21, topPx: 28 },
    { leftPct: 8, topPx: 92 },
  ],
};

export function GameTable({
  room,
  gameView,
  yourSeatIndex,
  isHost,
  isAdmin = false,
  onAction,
  onToggleShowBotHands,
  onResetMatch,
  onExportReplay,
  onLoadReplay,
  onLeaveRoom,
}: GameTableProps) {
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [selectedTargets, setSelectedTargets] = useState<number[]>([]);
  const [activeSkillMode, setActiveSkillMode] = useState<{
    kind: "view_as" | "active" | "wooden_ox";
    skillId: string;
    skillName: string;
    asKind?: CardKind;
    description: string;
    minCards: number;
    maxCards: number;
    allowedCardIds: string[];
    allowedTargets: number[];
  } | null>(null);
  const [handSortMode, setHandSortMode] = useState<"default" | "type">("default");
  const [logOpen, setLogOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    gameAudio.getSettings()
  );
  const prevStatusRef = useRef(gameView.status);
  const [inspectedPlayer, setInspectedPlayer] =
    useState<SanitizedPlayerView | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(60);
  const [seatHitEffects, setSeatHitEffects] = useState<
    Record<number, "damage" | "recover" | null>
  >({});
  const [activeFlightIds, setActiveFlightIds] = useState<string[]>([]);
  const [viewportFit, setViewportFit] = useState<{
    scale: number;
    isPortraitMobile: boolean;
  }>({ scale: 1, isPortraitMobile: false });
  const [dismissPortraitHint, setDismissPortraitHint] = useState(false);

  // Viewport Auto-Scale for Laptops (1280x720, 1366x768) & Landscape Mobile (844x390)
  useEffect(() => {
    const updateFit = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const refW = 1440;
      const refH = 820;
      const scale = Math.min(1, vw / refW, vh / refH);
      const isPortraitMobile = vh > vw && vw < 640;
      setViewportFit((prev) =>
        Math.abs(prev.scale - scale) < 0.005 &&
        prev.isPortraitMobile === isPortraitMobile
          ? prev
          : { scale, isPortraitMobile }
      );
    };
    updateFit();
    window.addEventListener("resize", updateFit, { passive: true });
    window.addEventListener("orientationchange", updateFit, { passive: true });
    return () => {
      window.removeEventListener("resize", updateFit);
      window.removeEventListener("orientationchange", updateFit);
    };
  }, []);
  const lastPlayedCardRectRef = useRef<Record<string, { x: number; y: number }>>(
    {}
  );
  const centerCardRectsRef = useRef<Record<string, { x: number; y: number }>>(
    {}
  );

  // Track exact bounding-box centers of cards rendered in the center row
  // so obtain animations launch seamlessly from where the card vanished!
  useEffect(() => {
    if (typeof document === "undefined") return;
    const raf = requestAnimationFrame(() => {
      for (const entry of gameView.turnCenterCards ?? []) {
        const el = document.querySelector(
          `[data-center-card-anchor="${entry.card.instanceId}"]`
        );
        if (el) {
          const rect = el.getBoundingClientRect();
          centerCardRectsRef.current[entry.card.instanceId] = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          };
        }
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [gameView.turnCenterCards]);

  const handleSeatHitEffect = useCallback(
    (seatIndex: number, effect: "damage" | "recover") => {
      setSeatHitEffects((prev) => ({ ...prev, [seatIndex]: effect }));
      setTimeout(() => {
        setSeatHitEffects((prev) =>
          prev[seatIndex] === effect ? { ...prev, [seatIndex]: null } : prev
        );
      }, 420);
    },
    []
  );

  const captureSelectedCardRects = useCallback((cardIds: string[]) => {
    for (const cid of cardIds) {
      const el = document.querySelector(`[data-card-anchor="${cid}"]`);
      if (el) {
        const rect = el.getBoundingClientRect();
        lastPlayedCardRectRef.current[cid] = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }
    }
  }, []);

  // Subscribe to audio settings + start/unlock BGM on first user gesture
  useEffect(() => {
    const unsub = gameAudio.subscribe(setAudioSettings);
    gameAudio.startBgm();
    const unlock = () => gameAudio.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      unsub();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      gameAudio.stopBgm();
    };
  }, []);

  // Play match start & win/lose stingers on status transitions
  useEffect(() => {
    const prev = prevStatusRef.current;
    if (prev !== "playing" && gameView.status === "playing") {
      gameAudio.playSystem("game-start");
    } else if (prev !== "finished" && gameView.status === "finished") {
      const won = gameView.winnerSeats.includes(yourSeatIndex);
      gameAudio.playSystem(won ? "win" : "lose");
    }
    prevStatusRef.current = gameView.status;
  }, [gameView.status, gameView.winnerSeats, yourSeatIndex]);

  // Reset local selection whenever prompt changes
  useEffect(() => {
    setSelectedCardIds([]);
    setSelectedTargets([]);
    setActiveSkillMode(null);
  }, [gameView.pendingPrompt?.id]);

  // Live countdown ticker from server promptDeadlineMs (-1 = unlimited ∞)
  useEffect(() => {
    const update = () => {
      if (gameView.pendingPrompt?.timeoutSeconds === 0) {
        setSecondsLeft(-1);
        return;
      }
      if (!room.promptDeadlineMs) {
        setSecondsLeft(gameView.pendingPrompt?.timeoutSeconds ?? 60);
        return;
      }
      setSecondsLeft(
        Math.max(0, Math.ceil((room.promptDeadlineMs - Date.now()) / 1000))
      );
    };
    update();
    const timer = setInterval(update, 500);
    return () => clearInterval(timer);
  }, [room.promptDeadlineMs, gameView.pendingPrompt?.timeoutSeconds]);

  const selfSeat = yourSeatIndex >= 0 ? yourSeatIndex : 0;
  const selfPlayer = gameView.players[selfSeat];
  const prompt = gameView.pendingPrompt;
  const isMyPrompt = Boolean(prompt && prompt.seatIndex === yourSeatIndex);

  // Arrange opponents clockwise starting after local seat
  const orderedOpponents = useMemo(() => {
    const total = gameView.players.length;
    const list: SanitizedPlayerView[] = [];
    for (let offset = 1; offset < total; offset += 1) {
      list.push(gameView.players[(selfSeat + offset) % total]);
    }
    return list;
  }, [gameView.players, selfSeat]);

  // Extract play-phase helpers from prompt.meta
  const cardTargetsMap =
    (prompt?.meta?.cardTargets as Record<string, number[]> | undefined) ?? {};
  const recastableCardIds = useMemo(
    () => new Set((prompt?.meta?.recastableCardIds as string[] | undefined) ?? []),
    [prompt?.meta?.recastableCardIds]
  );
  const canRecastSelected =
    isMyPrompt &&
    prompt?.type === "play_phase" &&
    !activeSkillMode &&
    selectedCardIds.length === 1 &&
    recastableCardIds.has(selectedCardIds[0]);
  const playViewAsSpecs =
    (prompt?.meta?.viewAsSpecs as Array<ViewAsSpec & { allowedTargets: number[] }> | undefined) ??
    [];
  const activeSkills =
    (prompt?.meta?.activeSkills as ActiveSkillMeta[] | undefined) ?? [];
  const woodenOxMeta = prompt?.meta?.woodenOx as
    | { usable: boolean; storedCount: number; transferableSeats: number[] }
    | undefined;
  const selfWoodenOxCards = selfPlayer?.specialPiles.wooden_ox ?? [];
  const allSelfUsableCards = useMemo(
    () => [...(selfPlayer?.hand ?? []), ...selfWoodenOxCards],
    [selfPlayer?.hand, selfWoodenOxCards]
  );

  // Determine which hand cards are currently selectable
  const selectableCardIds = useMemo<Set<string>>(() => {
    if (!isMyPrompt || !prompt) return new Set();
    if (activeSkillMode) {
      return new Set(activeSkillMode.allowedCardIds);
    }
    return new Set(prompt.allowedCardIds ?? []);
  }, [isMyPrompt, prompt, activeSkillMode]);

  // Determine which seats are currently valid targets
  const targetableSeats = useMemo<Set<number>>(() => {
    if (!isMyPrompt || !prompt) return new Set();
    if (activeSkillMode) {
      return new Set(activeSkillMode.allowedTargets);
    }
    if (
      prompt.type === "choose_cards_and_target" ||
      prompt.type === "pick_target"
    ) {
      return new Set(prompt.allowedTargetSeats ?? []);
    }
    if (prompt.type === "play_phase" && selectedCardIds.length === 1) {
      const targets = cardTargetsMap[selectedCardIds[0]] ?? [];
      return new Set(targets);
    }
    return new Set();
  }, [isMyPrompt, prompt, activeSkillMode, selectedCardIds, cardTargetsMap]);

  // Sorted hand cards for display
  const displayedHand = useMemo(() => {
    const hand = [...(selfPlayer?.hand ?? [])];
    if (handSortMode === "type") {
      hand.sort((a, b) => {
        const catDiff =
          getCategorySortOrder(CARD_DEFINITIONS[a.kind].category) -
          getCategorySortOrder(CARD_DEFINITIONS[b.kind].category);
        if (catDiff !== 0) return catDiff;
        if (a.kind !== b.kind) return a.kind.localeCompare(b.kind);
        return a.rank - b.rank;
      });
    }
    return hand;
  }, [selfPlayer?.hand, handSortMode]);

  // Toggle card click
  const handleCardClick = (instanceId: string) => {
    if (!isMyPrompt || !prompt) return;
    if (!selectableCardIds.has(instanceId) && !selectedCardIds.includes(instanceId)) {
      return;
    }

    const respondSpecs =
      (prompt.meta?.viewAsSpecs as ViewAsSpec[] | undefined) ?? [];
    const hasSerpentSpearRespond =
      prompt.type === "respond_slash" &&
      respondSpecs.some((s) => s.skillId === "equip_serpent_spear");

    const maxCards = activeSkillMode
      ? activeSkillMode.maxCards
      : prompt.type === "play_phase"
        ? 1
        : hasSerpentSpearRespond
          ? 2
          : (prompt.maxCards ?? 1);

    gameAudio.playSystem("choose-item");
    setSelectedCardIds((prev) => {
      if (prev.includes(instanceId)) {
        return prev.filter((id) => id !== instanceId);
      }
      if (maxCards === 1) {
        return [instanceId];
      }
      if (prev.length >= maxCards) {
        return [...prev.slice(1), instanceId];
      }
      return [...prev, instanceId];
    });
    if (prompt.type === "play_phase" && !activeSkillMode) {
      setSelectedTargets([]);
    }
  };

  const handleSeatTargetClick = (seatIdx: number) => {
    if (!targetableSeats.has(seatIdx)) return;
    const maxTargets =
      prompt?.type === "pick_target" ? (prompt.maxTargets ?? 1) : 1;
    setSelectedTargets((prev) => {
      if (prev.includes(seatIdx)) return prev.filter((s) => s !== seatIdx);
      if (maxTargets === 1) return [seatIdx];
      if (prev.length >= maxTargets) return [...prev.slice(1), seatIdx];
      return [...prev, seatIdx];
    });
  };

  // Can press XÁC NHẬN?
  const canConfirm = useMemo(() => {
    if (!isMyPrompt || !prompt) return false;
    if (prompt.type === "confirm_skill") return true;
    if (prompt.type === "discard_phase" || prompt.type === "choose_axe_discard") {
      const minC = prompt.minCards ?? 1;
      const maxC = prompt.maxCards ?? minC;
      return selectedCardIds.length >= minC && selectedCardIds.length <= maxC;
    }
    if (prompt.type === "respond_slash") {
      if (selectedCardIds.length === 2) {
        return selfPlayer?.equip.weapon?.kind === "equip_serpent_spear";
      }
      if (selectedCardIds.length !== 1) return false;
      const cid = selectedCardIds[0];
      const card = allSelfUsableCards.find((c) => c.instanceId === cid);
      const isNaturalSlash =
        card?.kind === "slash_normal" ||
        card?.kind === "slash_fire" ||
        card?.kind === "slash_thunder";
      if (isNaturalSlash) return true;
      const specs = (prompt.meta?.viewAsSpecs as ViewAsSpec[] | undefined) ?? [];
      return specs.some((s) => s.minCards === 1 && s.allowedCardIds.includes(cid));
    }
    if (
      prompt.type === "respond_dodge" ||
      prompt.type === "respond_dying" ||
      prompt.type === "respond_nullification"
    ) {
      return selectedCardIds.length === 1;
    }
    if (prompt.type === "choose_cards_and_target") {
      return selectedCardIds.length >= 1 && selectedTargets.length === 1;
    }
    if (prompt.type === "pindian_pick" || prompt.type === "modify_judge") {
      return selectedCardIds.length === 1;
    }
    if (prompt.type === "pick_target") {
      const minT = prompt.minTargets ?? 1;
      const maxT = prompt.maxTargets ?? minT;
      return selectedTargets.length >= minT && selectedTargets.length <= maxT;
    }
    if (prompt.type === "play_phase") {
      if (activeSkillMode?.kind === "wooden_ox") {
        return selectedCardIds.length === 1;
      }
      if (activeSkillMode) {
        const cardsOk =
          selectedCardIds.length >= activeSkillMode.minCards &&
          selectedCardIds.length <= activeSkillMode.maxCards;
        const luanKichSameSuitOk =
          activeSkillMode.skillId !== "luan_kich" ||
          (selectedCardIds.length === 2 &&
            allSelfUsableCards.find((c) => c.instanceId === selectedCardIds[0])
              ?.suit ===
              allSelfUsableCards.find((c) => c.instanceId === selectedCardIds[1])
                ?.suit);
        const isAoeViewAs =
          activeSkillMode.asKind !== undefined &&
          Boolean(CARD_DEFINITIONS[activeSkillMode.asKind]?.isAoeScroll);
        const targetsOk =
          isAoeViewAs ||
          activeSkillMode.allowedTargets.length === 0 ||
          selectedTargets.length >= 1 ||
          (activeSkillMode.allowedTargets.length === 1 &&
            activeSkillMode.allowedTargets[0] === yourSeatIndex);
        return cardsOk && luanKichSameSuitOk && targetsOk;
      }
      if (selectedCardIds.length !== 1) return false;
      const selectedCard = allSelfUsableCards.find(
        (c) => c.instanceId === selectedCardIds[0]
      );
      const selectedDef = selectedCard
        ? CARD_DEFINITIONS[selectedCard.kind]
        : null;
      if (
        selectedDef &&
        (selectedDef.category === "equipment" ||
          selectedDef.isAoeScroll ||
          selectedDef.kind === "scroll_ex_nihilo" ||
          selectedDef.kind === "scroll_lightning")
      ) {
        return true;
      }
      const targets = cardTargetsMap[selectedCardIds[0]] ?? [];
      if (targets.length === 1 && targets[0] === yourSeatIndex) return true; // Self Peach / Alcohol
      return selectedTargets.length >= 1;
    }
    return false;
  }, [
    isMyPrompt,
    prompt,
    selectedCardIds,
    selectedTargets,
    activeSkillMode,
    cardTargetsMap,
    allSelfUsableCards,
    selfPlayer?.equip.weapon?.kind,
    yourSeatIndex,
  ]);

  const handleConfirm = () => {
    if (!isMyPrompt || !prompt) return;
    captureSelectedCardRects(selectedCardIds);

    if (prompt.type === "confirm_skill") {
      onAction({ type: "confirm_skill", seatIndex: yourSeatIndex, accept: true });
      return;
    }
    if (prompt.type === "discard_phase" || prompt.type === "choose_axe_discard") {
      onAction({
        type: "respond_cards",
        seatIndex: yourSeatIndex,
        cardIds: selectedCardIds,
      });
      return;
    }
    if (
      prompt.type === "respond_dodge" ||
      prompt.type === "respond_slash" ||
      prompt.type === "respond_dying" ||
      prompt.type === "respond_nullification"
    ) {
      if (prompt.type === "respond_slash" && selectedCardIds.length === 2) {
        onAction({
          type: "respond_cards",
          seatIndex: yourSeatIndex,
          cardIds: selectedCardIds,
          viaSkillId: "equip_serpent_spear",
          asKind: "slash_normal",
        });
        return;
      }
      const cid = selectedCardIds[0];
      const card = allSelfUsableCards.find((c) => c.instanceId === cid);
      const specs = (prompt.meta?.viewAsSpecs as ViewAsSpec[] | undefined) ?? [];
      const isNaturalSlash =
        card?.kind === "slash_normal" ||
        card?.kind === "slash_fire" ||
        card?.kind === "slash_thunder";
      const needsViewAs =
        (prompt.type === "respond_dodge" && card?.kind !== "dodge") ||
        (prompt.type === "respond_slash" && !isNaturalSlash) ||
        (prompt.type === "respond_dying" &&
          card?.kind !== "peach" &&
          card?.kind !== "alcohol");
      const matchedSpec = needsViewAs
        ? specs.find((s) => s.minCards === 1 && s.allowedCardIds.includes(cid))
        : undefined;
      onAction({
        type: "respond_cards",
        seatIndex: yourSeatIndex,
        cardIds: [cid],
        viaSkillId: matchedSpec?.skillId,
        asKind: matchedSpec?.asKind,
      });
      return;
    }
    if (prompt.type === "choose_cards_and_target") {
      onAction({
        type: "choose_cards_and_target",
        seatIndex: yourSeatIndex,
        cardIds: selectedCardIds,
        targetSeat: selectedTargets[0],
      });
      return;
    }
    if (prompt.type === "pindian_pick") {
      onAction({
        type: "submit_pindian",
        seatIndex: yourSeatIndex,
        cardId: selectedCardIds[0],
      });
      return;
    }
    if (prompt.type === "modify_judge") {
      onAction({
        type: "modify_judge_action",
        seatIndex: yourSeatIndex,
        cardId: selectedCardIds[0],
      });
      return;
    }
    if (prompt.type === "pick_target") {
      onAction({
        type: "choose_targets",
        seatIndex: yourSeatIndex,
        targetSeats: selectedTargets,
      });
      return;
    }
    if (prompt.type === "play_phase") {
      if (activeSkillMode?.kind === "wooden_ox") {
        onAction({
          type: "wooden_ox_action",
          seatIndex: yourSeatIndex,
          cardId: selectedCardIds[0],
          targetSeat: selectedTargets[0],
        });
        return;
      }
      if (activeSkillMode?.kind === "active") {
        onAction({
          type: "activate_skill",
          seatIndex: yourSeatIndex,
          skillId: activeSkillMode.skillId,
          cardIds: selectedCardIds,
          targetSeats: selectedTargets,
        });
        return;
      }
      if (activeSkillMode?.kind === "view_as") {
        const isAoeViewAs =
          activeSkillMode.asKind !== undefined &&
          Boolean(CARD_DEFINITIONS[activeSkillMode.asKind]?.isAoeScroll);
        const autoTargets = isAoeViewAs
          ? activeSkillMode.allowedTargets
          : selectedTargets.length === 0 &&
              activeSkillMode.allowedTargets.length === 1
            ? [activeSkillMode.allowedTargets[0]]
            : selectedTargets;
        onAction({
          type: "play_card",
          seatIndex: yourSeatIndex,
          cardIds: selectedCardIds,
          targetSeats: autoTargets,
          asKind: activeSkillMode.asKind,
          viaSkillId: activeSkillMode.skillId,
        });
        return;
      }
      const cid = selectedCardIds[0];
      const card = allSelfUsableCards.find((c) => c.instanceId === cid);
      const def = card ? CARD_DEFINITIONS[card.kind] : null;
      const legal = cardTargetsMap[cid] ?? [];
      const targets =
        selectedTargets.length > 0
          ? selectedTargets
          : def?.isAoeScroll
            ? legal
            : def?.category === "equipment" ||
                def?.kind === "scroll_ex_nihilo" ||
                def?.kind === "scroll_lightning" ||
                (legal.length === 1 && legal[0] === yourSeatIndex)
              ? [yourSeatIndex]
              : [];
      onAction({
        type: "play_card",
        seatIndex: yourSeatIndex,
        cardIds: [cid],
        targetSeats: targets,
      });
    }
  };

  const handleCancel = () => {
    if (!isMyPrompt || !prompt) return;
    if (activeSkillMode) {
      setActiveSkillMode(null);
      setSelectedCardIds([]);
      setSelectedTargets([]);
      return;
    }
    if (selectedCardIds.length > 0 || selectedTargets.length > 0) {
      setSelectedCardIds([]);
      setSelectedTargets([]);
      return;
    }
    if (prompt.type === "confirm_skill") {
      onAction({ type: "confirm_skill", seatIndex: yourSeatIndex, accept: false });
    } else if (prompt.type === "modify_judge") {
      onAction({
        type: "modify_judge_action",
        seatIndex: yourSeatIndex,
        pass: true,
      });
    } else if (prompt.type === "pick_target") {
      onAction({
        type: "choose_targets",
        seatIndex: yourSeatIndex,
        targetSeats: [],
        cancel: true,
      });
    } else if (
      prompt.type === "respond_dodge" ||
      prompt.type === "respond_slash" ||
      prompt.type === "respond_dying" ||
      prompt.type === "respond_nullification" ||
      prompt.type === "choose_axe_discard" ||
      (prompt.type === "discard_phase" && prompt.canCancel)
    ) {
      onAction({
        type: "respond_cards",
        seatIndex: yourSeatIndex,
        cardIds: [],
        pass: true,
      });
    } else if (prompt.type === "choose_cards_and_target") {
      onAction({
        type: "choose_cards_and_target",
        seatIndex: yourSeatIndex,
        cardIds: [],
        done: true,
      });
    }
  };

  // All skills owned by local player for the 2-column skill dock
  const allOwnSkills = useMemo(() => {
    if (!selfPlayer) return [];
    const list: Array<{
      id: string;
      name: string;
      description: string;
      tags?: string[];
      ownerSlot: "primary" | "deputy";
    }> = [];
    if (selfPlayer.primary) {
      for (const m of selfPlayer.primary.skillsMeta) {
        list.push({ ...m, ownerSlot: "primary" });
      }
    }
    if (selfPlayer.deputy) {
      for (const m of selfPlayer.deputy.skillsMeta) {
        list.push({ ...m, ownerSlot: "deputy" });
      }
    }
    return list;
  }, [selfPlayer]);

  const selfHandLimit = selfPlayer
    ? getHandLimit(
        gameView as unknown as Parameters<typeof getHandLimit>[0],
        selfSeat
      )
    : 0;

  // Compute Amazing Grace Modal state (active during BOTH pick turns AND Nullification Windows!)
  const amazingGraceOverlay = useMemo<{
    entries: AmazingGraceCardEntry[];
    pickerPlayer: SanitizedPlayerView | null;
    isMyPick: boolean;
    isNullifyWindow: boolean;
    isMyNullify: boolean;
  } | null>(() => {
    if (!prompt) return null;
    if (
      prompt.type === "choose_option" &&
      prompt.meta?.kind === "amazing_grace" &&
      Array.isArray(prompt.meta.cards)
    ) {
      const pickerSeat = Number(prompt.meta.pickerSeat ?? prompt.seatIndex);
      return {
        entries: prompt.meta.cards as AmazingGraceCardEntry[],
        pickerPlayer: gameView.players[pickerSeat] ?? null,
        isMyPick: isMyPrompt,
        isNullifyWindow: false,
        isMyNullify: false,
      };
    }
    if (
      prompt.type === "respond_nullification" &&
      Array.isArray(prompt.meta?.amazingGraceCards)
    ) {
      const targetSeat = Number(prompt.meta.targetSeat ?? -1);
      return {
        entries: prompt.meta.amazingGraceCards as AmazingGraceCardEntry[],
        pickerPlayer: gameView.players[targetSeat] ?? null,
        isMyPick: false,
        isNullifyWindow: true,
        isMyNullify: isMyPrompt,
      };
    }
    return null;
  }, [prompt, gameView.players, isMyPrompt]);

  const useScaledStage = viewportFit.scale < 0.995;

  return (
    <div
      className="relative flex h-dvh w-screen items-center justify-center overflow-hidden text-stone-100"
      style={{
        background:
          "radial-gradient(ellipse at 50% 25%, #2a534c 0%, #173432 42%, #0c1b1d 76%, #080d0f 100%)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      {/* Subtle painted mountain/water atmosphere overlay */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_62%,rgba(251,191,36,0.06),transparent_60%)]" />

      {/* Mobile Portrait Rotate Hint */}
      {viewportFit.isPortraitMobile && !dismissPortraitHint && (
        <div className="fixed inset-x-3 top-3 z-[95] flex items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-[#18120c]/95 px-3 py-2 text-xs text-amber-100 shadow-2xl">
          <span className="inline-flex items-center gap-2 font-bold">
            <RotateCw className="h-4 w-4 text-amber-300 shrink-0" />
            Xoay ngang điện thoại để xem bàn đấu sắc nét nhất!
          </span>
          <button
            type="button"
            onClick={() => setDismissPortraitHint(true)}
            className="rounded bg-stone-800 px-2 py-0.5 text-[10px] font-bold text-stone-300"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Viewport-Adaptive Stage Container (auto-scales smoothly on Laptops & Landscape Mobile with 0 overlap!) */}
      <div
        className={`relative flex flex-col overflow-hidden ${
          useScaledStage ? "h-[820px] w-[1440px] shrink-0" : "h-full w-full"
        }`}
        style={
          useScaledStage
            ? {
                transform: `scale(${viewportFit.scale})`,
                transformOrigin: "center center",
              }
            : undefined
        }
      >

      {/* TOP BAR */}
      <header className="relative z-20 flex shrink-0 items-center justify-between px-4 py-2">
        <div className="flex items-center gap-2">
          <div className="rounded-lg border border-amber-400/30 bg-black/55 px-3 py-1.5 text-xs backdrop-blur-sm">
            <span className="font-black text-amber-300">{room.name}</span>
            <span className="mx-2 text-stone-500">|</span>
            <span className="font-mono text-stone-200">{room.id}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 1800);
              }}
              className="ml-2 inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/35"
            >
              <Copy className="h-3 w-3" />
              {copiedCode ? "Đã copy" : "Mời"}
            </button>
          </div>
          <span className="rounded-lg border border-stone-700/70 bg-black/50 px-2.5 py-1.5 text-xs font-bold text-stone-200">
            Vòng {gameView.round} · {gameView.config.mode === "guozhan" ? "Quốc Chiến" : "Vương Triều"}
          </span>
        </div>

        <div className="relative flex items-center gap-2">
          {/* Audio Mixer Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                gameAudio.unlock();
                setAudioMenuOpen((v) => !v);
              }}
              title="Cài đặt nhạc nền & âm thanh"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold backdrop-blur-sm transition-colors ${
                audioSettings.muted
                  ? "border-stone-600/80 bg-black/55 text-stone-400 hover:bg-stone-800"
                  : "border-amber-400/50 bg-black/55 text-amber-200 hover:bg-stone-800"
              }`}
            >
              {audioSettings.muted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Âm thanh</span>
            </button>

            {audioMenuOpen && (
              <div className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-amber-500/40 bg-[#17130f]/95 p-3.5 text-xs text-stone-100 shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
                  <span className="inline-flex items-center gap-1.5 font-black text-amber-200">
                    <Music className="h-3.5 w-3.5" />
                    Âm thanh bàn chơi
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      gameAudio.updateSettings({ muted: !audioSettings.muted })
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      audioSettings.muted
                        ? "bg-red-500/25 text-red-200"
                        : "bg-emerald-500/25 text-emerald-200"
                    }`}
                  >
                    {audioSettings.muted ? "Đang tắt tiếng" : "Đang bật"}
                  </button>
                </div>

                <div className="mt-3 space-y-2.5">
                  <label className="block">
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-stone-300">Nhạc nền (BGM)</span>
                      <span className="text-amber-300">
                        {Math.round(audioSettings.bgmVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={audioSettings.bgmVolume}
                      onChange={(e) =>
                        gameAudio.updateSettings({
                          bgmVolume: Number(e.target.value),
                          muted: false,
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-stone-300">Hiệu ứng (SFX)</span>
                      <span className="text-amber-300">
                        {Math.round(audioSettings.sfxVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={audioSettings.sfxVolume}
                      onChange={(e) =>
                        gameAudio.updateSettings({
                          sfxVolume: Number(e.target.value),
                          muted: false,
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-stone-300">Giọng bài & Kỹ năng</span>
                      <span className="text-amber-300">
                        {Math.round(audioSettings.voiceVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={audioSettings.voiceVolume}
                      onChange={(e) =>
                        gameAudio.updateSettings({
                          voiceVolume: Number(e.target.value),
                          muted: false,
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </label>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-stone-300">Bản nhạc nền:</span>
                    <div className="flex gap-1">
                      {([0, 1] as const).map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => gameAudio.updateSettings({ bgmTrack: idx })}
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            audioSettings.bgmTrack === idx
                              ? "bg-amber-400 text-black"
                              : "bg-stone-800 text-stone-300 hover:bg-stone-700"
                          }`}
                        >
                          Nhạc {idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDeckOpen(true)}
            title="Xem danh sách Tướng, toàn bộ Bài đánh & bộ đếm bài live"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-black/55 px-2.5 py-1.5 text-xs font-bold text-amber-200 backdrop-blur-sm hover:bg-stone-800"
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Kho Tướng &amp; Bài</span>
          </button>

          <button
            type="button"
            onClick={() => setDebugOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold backdrop-blur-sm transition-colors ${
              gameView.config.debugMode
                ? "border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                : "border-stone-600/80 bg-black/55 text-stone-200 hover:bg-stone-800"
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Tùy chọn {gameView.config.debugMode ? "· Test" : ""}
          </button>
          <button
            type="button"
            onClick={() => setLogOpen(true)}
            title="Mở lịch sử trận đấu"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-black/60 px-3 py-1.5 text-xs font-bold text-amber-100 backdrop-blur-sm hover:bg-stone-800"
          >
            <ScrollText className="h-3.5 w-3.5 text-amber-300" />
            Lịch sử
            <span className="rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-black text-amber-300">
              {gameView.logs.length}
            </span>
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-1.5 text-xs font-bold text-red-200 backdrop-blur-sm hover:bg-red-900/60"
          >
            <LogOut className="h-3.5 w-3.5" />
            Rời
          </button>
        </div>
      </header>

      {/* MAIN ARENA (Opponents Horseshoe Arch + Fixed Center Limbo + Prompt Bar) */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-end overflow-visible px-4 pb-1.5">
        {/* Opponents Horseshoe Arch (index 0 = seat+1 on RIGHT flank -> arcing RIGHT -> TOP -> LEFT!) */}
        {(() => {
          const oppCount = orderedOpponents.length;
          const arch =
            OPPONENT_ARCH_LAYOUTS[oppCount] ?? OPPONENT_ARCH_LAYOUTS[7];
          const frameSize = oppCount >= 4 ? "compact" : "normal";

          return (
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-[76px] z-10">
              {orderedOpponents.map((opp, idx) => {
                const slotPos = arch[idx] ?? { leftPct: 50, topPx: 4 };
                return (
                  <div
                    key={opp.seatIndex}
                    style={{
                      left: `${slotPos.leftPct}%`,
                      top: `${slotPos.topPx}px`,
                      transform: "translateX(-50%)",
                    }}
                    className={`pointer-events-auto absolute flex ${
                      oppCount === 1
                        ? "flex-row items-center gap-2"
                        : "flex-col items-center gap-1"
                    }`}
                  >
                    <PlayerSeatFrame
                      player={opp}
                      mode={gameView.config.mode}
                      size={frameSize}
                      hitEffect={seatHitEffects[opp.seatIndex] ?? null}
                      isActiveTurn={gameView.activeSeatIndex === opp.seatIndex}
                      isPrompted={prompt?.seatIndex === opp.seatIndex}
                      isTargetable={targetableSeats.has(opp.seatIndex)}
                      isSelectedTarget={selectedTargets.includes(opp.seatIndex)}
                      skillsDisabled={gameView.modifiers.some(
                        (m) =>
                          m.type === "disable_skills" &&
                          m.targetSeat === opp.seatIndex
                      )}
                      onSelectTarget={() => handleSeatTargetClick(opp.seatIndex)}
                      onInspect={() => setInspectedPlayer(opp)}
                    />
                    {/* Show Bot Hand Strip cleanly (beside in 1v1, tiny under-bar in multi-player) */}
                    {room.showBotHands && opp.isBot && opp.hand.length > 0 && (
                      <div
                        className={`hidden md:flex rounded-lg border border-emerald-400/40 bg-black/75 p-1 shadow-lg ${
                          oppCount === 1
                            ? "-space-x-6"
                            : "-space-x-9 scale-75 origin-top"
                        }`}
                      >
                        {opp.hand.slice(0, oppCount === 1 ? 6 : 4).map((c) => (
                          <PlayingCard
                            key={c.instanceId}
                            card={c}
                            size="sm"
                            playable={false}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* FIXED Center Limbo Zone (locked vertically in center — NEVER jumps when prompts appear/hide!) */}
        <div className="pointer-events-none absolute inset-x-0 top-[53%] z-15 flex -translate-y-1/2 items-center justify-center px-6">
          <div
            data-center-anchor
            className="pointer-events-auto flex min-h-[138px] flex-col items-center justify-center text-center"
          >
            {/* Turn Center Cards: all cards played/responded/judged/discarded this turn */}
            {(() => {
              const turnCards = (gameView.turnCenterCards ?? []).filter(
                (entry) => !activeFlightIds.includes(entry.card.instanceId)
              );
              if (turnCards.length === 0) {
                return (
                  <p className="select-none font-serif-title text-3xl font-black tracking-[0.25em] text-amber-100/15">
                    {gameView.config.mode === "guozhan"
                      ? "QUỐC CHIẾN"
                      : "VƯƠNG TRIỀU"}
                  </p>
                );
              }
              return (
                <div
                  className={`flex items-center justify-center py-1 ${
                    turnCards.length <= 5
                      ? "gap-2"
                      : turnCards.length <= 8
                        ? "-space-x-3"
                        : "-space-x-6"
                  }`}
                >
                  {turnCards.map((entry) => (
                    <div
                      key={entry.id}
                      data-center-card-anchor={entry.card.instanceId}
                    >
                      <PlayingCard
                        card={entry.card}
                        size="md"
                        playable={false}
                        isJudge={Boolean(entry.isJudge)}
                        badgeText={entry.actorName}
                        subBadgeText={
                          entry.targetNames.length > 0
                            ? `→ ${entry.targetNames.join(", ")}`
                            : entry.actionLabel
                        }
                      />
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Right-side Draw / Discard Pile Counter */}
          <div
            className={`pointer-events-auto absolute z-20 flex flex-col gap-2 ${
              orderedOpponents.length >= 3
                ? "right-[15%] top-1/2 -translate-y-1/2"
                : "right-6 top-1/2 -translate-y-1/2"
            }`}
          >
            <div
              data-draw-pile-anchor
              className="flex items-center gap-2.5 rounded-lg border border-amber-500/30 bg-black/55 px-2.5 py-1.5 backdrop-blur-sm"
            >
              <div className="relative h-12 w-9 shrink-0">
                <div className="absolute left-[3px] top-[3px] h-full w-full rounded border border-stone-500/60 bg-stone-800" />
                <div className="absolute left-[1.5px] top-[1.5px] h-full w-full rounded border border-stone-400/70 bg-stone-900" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={gameAssetUrl("card-back.webp")}
                  alt="Chồng bài rút"
                  draggable={false}
                  className="relative h-full w-full rounded border border-amber-200/70 object-cover shadow"
                />
              </div>
              <div className="text-xs">
                <p className="text-stone-400">Rút</p>
                <p className="font-black text-amber-100">{gameView.drawPileCount}</p>
              </div>
            </div>
            <button
              type="button"
              data-discard-pile-anchor
              onClick={() => setDiscardOpen(true)}
              title="Bấm để xem toàn bộ lá bài dưới chồng bài bỏ"
              className="flex items-center gap-2.5 rounded-lg border border-stone-500/55 bg-black/60 px-2.5 py-1.5 text-left backdrop-blur-sm transition-colors hover:border-amber-400/80 hover:bg-black/80 cursor-pointer"
            >
              {(() => {
                const topDiscard =
                  gameView.discardPile[gameView.discardPile.length - 1];
                if (!topDiscard) {
                  return (
                    <div className="h-12 w-9 shrink-0 rounded border border-dashed border-stone-600" />
                  );
                }
                const topDef = CARD_DEFINITIONS[topDiscard.kind];
                if (topDef.imagePath) {
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={topDef.imagePath}
                      alt={topDef.name}
                      className="h-12 w-9 shrink-0 rounded border border-amber-200/40 object-cover"
                    />
                  );
                }
                return (
                  <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded border border-amber-300/50 bg-[#dfd0af] px-0.5 text-center text-[7px] font-black leading-tight text-stone-900">
                    {topDef.name}
                  </div>
                );
              })()}
              <div className="text-xs">
                <p className="text-stone-400">Bỏ</p>
                <p className="font-black text-stone-200">
                  {gameView.discardPile.length}
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* ACTION PROMPT BAR + COUNTDOWN + CONFIRM / RECAST / CANCEL (anchored cleanly below fixed Limbo!) */}
        <div className="relative z-25 mx-auto mt-auto flex w-full max-w-3xl flex-col items-center gap-1.5 pb-2 pr-[120px]">
          {prompt && (
            <>
              <div className="w-full max-w-2xl text-center">
                <p className="text-xs sm:text-sm font-bold text-amber-100 drop-shadow">
                  {activeSkillMode
                    ? `[${activeSkillMode.skillName}]: ${activeSkillMode.description}`
                    : prompt.message}{" "}
                  <span className="ml-1 text-amber-300">
                    ⏱ {secondsLeft < 0 ? "∞" : `${secondsLeft}s`}
                  </span>
                </p>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-800/90">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 via-amber-300 to-yellow-200 transition-all duration-500"
                    style={{
                      width: `${
                        secondsLeft < 0
                          ? 100
                          : Math.min(
                              100,
                              (secondsLeft / Math.max(1, prompt.timeoutSeconds)) *
                                100
                            )
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Mulligan Opening Hand Controls (simultaneous for all players!) */}
              {prompt.type === "mulligan_hand" && yourSeatIndex >= 0 && (
                (() => {
                  const myRem = prompt.mulliganRemaining?.[yourSeatIndex] ?? 0;
                  const myReady = Boolean(prompt.mulliganReady?.[yourSeatIndex]);
                  const readyCount = gameView.players.filter((p) =>
                    Boolean(prompt.mulliganReady?.[p.seatIndex])
                  ).length;
                  return (
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {!myReady ? (
                        <>
                          <button
                            type="button"
                            disabled={myRem <= 0}
                            onClick={() =>
                              onAction({
                                type: "mulligan_hand",
                                seatIndex: yourSeatIndex,
                                action: "redraw",
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300/80 bg-gradient-to-b from-sky-400 to-sky-700 px-4 py-2 text-xs font-black text-stone-950 shadow-lg hover:from-sky-300 hover:to-sky-600 disabled:opacity-35"
                          >
                            🔀 XÀO LẠI BÀI (Còn {myRem}/{gameView.config.mulliganLimit} lần)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onAction({
                                type: "mulligan_hand",
                                seatIndex: yourSeatIndex,
                                action: "keep",
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-700 px-5 py-2 text-xs font-black text-stone-950 shadow-lg hover:from-amber-300 hover:to-amber-600"
                          >
                            <Check className="h-4 w-4" />
                            GIỮ BÀI · SẴN SÀNG
                          </button>
                        </>
                      ) : (
                        <span className="rounded-lg border border-emerald-400/50 bg-emerald-950/75 px-4 py-1.5 text-xs font-bold text-emerald-200">
                          ✓ Bạn đã giữ bài — đang chờ người chơi khác ({readyCount}/{gameView.players.length})...
                        </span>
                      )}
                    </div>
                  );
                })()
              )}

              {/* [Hỏa Công] Visual preview of target's opened card while choosing matching-suit card */}
              {prompt.type === "discard_phase" &&
                prompt.meta?.kind === "fire_attack_discard" &&
                Boolean(prompt.meta.revealedCard) && (
                  <div className="flex items-center gap-3 rounded-xl border border-orange-400/55 bg-[#1a0e0a]/95 px-4 py-2 shadow-xl">
                    <PlayingCard
                      card={prompt.meta.revealedCard as CardInstance}
                      size="sm"
                    />
                    <div className="text-left text-xs">
                      <p className="font-black text-orange-300">
                        🔥 LÁ BÀI MỤC TIÊU VỪA MỞ
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-300">
                        {isMyPrompt
                          ? "Chọn bỏ 1 lá trên tay CÙNG CHẤT để gây 1 Sát thương Hỏa, hoặc bấm HỦY để bỏ qua."
                          : "Đang chờ người dùng [Hỏa Công] quyết định bỏ bài..."}
                      </p>
                    </div>
                  </div>
                )}

              {/* Option Prompt (e.g., Turn-Start Reveal Chủ / Phó / Cả 2 / Không mở) */}
              {isMyPrompt &&
                prompt.type === "choose_option" &&
                prompt.meta?.kind !== "amazing_grace" && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {(prompt.options ?? []).map((opt) => {
                    const isNone = opt.id === "reveal_none";
                    const isBoth = opt.id === "reveal_both";
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.description}
                        onClick={() =>
                          onAction({
                            type: "choose_option",
                            seatIndex: yourSeatIndex,
                            optionId: opt.id,
                          })
                        }
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-black tracking-wide shadow-lg transition-all ${
                          isNone
                            ? "border-stone-500 bg-stone-800/90 text-stone-100 hover:bg-stone-700"
                            : isBoth
                              ? "border-emerald-300/80 bg-gradient-to-b from-emerald-400 to-emerald-700 text-stone-950 hover:from-emerald-300 hover:to-emerald-600"
                              : "border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-700 text-stone-950 hover:from-amber-300 hover:to-amber-600"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {isMyPrompt &&
                prompt.type !== "draft_generals" &&
                prompt.type !== "mulligan_hand" &&
                prompt.type !== "choose_option" && (
                <>
                  {/* Quick toggle chips for own equipped cards when [Quán Thạch Phủ] or Trigger Cost allows discarding equipment */}
                  {(prompt.type === "choose_axe_discard" ||
                    (prompt.type === "discard_phase" &&
                      (prompt.meta?.kind === "flow_pay_cost" ||
                        prompt.meta?.kind === "scroll_discard"))) &&
                    selfPlayer && (
                    (() => {
                      const equipChoices = (
                        ["weapon", "armor", "horse_minus", "horse_plus", "treasure"] as const
                      )
                        .map((s) => selfPlayer.equip[s])
                        .filter(
                          (eq): eq is NonNullable<typeof eq> =>
                            Boolean(eq) && selectableCardIds.has(eq!.instanceId)
                        );
                      if (equipChoices.length === 0) return null;
                      return (
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <span className="text-[10px] font-bold text-stone-400">
                            Hoặc chọn bỏ trang bị:
                          </span>
                          {equipChoices.map((eq) => {
                            const isSel = selectedCardIds.includes(eq.instanceId);
                            return (
                              <button
                                key={eq.instanceId}
                                type="button"
                                onClick={() => handleCardClick(eq.instanceId)}
                                className={`rounded border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                  isSel
                                    ? "border-amber-300 bg-amber-400 text-black"
                                    : "border-amber-500/40 bg-black/65 text-amber-200 hover:border-amber-300"
                                }`}
                              >
                                {CARD_DEFINITIONS[eq.kind].name}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={!canConfirm}
                      onClick={handleConfirm}
                      className="inline-flex min-w-[116px] items-center justify-center gap-1.5 rounded-lg border border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-700 px-5 py-2 text-xs font-black tracking-wide text-stone-950 shadow-lg hover:from-amber-300 hover:to-amber-600 disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <Check className="h-4 w-4" />
                      XÁC NHẬN
                    </button>

                    {/* Dedicated [Trọng Chú] Button for Thiết Tác Liên Hoàn & Tri Kỷ Tri Bỉ */}
                    {canRecastSelected && (
                      <button
                        type="button"
                        onClick={() => {
                          captureSelectedCardRects(selectedCardIds);
                          onAction({
                            type: "play_card",
                            seatIndex: yourSeatIndex,
                            cardIds: [selectedCardIds[0]],
                            targetSeats: [],
                            recast: true,
                          });
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300/80 bg-gradient-to-b from-emerald-400 to-emerald-700 px-4 py-2 text-xs font-black tracking-wide text-stone-950 shadow-lg hover:from-emerald-300 hover:to-emerald-600"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        TRỌNG CHÚ
                      </button>
                    )}

                    {(prompt.canCancel ||
                      activeSkillMode ||
                      selectedCardIds.length > 0) && (
                      <button
                        type="button"
                        onClick={handleCancel}
                        className="inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-lg border border-stone-500 bg-stone-800/90 px-4 py-2 text-xs font-black tracking-wide text-stone-100 shadow hover:bg-stone-700"
                      >
                        <X className="h-4 w-4" />
                        HỦY
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </main>

      {/* BOTTOM PLAYER DOCK — Brown bar height matches Hand Cards ONLY; Self Player Frame rises cleanly above it! */}
      <footer className="relative z-30 h-[152px] shrink-0 overflow-visible border-t border-amber-400/30 bg-gradient-to-t from-[#120d0a] via-[#1c140f]/96 to-[#241a13]/92 px-3 py-1.5 shadow-[0_-10px_30px_rgba(0,0,0,0.72)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-end justify-between gap-3">
          {/* Bottom-Left Controls: Ủy thác & Sắp xếp */}
          <div className="flex shrink-0 flex-col gap-2 pb-3 pl-2">
            {yourSeatIndex >= 0 && selfPlayer && (
              <button
                type="button"
                onClick={() => {
                  const next = !selfPlayer.isDelegated;
                  gameAudio.playSystem(next ? "trust" : "untrust");
                  onAction({
                    type: "toggle_delegate",
                    seatIndex: yourSeatIndex,
                    delegated: next,
                  });
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                  selfPlayer.isDelegated
                    ? "border-amber-300 bg-amber-500 text-black"
                    : "border-stone-600 bg-stone-800/90 text-stone-200 hover:border-amber-400"
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                {selfPlayer.isDelegated ? "Đang ủy thác" : "Ủy thác"}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setHandSortMode((m) => (m === "default" ? "type" : "default"))
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-600 bg-stone-800/90 px-3 py-1.5 text-xs font-bold text-stone-200 hover:border-amber-400"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Sắp xếp
            </button>
          </div>

          {/* Dedicated [Mộc Ngưu Lưu Mã] Stored Cards Tray (Left of Hand Fan!) */}
          {selfWoodenOxCards.length > 0 && (
            <div className="flex shrink-0 flex-col items-center rounded-xl border border-amber-400/55 bg-[#291e12]/90 px-2.5 pb-1.5 pt-1 shadow-inner">
              <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-amber-300">
                <Package className="h-3 w-3" />
                Mộc Ngưu ({selfWoodenOxCards.length}/5)
              </span>
              <div
                className={`flex items-end ${
                  selfWoodenOxCards.length <= 2 ? "gap-1" : "-space-x-5"
                }`}
              >
                {selfWoodenOxCards.map((card) => {
                  const isSel = selectedCardIds.includes(card.instanceId);
                  const canPick = selectableCardIds.has(card.instanceId);
                  return (
                    <PlayingCard
                      key={card.instanceId}
                      card={card}
                      dataCardAnchor={card.instanceId}
                      size="sm"
                      selected={isSel}
                      playable={canPick}
                      dimmed={isMyPrompt && !canPick}
                      onClick={() => handleCardClick(card.instanceId)}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Center: Hand Fan (overflow-visible so card pop-up tooltips render cleanly above cards!) */}
          <div
            data-hand-anchor
            className="flex h-[138px] flex-1 items-end justify-center overflow-visible px-2 pb-1"
          >
            {displayedHand.length === 0 ? (
              <p className="mb-10 text-xs text-stone-400">Không có lá bài trên tay</p>
            ) : (
              <div
                className={`flex items-end ${
                  displayedHand.length <= 7
                    ? "gap-1.5"
                    : displayedHand.length <= 10
                      ? "-space-x-3"
                      : displayedHand.length <= 13
                        ? "-space-x-6"
                        : "-space-x-9"
                }`}
              >
                {displayedHand.map((card) => {
                  const isSel = selectedCardIds.includes(card.instanceId);
                  const canPick = selectableCardIds.has(card.instanceId);
                  return (
                    <PlayingCard
                      key={card.instanceId}
                      card={card}
                      dataCardAnchor={card.instanceId}
                      size="md"
                      selected={isSel}
                      playable={canPick}
                      dimmed={isMyPrompt && !canPick}
                      onClick={() => handleCardClick(card.instanceId)}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: 2-Column Skill Buttons + Self PlayerSeatFrame */}
          <div className="flex shrink-0 items-end gap-3">
            {/* Skill & Reveal Dock */}
            <div className="grid w-[210px] grid-cols-2 gap-1.5 pb-1">
              {/* GuoZhan manual reveal buttons during own play phase */}
              {gameView.config.mode === "guozhan" &&
                selfPlayer?.primary &&
                !selfPlayer.primary.revealed && (
                  <button
                    type="button"
                    disabled={!isMyPrompt || prompt?.type !== "play_phase"}
                    onClick={() =>
                      onAction({
                        type: "reveal_general",
                        seatIndex: yourSeatIndex,
                        slot: "primary",
                      })
                    }
                    className="inline-flex items-center justify-center gap-1 rounded border border-amber-400/70 bg-amber-500/20 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/35 disabled:opacity-35"
                  >
                    <Eye className="h-3 w-3" />
                    Lật Chủ
                  </button>
                )}
              {gameView.config.mode === "guozhan" &&
                selfPlayer?.deputy &&
                !selfPlayer.deputy.revealed && (
                  <button
                    type="button"
                    disabled={!isMyPrompt || prompt?.type !== "play_phase"}
                    onClick={() =>
                      onAction({
                        type: "reveal_general",
                        seatIndex: yourSeatIndex,
                        slot: "deputy",
                      })
                    }
                    className="inline-flex items-center justify-center gap-1 rounded border border-sky-400/70 bg-sky-500/20 px-2 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/35 disabled:opacity-35"
                  >
                    <Eye className="h-3 w-3" />
                    Lật Phó
                  </button>
                )}

              {/* GuoZhan interactive marker buttons during own play phase */}
              {gameView.config.mode === "guozhan" &&
                isMyPrompt &&
                prompt?.type === "play_phase" &&
                selfPlayer && (
                  <>
                    {(selfPlayer.marks.am_duong_ngu ?? 0) > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onAction({
                              type: "use_marker",
                              seatIndex: yourSeatIndex,
                              marker: "am_duong_ngu",
                              optionId: "draw",
                            })
                          }
                          title="Bỏ [Âm Dương Ngư] để rút 1 lá bài"
                          className="rounded border border-emerald-400/70 bg-emerald-600/25 px-2 py-1.5 text-[10.5px] font-bold text-emerald-100 hover:bg-emerald-500/40"
                        >
                          Âm Dương (+1 lá)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAction({
                              type: "use_marker",
                              seatIndex: yourSeatIndex,
                              marker: "am_duong_ngu",
                              optionId: "hand_limit",
                            })
                          }
                          title="Bỏ [Âm Dương Ngư] để +2 giới hạn trữ bài lượt này"
                          className="rounded border border-teal-400/70 bg-teal-600/25 px-2 py-1.5 text-[10.5px] font-bold text-teal-100 hover:bg-teal-500/40"
                        >
                          Âm Dương (+2 Trữ)
                        </button>
                      </>
                    )}
                    {(selfPlayer.marks.tien_phong ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          // Automatically peek first opponent with a hidden general slot (if any)
                          let peekSeat: number | undefined;
                          let peekSlot: "primary" | "deputy" | undefined;
                          for (const opp of orderedOpponents) {
                            if (!opp.alive) continue;
                            if (opp.primary && !opp.primary.revealed && opp.primary.generalId === "hidden") {
                              peekSeat = opp.seatIndex;
                              peekSlot = "primary";
                              break;
                            }
                            if (opp.deputy && !opp.deputy.revealed && opp.deputy.generalId === "hidden") {
                              peekSeat = opp.seatIndex;
                              peekSlot = "deputy";
                              break;
                            }
                          }
                          onAction({
                            type: "use_marker",
                            seatIndex: yourSeatIndex,
                            marker: "tien_phong",
                            targetSeat: peekSeat,
                            slot: peekSlot,
                          });
                        }}
                        title="Bỏ [Tiên Phong]: rút bài lên đủ 4 lá và soi kín 1 lá tướng đang úp của đối thủ"
                        className="col-span-2 rounded border border-cyan-400/70 bg-cyan-600/25 px-2 py-1.5 text-[10.5px] font-bold text-cyan-100 hover:bg-cyan-500/40"
                      >
                        Tiên Phong (Rút đủ 4 &amp; Soi tướng)
                      </button>
                    )}
                    {(selfPlayer.marks.chau_lien ?? 0) > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onAction({
                              type: "use_marker",
                              seatIndex: yourSeatIndex,
                              marker: "chau_lien",
                              optionId: "draw",
                            })
                          }
                          title="Bỏ [Châu Liên Hợp Bích] để rút 2 lá bài"
                          className="rounded border border-amber-300/80 bg-amber-500/25 px-2 py-1.5 text-[10.5px] font-bold text-amber-100 hover:bg-amber-500/40"
                        >
                          Châu Liên (+2 lá)
                        </button>
                        {selfPlayer.hp < selfPlayer.hpMax && (
                          <button
                            type="button"
                            onClick={() =>
                              onAction({
                                type: "use_marker",
                                seatIndex: yourSeatIndex,
                                marker: "chau_lien",
                                optionId: "recover",
                              })
                            }
                            title="Bỏ [Châu Liên Hợp Bích] để hồi 1 sinh lực"
                            className="rounded border border-rose-400/80 bg-rose-500/25 px-2 py-1.5 text-[10.5px] font-bold text-rose-100 hover:bg-rose-500/40"
                          >
                            Châu Liên (+1 HP)
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}

              {/* Weapon / Treasure Built-In Active Buttons ([Trượng Bát Xà Mâu], [Mộc Ngưu Lưu Mã]) */}
              {isMyPrompt && prompt?.type === "play_phase" && (
                <>
                  {(() => {
                    const spearSpec = playViewAsSpecs.find(
                      (v) => v.skillId === "equip_serpent_spear"
                    );
                    if (!spearSpec) return null;
                    const isSel =
                      activeSkillMode?.skillId === "equip_serpent_spear";
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (isSel) {
                            setActiveSkillMode(null);
                            setSelectedCardIds([]);
                            setSelectedTargets([]);
                            return;
                          }
                          setSelectedCardIds([]);
                          setSelectedTargets([]);
                          setActiveSkillMode({
                            kind: "view_as",
                            skillId: spearSpec.skillId,
                            skillName: spearSpec.skillName,
                            asKind: spearSpec.asKind,
                            description: spearSpec.description,
                            minCards: spearSpec.minCards,
                            maxCards: spearSpec.maxCards,
                            allowedCardIds: spearSpec.allowedCardIds,
                            allowedTargets: spearSpec.allowedTargets,
                          });
                        }}
                        title={spearSpec.description}
                        className={`col-span-2 rounded border px-2 py-1.5 text-[10.5px] font-bold transition-all ${
                          isSel
                            ? "border-amber-300 bg-amber-400 text-black shadow"
                            : "border-orange-400/70 bg-orange-950/55 text-orange-100 hover:bg-orange-900/70"
                        }`}
                      >
                        ⚔ Trượng Bát Xà Mâu (2 lá → Sát)
                      </button>
                    );
                  })()}

                  {woodenOxMeta?.usable && selfPlayer && (
                    <button
                      type="button"
                      onClick={() => {
                        const isSel = activeSkillMode?.kind === "wooden_ox";
                        if (isSel) {
                          setActiveSkillMode(null);
                          setSelectedCardIds([]);
                          setSelectedTargets([]);
                          return;
                        }
                        setSelectedCardIds([]);
                        setSelectedTargets([]);
                        setActiveSkillMode({
                          kind: "wooden_ox",
                          skillId: "equip_wooden_ox",
                          skillName: "Mộc Ngưu Lưu Mã",
                          description:
                            "Chọn 1 lá bài trên tay để đặt dưới Mộc Ngưu (có thể chọn thêm 1 người chơi có ô Bảo vật trống để chuyển Mộc Ngưu sang, hoặc bấm XÁC NHẬN luôn để giữ lại).",
                          minCards: 1,
                          maxCards: 1,
                          allowedCardIds: selfPlayer.hand.map((c) => c.instanceId),
                          allowedTargets: woodenOxMeta.transferableSeats,
                        });
                      }}
                      title="Đặt 1 lá trên tay xuống dưới Mộc Ngưu Lưu Mã (và tùy chọn chuyển cho người chơi khác)"
                      className={`col-span-2 rounded border px-2 py-1.5 text-[10.5px] font-bold transition-all ${
                        activeSkillMode?.kind === "wooden_ox"
                          ? "border-amber-300 bg-amber-400 text-black shadow"
                          : "border-amber-400/70 bg-amber-950/60 text-amber-100 hover:bg-amber-900/75"
                      }`}
                    >
                      📦 Cất bài Mộc Ngưu ({woodenOxMeta.storedCount}/5)
                    </button>
                  )}
                </>
              )}

              {allOwnSkills.map((sk) => {
                const viewAsSpec = playViewAsSpecs.find(
                  (v) => v.skillId === sk.id
                );
                const activeMeta = activeSkills.find(
                  (a) => a.skillId === sk.id
                );
                const isInteractive =
                  isMyPrompt &&
                  prompt?.type === "play_phase" &&
                  (Boolean(viewAsSpec) || Boolean(activeMeta?.usable));
                const isSelectedSkill = activeSkillMode?.skillId === sk.id;
                const tags = sk.tags ?? [];
                const isSwitch = tags.some((t) =>
                  t.toLowerCase().includes("chuyển hoán")
                );
                const isLimited = tags.some(
                  (t) =>
                    t.toLowerCase().includes("hạn định") ||
                    t.toLowerCase().includes("giác tỉnh")
                );
                const limitedUsed =
                  isLimited && (selfPlayer?.skillUsesThisGame?.[sk.id] ?? 0) >= 1;
                const switchState =
                  selfPlayer?.skillSwitchStates?.[sk.id] === "yin" ? "yin" : "yang";

                return (
                  <button
                    key={sk.id}
                    type="button"
                    title={`${sk.description}${tags.length ? ` [${tags.join(" · ")}]` : ""}`}
                    disabled={!isInteractive}
                    onClick={() => {
                      if (isSelectedSkill) {
                        setActiveSkillMode(null);
                        setSelectedCardIds([]);
                        setSelectedTargets([]);
                        return;
                      }
                      if (viewAsSpec) {
                        setSelectedCardIds([]);
                        setSelectedTargets([]);
                        setActiveSkillMode({
                          kind: "view_as",
                          skillId: viewAsSpec.skillId,
                          skillName: viewAsSpec.skillName,
                          asKind: viewAsSpec.asKind,
                          description: viewAsSpec.description,
                          minCards: viewAsSpec.minCards,
                          maxCards: viewAsSpec.maxCards,
                          allowedCardIds: viewAsSpec.allowedCardIds,
                          allowedTargets: viewAsSpec.allowedTargets,
                        });
                      } else if (activeMeta?.usable) {
                        setSelectedCardIds([]);
                        setSelectedTargets([]);
                        setActiveSkillMode({
                          kind: "active",
                          skillId: activeMeta.skillId,
                          skillName: activeMeta.skillName,
                          description: activeMeta.description,
                          minCards: activeMeta.discardCount,
                          maxCards: activeMeta.maxCards ?? activeMeta.discardCount,
                          allowedCardIds: activeMeta.allowedCardIds,
                          allowedTargets: activeMeta.allowedTargetSeats,
                        });
                      }
                    }}
                    className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 text-[11px] font-bold transition-all ${
                      limitedUsed
                        ? "border-stone-800 bg-stone-950/75 text-stone-600 line-through cursor-not-allowed"
                        : isSelectedSkill
                          ? "border-amber-300 bg-amber-400 text-black shadow"
                          : isInteractive
                            ? "border-amber-400/60 bg-[#3a2a19] text-amber-100 hover:bg-[#4e3821] cursor-pointer"
                            : "border-stone-700/80 bg-stone-900/75 text-stone-400 cursor-default"
                    }`}
                  >
                    <span className="truncate">{sk.name}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {isSwitch && (
                        <span
                          className={`rounded px-1 text-[9px] font-black ${
                            switchState === "yang"
                              ? "bg-amber-400/25 text-amber-200"
                              : "bg-indigo-400/30 text-indigo-200"
                          }`}
                        >
                          {switchState === "yang" ? "Dương" : "Âm"}
                        </span>
                      )}
                      {limitedUsed ? (
                        <span className="rounded bg-stone-800 px-1 text-[9px] text-stone-400">
                          Hết
                        </span>
                      ) : (
                        <Info className="h-3 w-3 shrink-0 opacity-70" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Self Player Frame (rises cleanly above the compact brown dock!) + Separate END TURN button right above it */}
            {selfPlayer && (
              <div className="relative flex flex-col items-end">
                {isMyPrompt && prompt?.type === "play_phase" && (
                  <button
                    type="button"
                    onClick={() =>
                      onAction({
                        type: "end_play_phase",
                        seatIndex: yourSeatIndex,
                      })
                    }
                    className={`mb-2 inline-flex min-w-[138px] items-center justify-center rounded-lg border border-amber-300/80 bg-gradient-to-b from-[#7a5d22] to-[#423010] px-4 py-2 text-xs font-black tracking-wide text-amber-100 shadow-[0_6px_20px_rgba(0,0,0,0.75)] hover:from-[#96732b] hover:to-[#594115] ${
                      selfPlayer.judge.length > 0 ? "mb-9" : ""
                    }`}
                  >
                    KẾT THÚC LƯỢT
                  </button>
                )}
                <PlayerSeatFrame
                  player={selfPlayer}
                  mode={gameView.config.mode}
                  isSelf
                  size="self"
                  handLimit={selfHandLimit}
                  hitEffect={seatHitEffects[selfSeat] ?? null}
                  isActiveTurn={gameView.activeSeatIndex === selfSeat}
                  isPrompted={prompt?.seatIndex === selfSeat}
                  isTargetable={targetableSeats.has(selfSeat)}
                  isSelectedTarget={selectedTargets.includes(selfSeat)}
                  skillsDisabled={gameView.modifiers.some(
                    (m) =>
                      m.type === "disable_skills" && m.targetSeat === selfSeat
                  )}
                  onSelectTarget={() => handleSeatTargetClick(selfSeat)}
                  onInspect={() => setInspectedPlayer(selfPlayer)}
                />
              </div>
            )}
          </div>
        </div>
      </footer>
      </div>{/* End Viewport-Adaptive Stage Container */}

      {/* [Ngũ Cốc Phong Đăng] Collapsible Modal (above hand dock so [Vô Giải Khả Kích] remains clickable!) */}
      {amazingGraceOverlay && (
        <AmazingGraceModal
          entries={amazingGraceOverlay.entries}
          pickerPlayer={amazingGraceOverlay.pickerPlayer}
          isMyPick={amazingGraceOverlay.isMyPick}
          isNullifyWindow={amazingGraceOverlay.isNullifyWindow}
          isMyNullify={amazingGraceOverlay.isMyNullify}
          secondsLeft={secondsLeft}
          onPickCard={(cardId) =>
            onAction({
              type: "choose_option",
              seatIndex: yourSeatIndex,
              optionId: `ag_pick_${cardId}`,
            })
          }
        />
      )}

      {/* DRAFT MODAL */}
      {prompt?.type === "draft_generals" && yourSeatIndex >= 0 && (
        <GeneralDraftModal
          mode={gameView.config.mode}
          pool={prompt.draftPools?.[yourSeatIndex] ?? gameView.generalCatalog}
          allCatalog={gameView.generalCatalog}
          debugMode={gameView.config.debugMode}
          secondsLeft={secondsLeft}
          alreadySubmitted={Boolean(prompt.draftSelections?.[yourSeatIndex])}
          onSubmit={(primaryId, deputyId) =>
            onAction({
              type: "submit_draft",
              seatIndex: yourSeatIndex,
              primaryId,
              deputyId,
            })
          }
        />
      )}

      {/* SCRY MODAL (Quan Tinh) */}
      {isMyPrompt && prompt?.type === "scry_cards" && prompt.scryCards && (
        <ScryModal
          message={prompt.message}
          cards={prompt.scryCards}
          onSubmit={(topCardIds, bottomCardIds) =>
            onAction({
              type: "submit_scry",
              seatIndex: yourSeatIndex,
              topCardIds,
              bottomCardIds,
            })
          }
        />
      )}

      {/* DISMANTLE / SNATCH MODAL (Quá Hà Sách Kiều / Thuận Thủ Khiên Dương) */}
      {isMyPrompt && prompt?.type === "choose_dismantle_card" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-amber-400/50 bg-[#1a130e] p-5 shadow-2xl">
            <h3 className="text-base font-black text-amber-200">
              {prompt.meta?.mode === "obtain"
                ? "[Thuận Thủ Khiên Dương] — Chọn 1 lá bài để thu lấy"
                : "[Quá Hà Sách Kiều] — Chọn 1 lá bài để bỏ"}
            </h3>
            <p className="mt-1 text-xs text-stone-300">{prompt.message}</p>

            {(prompt.dismantleHandCount ?? 0) > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold text-stone-300">
                  Bài trên tay ({prompt.dismantleHandCount} lá — úp mặt):
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: prompt.dismantleHandCount ?? 0 }).map(
                    (_, idx) => (
                      <CardBack
                        key={idx}
                        size="sm"
                        label={`#${idx + 1}`}
                        onClick={() =>
                          onAction({
                            type: "choose_dismantle",
                            seatIndex: yourSeatIndex,
                            zone: "hand",
                            handIndex: idx,
                          })
                        }
                      />
                    )
                  )}
                </div>
              </div>
            )}

            {(prompt.dismantleEquipSlots?.length ?? 0) > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold text-stone-300">
                  Khu vực Trang bị:
                </p>
                <div className="flex flex-wrap gap-2">
                  {prompt.dismantleEquipSlots!.map(({ slot, card }) => (
                    <PlayingCard
                      key={card.instanceId}
                      card={card}
                      size="sm"
                      onClick={() =>
                        onAction({
                          type: "choose_dismantle",
                          seatIndex: yourSeatIndex,
                          zone: "equip",
                          equipSlot: slot,
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PLAYER INSPECT MODAL ((i) button on any PlayerSeatFrame) */}
      {inspectedPlayer && (
        <div
          onClick={() => setInspectedPlayer(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-amber-400/40 bg-[#1a1410] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
              <div>
                <h3 className="text-base font-black text-amber-200">
                  Ghế {inspectedPlayer.seatIndex + 1} · {inspectedPlayer.displayName}
                </h3>
                <p className="text-xs text-stone-400">
                  Thế lực: {FACTION_LABELS[inspectedPlayer.faction]} · Sinh lực:{" "}
                  {inspectedPlayer.hp}/{inspectedPlayer.hpMax} · Bài trên tay:{" "}
                  {inspectedPlayer.handCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedPlayer(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              {[
                { label: "Chủ tướng", slot: inspectedPlayer.primary },
                ...(gameView.config.mode === "guozhan"
                  ? [{ label: "Phó tướng", slot: inspectedPlayer.deputy }]
                  : []),
              ].map(({ label, slot }) => (
                <div
                  key={label}
                  className="rounded-xl border border-stone-800 bg-black/35 p-3"
                >
                  <p className="font-bold text-amber-300">
                    {label}:{" "}
                    {slot &&
                    slot.generalId !== "hidden" &&
                    (slot.revealed ||
                      inspectedPlayer.seatIndex === yourSeatIndex ||
                      slot.generalId !== "hidden")
                      ? `${slot.name} (${slot.hp}♥)`
                      : "Chưa lộ mặt"}
                  </p>
                  {slot && slot.generalId !== "hidden" ? (
                    <div className="mt-2 space-y-1.5">
                      {slot.skillsMeta.map((s) => (
                        <div key={s.id}>
                          <span className="font-bold text-amber-200">
                            【{s.name}】
                          </span>{" "}
                          <span className="text-stone-200">{s.description}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-stone-500">
                      Thông tin kỹ năng ẩn cho đến khi tướng này được lật mở.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VICTORY OVERLAY */}
      {gameView.status === "finished" && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/60 bg-[#1a130e] p-6 text-center shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Trận đấu kết thúc
            </p>
            <h2 className="mt-1 text-2xl font-black text-amber-200">
              {gameView.winnerFaction
                ? `Thế lực ${FACTION_LABELS[gameView.winnerFaction]} Chiến Thắng!`
                : "Kết Thúc Ván Đấu"}
            </h2>
            <p className="mt-2 text-xs text-stone-300">
              Người thắng:{" "}
              {gameView.winnerSeats
                .map((s) => gameView.players[s]?.displayName)
                .filter(Boolean)
                .join(", ")}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              {isHost && (
                <button
                  type="button"
                  onClick={onResetMatch}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-5 py-2 text-xs font-black text-black hover:bg-amber-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  Chơi ván mới
                </button>
              )}
              <button
                type="button"
                onClick={onExportReplay}
                className="rounded-lg border border-amber-400/50 bg-stone-900 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-stone-800"
              >
                Tải Replay JSON
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="rounded-lg border border-stone-600 bg-stone-800 px-4 py-2 text-xs font-bold text-stone-200 hover:bg-stone-700"
              >
                Về sảnh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CARD FLIGHT, TARGET BEAMS & IMPACT POPUP LAYER */}
      <CardFlightLayer
        visualEvents={gameView.visualEvents ?? []}
        viewerSeat={yourSeatIndex}
        lastPlayedCardRectRef={lastPlayedCardRectRef}
        centerCardRectsRef={centerCardRectsRef}
        onSeatHitEffect={handleSeatHitEffect}
        onActiveFlightCardsChange={setActiveFlightIds}
      />

      {/* DRAWERS & ENCYCLOPEDIA / DISCARD MODALS */}
      <PlayingDeckModal
        open={deckOpen}
        onClose={() => setDeckOpen(false)}
        gameView={gameView}
        isAdmin={isAdmin}
      />
      <DiscardPileModal
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        discardPile={gameView.discardPile}
      />
      <EventStackLog
        gameView={gameView}
        open={logOpen}
        onClose={() => setLogOpen(false)}
      />
      <TestSandboxDrawer
        open={debugOpen}
        onClose={() => setDebugOpen(false)}
        gameView={gameView}
        isHost={isHost}
        showBotHands={room.showBotHands}
        onToggleShowBotHands={onToggleShowBotHands}
        onDebugAction={onAction}
        onResetMatch={onResetMatch}
        onExportReplay={onExportReplay}
        onLoadReplay={onLoadReplay}
      />
    </div>
  );
}
