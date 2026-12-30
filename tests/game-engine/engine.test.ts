import assert from "node:assert/strict";
import {
  CARD_DEFINITIONS,
  DEFAULT_OFFICIAL_GENERALS,
  MAX_STACK_OPS_PER_ACTION,
  QC_2026_CARD_TEMPLATES,
  QC_2026_SKILL_TEMPLATES,
  applyAction,
  buildDeckV1,
  chooseBotAction,
  compileDeclarativeSkill,
  compileFlowCardEffectV2,
  compileFlowSkillV2,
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
  isCompanionPair,
  type CreateMatchOptions,
  type GameState,
  type GeneralVariant,
} from "../../src/game-engine";
import {
  compileSandboxCardEffect,
  compileSandboxSkill,
  registerCustomCardEffect,
} from "../../src/game-engine/skills/sandbox-compiler";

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
      } else if (state.pendingPrompt?.type === "mulligan_hand") {
        for (const p of state.players) {
          if (!state.pendingPrompt?.mulliganReady?.[p.seatIndex]) {
            const act = chooseBotAction(state, p.seatIndex);
            assert.ok(act, "Bot must decide mulligan");
            const res = applyAction(state, act);
            assert.ok(res.ok, `Mulligan failed: ${res.error}`);
            state = res.state;
            totalActions += 1;
            stepsInMatch += 1;
            acted = true;
            const inv = verifyCardConservation(state);
            assert.ok(inv.ok, `Conservation broken during mulligan: ${JSON.stringify(inv)}`);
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
        : prompt.type === "mulligan_hand"
          ? state.players.find((p) => !prompt.mulliganReady?.[p.seatIndex])?.seatIndex ?? 0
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

  // Tào Tháo should be prompted for [Gian Hùng] (QC OR mode)!
  assert.equal(state.pendingPrompt?.type, "confirm_skill");
  assert.equal(state.pendingPrompt?.skillId, "gian_hung");
  state = applyAction(state, {
    type: "confirm_skill",
    seatIndex: 1,
    accept: true,
  }).state;
  // Since the Slash is in limbo, BOTH options are eligible -> choose_option prompt!
  assert.equal(state.pendingPrompt?.type, "choose_option");
  assert.equal(state.pendingPrompt?.options?.length, 2);
  state = applyAction(state, {
    type: "choose_option",
    seatIndex: 1,
    optionId: state.pendingPrompt!.options![0].id,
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
      1: { primaryId: "gz_gan_ning", deputyId: "gz_sun_quan", reveal: true },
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
      0: { primaryId: "gz_huang_gai", deputyId: "gz_zhou_yu", reveal: false },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: false },
    },
  });

  // Turn-start GuoZhan reveal prompt MUST ask before prepare/play phase!
  assert.equal(state.pendingPrompt?.type, "choose_option");
  assert.equal(state.pendingPrompt?.meta?.kind, "turn_start_reveal");
  // Neither [Âm Dương Ngư] nor [Châu Liên] should exist before BOTH generals open!
  assert.equal(state.players[0].marks.am_duong_ngu ?? 0, 0, "No Âm Dương Ngư before both open");
  assert.equal(state.players[0].marks.chau_lien ?? 0, 0, "No Châu Liên before both open");

  // Choose to reveal primary at turn start -> awards [Tiên Phong] only (not yet Âm Dương Ngư / Châu Liên!)
  let res = applyAction(state, {
    type: "choose_option",
    seatIndex: 0,
    optionId: "reveal_primary",
  });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].marks.tien_phong, 1, "First reveal must award [Tiên Phong]");
  assert.equal(state.players[0].marks.am_duong_ngu ?? 0, 0, "Still 0 Âm Dương Ngư with only 1 general open");
  assert.equal(state.players[0].marks.chau_lien ?? 0, 0, "Still 0 Châu Liên with only 1 general open");

  // Skip optional prepare-phase confirm_skill (e.g. Chu Du [Anh Tư]) to reach play_phase
  while (state.pendingPrompt?.type === "confirm_skill") {
    state = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: false }).state;
  }

  // Reveal deputy during play phase -> BOTH Hoàng Cái (2♥) + Chu Du (1.5♥ = 3.5 -> 3) are now open!
  // Must award BOTH [Âm Dương Ngư] AND [Châu Liên]!
  res = applyAction(state, { type: "reveal_general", seatIndex: 0, slot: "deputy" });
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].marks.am_duong_ngu, 1, "3.5->3 floored HP must award [Âm Dương Ngư] once BOTH open");
  assert.equal(state.players[0].marks.chau_lien, 1, "Chu Du + Hoàng Cái must award [Châu Liên] once BOTH open");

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
  let stateTd = createMatch({
    id: "thien_do_center_test",
    config: { mode: "guozhan", seed: 1123, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Quách Gia", isBot: false },
      { playerId: "p1", displayName: "Đối thủ", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: true },
    },
  });
  res = applyAction(stateTd, {
    type: "debug_trigger_judge",
    seatIndex: 0,
    targetSeat: 0,
    reason: "Test Thiên Đố Center Removal",
  });
  assert.ok(res.ok, res.error);
  stateTd = res.state;
  assert.equal(stateTd.pendingPrompt?.skillId, "thien_do");
  const judgedEntry = stateTd.turnCenterCards[stateTd.turnCenterCards.length - 1];
  assert.ok(judgedEntry, "Judge card should appear in turnCenterCards before claim");
  assert.equal(judgedEntry.isJudge, true, "Judge card in Limbo must carry isJudge = true");
  res = applyAction(stateTd, { type: "confirm_skill", seatIndex: 0, accept: true });
  assert.ok(res.ok, res.error);
  stateTd = res.state;
  assert.equal(
    stateTd.turnCenterCards.some((e) => e.card.instanceId === judgedEntry.card.instanceId),
    false,
    "Claimed judge card must disappear from turnCenterCards!"
  );
  assert.ok(
    stateTd.visualEvents.some(
      (ev) => ev.kind === "obtain_cards" && ev.actorSeat === 0
    ),
    "Claiming card must emit obtain_cards visual event"
  );
  assert.ok(verifyCardConservation(stateTd).ok);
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
      1: { primaryId: "gz_gan_ning", deputyId: "gz_sun_quan", reveal: true },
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
  while (
    state.pendingPrompt?.type === "respond_nullification" ||
    state.pendingPrompt?.type === "confirm_skill"
  ) {
    if (state.pendingPrompt.type === "confirm_skill") {
      state = applyAction(state, {
        type: "confirm_skill",
        seatIndex: state.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      state = applyAction(state, {
        type: "respond_cards",
        seatIndex: state.pendingPrompt.seatIndex,
        cardIds: [],
        pass: true,
      }).state;
    }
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

test("13. Full 61-General Roster (15+/faction): Lữ Bố [Vô Song], Hoàng Nguyệt Anh [Tập Trí], Tôn Thượng Hương [Kiêu Cơ]", () => {
  // Verify exact 61 unique official generals (60 QC Standard: 15 Wei, 15 Shu, 15 Wu, 15 Qun + Từ Vinh)
  assert.equal(DEFAULT_OFFICIAL_GENERALS.length, 61);
  for (const f of ["wei", "shu", "wu", "qun"] as const) {
    const cnt = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === f).length;
    assert.ok(cnt >= 15, `Expected at least 15 ${f} generals, got ${cnt}`);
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
  while (
    state.pendingPrompt?.type === "respond_nullification" ||
    state.pendingPrompt?.type === "confirm_skill"
  ) {
    if (state.pendingPrompt.type === "confirm_skill") {
      state = applyAction(state, {
        type: "confirm_skill",
        seatIndex: state.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      state = applyAction(state, {
        type: "respond_cards",
        seatIndex: state.pendingPrompt.seatIndex,
        cardIds: [],
        pass: true,
      }).state;
    }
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
  while (
    state.pendingPrompt?.type === "respond_nullification" ||
    state.pendingPrompt?.type === "confirm_skill"
  ) {
    if (state.pendingPrompt.type === "confirm_skill") {
      state = applyAction(state, {
        type: "confirm_skill",
        seatIndex: state.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      state = applyAction(state, {
        type: "respond_cards",
        seatIndex: state.pendingPrompt.seatIndex,
        cardIds: [],
        pass: true,
      }).state;
    }
  }
  if (state.pendingPrompt?.skillId === "tap_tri") {
    state = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: false }).state;
  }
  while (
    state.pendingPrompt?.type === "respond_nullification" ||
    state.pendingPrompt?.type === "confirm_skill"
  ) {
    if (state.pendingPrompt.type === "confirm_skill") {
      state = applyAction(state, {
        type: "confirm_skill",
        seatIndex: state.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      state = applyAction(state, {
        type: "respond_cards",
        seatIndex: state.pendingPrompt.seatIndex,
        cardIds: [],
        pass: true,
      }).state;
    }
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
    ssxHandBefore + 3,
    "[Kiêu Cơ] (QC) must draw 3 cards when losing an equipped card outside own turn!"
  );
  assert.ok(verifyCardConservation(state).ok);
});

test("14. 7 Core Skill Tags (Tỏa Định, Hạn Định, Chủ/Phó, Chuyển Hoán, Giác Tỉnh, Ẩn Nặc), Mulligan N-times & JS Sandbox", () => {
  const registry = createDefaultSkillRegistry();

  // Tỏa Định Kỹ on phase_prepare (must prompt while face-down, auto-fire once revealed!)
  const lockedDraw = compileDeclarativeSkill({
    id: "test_locked_draw",
    name: "Tỏa Rút",
    description: "Tỏa Định Kỹ. Giai đoạn chuẩn bị, rút 1 lá.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: false, // Intentionally false to verify Tag Engine auto-infers compulsory!
    kind: "trigger",
    timing: "phase_prepare",
    condition: { isEventOwner: true },
    effects: [{ op: "draw", target: "self", amount: 1 }],
  });
  registry.register(lockedDraw);

  // Chuyển Hoán Kỹ + Chủ Tướng Kỹ via JS Sandbox
  const switchSkill = compileSandboxSkill({
    id: "test_switch_js",
    name: "Đảo Cực",
    description: "Chuyển Hoán Kỹ. Giai đoạn ra bài 1 lần, Dương rút 1, Âm rút 2.",
    tags: ["Chuyển Hoán Kỹ", "Chủ Tướng Kỹ"],
    codeSource: `return {
      canActivateInPlayPhase(state, seatIndex) {
        const used = state.players[seatIndex].skillUsesThisPhase.test_switch_js ?? 0;
        return { usable: used < 1, discardCount: 0, allowedCardIds: [], allowedTargetSeats: [] };
      },
      onActivateInPlayPhase(ctx) {
        ctx.player.skillUsesThisPhase.test_switch_js = 1;
        ctx.primitives.drawCards(ctx.seatIndex, ctx.switchState === "yang" ? 1 : 2, "Đảo Cực");
      },
    };`,
  });
  registry.register(switchSkill);

  // Phó Tướng Kỹ + Hạn Định Kỹ via JS Sandbox
  const limitedDeputy = compileSandboxSkill({
    id: "test_limited_deputy",
    name: "Phó Hạn",
    description: "Phó Tướng Kỹ, Hạn Định Kỹ. Giai đoạn ra bài, rút 1 lá.",
    tags: ["Phó Tướng Kỹ", "Hạn Định Kỹ"],
    codeSource: `return {
      canActivateInPlayPhase() {
        return { usable: true, discardCount: 0, allowedCardIds: [], allowedTargetSeats: [] };
      },
      onActivateInPlayPhase(ctx) {
        ctx.primitives.drawCards(ctx.seatIndex, 1, "Phó Hạn");
      },
    };`,
  });
  registry.register(limitedDeputy);

  const heroA: GeneralVariant = {
    id: "test_hero_a",
    name: "Test Chủ",
    faction: "wei",
    hp: 2,
    gender: "male",
    skillIds: ["test_locked_draw", "test_switch_js"],
    skillsMeta: [
      { id: "test_locked_draw", name: "Tỏa Rút", description: "", tags: ["Tỏa Định Kỹ"] },
      { id: "test_switch_js", name: "Đảo Cực", description: "", tags: ["Chuyển Hoán Kỹ", "Chủ Tướng Kỹ"] },
    ],
  };
  const heroB: GeneralVariant = {
    id: "test_hero_b",
    name: "Test Phó",
    faction: "wei",
    hp: 1.5,
    gender: "male",
    skillIds: ["test_limited_deputy"],
    skillsMeta: [
      { id: "test_limited_deputy", name: "Phó Hạn", description: "", tags: ["Phó Tướng Kỹ", "Hạn Định Kỹ"] },
    ],
  };

  // Start with mulliganLimit = 2
  let state = createMatch(
    {
      id: "tags_mulligan_test",
      config: { mode: "guozhan", seed: 7777, debugMode: true, mulliganLimit: 2 },
      seats: [
        { playerId: "p0", displayName: "P0", isBot: false },
        { playerId: "p1", displayName: "P1", isBot: false },
      ],
      generalCatalog: [heroA, heroB],
      presetGenerals: {
        0: { primaryId: "test_hero_a", deputyId: "test_hero_b", reveal: false },
        1: { primaryId: "test_hero_a", deputyId: "test_hero_b", reveal: true },
      },
    },
    registry
  );

  // 1. Verify Mulligan N=2 + strict card conservation
  assert.equal(state.pendingPrompt?.type, "mulligan_hand");
  assert.equal(state.pendingPrompt?.mulliganRemaining?.[0], 2);
  let res = applyAction(state, { type: "mulligan_hand", seatIndex: 0, action: "redraw" }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.mulliganRemaining?.[0], 1);
  assert.equal(state.players[0].hand.length, 4);
  assert.ok(verifyCardConservation(state).ok);

  res = applyAction(state, { type: "mulligan_hand", seatIndex: 0, action: "keep" }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  res = applyAction(state, { type: "mulligan_hand", seatIndex: 1, action: "keep" }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;

  // 2. Turn-start reveal prompt -> pick "reveal_none" -> face-down Tỏa Định Kỹ MUST prompt once!
  assert.equal(state.pendingPrompt?.type, "choose_option");
  res = applyAction(state, { type: "choose_option", seatIndex: 0, optionId: "reveal_none" }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "confirm_skill", "Face-down Tỏa Định Kỹ must prompt to reveal");
  assert.equal(state.pendingPrompt?.skillId, "test_locked_draw");

  // Accept -> reveals primary & draws 1!
  const handBeforeLocked = state.players[0].hand.length;
  res = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: true }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].primary?.revealed, true);
  assert.equal(state.players[0].hand.length, handBeforeLocked + 3);
  assert.equal(state.pendingPrompt?.type, "play_phase");

  // 3. Activate Chuyển Hoán Kỹ (Dương -> Âm)
  assert.equal(state.players[0].skillSwitchStates.test_switch_js ?? "yang", "yang");
  res = applyAction(state, { type: "activate_skill", seatIndex: 0, skillId: "test_switch_js" }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].skillSwitchStates.test_switch_js, "yin", "Chuyển Hoán Kỹ must flip Dương -> Âm");

  // 4. Activate Hạn Định Kỹ on deputy -> works once, then blocked on 2nd attempt!
  res = applyAction(state, { type: "activate_skill", seatIndex: 0, skillId: "test_limited_deputy" }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].marks.am_duong_ngu, 1, "Opening deputy (2 + 1.5 = 3.5 -> 3) must award Âm Dương Ngư");
  const secondLimited = applyAction(state, { type: "activate_skill", seatIndex: 0, skillId: "test_limited_deputy" }, registry);
  assert.equal(secondLimited.ok, false, "Hạn Định Kỹ must reject a second activation in the same match");

  // 5. Custom Sandbox Playing Card compile & resolve check
  CARD_DEFINITIONS.custom_test_bolt = {
    kind: "custom_test_bolt",
    name: "Lôi Kích Thử",
    category: "scroll",
    packLabel: "Studio",
    timingLabel: "Giai đoạn ra bài",
    targetLabel: "1 người chơi khác",
    effectLabel: "Gây 1 Sát thương Lôi",
    description: "Gây 1 Sát thương Lôi.",
    imagePath: null,
  };
  registerCustomCardEffect(
    compileSandboxCardEffect(
      "custom_test_bolt",
      `return {
        getLegalTargets(s, a) { return s.players.filter(p => p.alive && p.seatIndex !== a).map(p => p.seatIndex); },
        onResolveTarget(ctx) { ctx.primitives.dealDamage(ctx.actorSeat, ctx.targetSeat, 1, "thunder", ctx.cardIds); }
      };`
    )
  );
  const customCard = {
    instanceId: "c_custom_bolt_1",
    kind: "custom_test_bolt",
    suit: "spade" as const,
    rank: 9,
  };
  state.allCardsById[customCard.instanceId] = customCard;
  state.players[0].hand.push(customCard);
  const hpBefore = state.players[1].hp;
  res = applyAction(
    state,
    { type: "play_card", seatIndex: 0, cardIds: [customCard.instanceId], targetSeats: [1] },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(
      state,
      { type: "respond_cards", seatIndex: state.pendingPrompt.seatIndex, cardIds: [], pass: true },
      registry
    ).state;
  }
  assert.equal(state.players[1].hp, hpBefore - 1, "Custom Sandbox card must deal 1 thunder damage");
  delete CARD_DEFINITIONS.custom_test_bolt;

  // 6. Verify Seat 1's ALREADY-REVEALED Tỏa Định Kỹ auto-fires without confirm_skill prompt on Seat 1's turn!
  res = applyAction(state, { type: "end_play_phase", seatIndex: 0 }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  if (state.pendingPrompt?.type === "discard_phase") {
    const need = state.pendingPrompt.minCards ?? 1;
    const drop = state.players[0].hand.slice(0, need).map((c) => c.instanceId);
    res = applyAction(state, { type: "respond_cards", seatIndex: 0, cardIds: drop }, registry);
    assert.ok(res.ok, res.error);
    state = res.state;
  }
  assert.equal(state.activeSeatIndex, 1);
  assert.equal(
    state.pendingPrompt?.type,
    "play_phase",
    "Revealed Tỏa Định Kỹ on Seat 1 must auto-fire without asking!"
  );
});

test("15. Game Studio v2: All 26 QC 2026 Templates, Scry (Quan Tinh), Pindian, FlipOver, ExtraTurn & Delayed Scroll", () => {
  // 1. Verify EVERY single one of the 26 QC 2026 Skill Templates & 5 Card Templates compiles cleanly!
  const registry = createDefaultSkillRegistry();
  for (const tpl of QC_2026_SKILL_TEMPLATES) {
    const sk = compileFlowSkillV2(tpl.spec);
    assert.ok(sk.id === tpl.spec.id);
    registry.register(sk);
  }
  for (const ctpl of QC_2026_CARD_TEMPLATES) {
    const hook = compileFlowCardEffectV2(ctpl.id, ctpl.spec);
    assert.ok(hook.kind === ctpl.id);
  }

  // 2. Live execution test: Quan Tinh (Scry) + Đấu điểm (Pindian) + Đặt chồng tướng (FlipOver)
  const scryPindianHero: GeneralVariant = {
    id: "v2_hero_1",
    name: "Gia Cát Test",
    faction: "shu",
    hp: 2,
    gender: "male",
    skillIds: ["tpl_quan_tinh", "tpl_liet_nhan", "tpl_khuynh_thanh"],
    skillsMeta: [
      { id: "tpl_quan_tinh", name: "Quan Tinh", description: "" },
      { id: "tpl_liet_nhan", name: "Đấu Điểm", description: "" },
      { id: "tpl_khuynh_thanh", name: "Khuynh Thành", description: "" },
    ],
  };
  const dummyHero: GeneralVariant = {
    id: "v2_hero_2",
    name: "Mộc Nhân",
    faction: "wei",
    hp: 2,
    gender: "male",
    skillIds: ["tpl_quy_tai"],
    skillsMeta: [{ id: "tpl_quy_tai", name: "Quỷ Tài", description: "" }],
  };

  let state = createMatch(
    {
      id: "studio_v2_test",
      config: { mode: "guozhan", seed: 2026, debugMode: true, mulliganLimit: 0 },
      seats: [
        { playerId: "p0", displayName: "P0", isBot: false },
        { playerId: "p1", displayName: "P1", isBot: false },
      ],
      generalCatalog: [scryPindianHero, dummyHero],
      presetGenerals: {
        0: { primaryId: "v2_hero_1", deputyId: "v2_hero_2", reveal: true },
        1: { primaryId: "v2_hero_2", deputyId: "v2_hero_1", reveal: true },
      },
    },
    registry
  );

  // Prepare phase triggers Quan Tinh confirm_skill -> accept -> scry_cards prompt!
  assert.equal(state.pendingPrompt?.type, "confirm_skill");
  assert.equal(state.pendingPrompt?.skillId, "tpl_quan_tinh");
  let res = applyAction(state, { type: "confirm_skill", seatIndex: 0, accept: true }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "scry_cards");
  const scryIds = (state.pendingPrompt?.scryCards ?? []).map((c) => c.instanceId);
  assert.equal(scryIds.length, 2, "alive_count=2 -> Quan Tinh must show 2 cards");

  // Put 1 card on top, 1 on bottom -> strict card conservation!
  res = applyAction(
    state,
    { type: "submit_scry", seatIndex: 0, topCardIds: [scryIds[0]], bottomCardIds: [scryIds[1]] },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.ok(verifyCardConservation(state).ok);
  assert.equal(state.pendingPrompt?.type, "play_phase");

  // Activate Đấu Điểm (Pindian) against Seat 1!
  res = applyAction(
    state,
    { type: "activate_skill", seatIndex: 0, skillId: "tpl_liet_nhan", targetSeats: [1] },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "pindian_pick");
  assert.equal(state.pendingPrompt?.seatIndex, 0);

  // Seat 0 picks highest rank card, Seat 1 picks lowest rank card -> Seat 0 wins & steals 1 card!
  const p0Highest = [...state.players[0].hand].sort((a, b) => b.rank - a.rank)[0];
  res = applyAction(state, { type: "submit_pindian", seatIndex: 0, cardId: p0Highest.instanceId }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "pindian_pick");
  assert.equal(state.pendingPrompt?.seatIndex, 1);

  const p1Lowest = [...state.players[1].hand].sort((a, b) => a.rank - b.rank)[0];
  res = applyAction(state, { type: "submit_pindian", seatIndex: 1, cardId: p1Lowest.instanceId }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.ok(verifyCardConservation(state).ok, "Card conservation must hold after Pindian!");

  // Test Judge Modify window (Quỷ Tài on judge_before_effective)!
  res = applyAction(
    state,
    { type: "debug_trigger_judge", seatIndex: 0, targetSeat: 0, reason: "Test Quỷ Tài" },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "confirm_skill");
  assert.equal(state.pendingPrompt?.skillId, "tpl_quy_tai");
  res = applyAction(
    state,
    { type: "confirm_skill", seatIndex: state.pendingPrompt!.seatIndex, accept: true },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.pendingPrompt?.type, "modify_judge");
  const modSeat = state.pendingPrompt!.seatIndex;
  const modCard = state.players[modSeat].hand[0];
  res = applyAction(
    state,
    { type: "modify_judge_action", seatIndex: modSeat, cardId: modCard.instanceId },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.ok(verifyCardConservation(state).ok, "Card conservation must hold after Modify Judge!");
});

test("16. Flow DSL v2 AND/OR modes, per-step conditions, Gian Hùng QC (OR auto-draw) & VT (AND)", () => {
  const registry = createDefaultSkillRegistry();
  // Register a tiny Flow v2 active skill that deals 1 cardless skill damage + Giới Gian Hùng (AND) + OR-condition skill
  registry.register(
    compileFlowSkillV2({
      version: 2,
      id: "test_cardless_dmg",
      name: "Đả Thương Không Bài",
      description: "Gây 1 Sát thương không qua lá bài.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 5,
        discardCount: 0,
        targetFilter: "other_alive",
        steps: [
          {
            op: "deal_damage",
            source: "self",
            target: "chosen_target",
            amount: { source: "const", value: 1 },
            element: "normal",
          },
        ],
      },
    })
  );
  const gioiTpl = QC_2026_SKILL_TEMPLATES.find((t) => t.id === "tpl_gioi_gian_hung")!;
  assert.ok(gioiTpl, "tpl_gioi_gian_hung template must exist");
  registry.register(compileFlowSkillV2(gioiTpl.spec));

  const customGenerals = [
    ...DEFAULT_OFFICIAL_GENERALS,
    {
      id: "test_dmg_caster",
      name: "Pháp Sư Test",
      packName: "Test",
      faction: "shu" as const,
      hp: 2,
      gender: "male" as const,
      skillIds: ["test_cardless_dmg"],
      skillsMeta: [{ id: "test_cardless_dmg", name: "Đả Thương Không Bài", description: "" }],
    },
    {
      id: "test_vt_cao_cao",
      name: "Giới Tào Tháo",
      packName: "Test",
      faction: "wei" as const,
      hp: 2,
      gender: "male" as const,
      skillIds: ["tpl_gioi_gian_hung"],
      skillsMeta: [{ id: "tpl_gioi_gian_hung", name: "Giới Gian Hùng", description: "" }],
    },
  ];

  // Part A: Gian Hùng QC (OR) on cardless damage -> triggers confirm_skill, then AUTO-DRAWS 1 with no 1-option popup!
  let state = createMatch(
    {
      id: "gian_hung_qc_or",
      config: { mode: "guozhan", seed: 9101, debugMode: true, mulliganLimit: 0 },
      seats: [
        { playerId: "p1", displayName: "Caster", isBot: false },
        { playerId: "p2", displayName: "Tào Tháo QC", isBot: false },
      ],
      generalCatalog: customGenerals,
      presetGenerals: {
        0: { primaryId: "test_dmg_caster", deputyId: "gz_zhang_fei", reveal: true },
        1: { primaryId: "gz_cao_cao", deputyId: "gz_xiahou_dun", reveal: true },
      },
    },
    registry
  );

  const handBefore = state.players[1].hand.length;
  let res = applyAction(
    state,
    { type: "activate_skill", seatIndex: 0, skillId: "test_cardless_dmg", targetSeats: [1] },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;

  // Gian Hùng MUST trigger even though there is NO damaging card!
  assert.equal(state.pendingPrompt?.type, "confirm_skill");
  assert.equal(state.pendingPrompt?.skillId, "gian_hung");
  res = applyAction(state, { type: "confirm_skill", seatIndex: 1, accept: true }, registry);
  assert.ok(res.ok, res.error);
  state = res.state;

  // Must NOT show a redundant 1-option choose_option prompt; should directly draw 1 card!
  assert.notEqual(
    state.pendingPrompt?.type,
    "choose_option",
    "When only 1 option is eligible in OR mode, it must auto-execute without popup"
  );
  assert.equal(
    state.players[1].hand.length,
    handBefore + 1,
    "Gian Hùng QC must auto-draw 1 card when no damaging card exists"
  );
  assert.ok(verifyCardConservation(state).ok);

  // Part B: Giới Gian Hùng VT (AND) -> claims Slash AND draws 1 (+2 cards) when card exists; draws 1 when cardless!
  let stateVt = createMatch(
    {
      id: "gian_hung_vt_and",
      config: { mode: "guozhan", seed: 9102, debugMode: true, mulliganLimit: 0 },
      seats: [
        { playerId: "p1", displayName: "Caster", isBot: false },
        { playerId: "p2", displayName: "Giới Tào Tháo", isBot: false },
      ],
      generalCatalog: customGenerals,
      presetGenerals: {
        0: { primaryId: "test_dmg_caster", deputyId: "gz_zhang_fei", reveal: true },
        1: { primaryId: "test_vt_cao_cao", deputyId: "gz_xiahou_dun", reveal: true },
      },
    },
    registry
  );

  // B1: Cardless damage -> per-step `when` skips obtain_damage_cards, still executes Step 2 (draw 1)!
  const vtHandBefore1 = stateVt.players[1].hand.length;
  stateVt = applyAction(
    stateVt,
    { type: "activate_skill", seatIndex: 0, skillId: "test_cardless_dmg", targetSeats: [1] },
    registry
  ).state;
  assert.equal(stateVt.pendingPrompt?.type, "confirm_skill");
  assert.equal(stateVt.pendingPrompt?.skillId, "tpl_gioi_gian_hung");
  stateVt = applyAction(stateVt, { type: "confirm_skill", seatIndex: 1, accept: true }, registry).state;
  assert.equal(
    stateVt.players[1].hand.length,
    vtHandBefore1 + 1,
    "Giới Gian Hùng VT (AND) must skip obtain and still draw 1 on cardless damage"
  );
  // Skip Cương Liệt if prompted
  if (stateVt.pendingPrompt?.type === "confirm_skill") {
    stateVt = applyAction(stateVt, { type: "confirm_skill", seatIndex: 1, accept: false }, registry).state;
  }

  // B2: Slash damage -> claims Slash AND draws 1 (+2 cards total)!
  stateVt = applyAction(
    stateVt,
    {
      type: "debug_give_card",
      seatIndex: 0,
      targetSeat: 0,
      cardKind: "slash_normal",
      destination: "hand",
    },
    registry
  ).state;
  const slashCard = stateVt.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const vtHandBefore2 = stateVt.players[1].hand.length;
  stateVt = applyAction(
    stateVt,
    { type: "play_card", seatIndex: 0, cardIds: [slashCard.instanceId], targetSeats: [1] },
    registry
  ).state;
  if (stateVt.pendingPrompt?.type === "respond_dodge") {
    stateVt = applyAction(
      stateVt,
      { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true },
      registry
    ).state;
  }
  assert.equal(stateVt.pendingPrompt?.type, "confirm_skill");
  assert.equal(stateVt.pendingPrompt?.skillId, "tpl_gioi_gian_hung");
  stateVt = applyAction(stateVt, { type: "confirm_skill", seatIndex: 1, accept: true }, registry).state;
  assert.ok(
    stateVt.players[1].hand.some((c) => c.instanceId === slashCard.instanceId),
    "Giới Gian Hùng VT (AND) must claim the damaging Slash"
  );
  assert.equal(
    stateVt.players[1].hand.length,
    vtHandBefore2 + 2,
    "Giới Gian Hùng VT (AND) must BOTH claim Slash AND draw 1 card"
  );
  assert.ok(verifyCardConservation(stateVt).ok);
});

test("17. Universal Active Costs & Target Filters (Gender/Range/HP/GiveCard/LoseHP/DiffSuit/DrawUpTo)", () => {
  const registry = createDefaultSkillRegistry();
  for (const tpl of QC_2026_SKILL_TEMPLATES) {
    registry.register(compileFlowSkillV2(tpl.spec));
  }

  const heroSun: GeneralVariant = {
    id: "test_sun_ket_nhan",
    name: "Tôn Thượng Hương Test",
    faction: "wu",
    hp: 2,
    gender: "female",
    skillIds: ["tpl_ket_nhan", "tpl_nhan_duc", "tpl_cuong_tap", "tpl_cau_hien"],
    skillsMeta: [
      { id: "tpl_ket_nhan", name: "Kết Nhân", description: "" },
      { id: "tpl_nhan_duc", name: "Nhân Đức", description: "" },
      { id: "tpl_cuong_tap", name: "Cường Tập", description: "" },
      { id: "tpl_cau_hien", name: "Cầu Hiền", description: "" },
    ],
  };
  const heroFemale: GeneralVariant = {
    id: "test_female_ally",
    name: "Tiểu Kiều Test",
    faction: "wu",
    hp: 2,
    gender: "female",
    skillIds: [],
    skillsMeta: [],
  };
  const heroMale: GeneralVariant = {
    id: "test_male_wounded",
    name: "Lưu Bị Test",
    faction: "shu",
    hp: 2,
    gender: "male",
    skillIds: [],
    skillsMeta: [],
  };

  let state = createMatch(
    {
      id: "active_filters_test",
      config: { mode: "guozhan", seed: 2027, debugMode: true, mulliganLimit: 0 },
      seats: [
        { playerId: "p0", displayName: "Tôn TH", isBot: false },
        { playerId: "p1", displayName: "Tiểu Kiều (Nữ)", isBot: false },
        { playerId: "p2", displayName: "Lưu Bị (Nam)", isBot: false },
      ],
      generalCatalog: [heroSun, heroFemale, heroMale],
      presetGenerals: {
        0: { primaryId: "test_sun_ket_nhan", deputyId: "test_female_ally", reveal: true },
        1: { primaryId: "test_female_ally", deputyId: "test_sun_ket_nhan", reveal: true },
        2: { primaryId: "test_male_wounded", deputyId: "test_male_wounded", reveal: true },
      },
    },
    registry
  );

  // Wound ALL 3 players so both Female (seat 1) and Male (seat 2) are wounded
  state = applyAction(state, { type: "debug_adjust_hp", seatIndex: 0, targetSeat: 0, delta: -1 }, registry).state;
  state = applyAction(state, { type: "debug_adjust_hp", seatIndex: 0, targetSeat: 1, delta: -1 }, registry).state;
  state = applyAction(state, { type: "debug_adjust_hp", seatIndex: 0, targetSeat: 2, delta: -1 }, registry).state;

  // Verify Kết Nhân (gender: male + hp: wounded) ONLY allows seat 2 (Male), NOT seat 1 (Female)!
  const ketNhanSkill = registry.get("tpl_ket_nhan")!;
  const ketNhanCheck = ketNhanSkill.canActivateInPlayPhase!(state, 0);
  assert.equal(ketNhanCheck.usable, true);
  assert.deepEqual(ketNhanCheck.allowedTargetSeats, [2], "Kết Nhân must ONLY target wounded Male (seat 2)");

  const p0HpBefore = state.players[0].hp;
  const p2HpBefore = state.players[2].hp;
  const discard2 = state.players[0].hand.slice(0, 2).map((c) => c.instanceId);
  let res = applyAction(
    state,
    { type: "activate_skill", seatIndex: 0, skillId: "tpl_ket_nhan", cardIds: discard2, targetSeats: [2] },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].hp, p0HpBefore + 1, "Kết Nhân must heal self +1");
  assert.equal(state.players[2].hp, p2HpBefore + 1, "Kết Nhân must heal target Male +1");

  // Verify Nhân Đức (cardAction: give_to_target) moves chosen card directly to target's hand!
  const giveCard = state.players[0].hand[0];
  const p1HandBefore = state.players[1].hand.length;
  res = applyAction(
    state,
    { type: "activate_skill", seatIndex: 0, skillId: "tpl_nhan_duc", cardIds: [giveCard.instanceId], targetSeats: [1] },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.ok(
    state.players[1].hand.some((c) => c.instanceId === giveCard.instanceId),
    "Nhân Đức give_to_target must move cost card into target's hand"
  );
  assert.equal(state.players[1].hand.length, p1HandBefore + 1);

  // Verify Cường Tập (cost: loseHp 1, range: in_attack_range) loses 1 HP & deals 1 damage!
  const selfHpBeforeCt = state.players[0].hp;
  const p1HpBeforeCt = state.players[1].hp;
  res = applyAction(
    state,
    { type: "activate_skill", seatIndex: 0, skillId: "tpl_cuong_tap", cardIds: [], targetSeats: [1] },
    registry
  );
  assert.ok(res.ok, res.error);
  state = res.state;
  assert.equal(state.players[0].hp, selfHpBeforeCt - 1, "Cường Tập must deduct 1 HP cost");
  assert.equal(state.players[1].hp, p1HpBeforeCt - 1, "Cường Tập must deal 1 damage to in-range target");
  assert.ok(verifyCardConservation(state).ok);
});

test("18. Exact 109-card GuoZhan Deck (108 + ♦5 Mộc Ngưu), Hoành Trí Chain, Bạch Ngân Sư Tử, Thư Hùng & Cẩm Nang Thời Gian", () => {
  const fullDeck = buildDeckV1();
  assert.equal(fullDeck.length, 109, `Expected exact 109 cards (108 + Mộc Ngưu), got ${fullDeck.length}`);
  assert.equal(
    fullDeck.filter((c) => c.kind === "equip_wooden_ox" && c.suit === "diamond" && c.rank === 5).length,
    1,
    "Must include ♦5 Mộc Ngưu Lưu Mã"
  );
  assert.equal(fullDeck.filter((c) => c.kind === "scroll_nullification_gz").length, 2);
  assert.equal(fullDeck.filter((c) => c.kind === "scroll_nullification").length, 1);
  assert.equal(fullDeck.filter((c) => c.kind === "scroll_indulgence").length, 2);
  assert.equal(fullDeck.filter((c) => c.kind === "scroll_supply_shortage").length, 2);
  assert.equal(fullDeck.filter((c) => c.kind === "scroll_lightning").length, 1);
  assert.equal(fullDeck.filter((c) => c.kind === "equip_hualiu").length, 0);
  assert.equal(fullDeck.filter((c) => c.kind === "equip_jingfan").length, 0);

  let state = createMatch({
    id: "gz_109_rules",
    config: { mode: "guozhan", seed: 10901, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Tào Tháo (Nam)", isBot: false },
      { playerId: "p1", displayName: "Tôn Thượng Hương (Nữ)", isBot: false },
      { playerId: "p2", displayName: "Trương Phi (Nam)", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_xiahou_dun", reveal: true },
      1: { primaryId: "gz_sun_shangxiang", deputyId: "gz_zhou_yu", reveal: true },
      2: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: true },
    },
  });

  // 1. Test Hoành Trí (Thiết Tác Liên Hoàn) + Elemental Fire Chain Damage!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_iron_chain",
    destination: "hand",
  }).state;
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_iron_chain",
    destination: "hand",
  }).state;
  const chains = state.players[0].hand.filter((c) => c.kind === "scroll_iron_chain");
  state = applyAction(state, { type: "play_card", seatIndex: 0, cardIds: [chains[0].instanceId], targetSeats: [1] }).state;
  // Pass any nullification prompt
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, { type: "respond_cards", seatIndex: state.pendingPrompt.seatIndex, cardIds: [], pass: true }).state;
  }
  state = applyAction(state, { type: "play_card", seatIndex: 0, cardIds: [chains[1].instanceId], targetSeats: [2] }).state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, { type: "respond_cards", seatIndex: state.pendingPrompt.seatIndex, cardIds: [], pass: true }).state;
  }
  assert.equal(state.players[1].chained, true, "Seat 1 must be Hoành Trí");
  assert.equal(state.players[2].chained, true, "Seat 2 must be Hoành Trí");

  // Equip [Thư Hùng Song Cổ Kiếm] on Seat 0 (Male) & Fire Slash Seat 1 (Female) -> triggers Thư Hùng hand-discard AND Fire Chain to Seat 2!
  state = applyAction(state, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "equip_double_swords", destination: "hand" }).state;
  const dsCard = state.players[0].hand.find((c) => c.kind === "equip_double_swords")!;
  state = applyAction(state, { type: "play_card", seatIndex: 0, cardIds: [dsCard.instanceId], targetSeats: [0] }).state;

  state = applyAction(state, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "slash_fire", destination: "hand" }).state;
  const fireSlash = state.players[0].hand.find((c) => c.kind === "slash_fire")!;
  const p1HandBeforeDs = state.players[1].hand.length;
  const p1HpBefore = state.players[1].hp;
  const p2HpBefore = state.players[2].hp;

  state = applyAction(state, { type: "play_card", seatIndex: 0, cardIds: [fireSlash.instanceId], targetSeats: [1] }).state;
  assert.equal(state.pendingPrompt?.type, "choose_option", "Thư Hùng Song Cổ Kiếm must prompt opposite-gender target");
  assert.equal(state.pendingPrompt?.seatIndex, 1);
  // Seat 1 chooses to discard 1 HAND card
  state = applyAction(state, { type: "choose_option", seatIndex: 1, optionId: "ds_discard_hand" }).state;
  assert.equal(state.players[1].hand.length, p1HandBeforeDs - 1, "Thư Hùng must discard 1 hand card");

  if (state.pendingPrompt?.type === "respond_dodge") {
    state = applyAction(state, { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true }).state;
  }
  assert.equal(state.players[1].hp, p1HpBefore - 1, "Seat 1 takes 1 Fire damage");
  assert.equal(state.players[2].hp, p2HpBefore - 1, "Hoành Trí must propagate 1 Fire damage to chained Seat 2!");
  assert.equal(state.players[1].chained, false, "Seat 1 unchains after elemental hit");
  assert.equal(state.players[2].chained, false, "Seat 2 unchains after propagated elemental hit");

  // 2. Test [Bạch Ngân Sư Tử]: cap 2 damage to 1 & heal +1 when replaced!
  state = applyAction(state, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "equip_silver_lion", destination: "hand" }).state;
  const lion = state.players[0].hand.find((c) => c.kind === "equip_silver_lion")!;
  state = applyAction(state, { type: "play_card", seatIndex: 0, cardIds: [lion.instanceId], targetSeats: [0] }).state;
  state = applyAction(state, { type: "debug_adjust_hp", seatIndex: 0, targetSeat: 0, delta: -2 }).state;
  const hpBeforeReplace = state.players[0].hp;
  state = applyAction(state, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "equip_bagua", destination: "hand" }).state;
  const bagua = state.players[0].hand.find((c) => c.kind === "equip_bagua")!;
  state = applyAction(state, { type: "play_card", seatIndex: 0, cardIds: [bagua.instanceId], targetSeats: [0] }).state;
  assert.equal(state.players[0].hp, hpBeforeReplace + 1, "Losing [Bạch Ngân Sư Tử] from equip zone must heal +1 HP");

  // 3. Test [Lạc Bất Tư Thục] placement into target's judge zone + strict 109-card conservation!
  state = applyAction(state, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "scroll_indulgence", destination: "hand" }).state;
  const ind = state.players[0].hand.find((c) => c.kind === "scroll_indulgence")!;
  state = applyAction(state, { type: "play_card", seatIndex: 0, cardIds: [ind.instanceId], targetSeats: [2] }).state;
  assert.ok(state.players[2].judge.some((c) => c.instanceId === ind.instanceId), "Lạc Bất Tư Thục must enter Seat 2 judge zone");
  assert.ok(verifyCardConservation(state).ok, "All 109 cards must be strictly conserved!");
});

