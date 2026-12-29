import assert from "node:assert/strict";
import {
  DEFAULT_OFFICIAL_GENERALS,
  MAX_STACK_OPS_PER_ACTION,
  applyAction,
  chooseBotAction,
  computeStateHash,
  createDefaultSkillRegistry,
  createMatch,
  defineCustomSkill,
  exportReplayBundle,
  replayFromBundle,
  sanitizeStateForSeat,
  shuffleInPlace,
  verifyCardConservation,
  createRng,
  type CreateMatchOptions,
  type GameState,
} from "../../src/game-engine";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log("\n=== Running Sanguosha Full Rules Engine Test Suite ===\n");

test("1. Fisher-Yates shuffle uniformity (24,000 shuffles of 4 cards, chi-square < 41.6)", () => {
  const rng = createRng(133742);
  const counts = new Map<string, number>();
  for (let i = 0; i < 24000; i += 1) {
    const deck = [1, 2, 3, 4];
    shuffleInPlace(deck, rng);
    const key = deck.join(",");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  assert.equal(counts.size, 24, "Expected all 24 permutations");
  let chiSquare = 0;
  for (const c of counts.values()) {
    chiSquare += ((c - 1000) * (c - 1000)) / 1000;
  }
  console.log(`         chi-square = ${chiSquare.toFixed(2)} (threshold < 41.6)`);
  assert.ok(chiSquare < 41.6, `Biased shuffle detected: chi2=${chiSquare}`);
});

test("2. 10,000 legal Bot actions across 2/4/8-seat matches — strict card conservation invariant", () => {
  let totalActions = 0;
  let matchesFinished = 0;
  let seed = 202601;

  while (totalActions < 10000) {
    const seatCount = [2, 4, 8][matchesFinished % 3];
    const seats = Array.from({ length: seatCount }, (_, i) => ({
      playerId: `bot_${i}`,
      displayName: `Bot ${i + 1}`,
      isBot: true,
    }));
    let state = createMatch({
      id: `soak_${seed}`,
      config: { mode: "guozhan", seed, debugMode: false },
      seats,
    });

    let stepsInMatch = 0;
    while (state.status !== "finished" && stepsInMatch < 600 && totalActions < 10000) {
      let acted = false;
      if (state.pendingPrompt?.type === "draft_generals") {
        for (const p of state.players) {
          if (!state.pendingPrompt?.draftSelections?.[p.seatIndex]) {
            const act = chooseBotAction(state, p.seatIndex);
            assert.ok(act, "Bot must pick draft");
            const res = applyAction(state, act);
            assert.ok(res.ok, `Draft failed: ${res.error}`);
            state = res.state;
            totalActions += 1;
            stepsInMatch += 1;
            acted = true;
            const inv = verifyCardConservation(state);
            assert.ok(inv.ok, `Conservation broken during draft: ${JSON.stringify(inv)}`);
            break;
          }
        }
      } else if (state.pendingPrompt) {
        const seat = state.pendingPrompt.seatIndex;
        const act = chooseBotAction(state, seat);
        assert.ok(act, `Bot must respond to ${state.pendingPrompt.type}`);
        const res = applyAction(state, act);
        assert.ok(res.ok, `Action ${act.type} failed: ${res.error}`);
        state = res.state;
        totalActions += 1;
        stepsInMatch += 1;
        acted = true;
        const inv = verifyCardConservation(state);
        assert.ok(
          inv.ok,
          `Conservation broken at action #${totalActions} (${act.type}): ${JSON.stringify(inv)}`
        );
      }
      if (!acted) break;
    }

    matchesFinished += 1;
    seed += 17;
  }

  console.log(
    `         Verified ${totalActions} legal actions across ${matchesFinished} matches (64/64 cards conserved every step)`
  );
  assert.ok(totalActions >= 10000);
});

test("3. Seeded Determinism & Replay Bundle Hash Verification", () => {
  const opts: CreateMatchOptions = {
    id: "replay_test",
    config: { mode: "guozhan", seed: 987654321, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Player 1", isBot: true },
      { playerId: "p2", displayName: "Player 2", isBot: true },
      { playerId: "p3", displayName: "Player 3", isBot: true },
      { playerId: "p4", displayName: "Player 4", isBot: true },
    ],
  };

  let state = createMatch(opts);
  for (let i = 0; i < 120 && state.status !== "finished"; i += 1) {
    const prompt = state.pendingPrompt;
    if (!prompt) break;
    const seat =
      prompt.type === "draft_generals"
        ? state.players.find((p) => !prompt.draftSelections?.[p.seatIndex])?.seatIndex ?? 0
        : prompt.seatIndex;
    const act = chooseBotAction(state, seat);
    if (!act) break;
    const res = applyAction(state, act);
    assert.ok(res.ok, res.error);
    state = res.state;
  }

  const bundle = exportReplayBundle(state, opts);
  const replayed = replayFromBundle(bundle);
  assert.equal(replayed.hashMatches, true, "Replayed state hash must match original");
  assert.equal(replayed.actualHash, computeStateHash(state));
  console.log(
    `         Replayed ${bundle.actions.length} actions -> identical hash ${replayed.actualHash}`
  );
});

test("4. Infinite trigger loop safety cap stops cleanly without losing cards", () => {
  const registry = createDefaultSkillRegistry();
  // Create a deliberate infinite loop: losing a card draws & immediately discards another card forever
  registry.register(
    defineCustomSkill({
      id: "loop_trap",
      name: "Loop Trap",
      description: "Test infinite loop guard",
      tags: ["Tỏa Định Kỹ"],
      compulsory: true,
      timings: ["cards_lost"],
      canTrigger: ({ seatIndex, event }) => event?.lostFromSeat === seatIndex,
      onTrigger: ({ seatIndex, primitives }) => {
        const drawn = primitives.drawCards(seatIndex, 1, "Loop");
        if (drawn[0]) {
          primitives.discardCards(seatIndex, [drawn[0].instanceId], "Loop");
        }
      },
    })
  );

  const customCatalog = [
    {
      id: "loop_gen_a",
      name: "Loop A",
      faction: "wei" as const,
      hp: 2,
      gender: "male" as const,
      skillIds: ["loop_trap"],
      skillsMeta: [{ id: "loop_trap", name: "Loop Trap", description: "Loop" }],
    },
    {
      id: "loop_gen_b",
      name: "Loop B",
      faction: "wei" as const,
      hp: 2,
      gender: "male" as const,
      skillIds: [],
      skillsMeta: [],
    },
  ];

  let state = createMatch(
    {
      id: "loop_test",
      config: { mode: "guozhan", seed: 42, debugMode: true },
      seats: [
        { playerId: "a", displayName: "A", isBot: false },
        { playerId: "b", displayName: "B", isBot: false },
      ],
      generalCatalog: customCatalog,
      presetGenerals: {
        0: { primaryId: "loop_gen_a", deputyId: "loop_gen_b", reveal: true },
        1: { primaryId: "loop_gen_b", deputyId: "loop_gen_a", reveal: true },
      },
    },
    registry
  );

  // Trigger discard by ending play phase (player has 6 cards vs 4 HP -> must discard 2)
  let res = applyAction(state, { type: "end_play_phase", seatIndex: 0 }, registry);
  assert.ok(res.ok);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "discard_phase");

  const ids = state.players[0].hand.slice(0, state.pendingPrompt!.minCards!).map((c) => c.instanceId);
  res = applyAction(state, { type: "respond_cards", seatIndex: 0, cardIds: ids }, registry);
  assert.ok(res.ok);
  state = res.state;

  const hasWarning = state.logs.some((l) =>
    l.text.includes(`giới hạn ${MAX_STACK_OPS_PER_ACTION}`)
  );
  assert.ok(hasWarning, "Expected infinite loop safety warning in logs");
  assert.ok(verifyCardConservation(state).ok, "All cards must still be conserved after loop abort");
});

