import type {
  ClientToServerMessage,
  ServerToClientMessage,
} from "../../game-server/protocol";
import type {
  CfResponseInit,
  CfWebSocket,
  CfWebSocketPairConstructor,
  DurableObjectStateLike,
  WorkerEnv,
} from "./cf-types";
import { loadEdgeRuntimeBundle, type EdgeRuntimeBundle } from "./edge-loader";
import { EdgeGameRoom } from "./edge-room";

declare const WebSocketPair: CfWebSocketPairConstructor;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-game-reload-secret",
};

/**
 * Cloudflare Worker Entrypoint — forwards all WebSocket & HTTP requests
 * to the singleton GameHubDO Durable Object (instant <10ms wakeup, never sleeps 15min!).
 */
const workerExport = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const hubId = env.GAME_HUB.idFromName("global-hub");
    const stub = env.GAME_HUB.get(hubId);
    return stub.fetch(request);
  },
};

export default workerExport;

/**
 * Durable Object hosting all active Sanguosha game rooms + lobby sockets.
 * Drop-in compatible with src/lib/game-client.ts!
 */
export class GameHubDO {
  private readonly env: WorkerEnv;
  private readonly rooms = new Map<string, EdgeGameRoom>();
  private readonly emptyRoomTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private readonly sockets = new Map<
    CfWebSocket,
    { playerId?: string; roomId?: string }
  >();
  private runtimeBundle: EdgeRuntimeBundle | null = null;
  private loadingPromise: Promise<EdgeRuntimeBundle> | null = null;

  constructor(_state: DurableObjectStateLike, env: WorkerEnv) {
    this.env = env;
  }

