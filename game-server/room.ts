import crypto from "crypto";
import type { WebSocket } from "ws";
import {
  applyAction,
  chooseBotAction,
  createMatch,
  exportReplayBundle,
  replayFromBundle,
  sanitizeStateForSeat,
  type CardInstance,
  type CreateMatchOptions,
  type GameAction,
  type GameMode,
  type GameState,
  type GeneralVariant,
  type ReplayBundle,
  type SkillRegistry,
} from "../src/game-engine";
import {
  getActiveCustomDeck,
  getActiveSkillRegistry,
} from "./archive-loader";
import type {
  RoomSeatInfo,
  RoomSnapshot,
  RoomSummary,
  ServerToClientMessage,
} from "./protocol";

const BOT_NAMES = [
  "Tư Mã Bot",
  "Gia Cát Bot",
  "Chu Du Bot",
  "Lữ Bố Bot",
  "Tuân Úc Bot",
  "Bàng Thống Bot",
  "Lục Kháng Bot",
  "Giả Hủ Bot",
];

function clampTimeout(val: number | undefined, fallback: number): number {
  if (val === undefined || !Number.isFinite(val)) return fallback;
  const n = Math.floor(val);
  if (n <= 0) return 0;
  return Math.max(5, Math.min(600, n));
}

export class GameRoom {
  readonly id: string;
  name: string;
  mode: GameMode;
  maxSeats: number;
  debugMode: boolean;
  mulliganLimit: number;
  draftTimeoutSeconds: number;
  turnTimeoutSeconds: number;
  responseTimeoutSeconds: number;
  showBotHands = false;
  hostPlayerId: string;
  seats: RoomSeatInfo[] = [];
  generalCatalog: GeneralVariant[];
  skillRegistry: SkillRegistry;
  customDeck: CardInstance[];

  state: GameState | null = null;
  initialMatchOptions: CreateMatchOptions | null = null;
  promptDeadlineMs: number | null = null;

  private readonly socketsByPlayer = new Map<string, WebSocket>();
  private botTimer: NodeJS.Timeout | null = null;
  private promptTimer: NodeJS.Timeout | null = null;
  private botSeq = 0;

  constructor(params: {
    id: string;
    name: string;
    mode: GameMode;
    maxSeats: number;
    debugMode: boolean;
    mulliganLimit?: number;
    draftTimeoutSeconds?: number;
    turnTimeoutSeconds?: number;
    responseTimeoutSeconds?: number;
    host: { playerId: string; displayName: string; avatarUrl?: string | null };
    generalCatalog: GeneralVariant[];
  }) {
    this.id = params.id;
    this.name = params.name;
    this.mode = params.mode;
    this.maxSeats = Math.max(2, Math.min(8, params.maxSeats));
    this.debugMode = params.debugMode;
    this.mulliganLimit = Math.max(0, Math.min(5, params.mulliganLimit ?? 1));
    this.draftTimeoutSeconds = clampTimeout(params.draftTimeoutSeconds, 120);
    this.turnTimeoutSeconds = clampTimeout(params.turnTimeoutSeconds, 60);
    this.responseTimeoutSeconds = clampTimeout(params.responseTimeoutSeconds, 30);
    this.hostPlayerId = params.host.playerId;
    this.generalCatalog = params.generalCatalog;
    this.skillRegistry = getActiveSkillRegistry();
    this.customDeck = getActiveCustomDeck();

    this.seats.push({
      seatIndex: 0,
      playerId: params.host.playerId,
      displayName: params.host.displayName,
      avatarUrl: params.host.avatarUrl ?? null,
      isBot: false,
      connected: true,
      isHost: true,
    });
  }

  get status(): RoomSummary["status"] {
    if (!this.state) return "waiting";
    return this.state.status === "lobby" ? "waiting" : this.state.status;
  }

  getSummary(): RoomSummary {
    const host = this.seats.find((s) => s.playerId === this.hostPlayerId);
    return {
      id: this.id,
      name: this.name,
      mode: this.mode,
      maxSeats: this.maxSeats,
      humanCount: this.seats.filter((s) => !s.isBot).length,
      botCount: this.seats.filter((s) => s.isBot).length,
      status: this.status,
      debugMode: this.debugMode,
      mulliganLimit: this.mulliganLimit,
      hostName: host?.displayName ?? "Chủ phòng",
    };
  }