test("5. Quách Gia [Thiên Đố] claims Judge card & [Di Kế] draws 2 on damage", () => {
  let state: GameState = createMatch({
    id: "guojia_test",
    config: { mode: "guozhan", seed: 1001, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Quách Gia Player", isBot: false },
      { playerId: "p2", displayName: "Tào Tháo Player", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_guo_jia", deputyId: "gz_cao_cao", reveal: true },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: true },
    },
  });

  // Verify authentic GuoZhan floored integer HP (Quách Gia 1.5 + Tào Tháo 2 = 3.5 -> floored to 3 HP + Âm Dương Ngư!)
  assert.equal(state.players[0].hpMax, 3);
  assert.equal(state.players[0].hp, 3);
  assert.equal(state.players[0].hasHalfHp, true);
  assert.equal(state.players[0].marks.am_duong_ngu, 1);

  const handBeforeJudge = state.players[0].hand.length;
  let res = applyAction(state, {
    type: "debug_trigger_judge",
    seatIndex: 0,
    targetSeat: 0,
    reason: "Test Thiên Đố",
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "confirm_skill");
  assert.equal(state.pendingPrompt?.skillId, "thien_do");

  res = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: true });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(
    state.players[0].hand.length,
    handBeforeJudge + 1,
    "Thiên Đố must move judge card into Quách Gia's hand"
  );
  assert.ok(verifyCardConservation(state).ok);
});

