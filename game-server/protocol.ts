import type {
  ClientGameView,
  GameAction,
  GameMode,
  GeneralVariant,
  ReplayBundle,
} from "../src/game-engine";

export interface RoomSeatInfo {
  seatIndex: number;
  playerId: string;
  displayName: string;
  avatarUrl?: string | null;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface RoomSummary {
  id: string;
  name: string;
  mode: GameMode;
  maxSeats: number;
  humanCount: number;
  botCount: number;
  status: "waiting" | "drafting" | "playing" | "finished";
  debugMode: boolean;
  mulliganLimit: number;
  hostName: string;
}

export interface RoomSnapshot {
  id: string;
  name: string;
  mode: GameMode;
  maxSeats: number;
  status: "waiting" | "drafting" | "playing" | "finished";
  debugMode: boolean;
  mulliganLimit: number;
  draftTimeoutSeconds: number;
  turnTimeoutSeconds: number;
  responseTimeoutSeconds: number;
  showBotHands: boolean;
  hostPlayerId: string;
  seats: RoomSeatInfo[];
  promptDeadlineMs: number | null;
  serverNowMs?: number;
  generalCatalog: GeneralVariant[];
}

export type ClientToServerMessage =
  | { type: "list_rooms" }
  | {
      type: "create_room";
      playerId: string;
      displayName: string;
      avatarUrl?: string | null;
      roomName: string;
      mode: GameMode;
      maxSeats: number;
      debugMode: boolean;
      mulliganLimit?: number;
      draftTimeoutSeconds?: number;
      turnTimeoutSeconds?: number;
      responseTimeoutSeconds?: number;
    }
  | {
      type: "join_room";
      roomId: string;
      playerId: string;
      displayName: string;
      avatarUrl?: string | null;
    }
  | { type: "leave_room"; roomId: string; playerId: string }
  | { type: "add_bot"; roomId: string; playerId: string }
  | { type: "remove_bot"; roomId: string; playerId: string; seatIndex: number }
  | {
      type: "update_room_settings";
      roomId: string;
      playerId: string;
      mode?: GameMode;
      maxSeats?: number;
      debugMode?: boolean;
      mulliganLimit?: number;
      draftTimeoutSeconds?: number;
      turnTimeoutSeconds?: number;
      responseTimeoutSeconds?: number;
      showBotHands?: boolean;
    }
  | {
      type: "start_match";
      roomId: string;
      playerId: string;
      seed?: number;
      presetGenerals?: Record<
        number,
        { primaryId: string; deputyId: string | null; reveal?: boolean }
      >;
    }
  | { type: "reset_match"; roomId: string; playerId: string; seed?: number }
  | {
      type: "game_action";
      roomId: string;
      playerId: string;
      action: GameAction;
    }
  | { type: "request_replay_export"; roomId: string; playerId: string }
  | {
      type: "load_replay";
      roomId: string;
      playerId: string;
      bundle: ReplayBundle;
    };

export type ServerToClientMessage =
  | { type: "room_list"; rooms: RoomSummary[] }
  | {
      type: "room_state";
      room: RoomSnapshot;
      gameView: ClientGameView | null;
      yourSeatIndex: number;
    }
  | { type: "replay_export"; bundle: ReplayBundle }
  | { type: "error"; message: string };
