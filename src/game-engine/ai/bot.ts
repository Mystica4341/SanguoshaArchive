import {
  canPairInGuoZhan,
  getPlayPhaseAvailability,
} from "../core/engine";
import type { FactionCode, GameAction, GameState } from "../core/types";
import { CARD_DEFINITIONS, isSlashKind } from "../rules/deck-v1";
import type { SkillRegistry, ViewAsSpec } from "../skills/framework";
import { createDefaultSkillRegistry } from "../skills/presets/official-v1";

const DEFAULT_REGISTRY = createDefaultSkillRegistry();

function getBotKnownFaction(
  state: GameState,
  botSeat: number
): FactionCode {
  const p = state.players[botSeat];
  if (!p) return "hidden";
  if (p.faction !== "hidden") return p.faction;
  // Fair AI: Bot knows its OWN hidden generals' faction (never peeks opponents!)
  const ownF = p.primary?.faction ?? p.deputy?.faction ?? "hidden";
  if (ownF === "hidden") return "hidden";
  if (state.config.mode === "guozhan" && state.players.length >= 4) {
    const maxPerFaction = Math.floor(state.players.length / 2);
    const existing = state.players.filter(
      (o) => o.seatIndex !== botSeat && o.faction === ownF
    ).length;
    if (existing >= maxPerFaction) return "careerist";
  }
  return ownF;
}

function isAlly(state: GameState, botSeat: number, otherSeat: number): boolean {
  if (botSeat === otherSeat) return true;
  if (state.players.length <= 2) return false;
  const b = state.players[otherSeat];
  if (!b) return false;
  if (state.config.mode === "guozhan") {
    const myFaction = getBotKnownFaction(state, botSeat);
    return (
      myFaction !== "hidden" &&
      myFaction !== "careerist" &&
      b.faction !== "hidden" &&
      b.faction !== "careerist" &&
      myFaction === b.faction
    );
  }
  return false;
}

function analyzeFactionBalance(state: GameState, botSeat: number): {
  myFaction: FactionCode;
  myPower: number;
  myCount: number;
  dominantFaction: FactionCode | null;
  factionCounts: Partial<Record<FactionCode, number>>;
  factionPower: Partial<Record<FactionCode, number>>;
} {
  const myFaction = getBotKnownFaction(state, botSeat);
  const factionCounts: Partial<Record<FactionCode, number>> = {};
  const factionPower: Partial<Record<FactionCode, number>> = {};

  for (const p of state.players) {
    if (!p.alive) continue;
    const f = p.seatIndex === botSeat ? myFaction : p.faction;
    if (f === "hidden" || f === "careerist") continue;
    const eqCount =
      (p.equip.weapon ? 1 : 0) +
      (p.equip.armor ? 1 : 0) +
      (p.equip.horse_minus ? 1 : 0) +
      (p.equip.horse_plus ? 1 : 0) +
      (p.equip.treasure ? 1 : 0);
    const score = p.hp * 2 + p.hand.length * 0.55 + eqCount * 0.75 + 2;
    factionCounts[f] = (factionCounts[f] ?? 0) + 1;
    factionPower[f] = (factionPower[f] ?? 0) + score;
  }

  const myCount =
    myFaction !== "hidden" && myFaction !== "careerist"
      ? (factionCounts[myFaction] ?? 1)
      : 1;
  const myPower =
    myFaction !== "hidden" && myFaction !== "careerist"
      ? (factionPower[myFaction] ?? 4)
      : 4;

  let dominantFaction: FactionCode | null = null;
  let bestDomScore = 0;
  for (const f of ["wei", "shu", "wu", "qun"] as const) {
    if (f === myFaction) continue;
    const cnt = factionCounts[f] ?? 0;
    const pwr = factionPower[f] ?? 0;
    const isDominant =
      cnt >= 2 && (cnt > myCount || (state.players.length >= 4 && pwr >= myPower * 1.45));
    if (isDominant && pwr > bestDomScore) {
      bestDomScore = pwr;
      dominantFaction = f;
    }
  }

  return { myFaction, myPower, myCount, dominantFaction, factionCounts, factionPower };
}