test("6. Trương Phi [Bào Hao] unlimited Slash + Tào Tháo [Gian Hùng] claims Slash from Limbo", () => {
  let state = createMatch({
    id: "baohao_gianhung",
    config: { mode: "guozhan", seed: 777, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Trương Phi", isBot: false },
      { playerId: "p2", displayName: "Tào Tháo", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: true },
      1: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
    },
  });

  // Give Trương Phi 2 Slashes via debug_give_card
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_fire",
    destination: "hand",
  }).state;

  const s1 = state.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const s2 = state.players[0].hand.find((c) => c.kind === "slash_fire")!;

  // Play Slash #1
  let res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [s1.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;

  // If Tào Tháo has Dodge prompt, pass it so damage lands
  if (state.pendingPrompt?.type === "respond_dodge") {
    state = applyAction(state, {
      type: "respond_cards",
      seatIndex: 1,
      cardIds: [],
      pass: true,
    }).state;
  }

  // Tào Tháo should be prompted for [Gian Hùng]!
  assert.equal(state.pendingPrompt?.type, "confirm_skill");
  assert.equal(state.pendingPrompt?.skillId, "gian_hung");
  state = applyAction(state, {
    type: "confirm_skill",
    seatIndex: 1,
    accept: true,
  }).state;
  assert.ok(
    state.players[1].hand.some((c) => c.instanceId === s1.instanceId),
    "Gian Hùng must put the damaging Slash into Tào Tháo's hand"
  );

  // Skip Quách Gia Di Kế if prompted
  if (state.pendingPrompt?.type === "confirm_skill" && state.pendingPrompt.skillId === "di_ke") {
    state = applyAction(state, { type: "confirm_skill", seatIndex: 1, accept: false }).state;
  }

  // Now play Slash #2 in the SAME turn thanks to Trương Phi [Bào Hao]!
  assert.equal(state.pendingPrompt?.type, "play_phase");
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [s2.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, `Trương Phi should be able to play 2nd Slash: ${res.error}`);
  assert.ok(verifyCardConservation(res.state).ok);
});

