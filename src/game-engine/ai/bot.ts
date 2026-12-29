import {
  canPairInGuoZhan,
  getPlayPhaseAvailability,
} from "../core/engine";
import type { GameAction, GameState } from "../core/types";
import { CARD_DEFINITIONS, isSlashKind } from "../rules/deck-v1";
import type { SkillRegistry, ViewAsSpec } from "../skills/framework";
import { createDefaultSkillRegistry } from "../skills/presets/official-v1";

const DEFAULT_REGISTRY = createDefaultSkillRegistry();

function isAlly(state: GameState, seatA: number, seatB: number): boolean {
  if (seatA === seatB) return true;
  if (state.players.length <= 2) return false;
  const a = state.players[seatA];
  const b = state.players[seatB];
  if (!a || !b) return false;
  if (state.config.mode === "guozhan") {
    return (
      a.faction !== "hidden" &&
      b.faction !== "hidden" &&
      a.faction !== "careerist" &&
      a.faction === b.faction
    );
  }
  return false;
}

function pickBestEnemy(
  state: GameState,
  botSeat: number,
  candidates: number[]
): number | null {
  const enemies = candidates.filter((s) => !isAlly(state, botSeat, s));
  if (enemies.length === 0) return null;
  enemies.sort((a, b) => state.players[a].hp - state.players[b].hp);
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

  if (prompt.seatIndex !== seatIndex) return null;
  const bot = state.players[seatIndex];
  if (!bot?.alive) return null;

  if (prompt.type === "confirm_skill") {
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
    const shouldSave = dyingSeat === seatIndex || isAlly(state, seatIndex, dyingSeat);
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
    const priority = (kind: string) => {
      if (kind === "peach") return 5;
      if (kind === "scroll_nullification") return 4;
      if (kind === "dodge") return 3;
      if (kind === "scroll_ex_nihilo" || kind === "dismantle") return 2;
      if (kind === "alcohol") return 1;
      return 0;
    };
    const sorted = [...bot.hand].sort(
      (a, b) => priority(a.kind) - priority(b.kind)
    );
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
      return {
        type: "activate_skill",
        seatIndex,
        skillId: "kho_nhuc",
        cardIds: [],
        targetSeats: [],
      };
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

    // 6. Play AOE Scrolls ([Nam Man Xâm Nhập] / [Vạn Tiễn Tề Phát]) if enemies outnumber allies
    const aoeCard = bot.hand.find(
      (c) =>
        (c.kind === "scroll_savage" || c.kind === "scroll_archery") &&
        avail.playableCardIds.includes(c.instanceId)
    );
    if (aoeCard) {
      const targets = avail.cardTargets[aoeCard.instanceId] ?? [];
      const enemyCount = targets.filter((s) => !isAlly(state, seatIndex, s)).length;
      const allyCount = targets.length - enemyCount;
      if (enemyCount >= Math.max(1, allyCount)) {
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