function pickBestEnemy(
  state: GameState,
  botSeat: number,
  candidates: number[]
): number | null {
  const enemies = candidates.filter((s) => !isAlly(state, botSeat, s));
  if (enemies.length === 0) return null;

  const { dominantFaction } =
    state.config.mode === "guozhan" && state.players.length >= 4
      ? analyzeFactionBalance(state, botSeat)
      : { dominantFaction: null };

  const targetPriority = (seat: number): number => {
    const p = state.players[seat];
    if (!p) return 999;
    // 0: Dominant enemy kingdom (team up against the strong!)
    if (dominantFaction && p.faction === dominantFaction) {
      return p.hp;
    }
    // 1: Other revealed enemy factions / careerists
    if (p.faction !== "hidden") {
      return 20 + p.hp;
    }
    // 2: Unrevealed (hidden) players — lowest priority so we attack known enemies first
    return 40 + p.hp;
  };

  enemies.sort((a, b) => targetPriority(a) - targetPriority(b));
  return enemies[0];
}

export function chooseBotAction(
  state: GameState,
  seatIndex: number,
  registry: SkillRegistry = DEFAULT_REGISTRY
): GameAction | null {
  const prompt = state.pendingPrompt;
  if (!prompt) return null;

  if (prompt.type === "draft_generals") {
    if (prompt.draftSelections?.[seatIndex]) return null;
    const pool = prompt.draftPools?.[seatIndex] ?? state.generalCatalog;
    if (state.config.mode === "guozhan") {
      for (let i = 0; i < pool.length; i += 1) {
        for (let j = i + 1; j < pool.length; j += 1) {
          if (canPairInGuoZhan(pool[i], pool[j])) {
            return {
              type: "submit_draft",
              seatIndex,
              primaryId: pool[i].id,
              deputyId: pool[j].id,
            };
          }
        }
      }
    }
    return {
      type: "submit_draft",
      seatIndex,
      primaryId: pool[0].id,
      deputyId: state.config.mode === "guozhan" ? (pool[1]?.id ?? null) : null,
    };
  }

  if (prompt.type === "mulligan_hand") {
    if (prompt.mulliganReady?.[seatIndex]) return null;
    const bot = state.players[seatIndex];
    const rem = prompt.mulliganRemaining?.[seatIndex] ?? 0;
    if (bot && rem > 0) {
      const slashCount = bot.hand.filter((c) => isSlashKind(c.kind)).length;
      const hasSaveOrDraw = bot.hand.some(
        (c) =>
          c.kind === "peach" ||
          c.kind === "dodge" ||
          c.kind === "scroll_ex_nihilo"
      );
      if (slashCount >= 3 && !hasSaveOrDraw) {
        return { type: "mulligan_hand", seatIndex, action: "redraw" };
      }
    }
    return { type: "mulligan_hand", seatIndex, action: "keep" };
  }

  if (prompt.seatIndex !== seatIndex) return null;
  const bot = state.players[seatIndex];
  if (!bot?.alive) return null;

  if (prompt.type === "scry_cards") {
    const cards = prompt.scryCards ?? [];
    const topCardIds: string[] = [];
    const bottomCardIds: string[] = [];
    for (const c of cards) {
      if (
        c.kind === "peach" ||
        c.kind === "scroll_ex_nihilo" ||
        c.kind === "scroll_nullification" ||
        c.kind === "dodge"
      ) {
        topCardIds.push(c.instanceId);
      } else {
        bottomCardIds.push(c.instanceId);
      }
    }
    return {
      type: "submit_scry",
      seatIndex,
      topCardIds,
      bottomCardIds,
    };
  }

  if (prompt.type === "pindian_pick") {
    const allowed = prompt.allowedCardIds ?? [];
    const candidates = bot.hand
      .filter((c) => allowed.includes(c.instanceId))
      .sort((a, b) => b.rank - a.rank);
    const chosen = candidates[0] ?? bot.hand[0];
    return {
      type: "submit_pindian",
      seatIndex,
      cardId: chosen?.instanceId ?? allowed[0] ?? "",
    };
  }

  if (prompt.type === "modify_judge") {
    return {
      type: "modify_judge_action",
      seatIndex,
      pass: true,
    };
  }

  if (prompt.type === "pick_target") {
    const allowed = prompt.allowedTargetSeats ?? [];
    const minT = prompt.minTargets ?? 1;
    const enemies = allowed.filter((s) => !isAlly(state, seatIndex, s));
    if (
      prompt.meta?.kind === "equip_triblade_target" &&
      enemies.length === 0 &&
      prompt.canCancel
    ) {
      return { type: "choose_targets", seatIndex, targetSeats: [], cancel: true };
    }
    const chosen = (enemies.length >= minT ? enemies : allowed).slice(0, minT);
    if (chosen.length < minT && prompt.canCancel) {
      return { type: "choose_targets", seatIndex, targetSeats: [], cancel: true };
    }
    return { type: "choose_targets", seatIndex, targetSeats: chosen };
  }

  if (prompt.type === "choose_option") {
    const opts = prompt.options ?? [];
    if (prompt.meta?.kind === "turn_start_reveal") {
      // Reveal aggressively from round 2+, or reveal primary on round 1 if both hidden
      const hasBoth = opts.some((o) => o.id === "reveal_both");
      const hasPrimary = opts.some((o) => o.id === "reveal_primary");
      const hasDeputy = opts.some((o) => o.id === "reveal_deputy");
      if (state.round >= 2 && hasBoth) {
        return { type: "choose_option", seatIndex, optionId: "reveal_both" };
      }
      if (hasPrimary && (state.round >= 2 || bot.hand.length >= 4)) {
        return { type: "choose_option", seatIndex, optionId: "reveal_primary" };
      }
      if (hasDeputy && state.round >= 2) {
        return { type: "choose_option", seatIndex, optionId: "reveal_deputy" };
      }
      return {
        type: "choose_option",
        seatIndex,
        optionId: opts.find((o) => o.id === "reveal_none")?.id ?? opts[0]?.id ?? "reveal_none",
      };
    }
    return {
      type: "choose_option",
      seatIndex,
      optionId: opts[0]?.id ?? "",
    };
  }

  if (prompt.type === "confirm_skill") {
    if (prompt.skillId === "equip_triblade") {
      const neighbors = (prompt.meta?.neighborSeats as number[] | undefined) ?? [];
      const hasEnemyNeighbor = neighbors.some(
        (s) => state.players[s]?.alive && !isAlly(state, seatIndex, s)
      );
      const hasDisposableCard = bot.hand.some((c) => c.kind !== "peach");
      return {
        type: "confirm_skill",
        seatIndex,
        accept: hasEnemyNeighbor && hasDisposableCard,
      };
    }
    return {
      type: "confirm_skill",
      seatIndex,
      accept: true,
    };
  }

  if (prompt.type === "choose_axe_discard") {
    const allowed = prompt.allowedCardIds ?? [];
    const targetSeat = (prompt.meta?.targetSeat as number | undefined) ?? -1;
    const targetHp = state.players[targetSeat]?.hp ?? 3;
    // Use [Quán Thạch Phủ] if enemy is low HP (<= 2) and bot has spare cards
    if (allowed.length >= 2 && (targetHp <= 2 || bot.hand.length >= 4)) {
      const nonPeach = allowed.filter((cid) => {
        const c = bot.hand.find((h) => h.instanceId === cid);
        return !c || c.kind !== "peach";
      });
      if (nonPeach.length >= 2) {
        return {
          type: "respond_cards",
          seatIndex,
          cardIds: nonPeach.slice(0, 2),
        };
      }
    }
    return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
  }

  if (prompt.type === "respond_nullification") {
    const targetSeat = (prompt.meta?.targetSeat as number | undefined) ?? -1;
    const currentlyCanceled = Boolean(prompt.meta?.currentlyCanceled);
    const scrollLabel = String(prompt.meta?.scrollLabel ?? "");
    const isPositiveScroll =
      scrollLabel.includes("Vô Trung Sinh Hữu") ||
      scrollLabel.includes("Đào Viên Kết Nghĩa");
    const targetIsAlly = isAlly(state, seatIndex, targetSeat);

    const wantsEffectToHappen = isPositiveScroll ? targetIsAlly : !targetIsAlly;
    const shouldPlayNull = currentlyCanceled ? wantsEffectToHappen : !wantsEffectToHappen;

    const allowed = prompt.allowedCardIds ?? [];
    if (shouldPlayNull && allowed.length > 0) {
      return {
        type: "respond_cards",
        seatIndex,
        cardIds: [allowed[0]],
      };
    }
    return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
  }

  if (prompt.type === "respond_slash") {
    const allowed = prompt.allowedCardIds ?? [];
    if (allowed.length === 0) {
      return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
    }
    if (prompt.meta?.kind === "borrow_sword_slash") {
      const victimSeat = Number(prompt.meta.victimSeat ?? -1);
      if (
        victimSeat >= 0 &&
        isAlly(state, seatIndex, victimSeat) &&
        (state.players[victimSeat]?.hp ?? 99) <= 1
      ) {
        return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
      }
    }
    const usableCards = [
      ...bot.hand,
      ...(bot.specialPiles.wooden_ox ?? []),
    ];
    const realSlash = usableCards.find(
      (c) => isSlashKind(c.kind) && allowed.includes(c.instanceId)
    );
    if (realSlash) {
      return {
        type: "respond_cards",
        seatIndex,
        cardIds: [realSlash.instanceId],
      };
    }
    const specs = (prompt.meta?.viewAsSpecs as ViewAsSpec[] | undefined) ?? [];
    const singleSpec = specs.find((s) => s.minCards === 1);
    if (singleSpec && singleSpec.allowedCardIds.length > 0) {
      const safeId = singleSpec.allowedCardIds.find((cid) => {
        const c = usableCards.find((h) => h.instanceId === cid);
        return !c || c.kind !== "peach";
      });
      if (safeId) {
        return {
          type: "respond_cards",
          seatIndex,
          cardIds: [safeId],
          viaSkillId: singleSpec.skillId,
          asKind: "slash_normal",
        };
      }
    }
    const spearSpec = specs.find((s) => s.skillId === "equip_serpent_spear");
    if (spearSpec && spearSpec.allowedCardIds.length >= 2) {
      const nonPeach = spearSpec.allowedCardIds.filter((cid) => {
        const c = usableCards.find((h) => h.instanceId === cid);
        return !c || c.kind !== "peach";
      });
      if (nonPeach.length >= 2) {
        return {
          type: "respond_cards",
          seatIndex,
          cardIds: nonPeach.slice(0, 2),
          viaSkillId: "equip_serpent_spear",
          asKind: "slash_normal",
        };
      }
    }
    return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
  }

  if (prompt.type === "respond_dodge") {
    const allowed = prompt.allowedCardIds ?? [];
    if (allowed.length === 0) {
      return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
    }
    const realDodge = bot.hand.find(
      (c) => c.kind === "dodge" && allowed.includes(c.instanceId)
    );
    if (realDodge) {
      return {
        type: "respond_cards",
        seatIndex,
        cardIds: [realDodge.instanceId],
      };
    }
    const specs = (prompt.meta?.viewAsSpecs as ViewAsSpec[] | undefined) ?? [];
    const firstSpec = specs[0];
    if (firstSpec && firstSpec.allowedCardIds.length > 0) {
      return {
        type: "respond_cards",
        seatIndex,
        cardIds: [firstSpec.allowedCardIds[0]],
        viaSkillId: firstSpec.skillId,
        asKind: "dodge",
      };
    }
    return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
  }

  if (prompt.type === "respond_dying") {
    const dyingSeat = (prompt.meta?.dyingSeat as number | undefined) ?? -1;
    let shouldSave = dyingSeat === seatIndex || isAlly(state, seatIndex, dyingSeat);

    // GuoZhan Coalition Strategy: when Bot is in a weaker position and a dominant
    // enemy faction exists, rescue another weak/underdog player with spare [Đào]
    // so the weaker factions can keep fighting the dominant faction!
    if (
      !shouldSave &&
      dyingSeat >= 0 &&
      state.config.mode === "guozhan" &&
      state.players.length >= 4
    ) {
      const { dominantFaction } = analyzeFactionBalance(state, seatIndex);
      const dyingPlayer = state.players[dyingSeat];
      const peachCount = bot.hand.filter((c) => c.kind === "peach").length;
      if (
        dominantFaction &&
        dyingPlayer &&
        dyingPlayer.faction !== dominantFaction &&
        (bot.hp >= 2 || peachCount >= 2)
      ) {
        shouldSave = true;
      }
    }

    const allowed = prompt.allowedCardIds ?? [];
    if (!shouldSave || allowed.length === 0) {
      return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
    }
    const realCard = bot.hand.find(
      (c) =>
        allowed.includes(c.instanceId) &&
        (c.kind === "alcohol" || c.kind === "peach")
    );
    if (realCard) {
      return {
        type: "respond_cards",
        seatIndex,
        cardIds: [realCard.instanceId],
      };
    }
    const specs = (prompt.meta?.viewAsSpecs as ViewAsSpec[] | undefined) ?? [];
    const firstSpec = specs[0];
    if (firstSpec && firstSpec.allowedCardIds.length > 0) {
      return {
        type: "respond_cards",
        seatIndex,
        cardIds: [firstSpec.allowedCardIds[0]],
        viaSkillId: firstSpec.skillId,
        asKind: "peach",
      };
    }
    return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
  }

  if (prompt.type === "choose_dismantle_card") {
    if ((prompt.dismantleEquipSlots?.length ?? 0) > 0) {
      return {
        type: "choose_dismantle",
        seatIndex,
        zone: "equip",
        equipSlot: prompt.dismantleEquipSlots![0].slot,
      };
    }
    if ((prompt.dismantleHandCount ?? 0) > 0) {
      return {
        type: "choose_dismantle",
        seatIndex,
        zone: "hand",
        handIndex: 0,
      };
    }
    if ((prompt.dismantleJudgeCards?.length ?? 0) > 0) {
      return {
        type: "choose_dismantle",
        seatIndex,
        zone: "judge",
        cardId: prompt.dismantleJudgeCards![0].instanceId,
      };
    }
    return { type: "choose_dismantle", seatIndex, zone: "hand", handIndex: 0 };
  }

  if (prompt.type === "choose_cards_and_target") {
    const allies = (prompt.allowedTargetSeats ?? []).filter(
      (s) => s !== seatIndex && isAlly(state, seatIndex, s)
    );
    if (allies.length > 0 && (prompt.allowedCardIds?.length ?? 0) > 0) {
      return {
        type: "choose_cards_and_target",
        seatIndex,
        cardIds: [prompt.allowedCardIds![0]],
        targetSeat: allies[0],
      };
    }
    return {
      type: "choose_cards_and_target",
      seatIndex,
      cardIds: [],
      done: true,
    };
  }

  if (prompt.type === "discard_phase") {
    const needed = prompt.minCards ?? 1;
    const allowedSet =
      prompt.allowedCardIds && prompt.allowedCardIds.length > 0
        ? new Set(prompt.allowedCardIds)
        : null;
    const pool = allowedSet
      ? bot.hand.filter((c) => allowedSet.has(c.instanceId))
      : [...bot.hand];
    if (pool.length < needed && prompt.canCancel) {
      return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
    }
    const priority = (kind: string) => {
      if (kind === "peach") return 5;
      if (kind === "scroll_nullification" || kind === "scroll_nullification_gz") return 4;
      if (kind === "dodge") return 3;
      if (kind === "scroll_ex_nihilo" || kind === "dismantle") return 2;
      if (kind === "alcohol") return 1;
      return 0;
    };
    const sorted = [...pool].sort(
      (a, b) => priority(a.kind) - priority(b.kind)
    );
    // For Hỏa Công discard, skip if target is ally or only card is Peach
    if (prompt.meta?.kind === "fire_attack_discard") {
      const tgtSeat = Number(prompt.meta.targetSeat ?? -1);
      if (tgtSeat >= 0 && isAlly(state, seatIndex, tgtSeat)) {
        return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
      }
      if (sorted[0]?.kind === "peach" && bot.hp < bot.hpMax) {
        return { type: "respond_cards", seatIndex, cardIds: [], pass: true };
      }
    }
    return {
      type: "respond_cards",
      seatIndex,
      cardIds: sorted.slice(0, needed).map((c) => c.instanceId),
    };
  }

  if (prompt.type === "play_phase") {
    const avail = getPlayPhaseAvailability(state, seatIndex, registry);

    // 1. Spend GuoZhan markers smartly!
    if ((bot.marks.chau_lien ?? 0) > 0) {
      return {
        type: "use_marker",
        seatIndex,
        marker: "chau_lien",
        optionId: bot.hp < bot.hpMax ? "recover" : "draw",
      };
    }
    if ((bot.marks.tien_phong ?? 0) > 0 && bot.hand.length <= 2) {
      return {
        type: "use_marker",
        seatIndex,
        marker: "tien_phong",
      };
    }
    if ((bot.marks.am_duong_ngu ?? 0) > 0 && bot.hand.length <= 1) {
      return {
        type: "use_marker",
        seatIndex,
        marker: "am_duong_ngu",
        optionId: "draw",
      };
    }

    const usableHand = [
      ...bot.hand,
      ...(bot.specialPiles.wooden_ox ?? []),
    ];

    // 2. Equip unequipped Weapons / Armors / Horses / Treasure first!
    const equipCard = usableHand.find((c) => {
      const def = CARD_DEFINITIONS[c.kind];
      if (def.category !== "equipment" || !def.equipSlot) return false;
      return (
        avail.playableCardIds.includes(c.instanceId) &&
        bot.equip[def.equipSlot]?.kind !== c.kind
      );
    });
    if (equipCard) {
      return {
        type: "play_card",
        seatIndex,
        cardIds: [equipCard.instanceId],
        targetSeats: [seatIndex],
      };
    }

    // 3. Play [Vô Trung Sinh Hữu] immediately to draw 2 cards
    const exNihilo = usableHand.find(
      (c) =>
        c.kind === "scroll_ex_nihilo" &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (exNihilo) {
      return {
        type: "play_card",
        seatIndex,
        cardIds: [exNihilo.instanceId],
        targetSeats: [seatIndex],
      };
    }

    // 4. Heal self with Peach or [Đào Viên Kết Nghĩa] when wounded
    const peachCard = usableHand.find(
      (c) => c.kind === "peach" && avail.playableCardIds.includes(c.instanceId)
    );
    if (peachCard && bot.hp < bot.hpMax) {
      return {
        type: "play_card",
        seatIndex,
        cardIds: [peachCard.instanceId],
        targetSeats: [seatIndex],
      };
    }

    const peachGarden = usableHand.find(
      (c) =>
        c.kind === "scroll_peach_garden" &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (peachGarden) {
      const targets = avail.cardTargets[peachGarden.instanceId] ?? [];
      const woundedAllies = targets.filter(
        (s) =>
          isAlly(state, seatIndex, s) &&
          state.players[s].hp < state.players[s].hpMax
      ).length;
      const woundedEnemies = targets.filter(
        (s) =>
          !isAlly(state, seatIndex, s) &&
          state.players[s].hp < state.players[s].hpMax
      ).length;
      if (woundedAllies > 0 && woundedAllies >= woundedEnemies) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [peachGarden.instanceId],
          targetSeats: targets,
        };
      }
    }

    // 5. Active skills: Thanh Nang / Khổ Nhục (when HP >= 3) / Hung Hoạch
    const thanhNang = avail.activeSkills.find(
      (s) => s.skillId === "thanh_nang" && s.usable
    );
    if (thanhNang && bot.hand.length >= 2) {
      const healTarget = thanhNang.allowedTargetSeats.find((s) =>
        isAlly(state, seatIndex, s)
      );
      if (healTarget !== undefined) {
        return {
          type: "activate_skill",
          seatIndex,
          skillId: "thanh_nang",
          cardIds: [thanhNang.allowedCardIds[0]],
          targetSeats: [healTarget],
        };
      }
    }

    const khoNhuc = avail.activeSkills.find(
      (s) => s.skillId === "kho_nhuc" && s.usable
    );
    if (khoNhuc && bot.hp >= 3) {
      if (khoNhuc.discardCount > 0) {
        const dropId =
          khoNhuc.allowedCardIds.find((id) => {
            const c = bot.hand.find((h) => h.instanceId === id);
            return c && c.kind !== "peach";
          }) ?? khoNhuc.allowedCardIds[0];
        if (dropId) {
          return {
            type: "activate_skill",
            seatIndex,
            skillId: "kho_nhuc",
            cardIds: [dropId],
            targetSeats: [],
          };
        }
      } else {
        return {
          type: "activate_skill",
          seatIndex,
          skillId: "kho_nhuc",
          cardIds: [],
          targetSeats: [],
        };
      }
    }

    const hungHoach = avail.activeSkills.find(
      (s) => s.skillId === "hung_hoach" && s.usable
    );
    if (hungHoach && bot.hand.length >= 2) {
      const enemy = pickBestEnemy(state, seatIndex, hungHoach.allowedTargetSeats);
      if (enemy !== null) {
        return {
          type: "activate_skill",
          seatIndex,
          skillId: "hung_hoach",
          cardIds: [hungHoach.allowedCardIds[0]],
          targetSeats: [enemy],
        };
      }
    }

    const cheHanh = avail.activeSkills.find(
      (s) => s.skillId === "che_hanh" && s.usable
    );
    if (cheHanh && cheHanh.allowedCardIds.length > 0) {
      const expendable = bot.hand.find(
        (c) =>
          c.kind !== "peach" &&
          c.kind !== "scroll_nullification" &&
          cheHanh.allowedCardIds.includes(c.instanceId)
      );
      if (expendable) {
        return {
          type: "activate_skill",
          seatIndex,
          skillId: "che_hanh",
          cardIds: [expendable.instanceId],
          targetSeats: [],
        };
      }
    }

    const loaY = avail.activeSkills.find(
      (s) => s.skillId === "loa_y" && s.usable
    );
    if (
      loaY &&
      bot.hand.length >= 2 &&
      bot.hand.some((c) => isSlashKind(c.kind) || c.kind === "scroll_duel")
    ) {
      const sacrifice = bot.hand.find(
        (c) =>
          !isSlashKind(c.kind) &&
          c.kind !== "peach" &&
          loaY.allowedCardIds.includes(c.instanceId)
      );
      if (sacrifice) {
        return {
          type: "activate_skill",
          seatIndex,
          skillId: "loa_y",
          cardIds: [sacrifice.instanceId],
          targetSeats: [],
        };
      }
    }

    // 6. Play AOE Scrolls ([Nam Man Xâm Nhập] / [Vạn Tiễn Tề Phát]) if enemies outnumber allies and no ally is at 1 HP
    const aoeCard = bot.hand.find(
      (c) =>
        (c.kind === "scroll_savage" || c.kind === "scroll_archery") &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (aoeCard) {
      const targets = avail.cardTargets[aoeCard.instanceId] ?? [];
      const allies = targets.filter((s) => isAlly(state, seatIndex, s));
      const enemyCount = targets.length - allies.length;
      const allyAtCriticalHp = allies.some((s) => (state.players[s]?.hp ?? 9) <= 1);
      if (enemyCount > allies.length && !allyAtCriticalHp) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [aoeCard.instanceId],
          targetSeats: targets,
        };
      }
    }

    // 7. Play [Thuận Thủ Khiên Dương], [Quá Hà Sách Kiều], or [Quyết Đấu] on enemy
    const snatchCard = usableHand.find(
      (c) =>
        c.kind === "scroll_snatch" &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (snatchCard) {
      const enemy = pickBestEnemy(
        state,
        seatIndex,
        avail.cardTargets[snatchCard.instanceId] ?? []
      );
      if (enemy !== null) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [snatchCard.instanceId],
          targetSeats: [enemy],
        };
      }
    }

    const dismantleCard = usableHand.find(
      (c) => c.kind === "dismantle" && avail.playableCardIds.includes(c.instanceId)
    );
    if (dismantleCard) {
      const enemy = pickBestEnemy(
        state,
        seatIndex,
        avail.cardTargets[dismantleCard.instanceId] ?? []
      );
      if (enemy !== null) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [dismantleCard.instanceId],
          targetSeats: [enemy],
        };
      }
    }

    const duelCard = bot.hand.find(
      (c) =>
        c.kind === "scroll_duel" && avail.playableCardIds.includes(c.instanceId)
    );
    const slashCountInHand = bot.hand.filter((c) => isSlashKind(c.kind)).length;
    if (duelCard && slashCountInHand >= 1) {
      const enemy = pickBestEnemy(
        state,
        seatIndex,
        avail.cardTargets[duelCard.instanceId] ?? []
      );
      if (enemy !== null) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [duelCard.instanceId],
          targetSeats: [enemy],
        };
      }
    }

    // 7.5 Play GuoZhan & Time Scrolls smartly
    const drawBoostScroll = usableHand.find(
      (c) =>
        (c.kind === "scroll_befriend_distant" ||
          c.kind === "scroll_await_exhausted" ||
          c.kind === "scroll_amazing_grace") &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (drawBoostScroll) {
      const targets = avail.cardTargets[drawBoostScroll.instanceId] ?? [];
      if (drawBoostScroll.kind === "scroll_befriend_distant") {
        const enemy = pickBestEnemy(state, seatIndex, targets);
        if (enemy !== null) {
          return {
            type: "play_card",
            seatIndex,
            cardIds: [drawBoostScroll.instanceId],
            targetSeats: [enemy],
          };
        }
      } else if (targets.length > 0) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [drawBoostScroll.instanceId],
          targetSeats: targets,
        };
      }
    }

    const offenseScroll = usableHand.find(
      (c) =>
        (c.kind === "scroll_indulgence" ||
          c.kind === "scroll_supply_shortage" ||
          c.kind === "scroll_fire_attack" ||
          c.kind === "scroll_borrow_sword") &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (offenseScroll) {
      const enemy = pickBestEnemy(
        state,
        seatIndex,
        avail.cardTargets[offenseScroll.instanceId] ?? []
      );
      if (enemy !== null) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [offenseScroll.instanceId],
          targetSeats: [enemy],
        };
      }
    }

    const utilityScroll = usableHand.find(
      (c) =>
        (c.kind === "scroll_iron_chain" || c.kind === "scroll_know_enemy") &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (utilityScroll) {
      const targets = avail.cardTargets[utilityScroll.instanceId] ?? [];
      if (utilityScroll.kind === "scroll_iron_chain") {
        const unchainedEnemies = targets.filter(
          (s) => s !== seatIndex && !isAlly(state, seatIndex, s) && !state.players[s].chained
        );
        const pick = pickBestEnemy(state, seatIndex, unchainedEnemies);
        if (pick !== null) {
          return {
            type: "play_card",
            seatIndex,
            cardIds: [utilityScroll.instanceId],
            targetSeats: [pick],
          };
        }
        return {
          type: "play_card",
          seatIndex,
          cardIds: [utilityScroll.instanceId],
          targetSeats: [],
          recast: true,
        };
      } else {
        const enemy = pickBestEnemy(state, seatIndex, targets);
        if (enemy !== null) {
          return {
            type: "play_card",
            seatIndex,
            cardIds: [utilityScroll.instanceId],
            targetSeats: [enemy],
          };
        }
        return {
          type: "play_card",
          seatIndex,
          cardIds: [utilityScroll.instanceId],
          targetSeats: [],
          recast: true,
        };
      }
    }

    // 8. Alcohol + Slash combo
    const slashCard = bot.hand.find(
      (c) => isSlashKind(c.kind) && avail.playableCardIds.includes(c.instanceId)
    );
    const slashEnemy = slashCard
      ? pickBestEnemy(
          state,
          seatIndex,
          avail.cardTargets[slashCard.instanceId] ?? []
        )
      : null;

    if (slashCard && slashEnemy !== null) {
      const alcoholCard = bot.hand.find(
        (c) =>
          c.kind === "alcohol" && avail.playableCardIds.includes(c.instanceId)
      );
      if (alcoholCard && !bot.alcoholBuffActive) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: [alcoholCard.instanceId],
          targetSeats: [seatIndex],
        };
      }
      return {
        type: "play_card",
        seatIndex,
        cardIds: [slashCard.instanceId],
        targetSeats: [slashEnemy],
      };
    }

    // 9. ViewAs skills (including 2-card [Trượng Bát Xà Mâu] and same-suit [Loạn Kích])
    for (const spec of avail.viewAsSpecs) {
      if (spec.skillId === "luan_kich") {
        const enemyCount = spec.allowedTargets.filter(
          (s) => !isAlly(state, seatIndex, s)
        ).length;
        const allyCount = spec.allowedTargets.length - enemyCount;
        if (enemyCount < Math.max(1, allyCount)) continue;
        // Find 2 non-peach cards sharing the same suit!
        const bySuit = new Map<string, string[]>();
        for (const cid of spec.allowedCardIds) {
          const c = bot.hand.find((h) => h.instanceId === cid);
          if (!c || c.kind === "peach" || c.kind === "scroll_nullification") continue;
          const arr = bySuit.get(c.suit) ?? [];
          arr.push(cid);
          bySuit.set(c.suit, arr);
        }
        const pair = Array.from(bySuit.values()).find((arr) => arr.length >= 2);
        if (pair) {
          return {
            type: "play_card",
            seatIndex,
            cardIds: pair.slice(0, 2),
            targetSeats: spec.allowedTargets,
            asKind: spec.asKind,
            viaSkillId: spec.skillId,
          };
        }
        continue;
      }

      const enemy = pickBestEnemy(state, seatIndex, spec.allowedTargets);
      if (enemy === null) continue;
      const safeIds = spec.allowedCardIds.filter((cid) => {
        const c = usableHand.find((h) => h.instanceId === cid);
        return c && c.kind !== "peach" && c.kind !== "scroll_nullification";
      });
      if (safeIds.length >= spec.minCards) {
        return {
          type: "play_card",
          seatIndex,
          cardIds: safeIds.slice(0, spec.minCards),
          targetSeats: [enemy],
          asKind: spec.asKind,
          viaSkillId: spec.skillId,
        };
      }
    }

    // 10. Store a spare card under [Mộc Ngưu Lưu Mã] if over hand limit!
    if (
      bot.equip.treasure?.kind === "equip_wooden_ox" &&
      (bot.skillUsesThisPhase["equip_wooden_ox"] ?? 0) < 1 &&
      bot.hand.length > Math.max(1, bot.hp) &&
      (bot.specialPiles.wooden_ox?.length ?? 0) < 5
    ) {
      const spare = bot.hand[bot.hand.length - 1];
      if (spare) {
        return {
          type: "wooden_ox_action",
          seatIndex,
          cardId: spare.instanceId,
        };
      }
    }

    return { type: "end_play_phase", seatIndex };
  }

  return null;
}