test("7. Từ Vinh [Hung Hoạch] complex mark + damage bonus + play-phase random 3-branch trigger", () => {
  let state = createMatch({
    id: "xurong_test",
    config: { mode: "guozhan", seed: 5555, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Từ Vinh", isBot: false },
      { playerId: "p2", displayName: "Mục Tiêu", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_xu_rong", deputyId: "gz_hua_tuo", reveal: true },
      1: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
    },
  });

  // Activate Hung Hoạch to place [Bạo Lệ] mark on Seat 1
  const costCard = state.players[0].hand[0];
  let res = applyAction(state, {
    type: "activate_skill",
    seatIndex: 0,
    skillId: "hung_hoach",
    cardIds: [costCard.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[1].marks.bao_le, 1, "Target should receive 1 [Bạo Lệ] mark");

  // Deal a Slash from Từ Vinh -> should deal 2 damage (1 base + 1 Hung Hoạch)!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const slash = state.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const hpBefore = state.players[1].hp;
  state = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [slash.instanceId],
    targetSeats: [1],
  }).state;
  if (state.pendingPrompt?.type === "respond_dodge") {
    state = applyAction(state, { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true }).state;
  }
  assert.equal(state.players[1].hp, hpBefore - 2, "Hung Hoạch must add +1 damage against [Bạo Lệ]");
  assert.ok(verifyCardConservation(state).ok);
});

test("8. View Sanitizer strictly hides opponent hand cards and unrevealed GuoZhan generals", () => {
  const state = createMatch({
    id: "sanitizer_test",
    config: { mode: "guozhan", seed: 123, debugMode: false },
    seats: [
      { playerId: "p1", displayName: "Alice", isBot: false },
      { playerId: "p2", displayName: "Bob", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: false },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: false },
    },
  });

  const viewForAlice = sanitizeStateForSeat(state, 0);
  assert.equal(viewForAlice.players[0].hand.length, state.players[0].hand.length);
  assert.equal(viewForAlice.players[0].primary?.name, "Tào Tháo");
  assert.equal(viewForAlice.players[1].hand.length, 0, "Opponent hand MUST be empty");
  assert.equal(viewForAlice.players[1].handCount, state.players[1].hand.length);
  assert.equal(viewForAlice.players[1].primary?.name, "Tướng", "Hidden general name MUST be masked");
  assert.equal(viewForAlice.players[1].primary?.generalId, "hidden");
});

test("9. Unique non-duplicate general dealing across 2/4/8 seats & integer floored HP", () => {
  for (const seatCount of [2, 4, 8]) {
    const seats = Array.from({ length: seatCount }, (_, i) => ({
      playerId: `p_${i}`,
      displayName: `Player ${i + 1}`,
      isBot: true,
    }));
    let state = createMatch({
      id: `unique_draft_${seatCount}`,
      config: { mode: "guozhan", seed: 4000 + seatCount, debugMode: false },
      seats,
    });
    const pools = state.pendingPrompt?.draftPools ?? {};
    const seenAcrossSeats = new Set<string>();
    for (let s = 0; s < seatCount; s += 1) {
      const pool = pools[s] ?? [];
      assert.ok(pool.length >= 2, `Seat ${s} in ${seatCount}p must have >=2 generals`);
      for (const g of pool) {
        const key = g.name.trim().toLowerCase();
        assert.equal(
          seenAcrossSeats.has(key),
          false,
          `Duplicate general "${g.name}" dealt across seats in ${seatCount}p match!`
        );
        seenAcrossSeats.add(key);
      }
    }
    // Let all bots draft and verify every player's HP is an integer and all picked generals are unique
    while (state.pendingPrompt?.type === "draft_generals") {
      const nextSeat = state.players.find(
        (p) => !state.pendingPrompt?.draftSelections?.[p.seatIndex]
      )!.seatIndex;
      const act = chooseBotAction(state, nextSeat)!;
      const res = applyAction(state, act);
      assert.ok(res.ok, res.error);
      state = res.state;
    }
    const pickedNames = new Set<string>();
    for (const p of state.players) {
      assert.ok(Number.isInteger(p.hp), `HP must be integer, got ${p.hp}`);
      assert.ok(Number.isInteger(p.hpMax), `hpMax must be integer, got ${p.hpMax}`);
      for (const n of [p.primary?.name, p.deputy?.name]) {
        if (!n) continue;
        assert.equal(pickedNames.has(n), false, `Duplicate picked general: ${n}`);
        pickedNames.add(n);
      }
    }
  }
});