  private cancelRoomCleanup(roomId: string): void {
    const existing = this.emptyRoomTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      this.emptyRoomTimers.delete(roomId);
    }
  }

  private scheduleRoomCleanup(roomId: string, delayMs = 30_000): void {
    this.cancelRoomCleanup(roomId);
    const timer = setTimeout(() => {
      this.emptyRoomTimers.delete(roomId);
      const current = this.rooms.get(roomId);
      if (current && current.isEmptyOfConnectedHumans()) {
        current.destroy();
        this.rooms.delete(roomId);
        this.broadcastRoomList();
      }
    }, delayMs);
    this.emptyRoomTimers.set(roomId, timer);
  }

  private async ensureRuntime(force = false): Promise<EdgeRuntimeBundle> {
    if (
      !force &&
      this.runtimeBundle &&
      Date.now() - this.runtimeBundle.loadedAt < 30_000
    ) {
      return this.runtimeBundle;
    }
    if (!force && this.loadingPromise) {
      return this.loadingPromise;
    }
    this.loadingPromise = loadEdgeRuntimeBundle(this.env)
      .then((bundle) => {
        this.runtimeBundle = bundle;
        return bundle;
      })
      .finally(() => {
        this.loadingPromise = null;
      });
    return this.loadingPromise;
  }

  private generateRoomCode(): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const buf = new Uint8Array(6);
    crypto.getRandomValues(buf);
    let code = "";
    for (let i = 0; i < 6; i += 1) {
      code += chars[buf[i] % chars.length];
    }
    return this.rooms.has(code) ? this.generateRoomCode() : code;
  }

  private send(ws: CfWebSocket, msg: ServerToClientMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(msg));
      } catch {
        // ignore closed socket race
      }
    }
  }

  private broadcastRoomList(): void {
    const list = Array.from(this.rooms.values()).map((r) => r.getSummary());
    const payload = JSON.stringify({ type: "room_list", rooms: list });
    for (const ws of this.sockets.keys()) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(payload);
        } catch {
          // ignore
        }
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === "/health") {
      const bundle = await this.ensureRuntime(false);
      return new Response(
        JSON.stringify({
          ok: true,
          runtime: "cloudflare-workers-durable-objects",
          rooms: this.rooms.size,
          generals: bundle.generals.length,
          skills: bundle.registry.list().length,
          deckSize: bundle.deck.length,
        }),
        {
          status: 200,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    if (url.pathname === "/reload" && request.method === "POST") {
      const expected = this.env.GAME_RELOAD_SECRET?.trim();
      if (expected) {
        const provided = (
          request.headers.get("x-game-reload-secret") ?? ""
        ).trim();
        if (provided !== expected) {
          return new Response(
            JSON.stringify({ ok: false, error: "Unauthorized reload request" }),
            {
              status: 401,
              headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
            }
          );
        }
      }
      try {
        const bundle = await this.ensureRuntime(true);
        for (const room of this.rooms.values()) {
          room.refreshStudioAssets(
            bundle.generals,
            bundle.registry,
            bundle.deck
          );
        }
        return new Response(
          JSON.stringify({
            ok: true,
            generals: bundle.generals.length,
            skills: bundle.registry.list().length,
            deckSize: bundle.deck.length,
            warnings: bundle.warnings,
          }),
          {
            status: 200,
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          }
        );
      } catch (err) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : "Reload failed",
          }),
          {
            status: 500,
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          }
        );
      }
    }

    // Upgrade WebSocket connection
    if (request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.handleWebSocketSession(server);
      const init: CfResponseInit = { status: 101, webSocket: client };
      return new Response(null, init);
    }

    return new Response("Sanguosha Game Server (Cloudflare Workers)", {
      status: 200,
      headers: CORS_HEADERS,
    });
  }

  private handleWebSocketSession(ws: CfWebSocket): void {
    ws.accept();
    this.sockets.set(ws, {});

    ws.addEventListener("message", (event) => {
      const raw = typeof event.data === "string" ? event.data : "";
      void this.onMessage(ws, raw);
    });

    const cleanup = () => {
      const meta = this.sockets.get(ws);
      this.sockets.delete(ws);
      if (meta?.roomId && meta?.playerId) {
        const room = this.rooms.get(meta.roomId);
        if (room) {
          room.detachSocket(meta.playerId, ws);
          if (room.isEmptyOfConnectedHumans()) {
            // Keep room alive 30s so /play -> /play/[roomId] navigation and F5 reconnects succeed
            this.scheduleRoomCleanup(room.id, 30_000);
          }
        }
      }
      this.broadcastRoomList();
    };

    ws.addEventListener("close", cleanup);
    ws.addEventListener("error", cleanup);
  }

  private async onMessage(ws: CfWebSocket, raw: string): Promise<void> {
    let msg: ClientToServerMessage;
    try {
      msg = JSON.parse(raw) as ClientToServerMessage;
    } catch {
      this.send(ws, { type: "error", message: "Gói tin JSON không hợp lệ." });
      return;
    }

    const meta = this.sockets.get(ws) ?? {};

    switch (msg.type) {
      case "list_rooms": {
        this.send(ws, {
          type: "room_list",
          rooms: Array.from(this.rooms.values()).map((r) => r.getSummary()),
        });
        break;
      }

      case "create_room": {
        const bundle = await this.ensureRuntime(false);
        const roomId = this.generateRoomCode();
        const room = new EdgeGameRoom({
          id: roomId,
          name: msg.roomName.trim() || `Bàn Quốc Chiến ${roomId}`,
          mode: msg.mode,
          maxSeats: msg.maxSeats,
          debugMode: msg.debugMode,
          mulliganLimit: msg.mulliganLimit,
          host: {
            playerId: msg.playerId,
            displayName: msg.displayName.trim() || "Người chơi",
            avatarUrl: msg.avatarUrl,
          },
          generalCatalog: bundle.generals,
          skillRegistry: bundle.registry,
          customDeck: bundle.deck,
        });
        this.rooms.set(roomId, room);
        this.cancelRoomCleanup(roomId);
        room.attachSocket(msg.playerId, ws);
        meta.playerId = msg.playerId;
        meta.roomId = roomId;
        this.sockets.set(ws, meta);

        room.sendStateTo(msg.playerId, ws);
        this.broadcastRoomList();
        break;
      }

      case "join_room": {
        const code = msg.roomId.trim().toUpperCase();
        const room = this.rooms.get(code);
        if (!room) {
          this.send(ws, {
            type: "error",
            message: `Không tìm thấy phòng "${code}".`,
          });
          break;
        }
        const res = room.joinPlayer(
          {
            playerId: msg.playerId,
            displayName: msg.displayName.trim() || "Người chơi",
            avatarUrl: msg.avatarUrl,
          },
          ws
        );
        if (!res.ok) {
          this.send(ws, {
            type: "error",
            message: res.error ?? "Không thể vào phòng.",
          });
          break;
        }
        this.cancelRoomCleanup(code);
        meta.playerId = msg.playerId;
        meta.roomId = code;
        this.sockets.set(ws, meta);
        this.broadcastRoomList();
        break;
      }

      case "leave_room": {
        const room = this.rooms.get(msg.roomId);
        if (room) {
          room.leavePlayer(msg.playerId);
          if (room.isEmptyOfConnectedHumans()) {
            this.cancelRoomCleanup(room.id);
            room.destroy();
            this.rooms.delete(room.id);
          }
        }
        meta.roomId = undefined;
        this.sockets.set(ws, meta);
        this.broadcastRoomList();
        break;
      }

      case "add_bot": {
        const room = this.rooms.get(msg.roomId);
        if (!room) return this.send(ws, { type: "error", message: "Phòng không tồn tại." });
        const res = room.addBot(msg.playerId);
        if (!res.ok) this.send(ws, { type: "error", message: res.error ?? "Lỗi thêm Bot." });
        this.broadcastRoomList();
        break;
      }

      case "remove_bot": {
        const room = this.rooms.get(msg.roomId);
        if (!room) return this.send(ws, { type: "error", message: "Phòng không tồn tại." });
        const res = room.removeBot(msg.playerId, msg.seatIndex);
        if (!res.ok) this.send(ws, { type: "error", message: res.error ?? "Lỗi xóa Bot." });
        this.broadcastRoomList();
        break;
      }

      case "update_room_settings": {
        const room = this.rooms.get(msg.roomId);
        if (!room) return this.send(ws, { type: "error", message: "Phòng không tồn tại." });
        const res = room.updateSettings(msg.playerId, {
          mode: msg.mode,
          maxSeats: msg.maxSeats,
          debugMode: msg.debugMode,
          mulliganLimit: msg.mulliganLimit,
          showBotHands: msg.showBotHands,
        });
        if (!res.ok) this.send(ws, { type: "error", message: res.error ?? "Lỗi cài đặt." });
        this.broadcastRoomList();
        break;
      }

      case "start_match": {
        const room = this.rooms.get(msg.roomId);
        if (!room) return this.send(ws, { type: "error", message: "Phòng không tồn tại." });
        const bundle = await this.ensureRuntime(false);
        room.refreshStudioAssets(bundle.generals, bundle.registry, bundle.deck);
        const res = room.startMatch(msg.playerId, {
          seed: msg.seed,
          presetGenerals: msg.presetGenerals,
        });
        if (!res.ok) this.send(ws, { type: "error", message: res.error ?? "Không thể bắt đầu." });
        this.broadcastRoomList();
        break;
      }

      case "reset_match": {
        const room = this.rooms.get(msg.roomId);
        if (!room) return this.send(ws, { type: "error", message: "Phòng không tồn tại." });
        const bundle = await this.ensureRuntime(false);
        room.refreshStudioAssets(bundle.generals, bundle.registry, bundle.deck);
        const res = room.startMatch(msg.playerId, { seed: msg.seed });
        if (!res.ok) this.send(ws, { type: "error", message: res.error ?? "Không thể tạo lại." });
        this.broadcastRoomList();
        break;
      }

      case "game_action": {
        const room = this.rooms.get(msg.roomId);
        if (!room) return this.send(ws, { type: "error", message: "Phòng không tồn tại." });
        const res = room.handleAction(msg.playerId, msg.action);
        if (!res.ok) this.send(ws, { type: "error", message: res.error ?? "Hành động không hợp lệ." });
        break;
      }

      case "request_replay_export": {
        const room = this.rooms.get(msg.roomId);
        const bundle = room?.exportReplay();
        if (!bundle) {
          this.send(ws, {
            type: "error",
            message: "Chưa có dữ liệu trận đấu để xuất Replay.",
          });
          break;
        }
        this.send(ws, { type: "replay_export", bundle });
        break;
      }

      case "load_replay": {
        const room = this.rooms.get(msg.roomId);
        if (!room) return this.send(ws, { type: "error", message: "Phòng không tồn tại." });
        const res = room.loadReplay(msg.playerId, msg.bundle);
        if (!res.ok) this.send(ws, { type: "error", message: res.error ?? "Lỗi nạp Replay." });
        break;
      }
    }
  }
}