  getSnapshot(): RoomSnapshot {
    return {
      id: this.id,
      name: this.name,
      mode: this.mode,
      maxSeats: this.maxSeats,
      status: this.status,
      debugMode: this.debugMode,
      mulliganLimit: this.mulliganLimit,
      draftTimeoutSeconds: this.draftTimeoutSeconds,
      turnTimeoutSeconds: this.turnTimeoutSeconds,
      responseTimeoutSeconds: this.responseTimeoutSeconds,
      showBotHands: this.showBotHands,
      hostPlayerId: this.hostPlayerId,
      seats: this.seats.map((s) => ({ ...s })),
      promptDeadlineMs: this.promptDeadlineMs,
      serverNowMs: Date.now(),
      generalCatalog: this.generalCatalog,
    };
  }

  attachSocket(playerId: string, ws: WebSocket): void {
    this.socketsByPlayer.set(playerId, ws);
    const seat = this.seats.find((s) => s.playerId === playerId);
    if (seat) {
      seat.connected = true;
    }
  }

  detachSocket(playerId: string, ws: WebSocket): void {
    if (this.socketsByPlayer.get(playerId) === ws) {
      this.socketsByPlayer.delete(playerId);
      const seat = this.seats.find((s) => s.playerId === playerId);
      if (seat) seat.connected = false;
      this.broadcastState();
    }
  }

  isEmptyOfConnectedHumans(): boolean {
    return !this.seats.some((s) => !s.isBot && s.connected);
  }

  joinPlayer(
    player: { playerId: string; displayName: string; avatarUrl?: string | null },
    ws: WebSocket
  ): { ok: boolean; error?: string } {
    const existing = this.seats.find((s) => s.playerId === player.playerId);
    if (existing) {
      existing.displayName = player.displayName;
      existing.avatarUrl = player.avatarUrl ?? existing.avatarUrl;
      existing.connected = true;
      this.attachSocket(player.playerId, ws);
      this.broadcastState();
      return { ok: true };
    }

    if (this.state && this.state.status !== "finished") {
      // Allow joining as spectator
      this.attachSocket(player.playerId, ws);
      this.sendStateTo(player.playerId, ws);
      return { ok: true };
    }

    if (this.seats.length >= this.maxSeats) {
      return { ok: false, error: "Phòng đã đủ người." };
    }

    this.seats.push({
      seatIndex: this.seats.length,
      playerId: player.playerId,
      displayName: player.displayName,
      avatarUrl: player.avatarUrl ?? null,
      isBot: false,
      connected: true,
      isHost: false,
    });
    this.attachSocket(player.playerId, ws);
    this.broadcastState();
    return { ok: true };
  }

  leavePlayer(playerId: string): void {
    this.socketsByPlayer.delete(playerId);
    if (!this.state || this.state.status === "finished") {
      this.seats = this.seats.filter((s) => s.playerId !== playerId);
      this.reindexSeats();
      if (this.hostPlayerId === playerId) {
        const nextHuman = this.seats.find((s) => !s.isBot);
        if (nextHuman) {
          this.hostPlayerId = nextHuman.playerId;
          nextHuman.isHost = true;
        }
      }
    } else {
      const seat = this.seats.find((s) => s.playerId === playerId);
      if (seat) {
        seat.connected = false;
        // Delegate disconnected player to Bot so match doesn't stall
        const res = applyAction(this.state, {
          type: "toggle_delegate",
          seatIndex: seat.seatIndex,
          delegated: true,
        });
        if (res.ok) this.state = res.state;
        this.scheduleAutomation();
      }
    }
    this.broadcastState();
  }

  addBot(requesterId: string): { ok: boolean; error?: string } {
    if (requesterId !== this.hostPlayerId) {
      return { ok: false, error: "Chỉ chủ phòng mới có thể thêm Bot AI." };
    }
    if (this.state && this.state.status !== "finished") {
      return { ok: false, error: "Không thể thêm Bot khi trận đang diễn ra." };
    }
    if (this.seats.length >= this.maxSeats) {
      return { ok: false, error: "Đã đạt số ghế tối đa của phòng." };
    }
    this.botSeq += 1;
    const name = BOT_NAMES[(this.botSeq - 1) % BOT_NAMES.length];
    this.seats.push({
      seatIndex: this.seats.length,
      playerId: `bot_${this.id}_${this.botSeq}`,
      displayName: `${name} #${this.botSeq}`,
      avatarUrl: null,
      isBot: true,
      connected: true,
      isHost: false,
    });
    this.broadcastState();
    return { ok: true };
  }