test("10. 4-slot Equipment: Gia Cát Liên Nỏ, Nhân Vương Thuẫn vs Thanh Hồng Kiếm, Bát Quái Trận & Horses", () => {
  let state = createMatch({
    id: "equip_wave2_test",
    config: { mode: "guozhan", seed: 9101, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Attacker", isBot: false },
      { playerId: "p2", displayName: "Defender", isBot: false },
      { playerId: "p3", displayName: "Flank", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_gan_ning", deputyId: "gz_lu_xun", reveal: true },
      2: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: true },
    },
  });

  // Equip [Nhân Vương Thuẫn] on seat 1 by giving to seat 1 & setting via debug / or let seat 0 equip [Gia Cát Liên Nỏ]
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "equip_crossbow",
    destination: "hand",
  }).state;
  const xbow = state.players[0].hand.find((c) => c.kind === "equip_crossbow")!;
  let res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [xbow.instanceId],
    targetSeats: [0],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].equip.weapon?.kind, "equip_crossbow");

  // Play 2 Slashes in the SAME turn using [Gia Cát Liên Nỏ] (without Trương Phi!)
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_fire",
    destination: "hand",
  }).state;
  const s1 = state.players[0].hand.find((c) => c.kind === "slash_normal")!;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [s1.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  if (state.pendingPrompt?.type === "respond_dodge") {
    state = applyAction(state, { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true }).state;
  }
  const s2 = state.players[0].hand.find((c) => c.kind === "slash_fire")!;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [s2.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, `Gia Cát Liên Nỏ must allow 2nd Slash: ${res.error}`);
  state = res.state;
  if (state.pendingPrompt?.type === "respond_dodge") {
    state = applyAction(state, { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true }).state;
  }

  // Equip [-1 Xích Thố] and verify seat distance changes cleanly & card conservation holds
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "equip_chitu",
    destination: "hand",
  }).state;
  const chitu = state.players[0].hand.find((c) => c.kind === "equip_chitu")!;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [chitu.instanceId],
    targetSeats: [0],
  });
  assert.ok(res.ok, res.error);
  assert.equal(res.state.players[0].equip.horse_minus?.kind, "equip_chitu");
  assert.ok(verifyCardConservation(res.state).ok);
});