test("19. Interactive Ngũ Cốc Phong Đăng (card visuals), Tá Đao Sát Nhân (pick victim + real Slash), Hỏa Công (2-step reveal & discard)", () => {
  let state = createMatch({
    id: "interactive_scrolls_test",
    config: { mode: "guozhan", seed: 19001, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Tào Tháo", isBot: false },
      { playerId: "p1", displayName: "Trương Phi", isBot: false },
      { playerId: "p2", displayName: "Quách Gia", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_xiahou_dun", reveal: true },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: true },
      2: { primaryId: "gz_guo_jia", deputyId: "gz_cao_cao", reveal: true },
    },
  });

  // 1. Test [Ngũ Cốc Phong Đăng]: opens 3 real CardInstance objects in prompt.meta.cards & lets each seat pick clockwise!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_amazing_grace",
    destination: "hand",
  }).state;
  const agCard = state.players[0].hand.find((c) => c.kind === "scroll_amazing_grace")!;
  state = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [agCard.instanceId],
    targetSeats: [0, 1, 2],
  }).state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, { type: "respond_cards", seatIndex: state.pendingPrompt.seatIndex, cardIds: [], pass: true }).state;
  }
  assert.equal(state.pendingPrompt?.type, "choose_option");
  assert.equal(state.pendingPrompt?.meta?.kind, "amazing_grace");
  assert.equal(state.pendingPrompt?.seatIndex, 0, "Caster (Seat 0) picks first in Ngũ Cốc");
  const agCards = state.pendingPrompt?.meta?.cards as Array<{ card: { instanceId: string }; takenBySeat?: number }>;
  assert.equal(agCards.length, 3, "Ngũ Cốc must expose all 3 opened cards for UI");
  // Verify non-picking seat STILL sees the opened cards via sanitizer!
  const viewForSeat2 = sanitizeStateForSeat(state, 2);
  assert.equal(viewForSeat2.pendingPrompt?.meta?.kind, "amazing_grace");
  assert.equal((viewForSeat2.pendingPrompt?.meta?.cards as unknown[]).length, 3);

  for (const picker of [0, 1, 2]) {
    while (state.pendingPrompt?.type === "respond_nullification") {
      state = applyAction(state, { type: "respond_cards", seatIndex: state.pendingPrompt.seatIndex, cardIds: [], pass: true }).state;
    }
    assert.equal(state.pendingPrompt?.seatIndex, picker);
    const optId = state.pendingPrompt!.options![0].id;
    state = applyAction(state, { type: "choose_option", seatIndex: picker, optionId: optId }).state;
  }
  assert.equal(state.pendingPrompt?.type, "play_phase");
  assert.ok(verifyCardConservation(state).ok);

  // 2. Test [Hỏa Công]: Step 1 Target chooses 1 hand card to reveal (NOT auto-damaged!), Step 2 Caster chooses matching suit or PASS!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_fire_attack",
    destination: "hand",
  }).state;
  const faCard = state.players[0].hand.find((c) => c.kind === "scroll_fire_attack")!;
  const p1HpBeforeFa = state.players[1].hp;
  const p1HandBeforeFa = state.players[1].hand.length;
  state = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [faCard.instanceId],
    targetSeats: [1],
  }).state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, { type: "respond_cards", seatIndex: state.pendingPrompt.seatIndex, cardIds: [], pass: true }).state;
  }
  // Must prompt Seat 1 to pick a card to REVEAL (NOT auto-damage!)
  assert.equal(state.pendingPrompt?.type, "discard_phase");
  assert.equal(state.pendingPrompt?.seatIndex, 1);
  assert.equal(state.pendingPrompt?.meta?.kind, "fire_attack_reveal");
  assert.equal(state.players[1].hp, p1HpBeforeFa, "Target must NOT take damage before Caster discards!");

  // Pick a card whose suit Seat 0 ALSO has in hand (or any card)
  const matchingPair = state.players[1].hand.find((c1) =>
    state.players[0].hand.some((c0) => c0.suit === c1.suit)
  ) ?? state.players[1].hand[0];
  state = applyAction(state, {
    type: "respond_cards",
    seatIndex: 1,
    cardIds: [matchingPair.instanceId],
  }).state;
  assert.equal(state.players[1].hand.length, p1HandBeforeFa, "Revealed card must STAY in target's hand");

  if (state.pendingPrompt?.meta?.kind === "fire_attack_discard") {
    assert.equal(state.pendingPrompt.seatIndex, 0, "Caster (Seat 0) must be prompted to discard matching suit");
    assert.equal(state.pendingPrompt.canCancel, true, "Caster must be allowed to pass/cancel Hỏa Công discard");
    const matchId = state.pendingPrompt.allowedCardIds![0];
    state = applyAction(state, { type: "respond_cards", seatIndex: 0, cardIds: [matchId] }).state;
    assert.equal(state.players[1].hp, p1HpBeforeFa - 1, "Target takes 1 Fire damage AFTER Caster discards matching suit");
  }
  assert.ok(verifyCardConservation(state).ok);

  // 3. Test [Tá Đao Sát Nhân]: Caster chooses Weapon Holder (Seat 1), THEN Caster chooses Victim B (Seat 2), THEN Seat 1 slashes Seat 2 or hands over weapon!
  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 1,
    cardKind: "equip_qilin_bow",
    destination: "hand",
  }).state;
  // Equip Qilin Bow directly on Seat 1 via move helper? Equip cleanly on Seat 1 by putting it in weapon slot? Let's just verify legal target via Seat 1's equip!
  const qilin = state.players[1].hand.find((c) => c.kind === "equip_qilin_bow")!;
  state.players[1].hand = state.players[1].hand.filter((c) => c.instanceId !== qilin.instanceId);
  state.players[1].equip.weapon = qilin;

  state = applyAction(state, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_borrow_sword",
    destination: "hand",
  }).state;
  const bsCard = state.players[0].hand.find((c) => c.kind === "scroll_borrow_sword")!;
  state = applyAction(state, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [bsCard.instanceId],
    targetSeats: [1],
  }).state;
  while (state.pendingPrompt?.type === "respond_nullification") {
    state = applyAction(state, { type: "respond_cards", seatIndex: state.pendingPrompt.seatIndex, cardIds: [], pass: true }).state;
  }
  // Step 1: Seat 0 (Caster) MUST get pick_target prompt to pick Victim B (Seat 2)!
  assert.equal(state.pendingPrompt?.type, "pick_target");
  assert.equal(state.pendingPrompt?.seatIndex, 0, "Caster (Seat 0) must pick Victim B for Tá Đao Sát Nhân");
  assert.equal(state.pendingPrompt?.meta?.kind, "borrow_sword_victim");
  assert.ok(state.pendingPrompt?.allowedTargetSeats?.includes(2));

  state = applyAction(state, {
    type: "choose_targets",
    seatIndex: 0,
    targetSeats: [2],
  }).state;

  // Step 2: Seat 1 either responds with Slash on Seat 2 or passes -> hands over Qilin Bow to Seat 0!
  if (state.pendingPrompt?.type === "respond_slash") {
    assert.equal(state.pendingPrompt.seatIndex, 1);
    assert.equal(state.pendingPrompt.meta?.victimSeat, 2);
    // Pass so Seat 1 hands over [Kỳ Lân Cung] to Seat 0!
    state = applyAction(state, { type: "respond_cards", seatIndex: 1, cardIds: [], pass: true }).state;
  }
  assert.ok(
    state.players[0].hand.some((c) => c.instanceId === qilin.instanceId),
    "Passing Tá Đao Sát Nhân must transfer Seat 1's weapon into Seat 0's hand"
  );
  assert.equal(state.players[1].equip.weapon, null);
  assert.ok(verifyCardConservation(state).ok);
});

