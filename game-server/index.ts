import http from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import {
  loadOfficialGeneralCatalog,
  reloadStudioRuntime,
} from "./archive-loader";
import type { ClientToServerMessage, ServerToClientMessage } from "./protocol";
import { GameRoom } from "./room";

const PORT = Number(process.env.GAME_SERVER_PORT || process.env.PORT || 3001);

const rooms = new Map<string, GameRoom>();
const socketMeta = new Map<WebSocket, { playerId?: string; roomId?: string }>();

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function send(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoomList(wss: WebSocketServer): void {
  const list = Array.from(rooms.values()).map((r) => r.getSummary());
  const payload = JSON.stringify({ type: "room_list", rooms: list });
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) {
      client.send(payload);
    }
  }
}

async function main() {
  const initialCatalog = await loadOfficialGeneralCatalog();

  const server = http.createServer(async (req, res) => {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, x-game-reload-secret",
    };

    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    if (req.url === "/health") {
      res.writeHead(200, {
        ...corsHeaders,
        "Content-Type": "application/json",
      });
      res.end(
        JSON.stringify({
          ok: true,
          rooms: rooms.size,
          generals: initialCatalog.length,
        })
      );
      return;
    }
    if (req.url === "/reload" && req.method === "POST") {
      const expectedSecret = process.env.GAME_RELOAD_SECRET?.trim();
      if (expectedSecret) {
        const provided = String(req.headers["x-game-reload-secret"] ?? "").trim();
        if (provided !== expectedSecret) {
          res.writeHead(401, {
            ...corsHeaders,
            "Content-Type": "application/json",
          });
          res.end(JSON.stringify({ ok: false, error: "Unauthorized reload request" }));
          return;
        }
      }
      try {
        const summary = await reloadStudioRuntime();
        for (const room of rooms.values()) {
          room.refreshStudioAssets(summary.generals);
        }
        res.writeHead(200, {
          ...corsHeaders,
          "Content-Type": "application/json",
        });
        res.end(
          JSON.stringify({
            ok: true,
            generals: summary.generals.length,
            skills: summary.skillCount,
            deckSize: summary.deckSize,
            warnings: summary.warnings,
          })
        );
      } catch (err) {
        res.writeHead(500, {
          ...corsHeaders,
          "Content-Type": "application/json",
        });
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : "Reload failed",
          })
        );
      }
      return;
    }
    res.writeHead(404, corsHeaders);
    res.end("Sanguosha Game WebSocket Server");
  });

  const wss = new WebSocketServer({ server });

  wss.on("connection", (ws) => {
    socketMeta.set(ws, {});

    ws.on("message", async (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMessage;
      } catch {
        send(ws, { type: "error", message: "Gói tin JSON không hợp lệ." });
        return;
      }

      const meta = socketMeta.get(ws) ?? {};

      switch (msg.type) {
        case "list_rooms": {
          send(ws, {
            type: "room_list",
            rooms: Array.from(rooms.values()).map((r) => r.getSummary()),
          });
          break;
        }

        case "create_room": {
          const catalog = await loadOfficialGeneralCatalog();
          const roomId = generateRoomCode();
          const room = new GameRoom({
            id: roomId,
            name: msg.roomName.trim() || `Bàn Quốc Chiến ${roomId}`,
            mode: msg.mode,
            maxSeats: msg.maxSeats,
            debugMode: msg.debugMode,
            mulliganLimit: msg.mulliganLimit,
            draftTimeoutSeconds: msg.draftTimeoutSeconds,
            turnTimeoutSeconds: msg.turnTimeoutSeconds,
            responseTimeoutSeconds: msg.responseTimeoutSeconds,
            host: {
              playerId: msg.playerId,
              displayName: msg.displayName.trim() || "Người chơi",
              avatarUrl: msg.avatarUrl,
            },
            generalCatalog: catalog,
          });
          rooms.set(roomId, room);
          room.attachSocket(msg.playerId, ws);
          meta.playerId = msg.playerId;
          meta.roomId = roomId;
          socketMeta.set(ws, meta);

          room.sendStateTo(msg.playerId, ws);
          broadcastRoomList(wss);
          break;
        }

        case "join_room": {
          const code = msg.roomId.trim().toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            send(ws, {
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
            send(ws, { type: "error", message: res.error ?? "Không thể vào phòng." });
            break;
          }
          meta.playerId = msg.playerId;
          meta.roomId = code;
          socketMeta.set(ws, meta);
          broadcastRoomList(wss);
          break;
        }

        case "leave_room": {
          const room = rooms.get(msg.roomId);
          if (room) {
            room.leavePlayer(msg.playerId);
            if (room.isEmptyOfConnectedHumans()) {
              room.destroy();
              rooms.delete(room.id);
            }
          }
          meta.roomId = undefined;
          socketMeta.set(ws, meta);
          broadcastRoomList(wss);
          break;
        }

        case "add_bot": {
          const room = rooms.get(msg.roomId);
          if (!room) return send(ws, { type: "error", message: "Phòng không tồn tại." });
          const res = room.addBot(msg.playerId);
          if (!res.ok) send(ws, { type: "error", message: res.error ?? "Lỗi thêm Bot." });
          broadcastRoomList(wss);
          break;
        }

        case "remove_bot": {
          const room = rooms.get(msg.roomId);
          if (!room) return send(ws, { type: "error", message: "Phòng không tồn tại." });
          const res = room.removeBot(msg.playerId, msg.seatIndex);
          if (!res.ok) send(ws, { type: "error", message: res.error ?? "Lỗi xóa Bot." });
          broadcastRoomList(wss);
          break;
        }

        case "update_room_settings": {
          const room = rooms.get(msg.roomId);
          if (!room) return send(ws, { type: "error", message: "Phòng không tồn tại." });
          const res = room.updateSettings(msg.playerId, {
            mode: msg.mode,
            maxSeats: msg.maxSeats,
            debugMode: msg.debugMode,
            mulliganLimit: msg.mulliganLimit,
            draftTimeoutSeconds: msg.draftTimeoutSeconds,
            turnTimeoutSeconds: msg.turnTimeoutSeconds,
            responseTimeoutSeconds: msg.responseTimeoutSeconds,
            showBotHands: msg.showBotHands,
          });
          if (!res.ok) send(ws, { type: "error", message: res.error ?? "Lỗi cài đặt." });
          broadcastRoomList(wss);
          break;
        }

        case "start_match": {
          const room = rooms.get(msg.roomId);
          if (!room) return send(ws, { type: "error", message: "Phòng không tồn tại." });
          const res = room.startMatch(msg.playerId, {
            seed: msg.seed,
            presetGenerals: msg.presetGenerals,
          });
          if (!res.ok) send(ws, { type: "error", message: res.error ?? "Không thể bắt đầu." });
          broadcastRoomList(wss);
          break;
        }

        case "reset_match": {
          const room = rooms.get(msg.roomId);
          if (!room) return send(ws, { type: "error", message: "Phòng không tồn tại." });
          const res = room.startMatch(msg.playerId, { seed: msg.seed });
          if (!res.ok) send(ws, { type: "error", message: res.error ?? "Không thể tạo lại." });
          broadcastRoomList(wss);
          break;
        }

        case "game_action": {
          const room = rooms.get(msg.roomId);
          if (!room) return send(ws, { type: "error", message: "Phòng không tồn tại." });
          const res = room.handleAction(msg.playerId, msg.action);
          if (!res.ok) send(ws, { type: "error", message: res.error ?? "Hành động không hợp lệ." });
          break;
        }

        case "request_replay_export": {
          const room = rooms.get(msg.roomId);
          const bundle = room?.exportReplay();
          if (!bundle) {
            send(ws, { type: "error", message: "Chưa có dữ liệu trận đấu để xuất Replay." });
            break;
          }
          send(ws, { type: "replay_export", bundle });
          break;
        }

        case "load_replay": {
          const room = rooms.get(msg.roomId);
          if (!room) return send(ws, { type: "error", message: "Phòng không tồn tại." });
          const res = room.loadReplay(msg.playerId, msg.bundle);
          if (!res.ok) send(ws, { type: "error", message: res.error ?? "Lỗi nạp Replay." });
          break;
        }
      }
    });

    ws.on("close", () => {
      const meta = socketMeta.get(ws);
      socketMeta.delete(ws);
      if (meta?.roomId && meta.playerId) {
        const room = rooms.get(meta.roomId);
        if (room) {
          room.detachSocket(meta.playerId, ws);
          // Clean up empty lobby rooms after a short grace period for F5 reconnects
          setTimeout(() => {
            const current = rooms.get(meta.roomId!);
            if (current && current.isEmptyOfConnectedHumans()) {
              current.destroy();
              rooms.delete(current.id);
              broadcastRoomList(wss);
            }
          }, 30_000);
        }
      }
    });
  });

  server.listen(PORT, () => {
    console.log(
      `[game-server] Sanguosha WebSocket server listening on ws://localhost:${PORT} (health: http://localhost:${PORT}/health)`
    );
  });
}

main().catch((err) => {
  console.error("[game-server] Fatal startup error:", err);
  process.exit(1);
});