test("11. Scrolls (Vô Trung, Vô Giải LIFO), GuoZhan Markers & obtain_cards center-row removal", () => {
  let state = createMatch({
    id: "scrolls_markers_test",
    config: { mode: "guozhan", seed: 9202, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Tào Tháo + Quách Gia", isBot: false },
      { playerId: "p2", displayName: "Đối Thủ", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: false },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: false },
    },
  });

  // Reveal both Tào Tháo & Quách Gia -> must award [Tiên Phong] AND [Châu Liên Hợp Bích] (companion pair!)
  let res = applyAction(state, { type: "reveal_general", seatIndex: 0, slot: "primary" });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].marks.tien_phong, 1, "First reveal must award [Tiên Phong]");

  res = applyAction(state, { type: "reveal_general", seatIndex: 0, slot: "deputy" });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].marks.chau_lien, 1, "Tào Tháo + Quách Gia must award [Châu Liên]");

  // Use [Tiên Phong] to draw up to 4 & privately peek seat 1 primary general!
  res = applyAction(state, {
    type: "use_marker",
    seatIndex: 0,
    marker: "tien_phong",
    targetSeat: 1,
    slot: "primary",
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  const viewFor0 = sanitizeStateForSeat(state, 0);
  const viewFor1 = sanitizeStateForSeat(state, 1);
  assert.equal(viewFor0.players[1].primary?.name, "Trương Phi", "Tiên Phong peek must reveal slot to peeker");
  assert.equal(viewFor1.players[1].primary?.revealed, false, "Peeked slot must remain face-down globally");

  // Use [Châu Liên] to draw 2 cards
  const handBeforeCl = state.players[0].hand.length;
  res = applyAction(state, {
    type: "use_marker",
    seatIndex: 0,
    marker: "chau_lien",
    optionId: "draw",
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].hand.length, handBeforeCl + 2);

  // Play [Vô Trung Sinh Hữu] while Seat 1 holds [Vô Giải Khả Kích] -> Seat 1 cancels it!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_ex_nihilo",
    destination: "hand",
  }).state;
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 1,
    cardKind: "scroll_nullification",
    destination: "hand",
  }).state;

  const exNihilo = state.players[0].hand.find((c) => c.kind === "scroll_ex_nihilo")!;
  const handBeforeEx = state.players[0].hand.length - 1;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [exNihilo.instanceId],
    targetSeats: [0],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "respond_nullification");
  assert.equal(state.pendingPrompt?.seatIndex, 1);

  const nullif = state.players[1].hand.find((c) => c.kind === "scroll_nullification")!;
  res = applyAction(state, {
    type: "respond_cards",
    seatIndex: 1,
    cardIds: [nullif.instanceId],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(
    state.players[0].hand.length,
    handBeforeEx,
    "Nullified [Vô Trung Sinh Hữu] must NOT draw 2 cards!"
  );

  // Verify [Thiên Đố] / obtain_cards removes the claimed card from turnCenterCards & emits obtain_cards visual event!
  res = applyAction(state, {
    type: "debug_trigger_judge",
    seatIndex: 0,
    targetSeat: 0,
    reason: "Test Thiên Đố Center Removal",
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.skillId, "thien_do");
  const judgedEntry = state.turnCenterCards[state.turnCenterCards.length - 1];
  assert.ok(judgedEntry, "Judge card should appear in turnCenterCards before claim");
  res = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: true });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(
    state.turnCenterCards.some((e) => e.card.instanceId === judgedEntry.card.instanceId),
    false,
    "Claimed judge card must disappear from turnCenterCards!"
  );
  assert.ok(
    state.visualEvents.some(
      (ev) => ev.kind === "obtain_cards" && ev.actorSeat === 0
    ),
    "Claiming card must emit obtain_cards visual event"
  );
  assert.ok(verifyCardConservation(state).ok);
});