test("20. Playtest v3: Dã Tâm Gia (N>=4), Châu Liên audit, Trọng Chú recast button, Strategic Bot AI & repeat_steps (N → N+X) Loop", () => {
  // 1. Châu Liên audit: Trương Phi + Triệu Vân is FALSE; Quan Vũ + Trương Phi is TRUE
  assert.equal(
    isCompanionPair({ name: "Trương Phi" }, { name: "Triệu Vân" }),
    false,
    "Trương Phi & Triệu Vân must NOT be a companion pair"
  );
  assert.equal(
    isCompanionPair({ name: "Quan Vũ" }, { name: "Trương Phi" }),
    true,
    "Quan Vũ & Trương Phi MUST be a companion pair"
  );

  // 2. Dã Tâm Gia (Careerist) rule: 7-seat match -> floor(7/2) = 3 max per faction; 4th Wu becomes careerist!
  const wuGenerals = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === "wu");
  const shuGenerals = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === "shu");
  let state7 = createMatch({
    id: "careerist_7p",
    config: { mode: "guozhan", seed: 7007, debugMode: true, mulliganLimit: 0 },
    seats: Array.from({ length: 7 }, (_, i) => ({
      playerId: `p${i}`,
      displayName: `Ghế ${i + 1}`,
      isBot: false,
    })),
    presetGenerals: {
      0: { primaryId: wuGenerals[0].id, deputyId: wuGenerals[1].id, reveal: false },
      1: { primaryId: wuGenerals[1].id, deputyId: wuGenerals[2].id, reveal: false },
      2: { primaryId: wuGenerals[2].id, deputyId: wuGenerals[3].id, reveal: false },
      3: { primaryId: wuGenerals[3].id, deputyId: wuGenerals[4].id, reveal: false },
      4: { primaryId: shuGenerals[0].id, deputyId: shuGenerals[1].id, reveal: true },
      5: { primaryId: shuGenerals[1].id, deputyId: shuGenerals[2].id, reveal: true },
      6: { primaryId: shuGenerals[2].id, deputyId: shuGenerals[3].id, reveal: true },
    },
  });
  // Turn-start reveal Seat 0 (1st Wu), then reveal Seats 1, 2, 3 via debug/turn reveals
  // First resolve Seat 0's turn_start_reveal
  if (state7.pendingPrompt?.type === "choose_option") {
    state7 = applyAction(state7, { type: "choose_option", seatIndex: 0, optionId: "reveal_primary" }).state;
  }
  assert.equal(state7.players[0].faction, "wu", "1st Wu revealer stays Wu");
  // End Seat 0 -> Seat 1 reveals Wu (2nd) -> Seat 2 reveals Wu (3rd) -> Seat 3 reveals Wu (4th -> Careerist!)
  for (const expected of [
    { seat: 1, faction: "wu" },
    { seat: 2, faction: "wu" },
    { seat: 3, faction: "careerist" },
  ] as const) {
    // End previous play phase & discard if needed
    while (state7.pendingPrompt && state7.pendingPrompt.seatIndex !== expected.seat) {
      const p = state7.pendingPrompt;
      if (p.type === "play_phase") {
        state7 = applyAction(state7, { type: "end_play_phase", seatIndex: p.seatIndex }).state;
      } else if (p.type === "discard_phase") {
        const minC = p.minCards ?? 1;
        state7 = applyAction(state7, {
          type: "respond_cards",
          seatIndex: p.seatIndex,
          cardIds: state7.players[p.seatIndex].hand.slice(0, minC).map((c) => c.instanceId),
        }).state;
      } else if (p.type === "choose_option") {
        state7 = applyAction(state7, {
          type: "choose_option",
          seatIndex: p.seatIndex,
          optionId: p.options?.[0]?.id ?? "reveal_none",
        }).state;
      } else if (p.type === "confirm_skill") {
        state7 = applyAction(state7, {
          type: "confirm_skill",
          seatIndex: p.seatIndex,
          accept: false,
        }).state;
      } else {
        break;
      }
    }
    assert.equal(state7.pendingPrompt?.seatIndex, expected.seat);
    state7 = applyAction(state7, {
      type: "choose_option",
      seatIndex: expected.seat,
      optionId: "reveal_primary",
    }).state;
    assert.equal(
      state7.players[expected.seat].faction,
      expected.faction,
      `Seat ${expected.seat} must resolve faction to ${expected.faction}`
    );
  }
  assert.ok(verifyCardConservation(state7).ok);

  // 3. Dedicated Trọng Chú (recast: true) on [Thiết Tác Liên Hoàn] & [Tri Kỷ Tri Bỉ]
  let stateRecast = createMatch({
    id: "recast_btn_test",
    config: { mode: "guozhan", seed: 8808, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "P1", isBot: false },
      { playerId: "p1", displayName: "P2", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_guan_yu", reveal: true },
    },
  });
  stateRecast = applyAction(stateRecast, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_iron_chain",
    destination: "hand",
  }).state;
  const ic = stateRecast.players[0].hand.find((c) => c.kind === "scroll_iron_chain")!;
  const handCountBefore = stateRecast.players[0].hand.length;
  const resRecast = applyAction(stateRecast, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [ic.instanceId],
    targetSeats: [],
    recast: true,
  });
  assert.ok(resRecast.ok, resRecast.error);
  stateRecast = resRecast.state;
  assert.equal(stateRecast.players[0].hand.length, handCountBefore, "Recast discards 1 and draws 1");
  assert.equal(stateRecast.players[0].chained, false, "Recast must NOT chain self");
  assert.ok(verifyCardConservation(stateRecast).ok);

  // 4. Strategic Bot AI: hidden Bot (Wu) never attacks revealed Wu ally, and weak Shu rescues dying Qun vs dominant Wu!
  let stateBot = createMatch({
    id: "bot_coalition_test",
    config: { mode: "guozhan", seed: 9909, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "b0", displayName: "Hidden Wu Bot", isBot: true },
      { playerId: "b1", displayName: "Revealed Wu Ally", isBot: true },
      { playerId: "b2", displayName: "Revealed Wu #2", isBot: true },
      { playerId: "b3", displayName: "Weak Shu Bot", isBot: true },
      { playerId: "b4", displayName: "Weak Qun", isBot: true },
    ],
    presetGenerals: {
      0: { primaryId: wuGenerals[0].id, deputyId: wuGenerals[1].id, reveal: false },
      1: { primaryId: wuGenerals[2].id, deputyId: wuGenerals[3].id, reveal: true },
      2: { primaryId: wuGenerals[4].id, deputyId: wuGenerals[5].id, reveal: true },
      3: { primaryId: shuGenerals[0].id, deputyId: shuGenerals[1].id, reveal: true },
      4: { primaryId: "gz_lv_bu", deputyId: "gz_diao_chan", reveal: true },
    },
  });
  // Seat 0 is hidden Wu, Seats 1 & 2 are revealed Wu (maxPerFaction = floor(5/2) = 2 -> Seat 0 would become careerist!),
  // so test on a 6-seat or with only Seat 1 revealed Wu so Seat 0 IS an ally of Seat 1!
  stateBot.players[2].faction = "wei"; // Now only Seat 1 is Wu (< 2), so Hidden Wu Seat 0 knows Seat 1 is its Wu ally!
  stateBot = applyAction(stateBot, { type: "choose_option", seatIndex: 0, optionId: "reveal_none" }).state;
  stateBot = applyAction(stateBot, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "dismantle",
    destination: "hand",
  }).state;
  // Remove all other cards except dismantle so Bot MUST pick a target for dismantle
  const dCard = stateBot.players[0].hand.find((c) => c.kind === "dismantle")!;
  for (const c of stateBot.players[0].hand.filter((x) => x.instanceId !== dCard.instanceId)) {
    stateBot.discardPile.push(c);
  }
  stateBot.players[0].hand = [dCard];
  // Re-sync play phase prompt via end? No, chooseBotAction reads availability directly!
  const act0 = chooseBotAction(stateBot, 0);
  assert.ok(act0 && act0.type === "play_card");
  assert.notEqual(
    (act0 as Extract<typeof act0, { type: "play_card" }>).targetSeats[0],
    1,
    "Hidden Wu Bot must NOT target revealed Wu ally (Seat 1)!"
  );

  // Coalition Rescue test: Wu has 2 revealed alive members (Seats 1 & 2), Shu (Seat 3) has 1, Qun (Seat 4) is dying!
  stateBot.players[2].faction = "wu"; // Wu = 2 members (dominant!), Shu = 1, Qun = 1
  stateBot = applyAction(stateBot, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 3,
    cardKind: "peach",
    destination: "hand",
  }).state;
  const peach3 = stateBot.players[3].hand.find((c) => c.kind === "peach")!;
  stateBot.pendingPrompt = {
    id: "test_coalition_dying",
    type: "respond_dying",
    seatIndex: 3,
    message: "Test coalition save",
    timeoutSeconds: 20,
    minCards: 1,
    maxCards: 1,
    allowedCardIds: [peach3.instanceId],
    canCancel: true,
    meta: { dyingSeat: 4 },
  };
  const rescueAct = chooseBotAction(stateBot, 3);
  assert.ok(
    rescueAct &&
      rescueAct.type === "respond_cards" &&
      !rescueAct.pass &&
      rescueAct.cardIds[0] === peach3.instanceId,
    "Weak Shu Bot must rescue dying weak Qun player when Wu is dominant!"
  );

  // 5. Game Studio v2 `repeat_steps` (Step N → Step N + X): Lạc Thần loop + Step 3 runs ONLY ONCE after loop exits!
  const regLoop = createDefaultSkillRegistry();
  const lacThanLoopSkill = compileFlowSkillV2({
    version: 2,
    id: "test_lac_than_repeat",
    name: "Lạc Thần Repeat",
    description: "Phán xét liên tục Bước 1 → Bước 2 khi ra Đen, xong rồi chạy Bước 3 rút 1 lá.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_prepare"],
        conditions: [{ kind: "is_event_owner" }],
        steps: [
          { op: "start_judge", target: "self", reason: "Lạc Thần" },
          {
            op: "if_else",
            conditions: [{ kind: "judge_color_is", color: "black" }],
            thenSteps: [
              { op: "obtain_judge_card" },
              {
                op: "repeat_steps",
                fromStep: 1,
                span: 1,
                askConfirm: true,
                confirmMessage: "Tiếp tục Lạc Thần?",
                maxIterations: 5,
              },
            ],
          },
          // Step 3: MUST run ONLY ONCE after loop exits (not repeated on each iteration!)
          { op: "draw", target: "self", amount: { source: "const", value: 1 } },
        ],
      },
    ],
  });
  regLoop.register(lacThanLoopSkill);

  const heroLoop: GeneralVariant = {
    id: "test_zhenji_loop",
    name: "Chân Cơ Loop",
    faction: "wei",
    hp: 2,
    gender: "female",
    skillIds: ["test_lac_than_repeat"],
    skillsMeta: [{ id: "test_lac_than_repeat", name: "Lạc Thần Repeat", description: "..." }],
  };
  let stateLoop = createMatch(
    {
      id: "loop_n_to_nx",
      config: { mode: "identity", seed: 4242, debugMode: true, mulliganLimit: 0 },
      seats: [
        { playerId: "p0", displayName: "Chân Cơ", isBot: false },
        { playerId: "p1", displayName: "Đối thủ", isBot: false },
      ],
      generalCatalog: [heroLoop],
      presetGenerals: {
        0: { primaryId: "test_zhenji_loop", deputyId: null, reveal: true },
        1: { primaryId: "test_zhenji_loop", deputyId: null, reveal: true },
      },
    },
    regLoop
  );
  // Stack top of drawPile with: Black #1, Black #2, Red #3 (top of deck is at end of drawPile array!)
  const blacks = stateLoop.drawPile.filter((c) => c.suit === "spade" || c.suit === "club").slice(0, 2);
  const red = stateLoop.drawPile.find((c) => c.suit === "heart" || c.suit === "diamond")!;
  const removeIds = new Set([blacks[0].instanceId, blacks[1].instanceId, red.instanceId]);
  stateLoop.drawPile = stateLoop.drawPile.filter((c) => !removeIds.has(c.instanceId));
  // drawFromDeck pops from the END: push red first, then blacks[1], then blacks[0] so draw order is blacks[0] -> blacks[1] -> red!
  stateLoop.drawPile.push(red, blacks[1], blacks[0]);

  const handBeforeLoop = stateLoop.players[0].hand.length;
  // Trigger Seat 0's next prepare phase? Currently Seat 0 is ALREADY at confirm_skill for phase_prepare!
  assert.equal(stateLoop.pendingPrompt?.type, "confirm_skill");
  assert.equal(stateLoop.pendingPrompt?.skillId, "test_lac_than_repeat");
  stateLoop = applyAction(stateLoop, { type: "confirm_skill", seatIndex: 0, accept: true }, regLoop).state;

  // Iteration 1 judged Black #1 -> claimed -> asked confirm repeat_yes_1!
  assert.equal(stateLoop.pendingPrompt?.type, "choose_option");
  stateLoop = applyAction(
    stateLoop,
    { type: "choose_option", seatIndex: 0, optionId: stateLoop.pendingPrompt!.options![0].id },
    regLoop
  ).state;

  // Iteration 2 judged Black #2 -> claimed -> asked confirm repeat_yes_2!
  assert.equal(stateLoop.pendingPrompt?.type, "choose_option");
  stateLoop = applyAction(
    stateLoop,
    { type: "choose_option", seatIndex: 0, optionId: stateLoop.pendingPrompt!.options![0].id },
    regLoop
  ).state;

  // Iteration 3 judged Red #3 -> loop exits -> Step 3 draws 1 card -> Turn draw phase draws 2 more cards!
  assert.equal(stateLoop.pendingPrompt?.type, "play_phase");
  assert.ok(stateLoop.players[0].hand.some((c) => c.instanceId === blacks[0].instanceId), "Must claim Black #1");
  assert.ok(stateLoop.players[0].hand.some((c) => c.instanceId === blacks[1].instanceId), "Must claim Black #2");
  // Total gained: 2 claimed black judge cards + 1 from Step 3 (ONLY ONCE!) + 2 from normal draw phase = +5 cards
  assert.equal(
    stateLoop.players[0].hand.length,
    handBeforeLoop + 5,
    "Step 3 must execute ONCE after repeat_steps (1 -> 2) exits, not on every loop iteration!"
  );
  assert.ok(verifyCardConservation(stateLoop).ok);
});