  removeBot(
    requesterId: string,
    seatIndex: number
  ): { ok: boolean; error?: string } {
    if (requesterId !== this.hostPlayerId) {
      return { ok: false, error: "Chỉ chủ phòng mới có thể xóa Bot AI." };
    }
    if (this.state && this.state.status !== "finished") {
      return { ok: false, error: "Không thể xóa Bot khi trận đang diễn ra." };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.isBot) {
      return { ok: false, error: "Ghế này không phải Bot AI." };
    }
    this.seats.splice(seatIndex, 1);
    this.reindexSeats();
    this.broadcastState();
    return { ok: true };
  }

  updateSettings(
    requesterId: string,
    patch: {
      mode?: GameMode;
      maxSeats?: number;
      debugMode?: boolean;
      mulliganLimit?: number;
      draftTimeoutSeconds?: number;
      turnTimeoutSeconds?: number;
      responseTimeoutSeconds?: number;
      showBotHands?: boolean;
    }
  ): { ok: boolean; error?: string } {
    if (requesterId !== this.hostPlayerId) {
      return { ok: false, error: "Chỉ chủ phòng mới đổi được cài đặt." };
    }
    if (patch.showBotHands !== undefined) {
      this.showBotHands = patch.showBotHands;
    }
    if (!this.state || this.state.status === "finished") {
      if (patch.mode) this.mode = patch.mode;
      if (patch.maxSeats !== undefined) {
        this.maxSeats = Math.max(
          Math.max(2, this.seats.length),
          Math.min(8, patch.maxSeats)
        );
      }
      if (patch.debugMode !== undefined) this.debugMode = patch.debugMode;
      if (patch.mulliganLimit !== undefined) {
        this.mulliganLimit = Math.max(0, Math.min(5, Math.floor(patch.mulliganLimit)));
      }
      if (patch.draftTimeoutSeconds !== undefined) {
        this.draftTimeoutSeconds = clampTimeout(patch.draftTimeoutSeconds, 120);
      }
      if (patch.turnTimeoutSeconds !== undefined) {
        this.turnTimeoutSeconds = clampTimeout(patch.turnTimeoutSeconds, 60);
      }
      if (patch.responseTimeoutSeconds !== undefined) {
        this.responseTimeoutSeconds = clampTimeout(patch.responseTimeoutSeconds, 30);
      }
    }
    this.broadcastState();
    return { ok: true };
  }

  refreshStudioAssets(catalog: GeneralVariant[]): void {
    this.generalCatalog = catalog;
    this.skillRegistry = getActiveSkillRegistry();
    this.customDeck = getActiveCustomDeck();
    if (!this.state || this.state.status === "finished") {
      this.broadcastState();
    }
  }

  startMatch(
    requesterId: string,
    opts?: {
      seed?: number;
      presetGenerals?: Record<
        number,
        { primaryId: string; deputyId: string | null; reveal?: boolean }
      >;
    }
  ): { ok: boolean; error?: string } {
    if (requesterId !== this.hostPlayerId) {
      return { ok: false, error: "Chỉ chủ phòng mới có thể bắt đầu trận." };
    }
    if (this.seats.length < 2) {
      return {
        ok: false,
        error: "Cần ít nhất 2 ghế (bạn có thể bấm + Thêm Bot AI để test ngay).",
      };
    }

    this.clearTimers();

    // Randomize seat order at match start (not lobby join order!) unless preset debug test
    if (!opts?.presetGenerals && this.seats.length >= 2) {
      for (let i = this.seats.length - 1; i > 0; i -= 1) {
        const j = crypto.randomInt(0, i + 1);
        const tmp = this.seats[i];
        this.seats[i] = this.seats[j];
        this.seats[j] = tmp;
      }
      this.reindexSeats();
    }

    const matchOptions: CreateMatchOptions = {
      id: `${this.id}_${Date.now()}`,
      config: {
        mode: this.mode,
        seatCount: this.seats.length,
        seed: opts?.seed ?? crypto.randomInt(1, 2_000_000_000),
        debugMode: this.debugMode,
        draftPoolSize: 7,
        mulliganLimit: this.mulliganLimit,
        draftTimeoutSeconds: this.draftTimeoutSeconds,
        turnTimeoutSeconds: this.turnTimeoutSeconds,
        responseTimeoutSeconds: this.responseTimeoutSeconds,
      },
      seats: this.seats.map((s) => ({
        playerId: s.playerId,
        displayName: s.displayName,
        avatarUrl: s.avatarUrl,
        isBot: s.isBot,
      })),
      generalCatalog: this.generalCatalog,
      customDeck: this.customDeck,
      presetGenerals: opts?.presetGenerals,
    };

    this.initialMatchOptions = matchOptions;
    this.skillRegistry = getActiveSkillRegistry();
    this.state = createMatch(matchOptions, this.skillRegistry);
    this.broadcastState();
    this.scheduleAutomation();
    return { ok: true };
  }