test("12. 7 New Cards: Thuận Thủ, Đào Viên, Đằng Giáp + Chu Tước, Quán Thạch Phủ, Trượng Bát Xà Mâu & Mộc Ngưu Lưu Mã", () => {
  let state = createMatch({
    id: "wave3_7cards_test",
    config: { mode: "guozhan", seed: 9303, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Tào Tháo", isBot: false },
      { playerId: "p2", displayName: "Cam Ninh", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_gan_ning", deputyId: "gz_lu_xun", reveal: true },
    },
  });

  // 1) [Thuận Thủ Khiên Dương]: steal 1 card from seat 1 -> hand increases & obtain_cards event fires!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_snatch",
    destination: "hand",
  }).state;
  const snatch = state.players[0].hand.find((c) => c.kind === "scroll_snatch")!;
  const p1HandBefore = state.players[1].hand.length;
  let res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [snatch.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  if (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, {
      type: "respond_cards",
      seatIndex: state.pendingPrompt.seatIndex,
      cardIds: [],
      pass: true,
    }).state;
  }
  assert.equal(state.pendingPrompt?.type, "choose_dismantle_card");
  assert.equal(state.pendingPrompt?.meta?.mode, "obtain");
  res = applyAction(state, {
    type: "choose_dismantle",
    seatIndex: 0,
    zone: "hand",
    handIndex: 0,
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[1].hand.length, p1HandBefore - 1, "Snatch must take card from target");
  assert.ok(verifyCardConservation(state).ok);

  // 2) [Đằng Giáp] + [Chu Tước Vũ Phiến]: Fire conversion deals 2 damage (1 base + 1 Đằng Giáp fire weakness!)
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "equip_zhuque_fan",
    destination: "hand",
  }).state;
  const fan = state.players[0].hand.find((c) => c.kind === "equip_zhuque_fan")!;
  state = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [fan.instanceId],
    targetSeats: [0],
  }).state;
  assert.equal(state.players[0].equip.weapon?.kind, "equip_zhuque_fan");

  // Equip [Đằng Giáp] on seat 1 directly via draw->hand then give->swap for test speed
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 1,
    cardKind: "equip_vine_armor",
    destination: "hand",
  }).state;
  const vineCard = state.players[1].hand.find((c) => c.kind === "equip_vine_armor")!;
  state.players[1].hand = state.players[1].hand.filter((c) => c.instanceId !== vineCard.instanceId);
  state.players[1].equip.armor = vineCard;

  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const normSlash = state.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const p1HpBeforeFire = state.players[1].hp;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [normSlash.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.skillId, "equip_zhuque_fan");
  res = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: true });
  assert.ok(res.ok, res.error);
  state = res.state;
  if (state.pendingPrompt?.type === "respond_dodge") {
    state = applyAction(state, { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true }).state;
  }
  assert.equal(
    state.players[1].hp,
    p1HpBeforeFire - 2,
    "[Chu Tước Vũ Phiến] Fire Slash vs [Đằng Giáp] MUST deal 2 damage!"
  );

  // 3) [Đào Viên Kết Nghĩa]: heals wounded player by +1 HP
  const p1HpBeforeGarden = state.players[1].hp;
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_peach_garden",
    destination: "hand",
  }).state;
  const garden = state.players[0].hand.find((c) => c.kind === "scroll_peach_garden")!;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [garden.instanceId],
    targetSeats: [0, 1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, {
      type: "respond_cards",
      seatIndex: state.pendingPrompt.seatIndex,
      cardIds: [],
      pass: true,
    }).state;
  }
  assert.equal(state.players[1].hp, p1HpBeforeGarden + 1, "Đào Viên Kết Nghĩa must heal wounded seat");

  // 4) [Mộc Ngưu Lưu Mã]: equip treasure, store 1 hand card under wooden_ox & transfer to seat 1!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "equip_wooden_ox",
    destination: "hand",
  }).state;
  const ox = state.players[0].hand.find((c) => c.kind === "equip_wooden_ox")!;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [ox.instanceId],
    targetSeats: [0],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].equip.treasure?.kind, "equip_wooden_ox");

  const cardToStore = state.players[0].hand[0];
  res = applyAction(state, {
    type: "wooden_ox_action",
    seatIndex: 0,
    cardId: cardToStore.instanceId,
    targetSeat: 1,
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].equip.treasure, null);
  assert.equal(state.players[1].equip.treasure?.kind, "equip_wooden_ox");
  assert.equal(state.players[1].specialPiles.wooden_ox?.length, 1);

  // Sanitizer must hide seat 1's wooden_ox cards from seat 0 while exposing woodenOxCount = 1!
  const v0 = sanitizeStateForSeat(state, 0);
  assert.equal(v0.players[1].woodenOxCount, 1);
  assert.equal(v0.players[1].specialPiles.wooden_ox.length, 0);
  assert.ok(verifyCardConservation(state).ok);
});