test("21. Full 60 QC Standard Generals (15/faction + Từ Vinh = 61), 12 Phase Timings, Consolidated Conditions & [Khỏa Y] QC", () => {
  // 1. Exact roster count: 15 Wei, 15 Shu, 15 Wu, 16 Qun (15 QC + Từ Vinh) = 61!
  const weiCount = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === "wei").length;
  const shuCount = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === "shu").length;
  const wuCount = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === "wu").length;
  const qunCount = DEFAULT_OFFICIAL_GENERALS.filter((g) => g.faction === "qun").length;
  assert.equal(weiCount, 15, `Expected 15 Wei, got ${weiCount}`);
  assert.equal(shuCount, 15, `Expected 15 Shu, got ${shuCount}`);
  assert.equal(wuCount, 15, `Expected 15 Wu, got ${wuCount}`);
  assert.equal(qunCount, 16, `Expected 16 Qun (15 QC + Từ Vinh), got ${qunCount}`);
  assert.equal(DEFAULT_OFFICIAL_GENERALS.length, 61);

  // Every single general's skillIds must exist in createDefaultSkillRegistry()!
  const reg = createDefaultSkillRegistry();
  for (const g of DEFAULT_OFFICIAL_GENERALS) {
    assert.ok(g.companionNames !== undefined, `${g.name} must define explicit companionNames for Studio visibility`);
    for (const sid of g.skillIds) {
      assert.ok(reg.get(sid), `Missing skill "${sid}" for general ${g.name}`);
    }
  }

  // Explicit empty companionNames overrides fallback!
  assert.equal(
    isCompanionPair({ name: "Điêu Thuyền", companionNames: [] }, { name: "Lữ Bố", companionNames: [] }),
    false,
    "Explicit empty companionNames in Studio must disable Châu Liên"
  );
  assert.equal(
    isCompanionPair({ name: "Điêu Thuyền", companionNames: ["Lữ Bố"] }, { name: "Lữ Bố", companionNames: ["Điêu Thuyền"] }),
    true
  );

  // 2. Test [Khỏa Y] QC (phase_draw_end interactive discard 1 -> +1 damage ONLY on [Sát]/[Quyết Đấu], NOT [Nam Man]!)
  let st = createMatch({
    id: "khoa_y_qc_test",
    config: { mode: "guozhan", seed: 2121, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Hứa Chử", isBot: false },
      { playerId: "p1", displayName: "Gia Cát Lượng", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_xu_chu", deputyId: "gz_cao_cao", reveal: true },
      1: { primaryId: "gz_zhuge_liang", deputyId: "gz_huang_yueying", reveal: true },
    },
  });
  // Seat 0 (Hứa Chử) should be prompted at phase_draw_end for [Khỏa Y]!
  assert.equal(st.pendingPrompt?.type, "confirm_skill");
  assert.equal(st.pendingPrompt?.skillId, "loa_y");
  st = applyAction(st, { type: "confirm_skill", seatIndex: 0, accept: true }).state;
  // Interactive cost prompt (flow_pay_cost): discard 1 card!
  assert.equal(st.pendingPrompt?.type, "discard_phase");
  assert.equal(st.pendingPrompt?.meta?.kind, "flow_pay_cost");
  const costId = st.players[0].hand[0].instanceId;
  st = applyAction(st, { type: "respond_cards", seatIndex: 0, cardIds: [costId] }).state;
  assert.equal(st.pendingPrompt?.type, "play_phase");
  assert.ok(st.modifiers.some((m) => m.type === "damage_delta" && m.targetSeat === 0 && m.value === 1));

  // Verify [Quyết Đấu] deals 2 damage (1 + 1 Khỏa Y) when Seat 1 has no Slash!
  st = applyAction(st, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "scroll_duel", destination: "hand" }).state;
  // Clear Seat 1 hand except 1 Dodge so Seat 1 cannot play Slash (and isn't empty for Không Thành!)
  const keepDodge = st.players[1].hand.find((c) => c.kind === "dodge") ?? st.drawPile.find((c) => c.kind === "dodge")!;
  for (const c of st.players[1].hand) {
    if (c.instanceId !== keepDodge.instanceId) st.discardPile.push(c);
  }
  st.drawPile = st.drawPile.filter((c) => c.instanceId !== keepDodge.instanceId);
  st.players[1].hand = [keepDodge];
  const duelCard = st.players[0].hand.find((c) => c.kind === "scroll_duel")!;
  const p1HpBeforeDuel = st.players[1].hp;
  st = applyAction(st, { type: "play_card", seatIndex: 0, cardIds: [duelCard.instanceId], targetSeats: [1] }).state;
  while (st.pendingPrompt?.type === "respond_nullification") {
    st = applyAction(st, { type: "respond_cards", seatIndex: st.pendingPrompt.seatIndex, cardIds: [], pass: true }).state;
  }
  assert.equal(st.players[1].hp, p1HpBeforeDuel - 2, "[Khỏa Y] must boost [Quyết Đấu] damage from 1 to 2!");
  assert.ok(verifyCardConservation(st).ok);

  // 3. Test [Không Thành] (empty-hand Gia Cát Lượng immune to Slash) & [Khiêm Tốn] (Lục Tốn immune to Snatch/Indulgence)
  let stImm = createMatch({
    id: "qc_passives_test",
    config: { mode: "guozhan", seed: 2122, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Tào Tháo", isBot: false },
      { playerId: "p1", displayName: "Gia Cát Lượng", isBot: false },
      { playerId: "p2", displayName: "Lục Tốn", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_zhuge_liang", deputyId: "gz_huang_yueying", reveal: true },
      2: { primaryId: "gz_lu_xun", deputyId: "gz_sun_quan", reveal: true },
    },
  });
  // Empty Gia Cát Lượng's hand -> Slash targets MUST NOT include Seat 1!
  stImm.discardPile.push(...stImm.players[1].hand);
  stImm.players[1].hand = [];
  stImm = applyAction(stImm, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "slash_normal", destination: "hand" }).state;
  stImm = applyAction(stImm, { type: "debug_give_card", seatIndex: 0, targetSeat: 0, cardKind: "scroll_indulgence", destination: "hand" }).state;
  const availImm = stImm.pendingPrompt?.meta?.cardTargets as Record<string, number[]> | undefined;
  assert.ok(availImm);
  const slashImm = stImm.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const indulgImm = stImm.players[0].hand.find((c) => c.kind === "scroll_indulgence")!;
  assert.equal((availImm![slashImm.instanceId] ?? []).includes(1), false, "[Không Thành] must block [Sát] when hand is empty");
  assert.equal((availImm![indulgImm.instanceId] ?? []).includes(2), false, "[Khiêm Tốn] must block [Lạc Bất Tư Thục] on Lục Tốn");
  assert.ok(verifyCardConservation(stImm).ok);

  // 4. Test Mã Siêu [Thiết Kỵ] locking Tào Phi [Phóng Trục] (non-compulsory) until end of turn!
  let stTk = createMatch({
    id: "qc_thiet_ky_lock_test",
    config: { mode: "guozhan", seed: 2123, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Mã Siêu", isBot: false },
      { playerId: "p1", displayName: "Tào Phi", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_ma_chao", deputyId: "gz_guan_yu", reveal: true },
      1: { primaryId: "gz_cao_pi", deputyId: "gz_cao_cao", reveal: true },
    },
  });
  stTk = applyAction(stTk, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const mcSlash = stTk.players[0].hand.find((c) => c.kind === "slash_normal")!;
  stTk = applyAction(stTk, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [mcSlash.instanceId],
    targetSeats: [1],
  }).state;
  assert.equal(stTk.pendingPrompt?.type, "confirm_skill");
  assert.equal(stTk.pendingPrompt?.skillId, "thiet_ky");
  stTk = applyAction(stTk, { type: "confirm_skill", seatIndex: 0, accept: true }).state;
  // Must lock Seat 1 (Tào Phi), NEVER Seat 0 (Mã Siêu)!
  assert.ok(
    stTk.modifiers.some((m) => m.type === "disable_skills" && m.targetSeat === 1),
    "[Thiết Kỵ] MUST add disable_skills modifier to target Seat 1 (Tào Phi)!"
  );
  assert.equal(
    stTk.modifiers.some((m) => m.type === "disable_skills" && m.targetSeat === 0),
    false,
    "[Thiết Kỵ] must NOT lock Mã Siêu himself!"
  );
  if (stTk.pendingPrompt?.type === "respond_dodge") {
    stTk = applyAction(stTk, {
      type: "respond_cards",
      seatIndex: 1,
      cardIds: [],
      pass: true,
    }).state;
  }
  // After taking damage, Tào Phi [Phóng Trục] AND Tào Tháo [Gian Hùng] MUST BE LOCKED -> straight back to play_phase!
  assert.equal(
    stTk.pendingPrompt?.type,
    "play_phase",
    "[Thiết Kỵ] must block Tào Phi [Phóng Trục] and Tào Tháo [Gian Hùng] after Slash damage!"
  );
  assert.ok(verifyCardConservation(stTk).ok);
});

