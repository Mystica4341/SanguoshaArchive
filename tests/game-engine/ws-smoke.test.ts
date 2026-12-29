import assert from "node:assert/strict";
import WebSocket from "ws";

async function main() {
  // 1. Check Next.js /play SSR & optimized WebP game assets
  const playRes = await fetch("http://localhost:3000/play");
  assert.equal(playRes.status, 200, "/play HTTP status");
  const html = await playRes.text();
  assert.ok(html.includes("Tam Quốc Sát") || html.includes("play"), "SSR HTML loaded");

  for (const asset of [
    "/game-assets/player-frame.webp",
    "/game-assets/card-back.webp",
    "/game-assets/hp-green.webp",
    "/game-assets/hp-half.webp",
    "/game-assets/cards/normal-sat.webp",
    "/game-assets/cards/qua-ha-sach-kieu.webp",
  ]) {
    const r = await fetch(`http://localhost:3000${asset}`);
    assert.equal(r.status, 200, `Asset 200: ${asset}`);
  }

  // 2. Check game-server health
  const health = (await (await fetch("http://localhost:3001/health")).json()) as {
    ok: boolean;
    generals: number;
  };
  assert.equal(health.ok, true);
  assert.ok(health.generals >= 9, `Archive generals loaded: ${health.generals}`);

  // 3. Full WebSocket room flow: create_room -> add_bot -> start_match -> draft -> play -> reveal -> export_replay
  const ws = new WebSocket("ws://localhost:3001");
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const messages: any[] = [];
  ws.on("message", (raw) => messages.push(JSON.parse(raw.toString())));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const waitFor = (pred: (m: any) => boolean, ms = 6000) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    new Promise<any>((resolve, reject) => {
      const start = Date.now();
      const check = () => {
        const idx = messages.findIndex(pred);
        if (idx !== -1) {
          const [m] = messages.splice(idx, 1);
          return resolve(m);
        }
        if (Date.now() - start > ms) {
          return reject(new Error("Timeout waiting for WS message"));
        }
        setTimeout(check, 40);
      };
      check();
    });

  const pid = "smoke_host_1";
  ws.send(
    JSON.stringify({
      type: "create_room",
      playerId: pid,
      displayName: "Host Smoke",
      roomName: "Smoke Room",
      mode: "guozhan",
      maxSeats: 2,
      debugMode: true,
    })
  );
  const created = await waitFor((m) => m.type === "room_state");
  const roomId: string = created.room.id;
  assert.equal(created.room.seats.length, 1);

  ws.send(JSON.stringify({ type: "add_bot", roomId, playerId: pid }));
  const withBot = await waitFor(
    (m) => m.type === "room_state" && m.room.seats.length === 2
  );
  assert.equal(withBot.room.seats[1].isBot, true);

  ws.send(
    JSON.stringify({ type: "start_match", roomId, playerId: pid, seed: 2026 })
  );
  const draftedState = await waitFor(
    (m) =>
      m.type === "room_state" &&
      m.gameView?.pendingPrompt?.type === "draft_generals"
  );
  const pool = draftedState.gameView.pendingPrompt.draftPools[0];
  assert.ok(pool.length >= 2, "Draft pool populated");
  const hasRealPortrait = draftedState.room.generalCatalog.some(
    (g: { imageUrl?: string }) => g.imageUrl?.startsWith("/api/card-image/")
  );
  assert.ok(
    hasRealPortrait,
    "At least one official general enriched with real Archive portrait"
  );

  // Pick a valid same-faction pair
  let pId = pool[0].id;
  let dId = pool[1].id;
  for (let i = 0; i < pool.length; i += 1) {
    for (let j = i + 1; j < pool.length; j += 1) {
      if (pool[i].faction === pool[j].faction && pool[i].name !== pool[j].name) {
        pId = pool[i].id;
        dId = pool[j].id;
      }
    }
  }
  ws.send(
    JSON.stringify({
      type: "game_action",
      roomId,
      playerId: pid,
      action: { type: "submit_draft", seatIndex: 0, primaryId: pId, deputyId: dId },
    })
  );

  const playing = await waitFor(
    (m) =>
      m.type === "room_state" &&
      m.gameView?.status === "playing" &&
      m.gameView?.pendingPrompt?.type === "play_phase"
  );
  assert.equal(
    playing.gameView.players[0].hand.length,
    6,
    "Seat 0 drew 4 start + 2 draw phase"
  );
  assert.equal(
    playing.gameView.players[1].hand.length,
    0,
    "Bot hand strictly hidden by View Sanitizer"
  );

  ws.send(
    JSON.stringify({
      type: "game_action",
      roomId,
      playerId: pid,
      action: { type: "reveal_general", seatIndex: 0, slot: "primary" },
    })
  );
  const revealed = await waitFor(
    (m) =>
      m.type === "room_state" &&
      m.gameView?.players[0]?.primary?.revealed === true
  );
  assert.equal(
    revealed.gameView.players[0].marks.tien_phong,
    1,
    "First reveal awarded Tiên Phong"
  );

  ws.send(
    JSON.stringify({ type: "request_replay_export", roomId, playerId: pid })
  );
  const replay = await waitFor((m) => m.type === "replay_export");
  assert.equal(replay.bundle.finalHash.length, 8);

  ws.send(JSON.stringify({ type: "leave_room", roomId, playerId: pid }));
  ws.close();

  console.log(
    `[PASS] LIVE E2E HTTP + WEBSOCKET SMOKE TEST! Room=${roomId}, ArchiveGenerals=${health.generals}, ReplayHash=${replay.bundle.finalHash}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