  handleAction(
    playerId: string,
    action: GameAction
  ): { ok: boolean; error?: string } {
    if (!this.state) {
      return { ok: false, error: "Trận đấu chưa bắt đầu." };
    }
    const seat = this.seats.find((s) => s.playerId === playerId);
    if (!seat) {
      return { ok: false, error: "Bạn đang ở chế độ khán giả." };
    }

    // Enforce seat ownership (except host running debug commands)
    const isDebug = action.type.startsWith("debug_");
    if (isDebug && playerId !== this.hostPlayerId) {
      return { ok: false, error: "Chỉ chủ phòng được dùng công cụ Test." };
    }
    if (!isDebug && action.seatIndex !== seat.seatIndex) {
      return { ok: false, error: "Không thể thao tác hộ ghế người khác." };
    }

    const res = applyAction(this.state, action, this.skillRegistry);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    this.state = res.state;
    this.broadcastState();
    this.scheduleAutomation();
    return { ok: true };
  }

  exportReplay(): ReplayBundle | null {
    if (!this.state || !this.initialMatchOptions) return null;
    return exportReplayBundle(this.state, this.initialMatchOptions);
  }

  loadReplay(
    requesterId: string,
    bundle: ReplayBundle
  ): { ok: boolean; error?: string } {
    if (requesterId !== this.hostPlayerId) {
      return { ok: false, error: "Chỉ chủ phòng mới có thể nạp Replay." };
    }
    try {
      this.clearTimers();
      const { state } = replayFromBundle(bundle, this.skillRegistry);
      this.initialMatchOptions = bundle.matchOptions;
      this.state = state;
      this.broadcastState();
      this.scheduleAutomation();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "File Replay không hợp lệ.",
      };
    }
  }

  private reindexSeats(): void {
    this.seats.forEach((s, idx) => {
      s.seatIndex = idx;
      s.isHost = s.playerId === this.hostPlayerId;
    });
  }

  private clearTimers(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.promptTimer) {
      clearTimeout(this.promptTimer);
      this.promptTimer = null;
    }
    this.promptDeadlineMs = null;
  }

  private scheduleAutomation(): void {
    this.clearTimers();
    if (!this.state || this.state.status === "finished" || !this.state.pendingPrompt) {
      return;
    }

    const prompt = this.state.pendingPrompt;

    // 1. Draft phase: immediately let all Bots pick their pair
    if (prompt.type === "draft_generals") {
      const pendingBot = this.state.players.find(
        (p) => p.isBot && !prompt.draftSelections?.[p.seatIndex]
      );
      if (pendingBot) {
        this.botTimer = setTimeout(() => {
          if (!this.state) return;
          const act = chooseBotAction(this.state, pendingBot.seatIndex, this.skillRegistry);
          if (act) {
            const res = applyAction(this.state, act, this.skillRegistry);
            if (res.ok) {
              this.state = res.state;
              this.broadcastState();
              this.scheduleAutomation();
            }
          }
        }, 250);
        return;
      }

      // Countdown for remaining human drafters
      if (prompt.timeoutSeconds <= 0) {
        this.promptDeadlineMs = null;
        this.broadcastState();
        return;
      }
      this.promptDeadlineMs = Date.now() + prompt.timeoutSeconds * 1000;
      this.broadcastState();
      this.promptTimer = setTimeout(() => {
        if (!this.state || this.state.pendingPrompt?.type !== "draft_generals") {
          return;
        }
        for (const p of this.state.players) {
          if (!this.state.pendingPrompt?.draftSelections?.[p.seatIndex]) {
            const auto = chooseBotAction(this.state, p.seatIndex, this.skillRegistry);
            if (auto) {
              const res = applyAction(this.state, auto, this.skillRegistry);
              if (res.ok) this.state = res.state;
            }
          }
        }
        this.broadcastState();
        this.scheduleAutomation();
      }, prompt.timeoutSeconds * 1000);
      return;
    }

    // 1.5 Opening hand mulligan phase: let Bots auto-ready quickly, countdown for humans
    if (prompt.type === "mulligan_hand") {
      const pendingBot = this.state.players.find(
        (p) => p.isBot && !prompt.mulliganReady?.[p.seatIndex]
      );
      if (pendingBot) {
        this.botTimer = setTimeout(() => {
          if (!this.state || this.state.pendingPrompt?.type !== "mulligan_hand") return;
          const act = chooseBotAction(this.state, pendingBot.seatIndex, this.skillRegistry);
          if (act) {
            const res = applyAction(this.state, act, this.skillRegistry);
            if (res.ok) {
              this.state = res.state;
              this.broadcastState();
              this.scheduleAutomation();
            }
          }
        }, 200);
        return;
      }

      if (prompt.timeoutSeconds <= 0) {
        this.promptDeadlineMs = null;
        this.broadcastState();
        return;
      }
      this.promptDeadlineMs = Date.now() + prompt.timeoutSeconds * 1000;
      this.broadcastState();
      this.promptTimer = setTimeout(() => {
        if (!this.state || this.state.pendingPrompt?.type !== "mulligan_hand") return;
        for (const p of this.state.players) {
          if (!this.state.pendingPrompt?.mulliganReady?.[p.seatIndex]) {
            const res = applyAction(
              this.state,
              {
                type: "mulligan_hand",
                seatIndex: p.seatIndex,
                action: "keep",
              },
              this.skillRegistry
            );
            if (res.ok) this.state = res.state;
          }
        }
        this.broadcastState();
        this.scheduleAutomation();
      }, prompt.timeoutSeconds * 1000);
      return;
    }

    // 2. Active gameplay prompt
    const promptedPlayer = this.state.players[prompt.seatIndex];
    if (!promptedPlayer) return;

    if (promptedPlayer.isBot || promptedPlayer.isDelegated) {
      this.botTimer = setTimeout(() => {
        if (!this.state || !this.state.pendingPrompt) return;
        const act = chooseBotAction(this.state, prompt.seatIndex, this.skillRegistry);
        if (act) {
          const res = applyAction(this.state, act, this.skillRegistry);
          if (res.ok) {
            this.state = res.state;
            this.broadcastState();
            this.scheduleAutomation();
          }
        }
      }, 900);
      return;
    }

    // 3. Human prompt timeout fallback
    if (prompt.timeoutSeconds <= 0) {
      this.promptDeadlineMs = null;
      this.broadcastState();
      return;
    }
    this.promptDeadlineMs = Date.now() + prompt.timeoutSeconds * 1000;
    this.broadcastState();
    this.promptTimer = setTimeout(() => {
      if (!this.state || this.state.pendingPrompt?.id !== prompt.id) return;
      const fallback = chooseBotAction(this.state, prompt.seatIndex, this.skillRegistry);
      if (fallback) {
        const res = applyAction(this.state, fallback, this.skillRegistry);
        if (res.ok) {
          this.state = res.state;
          this.broadcastState();
          this.scheduleAutomation();
        }
      }
    }, prompt.timeoutSeconds * 1000);
  }

  private send(ws: WebSocket, msg: ServerToClientMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  sendStateTo(playerId: string, ws: WebSocket): void {
    const seat = this.seats.find((s) => s.playerId === playerId);
    const viewerSeat = seat ? seat.seatIndex : -1;
    const gameView = this.state
      ? sanitizeStateForSeat(this.state, viewerSeat, {
          showBotHands: this.showBotHands,
        })
      : null;

    this.send(ws, {
      type: "room_state",
      room: this.getSnapshot(),
      gameView,
      yourSeatIndex: viewerSeat,
    });
  }

  broadcastState(): void {
    for (const [playerId, ws] of this.socketsByPlayer.entries()) {
      this.sendStateTo(playerId, ws);
    }
  }

  destroy(): void {
    this.clearTimers();
    this.socketsByPlayer.clear();
  }
}