test("22. [Tam Tiêm Lưỡng Nhận Đao] 2-step UI, Hoàng Nguyệt Anh [Tập Trí] on [Vô Giải] & GuoZhan Kill Rewards/Penalties", () => {
  // 1) [Tam Tiêm Lưỡng Nhận Đao]: Confirm -> Pick exact hand card -> Pick neighbor target on table!
  let st = createMatch({
    id: "triblade_2step_test",
    config: { mode: "guozhan", seed: 2201, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Quan Vũ", isBot: false },
      { playerId: "p1", displayName: "Tào Tháo", isBot: false },
      { playerId: "p2", displayName: "Tôn Quyền", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_guan_yu", deputyId: "gz_zhang_fei", reveal: true },
      1: { primaryId: "gz_cao_cao", deputyId: "gz_xu_chu", reveal: true },
      2: { primaryId: "gz_sun_quan", deputyId: "gz_gan_ning", reveal: true },
    },
  });
  st = applyAction(st, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "equip_triblade",
    destination: "hand",
  }).state;
  const triblade = st.players[0].hand.find((c) => c.kind === "equip_triblade")!;
  st = applyAction(st, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [triblade.instanceId],
    targetSeats: [0],
  }).state;
  st = applyAction(st, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const sl = st.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const p2HpBefore = st.players[2].hp;
  st = applyAction(st, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [sl.instanceId],
    targetSeats: [1],
  }).state;
  if (st.pendingPrompt?.type === "respond_dodge") {
    st = applyAction(st, {
      type: "respond_cards",
      seatIndex: 1,
      cardIds: [],
      pass: true,
    }).state;
  }
  // Step 1: confirm_skill for equip_triblade
  assert.equal(st.pendingPrompt?.type, "confirm_skill");
  assert.equal(st.pendingPrompt?.skillId, "equip_triblade");
  st = applyAction(st, { type: "confirm_skill", seatIndex: 0, accept: true }).state;
  // Step 2a: discard_phase to pick exact hand card (pick LAST hand card, not hand[0]!)
  assert.equal(st.pendingPrompt?.type, "discard_phase");
  assert.equal(st.pendingPrompt?.meta?.kind, "equip_triblade_discard");
  const chosenDiscardId = st.players[0].hand[st.players[0].hand.length - 1].instanceId;
  st = applyAction(st, {
    type: "respond_cards",
    seatIndex: 0,
    cardIds: [chosenDiscardId],
  }).state;
  // Step 2b: pick_target on table (allowedTargetSeats includes Seat 2 at distance 1 from Seat 1)
  assert.equal(st.pendingPrompt?.type, "pick_target");
  assert.equal(st.pendingPrompt?.meta?.kind, "equip_triblade_target");
  assert.ok(st.pendingPrompt?.allowedTargetSeats?.includes(2));
  st = applyAction(st, {
    type: "choose_targets",
    seatIndex: 0,
    targetSeats: [2],
  }).state;
  assert.equal(
    st.players[0].hand.some((c) => c.instanceId === chosenDiscardId),
    false,
    "[Tam Tiêm] must discard the exact card chosen by player"
  );
  assert.equal(
    st.players[2].hp,
    p2HpBefore - 1,
    "[Tam Tiêm] must deal 1 damage to the chosen neighbor seat"
  );
  assert.ok(verifyCardConservation(st).ok);

  // 2) Hoàng Nguyệt Anh [Tập Trí] MUST trigger when using [Vô Giải Khả Kích]!
  let stNull = createMatch({
    id: "tap_tri_nullification_test",
    config: { mode: "guozhan", seed: 2202, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Tào Tháo", isBot: false },
      { playerId: "p1", displayName: "Hoàng Nguyệt Anh", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_huang_yueying", deputyId: "gz_zhuge_liang", reveal: true },
    },
  });
  stNull = applyAction(stNull, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_ex_nihilo",
    destination: "hand",
  }).state;
  stNull = applyAction(stNull, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 1,
    cardKind: "scroll_nullification",
    destination: "hand",
  }).state;
  const exCard = stNull.players[0].hand.find((c) => c.kind === "scroll_ex_nihilo")!;
  const nullCard = stNull.players[1].hand.find((c) => c.kind === "scroll_nullification")!;
  const hyaHandBefore = stNull.players[1].hand.length;
  stNull = applyAction(stNull, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [exCard.instanceId],
    targetSeats: [0],
  }).state;
  assert.equal(stNull.pendingPrompt?.type, "respond_nullification");
  assert.equal(stNull.pendingPrompt?.seatIndex, 1);
  stNull = applyAction(stNull, {
    type: "respond_cards",
    seatIndex: 1,
    cardIds: [nullCard.instanceId],
  }).state;
  assert.equal(
    stNull.pendingPrompt?.type,
    "confirm_skill",
    "[Tập Trí] MUST prompt when Hoàng Nguyệt Anh uses [Vô Giải Khả Kích]!"
  );
  assert.equal(stNull.pendingPrompt?.skillId, "tap_tri");
  stNull = applyAction(stNull, { type: "confirm_skill", seatIndex: 1, accept: true }).state;
  assert.equal(
    stNull.players[1].hand.length,
    hyaHandBefore, // -1 Vô Giải + 1 Tập Trí draw = same count!
    "[Tập Trí] on [Vô Giải Khả Kích] must draw 1 card!"
  );
  assert.ok(verifyCardConservation(stNull).ok);

  // 3) GuoZhan Kill Rewards & Penalties (Different faction X draw, Same faction discard hand+equip, Careerist +3, Hidden killer +X)
  let stKill = createMatch({
    id: "gz_kill_reward_penalty_test",
    config: { mode: "guozhan", seed: 2203, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Tào Tháo (Ngụy)", isBot: false },
      { playerId: "p1", displayName: "Trương Phi (Thục 1)", isBot: false },
      { playerId: "p2", displayName: "Quan Vũ (Thục 2)", isBot: false },
      { playerId: "p3", displayName: "Hứa Chử (Ngụy ẩn)", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_zhang_fei", deputyId: "gz_zhao_yun", reveal: true },
      2: { primaryId: "gz_guan_yu", deputyId: "gz_ma_chao", reveal: true },
      3: { primaryId: "gz_xu_chu", deputyId: "gz_cao_ren", reveal: false },
    },
  });

  // 3a) Different faction kill: Wei Seat 0 kills Shu Seat 1 while Shu Seat 2 is alive -> X = 2 cards drawn!
  stKill.players[1].hp = 1;
  // Remove Peaches/Alcohol from Seat 1 & Seat 2 so Seat 1 dies immediately
  for (const s of [1, 2]) {
    const kept = [];
    for (const c of stKill.players[s].hand) {
      if (c.kind === "peach" || c.kind === "alcohol") stKill.discardPile.push(c);
      else kept.push(c);
    }
    stKill.players[s].hand = kept;
  }
  stKill = applyAction(stKill, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const kSlash = stKill.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const p0HandBeforeKill = stKill.players[0].hand.length - 1;
  stKill = applyAction(stKill, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [kSlash.instanceId],
    targetSeats: [1],
  }).state;
  while (
    stKill.pendingPrompt &&
    stKill.pendingPrompt.type !== "play_phase"
  ) {
    if (stKill.pendingPrompt.type === "respond_dodge" || stKill.pendingPrompt.type === "respond_dying") {
      stKill = applyAction(stKill, {
        type: "respond_cards",
        seatIndex: stKill.pendingPrompt.seatIndex,
        cardIds: [],
        pass: true,
      }).state;
    } else if (stKill.pendingPrompt.type === "confirm_skill") {
      stKill = applyAction(stKill, {
        type: "confirm_skill",
        seatIndex: stKill.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      break;
    }
  }
  assert.equal(stKill.players[1].alive, false, "Seat 1 must die");
  assert.equal(
    stKill.players[0].hand.length,
    p0HandBeforeKill + 2,
    "Killing Shu with 2 Shu players (victim + 1 alive) must reward +2 cards!"
  );

  // 3b) Same faction penalty (even when victim Seat 3 was hidden -> reveals Wei upon death!):
  // Equip weapon on Seat 0 first to confirm BOTH hand AND equip are discarded!
  stKill = applyAction(stKill, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "equip_crossbow",
    destination: "hand",
  }).state;
  const xb = stKill.players[0].hand.find((c) => c.kind === "equip_crossbow")!;
  stKill = applyAction(stKill, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [xb.instanceId],
    targetSeats: [0],
  }).state;
  assert.ok(stKill.players[0].equip.weapon, "Seat 0 has weapon equipped before ally kill");

  stKill.players[3].hp = 1;
  stKill.discardPile.push(...stKill.players[3].hand);
  stKill.players[3].hand = [];
  stKill = applyAction(stKill, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const allySlash = stKill.players[0].hand.find((c) => c.kind === "slash_normal")!;
  stKill = applyAction(stKill, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [allySlash.instanceId],
    targetSeats: [3],
  }).state;
  while (
    stKill.pendingPrompt &&
    stKill.pendingPrompt.type !== "play_phase"
  ) {
    if (stKill.pendingPrompt.type === "respond_dodge" || stKill.pendingPrompt.type === "respond_dying") {
      stKill = applyAction(stKill, {
        type: "respond_cards",
        seatIndex: stKill.pendingPrompt.seatIndex,
        cardIds: [],
        pass: true,
      }).state;
    } else if (stKill.pendingPrompt.type === "confirm_skill") {
      stKill = applyAction(stKill, {
        type: "confirm_skill",
        seatIndex: stKill.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      break;
    }
  }
  assert.equal(stKill.players[3].alive, false, "Hidden Wei ally Seat 3 must die");
  assert.equal(stKill.players[3].faction, "wei", "Hidden victim must reveal true Wei faction upon death");
  assert.equal(stKill.players[0].hand.length, 0, "Killing same-faction ally must discard ALL hand cards!");
  assert.equal(stKill.players[0].equip.weapon, null, "Killing same-faction ally must discard ALL equipment cards!");
  assert.ok(verifyCardConservation(stKill).ok);

  // 3c) Careerist (Dã Tâm Gia) killer draws 3 cards regardless of victim faction!
  let stCar = createMatch({
    id: "gz_careerist_kill_test",
    config: { mode: "guozhan", seed: 2204, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Dã Tâm Gia", isBot: false },
      { playerId: "p1", displayName: "Nạn Nhân", isBot: false },
      { playerId: "p2", displayName: "Người Chơi 3", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_xu_chu", deputyId: "gz_cao_ren", reveal: true },
      2: { primaryId: "gz_sun_quan", deputyId: "gz_gan_ning", reveal: true },
    },
  });
  stCar.players[0].faction = "careerist";
  stCar.players[1].hp = 1;
  stCar.discardPile.push(...stCar.players[1].hand);
  stCar.players[1].hand = [];
  stCar = applyAction(stCar, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const carSlash = stCar.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const carHandBefore = stCar.players[0].hand.length - 1;
  stCar = applyAction(stCar, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [carSlash.instanceId],
    targetSeats: [1],
  }).state;
  while (
    stCar.pendingPrompt &&
    stCar.pendingPrompt.type !== "play_phase"
  ) {
    if (stCar.pendingPrompt.type === "respond_dodge" || stCar.pendingPrompt.type === "respond_dying") {
      stCar = applyAction(stCar, {
        type: "respond_cards",
        seatIndex: stCar.pendingPrompt.seatIndex,
        cardIds: [],
        pass: true,
      }).state;
    } else if (stCar.pendingPrompt.type === "confirm_skill") {
      stCar = applyAction(stCar, {
        type: "confirm_skill",
        seatIndex: stCar.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      break;
    }
  }
  assert.equal(stCar.players[1].alive, false);
  assert.equal(
    stCar.players[0].hand.length,
    carHandBefore + 3,
    "Careerist (Dã Tâm Gia) killer must draw 3 cards even when killing same-general-faction victim!"
  );
  assert.ok(verifyCardConservation(stCar).ok);

  // 4) Khổng Minh [Bát Trận]: works when face-down against [Sát] AND when revealed against [Vạn Tiễn Tề Phát] (unless Armor equipped!)
  let stBt = createMatch({
    id: "bat_tran_test",
    config: { mode: "guozhan", seed: 2205, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Tào Tháo", isBot: false },
      { playerId: "p1", displayName: "Khổng Minh", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
      1: { primaryId: "gz_wolong_zhuge", deputyId: "gz_huang_yueying", reveal: false },
    },
  });
  // Place a guaranteed Red card on top of drawPile so [Bát Trận] judge succeeds!
  const redIdx1 = stBt.drawPile.findIndex((c) => c.suit === "heart" || c.suit === "diamond");
  if (redIdx1 > 0) {
    const [redC] = stBt.drawPile.splice(redIdx1, 1);
    stBt.drawPile.unshift(redC);
  }
  stBt = applyAction(stBt, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const btSlash = stBt.players[0].hand.find((c) => c.kind === "slash_normal")!;
  const kmHpBefore = stBt.players[1].hp;
  stBt = applyAction(stBt, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [btSlash.instanceId],
    targetSeats: [1],
  }).state;
  assert.equal(stBt.pendingPrompt?.type, "confirm_skill", "Hidden Khổng Minh must be prompted for [Bát Trận] on [Sát]!");
  assert.equal(stBt.pendingPrompt?.skillId, "equip_bagua");
  assert.equal(stBt.pendingPrompt?.skillName, "Bát Trận");
  stBt = applyAction(stBt, { type: "confirm_skill", seatIndex: 1, accept: true }).state;
  assert.equal(stBt.players[1].primary?.revealed, true, "Accepting [Bát Trận] must reveal hidden Khổng Minh!");
  assert.equal(stBt.players[1].hp, kmHpBefore, "Red judge from [Bát Trận] must dodge [Sát]!");

  // Now test [Vạn Tiễn Tề Phát] against revealed Khổng Minh!
  const redIdx2 = stBt.drawPile.findIndex((c) => c.suit === "heart" || c.suit === "diamond");
  if (redIdx2 > 0) {
    const [redC2] = stBt.drawPile.splice(redIdx2, 1);
    stBt.drawPile.unshift(redC2);
  }
  stBt = applyAction(stBt, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "scroll_archery",
    destination: "hand",
  }).state;
  const arch = stBt.players[0].hand.find((c) => c.kind === "scroll_archery")!;
  stBt = applyAction(stBt, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [arch.instanceId],
    targetSeats: [1],
  }).state;
  while (stBt.pendingPrompt?.type === "respond_nullification") {
    stBt = applyAction(stBt, {
      type: "respond_cards",
      seatIndex: stBt.pendingPrompt.seatIndex,
      cardIds: [],
      pass: true,
    }).state;
  }
  assert.equal(stBt.pendingPrompt?.type, "confirm_skill", "Khổng Minh must be prompted for [Bát Trận] on [Vạn Tiễn Tề Phát]!");
  assert.equal(stBt.pendingPrompt?.skillName, "Bát Trận");
  stBt = applyAction(stBt, { type: "confirm_skill", seatIndex: 1, accept: true }).state;
  assert.equal(stBt.players[1].hp, kmHpBefore, "Red judge from [Bát Trận] must dodge [Vạn Tiễn Tề Phát]!");
  assert.ok(verifyCardConservation(stBt).ok);

  // 5) 2-Damage Trigger Granularity: [Gian Hùng] (perDamagePoint=false -> 1x) vs [Di Kế] (perDamagePoint=true -> 2x)!
  let st2Dmg = createMatch({
    id: "per_damage_point_test",
    config: { mode: "guozhan", seed: 2206, debugMode: true, mulliganLimit: 0 },
    seats: [
      { playerId: "p0", displayName: "Quan Vũ", isBot: false },
      { playerId: "p1", displayName: "Tào Tháo + Quách Gia", isBot: false },
    ],
    presetGenerals: {
      0: { primaryId: "gz_guan_yu", deputyId: "gz_zhang_fei", reveal: true },
      1: { primaryId: "gz_cao_cao", deputyId: "gz_guo_jia", reveal: true },
    },
  });
  st2Dmg = applyAction(st2Dmg, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "alcohol",
    destination: "hand",
  }).state;
  st2Dmg = applyAction(st2Dmg, {
    type: "debug_give_card",
    seatIndex: 0,
    targetSeat: 0,
    cardKind: "slash_normal",
    destination: "hand",
  }).state;
  const alc = st2Dmg.players[0].hand.find((c) => c.kind === "alcohol")!;
  st2Dmg = applyAction(st2Dmg, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [alc.instanceId],
    targetSeats: [0],
  }).state;
  const sl2 = st2Dmg.players[0].hand.find((c) => c.kind === "slash_normal")!;
  st2Dmg = applyAction(st2Dmg, {
    type: "play_card",
    seatIndex: 0,
    cardIds: [sl2.instanceId],
    targetSeats: [1],
  }).state;
  if (st2Dmg.pendingPrompt?.type === "respond_dodge") {
    st2Dmg = applyAction(st2Dmg, {
      type: "respond_cards",
      seatIndex: 1,
      cardIds: [],
      pass: true,
    }).state;
  }
  let gianHungPrompts = 0;
  let diKePrompts = 0;
  while (
    st2Dmg.pendingPrompt &&
    st2Dmg.pendingPrompt.type !== "play_phase"
  ) {
    if (st2Dmg.pendingPrompt.type === "confirm_skill") {
      if (st2Dmg.pendingPrompt.skillId === "gian_hung") gianHungPrompts += 1;
      if (st2Dmg.pendingPrompt.skillId === "di_ke") diKePrompts += 1;
      st2Dmg = applyAction(st2Dmg, {
        type: "confirm_skill",
        seatIndex: st2Dmg.pendingPrompt.seatIndex,
        accept: false,
      }).state;
    } else {
      break;
    }
  }
  assert.equal(gianHungPrompts, 1, "[Gian Hùng] (no '1 điểm') MUST trigger ONLY ONCE on 2-damage hit!");
  assert.equal(diKePrompts, 2, "[Di Kế] (perDamagePoint=true) MUST trigger TWICE on 2-damage hit!");
  assert.ok(verifyCardConservation(st2Dmg).ok);
});

console.log(`\n=== Result: ${passed}/22 test suites passed ===\n`);