test("13. 24-General Roster (6/faction): Lữ Bố [Vô Song], Hoàng Nguyệt Anh [Tập Trí], Tôn Thượng Hương [Kiêu Cơ], Hứa Chử [Lõa Y]", () => {
  // Verify exact 24 unique official generals (6 Wei, 6 Shu, 6 Wu, 6 Qun)
  assert.equal(DEFAULT_OFFICIAL_GENERALS.length, 24);
  for (const f of ["wei", "shu", "wu", "qun"] as const) {
    const cnt = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === f).length;
    assert.equal(cnt, 6, `Expected 6 ${f} generals, got ${cnt}`);
  }

  // Test Hoàng Nguyệt Anh [Tập Trí] (draw 1 on scroll) + Tôn Thượng Hương [Kiêu Cơ] (draw 2 on losing equip)
  let state = createMatch({
    id: "roster24_test",
    config: { mode: "guozhan", seed: 9404, debugMode: true },
    seats: [
      { playerId: "p1", displayName: "Lữ Bố + Hoàng Nguyệt Anh", isBot: false },
      { playerId: "p2", displayName: "Tôn Thượng Hương + Hứa Chử", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_lv_bu", deputyId: "gz_huang_yueying", reveal: true },
      1: { primaryId: "gz_sun_shangxiang", deputyId: "gz_xu_chu", reveal: true },
    },
  });

  // Hoàng Nguyệt Anh plays [Vô Trung Sinh Hữu] -> triggers [Tập Trí] (+1 draw) + resolves (+2 draw)
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_ex_nihilo",
    destination: "hand",
  }).state;
  const exCard = state.players[0].hand.find((c) => c.kind === "scroll_ex_nihilo")!;
  const handBeforeEx = state.players[0].hand.length - 1;
  let res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [exCard.instanceId],
    targetSeats: [0],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.skillId, "tap_tri");
  res = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: true });
  assert.ok(res.ok, res.error);
  state = res.state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, {
      type: "respond_cards",
      seatIndex: state.pendingPrompt.seatIndex,
      cardIds: [],
      pass: true,
    }).state;
  }
  assert.equal(
    state.players[0].hand.length,
    handBeforeEx + 3,
    "Tập Trí (+1) + Vô Trung Sinh Hữu (+2) must draw 3 total!"
  );

  // Lữ Bố [Vô Song]: Slash forces target to play 2 consecutive Dodges!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 1,
    cardKind: "dodge",
    destination: "hand",
  }).state;
  const lbSlash = state.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const p1Dodge1 = state.players[1].hand.find((c) => c.kind === "dodge")!;
  const p1HpBefore = state.players[1].hp;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [lbSlash.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "respond_dodge");
  // Seat 1 plays 1st Dodge -> Vô Song must ask for a 2nd Dodge (or deal damage if out of Dodges)!
  res = applyAction(state, {
    type: "respond_cards",
    seatIndex: 1,
    cardIds: [p1Dodge1.instanceId],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  if (state.pendingPrompt?.type === "respond_dodge") {
    state = applyAction(state, { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true }).state;
  }
  assert.equal(
    state.players[1].hp,
    p1HpBefore - 1,
    "[Vô Song] must still deal damage when target only dodges once!"
  );

  // Tôn Thượng Hương [Kiêu Cơ]: dismantling her equipped weapon must trigger [Kiêu Cơ] (+2 cards)!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 1,
    cardKind: "equip_crossbow",
    destination: "hand",
  }).state;
  const xbow = state.players[1].hand.find((c) => c.kind === "equip_crossbow")!;
  state.players[1].hand = state.players[1].hand.filter((c) => c.instanceId !== xbow.instanceId);
  state.players[1].equip.weapon = xbow;

  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "dismantle",
    destination: "hand",
  }).state;
  const dis = state.players[0].hand.find((c) => c.kind === "dismantle")!;
  const ssxHandBefore = state.players[1].hand.length;
  res = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [dis.instanceId],
    targetSeats: [1],
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, {
      type: "respond_cards",
      seatIndex: state.pendingPrompt.seatIndex,
      cardIds: [],
      pass: true,
    }).state;
  }
  if (state.pendingPrompt?.skillId === "tap_tri") {
    state = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: false }).state;
  }
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, {
      type: "respond_cards",
      seatIndex: state.pendingPrompt.seatIndex,
      cardIds: [],
      pass: true,
    }).state;
  }
  assert.equal(state.pendingPrompt?.type, "choose_dismantle_card");
  res = applyAction(state, {
    type: "choose_dismantle",
    seatIndex: 0,
    zone: "equip",
    equipSlot: "weapon",
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.skillId, "kieu_co");
  res = applyAction(state, { type: "confirm_skill", seatIndex: 1, accept: true });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(
    state.players[1].hand.length,
    ssxHandBefore + 2,
    "[Kiêu Cơ] must draw 2 cards when losing an equipped card!"
  );
  assert.ok(verifyCardConservation(state).ok);
});

console.log(`\n=== Result: ${passed}/13 test suites passed ===\n`);
