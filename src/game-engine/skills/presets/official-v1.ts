import { pickRandom } from "../../core/rng";
import type { GeneralVariant } from "../../core/types";
import { compileDeclarativeSkill } from "../dsl-interpreter";
import {
  defineCustomSkill,
  SkillRegistry,
  type DeclarativeSkillSpec,
  type RuntimeSkill,
} from "../framework";

/**
 * Layer 1 Declarative JSON Skills (authored purely as JSON data — Visual Skill Builder ready!)
 */
export const OFFICIAL_DSL_SKILLS: DeclarativeSkillSpec[] = [
  {
    id: "bao_hao",
    name: "Bào Hao",
    description: "Tỏa Định Kỹ. Bạn sử dụng [Sát] không giới hạn số lần trong giai đoạn ra bài.",
    tags: ["Tỏa Định Kỹ"],
    frequency: null,
    compulsory: true,
    kind: "passive_modifier",
    passiveModifier: {
      type: "slash_limit_delta",
      value: 999,
    },
  },
  {
    id: "vu_thanh",
    name: "Vũ Thánh",
    description: "Bạn có thể xem 1 lá bài màu Đỏ như [Sát] để sử dụng hoặc đả xuất.",
    tags: ["Chuyển Hóa Kỹ"],
    frequency: null,
    compulsory: false,
    kind: "view_as",
    viewAs: [
      {
        asKind: "slash_normal",
        usages: ["play_phase", "respond_slash"],
        cardCount: 1,
        filter: { color: "red", zones: ["hand", "equip"] },
      },
    ],
  },
  {
    id: "long_dam",
    name: "Long Đảm",
    description: "Bạn có thể xem [Sát] như [Thiểm], hoặc xem [Thiểm] như [Sát] để sử dụng hoặc đả xuất.",
    tags: ["Chuyển Hóa Kỹ"],
    frequency: null,
    compulsory: false,
    kind: "view_as",
    viewAs: [
      {
        asKind: "slash_normal",
        usages: ["play_phase", "respond_slash"],
        cardCount: 1,
        filter: { kinds: ["dodge"], zones: ["hand"] },
      },
      {
        asKind: "dodge",
        usages: ["respond_dodge"],
        cardCount: 1,
        filter: { isSlash: true, zones: ["hand"] },
      },
    ],
  },
  {
    id: "gian_hung",
    name: "Gian Hùng",
    description: "Sau khi bạn chịu Sát thương, bạn có thể thu lấy lá bài đã gây Sát thương cho bạn.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    kind: "trigger",
    timing: "after_damage_taken",
    condition: {
      isEventTarget: true,
      eventHasLimboCards: true,
    },
    effects: [{ op: "obtain_damage_cards" }],
  },
  {
    id: "thien_do",
    name: "Thiên Đố",
    description: "Sau khi lá phán xét của bạn có hiệu lực, bạn có thể thu lấy lá đó.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    kind: "trigger",
    timing: "after_judge_resolved",
    condition: {
      isEventOwner: true,
      judgeCardInLimbo: true,
    },
    effects: [{ op: "obtain_judge_card" }],
  },
  {
    id: "ky_tap",
    name: "Kỳ Tập",
    description: "Giai đoạn ra bài, bạn có thể xem 1 lá bài màu Đen như [Quá Hà Sách Kiều] để sử dụng.",
    tags: ["Chuyển Hóa Kỹ"],
    frequency: null,
    compulsory: false,
    kind: "view_as",
    viewAs: [
      {
        asKind: "dismantle",
        usages: ["play_phase"],
        cardCount: 1,
        filter: { color: "black", zones: ["hand", "equip"] },
      },
    ],
  },
  {
    id: "lien_doanh",
    name: "Liên Doanh",
    description: "Sau khi bạn mất đi lá bài cuối cùng trên tay, bạn có thể rút 1 lá bài.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    kind: "trigger",
    timing: "cards_lost",
    condition: {
      isEventOwner: true,
      handIsEmpty: true,
      hadHandBeforeLoss: true,
    },
    effects: [{ op: "draw", target: "self", amount: 1 }],
  },
  {
    id: "thanh_nang",
    name: "Thanh Nang",
    description: "Giai đoạn ra bài 1 lần, bạn có thể bỏ 1 lá bài trên tay rồi lệnh 1 người chơi đã mất sinh lực hồi 1 sinh lực.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    compulsory: false,
    kind: "active",
    active: {
      maxUsesPerPlayPhase: 1,
      discardHandCount: 1,
      targetFilter: "wounded_alive",
      effects: [{ op: "recover", target: "chosen_target", amount: 1 }],
    },
  },
  {
    id: "cap_cuu",
    name: "Cấp Cứu",
    description: "Ngoài lượt của bạn, bạn có thể xem 1 lá bài màu Đỏ như [Đào] để sử dụng.",
    tags: ["Chuyển Hóa Kỹ"],
    frequency: null,
    compulsory: false,
    kind: "view_as",
    viewAs: [
      {
        asKind: "peach",
        usages: ["respond_dying"],
        outsideOwnTurnOnly: true,
        cardCount: 1,
        filter: { color: "red", zones: ["hand", "equip"] },
      },
    ],
  },
  {
    id: "khuynh_quoc",
    name: "Khuynh Quốc",
    description: "Bạn có thể xem 1 lá bài trên tay màu Đen như [Thiểm] để sử dụng hoặc đả xuất.",
    tags: ["Chuyển Hóa Kỹ"],
    frequency: null,
    compulsory: false,
    kind: "view_as",
    viewAs: [
      {
        asKind: "dodge",
        usages: ["respond_dodge"],
        cardCount: 1,
        filter: { color: "black", zones: ["hand"] },
      },
    ],
  },
  {
    id: "ma_thuat",
    name: "Mã Thuật",
    description: "Tỏa Định Kỹ. Khoảng cách từ bạn tới người chơi khác -1.",
    tags: ["Tỏa Định Kỹ"],
    frequency: null,
    compulsory: true,
    kind: "passive_modifier",
    passiveModifier: {
      type: "distance_offense_delta",
      value: -1,
    },
  },
  {
    id: "anh_tu",
    name: "Anh Tư",
    description: "Giai đoạn chuẩn bị, bạn có thể rút thêm 1 lá bài.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    kind: "trigger",
    timing: "phase_prepare",
    condition: { isEventOwner: true },
    effects: [{ op: "draw", target: "self", amount: 1 }],
  },
  {
    id: "kho_nhuc",
    name: "Khổ Nhục",
    description: "Giai đoạn ra bài 1 lần, bạn có thể mất 1 sinh lực rồi rút 2 lá bài.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    compulsory: false,
    kind: "active",
    active: {
      maxUsesPerPlayPhase: 1,
      discardHandCount: 0,
      targetFilter: "none",
      effects: [
        { op: "lose_hp", target: "self", amount: 1 },
        { op: "draw", target: "self", amount: 2 },
      ],
    },
  },
  {
    id: "be_nguyet",
    name: "Bế Nguyệt",
    description: "Giai đoạn kết thúc, bạn có thể rút 1 lá bài.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    kind: "trigger",
    timing: "phase_finish",
    condition: { isEventOwner: true },
    effects: [{ op: "draw", target: "self", amount: 1 }],
  },
  {
    id: "cu_thu",
    name: "Cứ Thủ",
    description: "Giai đoạn kết thúc, bạn có thể rút 1 lá bài.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    kind: "trigger",
    timing: "phase_finish",
    condition: { isEventOwner: true },
    effects: [{ op: "draw", target: "self", amount: 1 }],
  },
];

/**
 * Layer 2 Custom TS Hook: Quách Gia - [Di Kế]
 * Interactive multi-step skill: draw 2 cards, then optionally distribute any of those cards to any other player!
 */
export const DI_KE_SKILL: RuntimeSkill = defineCustomSkill({
  id: "di_ke",
  name: "Di Kế",
  description:
    "Sau khi bạn chịu 1 điểm Sát thương, bạn có thể rút 2 lá bài rồi giao tùy ý số lá trong số đó cho người chơi khác.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  timings: ["after_damage_taken"],
  canTrigger: ({ seatIndex, event }) => {
    return event?.timing === "after_damage_taken" && event.damage?.targetSeat === seatIndex;
  },
  onTrigger: ({ state, seatIndex, primitives }) => {
    const drawn = primitives.drawCards(seatIndex, 2, "Di Kế");
    if (drawn.length === 0) return;

    const otherAlive = state.players
      .filter((p) => p.alive && p.seatIndex !== seatIndex)
      .map((p) => p.seatIndex);
    if (otherAlive.length === 0) return;

    const remainingIds = drawn.map((c) => c.instanceId);
    primitives.pushFrame({
      kind: "skill_effect_followup",
      seatIndex,
      skillId: "di_ke",
      step: "distribute",
      payload: { remainingIds },
    });
  },
  onFollowup: ({ state, seatIndex, primitives }, _step, payload, response) => {
    const remainingIds = Array.isArray(payload.remainingIds)
      ? (payload.remainingIds as string[])
      : [];
    const currentOwned = remainingIds.filter((cid) =>
      state.players[seatIndex].hand.some((c) => c.instanceId === cid)
    );

    if (response.done || currentOwned.length === 0) {
      return;
    }

    const chosen = (response.cardIds ?? []).filter((cid) =>
      currentOwned.includes(cid)
    );
    const targetSeat = response.targetSeat;
    if (
      chosen.length > 0 &&
      targetSeat !== undefined &&
      targetSeat !== seatIndex &&
      state.players[targetSeat]?.alive
    ) {
      primitives.moveCardsToHand(chosen, targetSeat, "Di Kế");
      const left = currentOwned.filter((cid) => !chosen.includes(cid));
      if (left.length > 0) {
        primitives.pushFrame({
          kind: "skill_effect_followup",
          seatIndex,
          skillId: "di_ke",
          step: "distribute",
          payload: { remainingIds: left },
        });
      }
    }
  },
});

/**
 * Layer 2 Custom TS Hook Showcase: Từ Vinh - [Hung Hoạch]
 * Demonstrates complex multi-stage marks ([Bạo Lệ]), dynamic +1 damage, and 3-branch random trigger!
 */
export const HUNG_HOACH_SKILL: RuntimeSkill = defineCustomSkill({
  id: "hung_hoach",
  name: "Hung Hoạch",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể giao 1 tiêu ký [Bạo Lệ] cho 1 người chơi khác (bỏ 1 bài trên tay). Khi bạn gây Sát thương cho người có [Bạo Lệ], Sát thương +1. Đầu giai đoạn ra bài của người có [Bạo Lệ], họ bỏ hết [Bạo Lệ] và chịu ngẫu nhiên 1 hiệu ứng: (1) 1 Sát thương Hỏa & cấm dùng [Sát] lên bạn lượt này; (2) Mất 1 sinh lực & giới hạn bài trên tay -1 lượt này; (3) Bạn lấy ngẫu nhiên 1 lá trên tay họ.",
  tags: ["Chủ Động", "Tỏa Định Kỹ"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: true,
  timings: ["damage_inflicting", "phase_play_start"],
  canActivateInPlayPhase: (state, seatIndex) => {
    const player = state.players[seatIndex];
    const used = player.skillUsesThisPhase.hung_hoach ?? 0;
    const targets = state.players
      .filter((p) => p.alive && p.seatIndex !== seatIndex)
      .map((p) => p.seatIndex);
    const usable = used < 1 && player.hand.length >= 1 && targets.length > 0;
    return {
      usable,
      discardCount: 1,
      allowedCardIds: player.hand.map((c) => c.instanceId),
      allowedTargetSeats: targets,
      reason: used >= 1 ? "Đã dùng Hung Hoạch trong lượt này" : undefined,
    };
  },
  onActivateInPlayPhase: ({ seatIndex, player, primitives }, input) => {
    const targetSeat = input.targetSeats[0];
    if (targetSeat === undefined || input.cardIds.length === 0) return;
    primitives.discardCards(seatIndex, [input.cardIds[0]], "Hung Hoạch");
    player.skillUsesThisPhase.hung_hoach =
      (player.skillUsesThisPhase.hung_hoach ?? 0) + 1;
    primitives.addMark(targetSeat, "bao_le", 1);
  },
  canTrigger: ({ state, seatIndex, event }) => {
    if (!event) return false;
    if (event.timing === "damage_inflicting" && event.damage) {
      return (
        event.damage.sourceSeat === seatIndex &&
        (state.players[event.damage.targetSeat]?.marks.bao_le ?? 0) > 0
      );
    }
    if (event.timing === "phase_play_start" && event.seatIndex !== undefined) {
      return (
        event.seatIndex !== seatIndex &&
        (state.players[event.seatIndex]?.marks.bao_le ?? 0) > 0
      );
    }
    return false;
  },
  onTrigger: ({ state, seatIndex, primitives, event }) => {
    if (!event) return;
    if (event.timing === "damage_inflicting" && event.damage) {
      event.damage.amount += 1;
      primitives.log(
        "skill",
        `${state.players[seatIndex].displayName} phát động [Hung Hoạch]: Sát thương +1 lên mục tiêu có [Bạo Lệ].`,
        { actorSeat: seatIndex, targetSeat: event.damage.targetSeat }
      );
      return;
    }

    if (event.timing === "phase_play_start" && event.seatIndex !== undefined) {
      const targetSeat = event.seatIndex;
      const target = state.players[targetSeat];
      primitives.removeAllMarks(targetSeat, "bao_le");
      const branch = pickRandom(
        ["fire_and_forbid", "lose_hp_and_limit", "steal_hand"] as const,
        state.rng
      );
      if (branch === "fire_and_forbid") {
        primitives.log(
          "skill",
          `[Hung Hoạch] kích hoạt nhánh 1 lên ${target.displayName}: chịu 1 Sát thương Hỏa & cấm dùng [Sát] lên ${state.players[seatIndex].displayName} lượt này.`,
          { actorSeat: seatIndex, targetSeat }
        );
        primitives.addModifier({
          sourceSeat: seatIndex,
          targetSeat,
          type: "forbid_card_on_target",
          cardKind: "slash_any",
          againstSeat: seatIndex,
          value: 1,
          expires: "end_of_turn",
        });
        primitives.dealDamage(seatIndex, targetSeat, 1, "fire", []);
      } else if (branch === "lose_hp_and_limit") {
        primitives.log(
          "skill",
          `[Hung Hoạch] kích hoạt nhánh 2 lên ${target.displayName}: mất 1 sinh lực & giới hạn bài trên tay -1 lượt này.`,
          { actorSeat: seatIndex, targetSeat }
        );
        primitives.addModifier({
          sourceSeat: seatIndex,
          targetSeat,
          type: "hand_limit_delta",
          value: -1,
          expires: "end_of_turn",
        });
        primitives.loseHp(targetSeat, 1, "Hung Hoạch");
      } else {
        primitives.log(
          "skill",
          `[Hung Hoạch] kích hoạt nhánh 3 lên ${target.displayName}: ${state.players[seatIndex].displayName} lấy ngẫu nhiên 1 lá bài trên tay.`,
          { actorSeat: seatIndex, targetSeat }
        );
        if (target.hand.length > 0) {
          const stolen = pickRandom(target.hand, state.rng);
          primitives.moveCardsToHand([stolen.instanceId], seatIndex, "Hung Hoạch");
        }
      }
    }
  },
});

export function createDefaultSkillRegistry(): SkillRegistry {
  const registry = new SkillRegistry();
  for (const spec of OFFICIAL_DSL_SKILLS) {
    registry.register(compileDeclarativeSkill(spec));
  }
  registry.register(DI_KE_SKILL);
  registry.register(HUNG_HOACH_SKILL);
  return registry;
}

/**
 * Built-in Official v1 Test Generals Catalog (enriched automatically with live Archive portraits/variants when connected to Supabase!).
 * Includes 8 classic Official generals + Từ Vinh showcase (plus paired faction depth so 2–8 player GuoZhan drafts always have valid same-faction pairs!).
 */
export const DEFAULT_OFFICIAL_GENERALS: GeneralVariant[] = [
  {
    id: "gz_cao_cao",
    name: "Tào Tháo",
    title: "Ngụy Vũ Đế",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    skillIds: ["gian_hung"],
    skillsMeta: [
      {
        id: "gian_hung",
        name: "Gian Hùng",
        description:
          "Sau khi bạn chịu Sát thương, bạn có thể thu lấy lá bài đã gây Sát thương cho bạn.",
        tags: ["Bị Động"],
      },
    ],
  },
  {
    id: "gz_guo_jia",
    name: "Quách Gia",
    title: "Tảo Chung Đích Tiên Tri",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 1.5,
    gender: "male",
    skillIds: ["thien_do", "di_ke"],
    skillsMeta: [
      {
        id: "thien_do",
        name: "Thiên Đố",
        description:
          "Sau khi lá phán xét của bạn có hiệu lực, bạn có thể thu lấy lá đó.",
        tags: ["Bị Động"],
      },
      {
        id: "di_ke",
        name: "Di Kế",
        description:
          "Sau khi bạn chịu 1 điểm Sát thương, bạn có thể rút 2 lá bài rồi giao tùy ý số lá trong số đó cho người chơi khác.",
        tags: ["Bị Động"],
      },
    ],
  },
  {
    id: "gz_zhang_fei",
    name: "Trương Phi",
    title: "Vạn Phu Bất Đương",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    skillIds: ["bao_hao"],
    skillsMeta: [
      {
        id: "bao_hao",
        name: "Bào Hao",
        description:
          "Tỏa Định Kỹ. Bạn sử dụng [Sát] không giới hạn số lần trong giai đoạn ra bài.",
        tags: ["Tỏa Định Kỹ"],
      },
    ],
  },
  {
    id: "gz_guan_yu",
    name: "Quan Vũ",
    title: "Mỹ Nhiêm Công",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2.5,
    gender: "male",
    skillIds: ["vu_thanh"],
    skillsMeta: [
      {
        id: "vu_thanh",
        name: "Vũ Thánh",
        description:
          "Bạn có thể xem 1 lá bài màu Đỏ như [Sát] để sử dụng hoặc đả xuất.",
        tags: ["Chuyển Hóa Kỹ"],
      },
    ],
  },
  {
    id: "gz_zhao_yun",
    name: "Triệu Vân",
    title: "Thiếu Niên Tướng Quân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    skillIds: ["long_dam"],
    skillsMeta: [
      {
        id: "long_dam",
        name: "Long Đảm",
        description:
          "Bạn có thể xem [Sát] như [Thiểm], hoặc xem [Thiểm] như [Sát] để sử dụng hoặc đả xuất.",
        tags: ["Chuyển Hóa Kỹ"],
      },
    ],
  },
  {
    id: "gz_gan_ning",
    name: "Cam Ninh",
    title: "Cẩm Phàm Du Hiệp",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2,
    gender: "male",
    skillIds: ["ky_tap"],
    skillsMeta: [
      {
        id: "ky_tap",
        name: "Kỳ Tập",
        description:
          "Giai đoạn ra bài, bạn có thể xem 1 lá bài màu Đen như [Quá Hà Sách Kiều] để sử dụng.",
        tags: ["Chuyển Hóa Kỹ"],
      },
    ],
  },
  {
    id: "gz_lu_xun",
    name: "Lục Tốn",
    title: "Nho Sinh Hùng Tài",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 1.5,
    gender: "male",
    skillIds: ["lien_doanh"],
    skillsMeta: [
      {
        id: "lien_doanh",
        name: "Liên Doanh",
        description:
          "Sau khi bạn mất đi lá bài cuối cùng trên tay, bạn có thể rút 1 lá bài.",
        tags: ["Bị Động"],
      },
    ],
  },
  {
    id: "gz_hua_tuo",
    name: "Hoa Đà",
    title: "Thần Y Tế Thế",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "male",
    skillIds: ["thanh_nang", "cap_cuu"],
    skillsMeta: [
      {
        id: "thanh_nang",
        name: "Thanh Nang",
        description:
          "Giai đoạn ra bài 1 lần, bạn có thể bỏ 1 lá bài trên tay rồi lệnh 1 người chơi đã mất sinh lực hồi 1 sinh lực.",
        tags: ["Chủ Động"],
        frequency: "Giai đoạn ra bài 1 lần",
      },
      {
        id: "cap_cuu",
        name: "Cấp Cứu",
        description:
          "Ngoài lượt của bạn, bạn có thể xem 1 lá bài màu Đỏ như [Đào] để sử dụng.",
        tags: ["Chuyển Hóa Kỹ"],
      },
    ],
  },
  {
    id: "gz_xu_rong",
    name: "Từ Vinh",
    title: "Huyền Thố Bạo Hùng",
    packName: "Quần Hùng – Thử Lửa Skill API",
    faction: "qun",
    hp: 2,
    gender: "male",
    skillIds: ["hung_hoach"],
    skillsMeta: [
      {
        id: "hung_hoach",
        name: "Hung Hoạch",
        description:
          "Giai đoạn ra bài 1 lần, bỏ 1 bài gắn tiêu ký [Bạo Lệ] cho 1 người chơi khác. Sát thương bạn gây lên họ +1; đầu giai đoạn ra bài của họ sẽ bỏ [Bạo Lệ] và kích hoạt ngẫu nhiên 1 trong 3 hiệu ứng bất lợi.",
        tags: ["Chủ Động", "Bị Động"],
        frequency: "Giai đoạn ra bài 1 lần",
      },
    ],
  },
  // Additional 7 Official GuoZhan Generals -> 16 unique generals (4 Wei, 4 Shu, 4 Wu, 4 Qun)
  // Ensures 100% unique disjoint dealing across 2–8 seats with ZERO duplicates!
  {
    id: "gz_zhen_ji",
    name: "Chân Cơ",
    title: "Bạc Hạnh Đích Mỹ Nhân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 1.5,
    gender: "female",
    skillIds: ["khuynh_quoc"],
    skillsMeta: [
      {
        id: "khuynh_quoc",
        name: "Khuynh Quốc",
        description:
          "Bạn có thể xem 1 lá bài trên tay màu Đen như [Thiểm] để sử dụng hoặc đả xuất.",
        tags: ["Chuyển Hóa Kỹ"],
      },
    ],
  },
  {
    id: "gz_cao_ren",
    name: "Tào Nhân",
    title: "Đại Tướng Quân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    skillIds: ["cu_thu"],
    skillsMeta: [
      {
        id: "cu_thu",
        name: "Cứ Thủ",
        description: "Giai đoạn kết thúc, bạn có thể rút 1 lá bài.",
        tags: ["Bị Động"],
      },
    ],
  },
  {
    id: "gz_ma_chao",
    name: "Mã Siêu",
    title: "Nhất Kỵ Đương Thiên",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    skillIds: ["ma_thuat"],
    skillsMeta: [
      {
        id: "ma_thuat",
        name: "Mã Thuật",
        description: "Tỏa Định Kỹ. Khoảng cách từ bạn tới người chơi khác -1.",
        tags: ["Tỏa Định Kỹ"],
      },
    ],
  },
  {
    id: "gz_zhou_yu",
    name: "Chu Du",
    title: "Đại Đô Đốc",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 1.5,
    gender: "male",
    skillIds: ["anh_tu"],
    skillsMeta: [
      {
        id: "anh_tu",
        name: "Anh Tư",
        description: "Giai đoạn chuẩn bị, bạn có thể rút thêm 1 lá bài.",
        tags: ["Bị Động"],
      },
    ],
  },
  {
    id: "gz_huang_gai",
    name: "Hoàng Cái",
    title: "Khinh Thân Vị Quốc",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2,
    gender: "male",
    skillIds: ["kho_nhuc"],
    skillsMeta: [
      {
        id: "kho_nhuc",
        name: "Khổ Nhục",
        description:
          "Giai đoạn ra bài 1 lần, bạn có thể mất 1 sinh lực rồi rút 2 lá bài.",
        tags: ["Chủ Động"],
        frequency: "Giai đoạn ra bài 1 lần",
      },
    ],
  },
  {
    id: "gz_diao_chan",
    name: "Điêu Thuyền",
    title: "Tuyệt Thế Đích Vũ Cơ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "female",
    skillIds: ["be_nguyet"],
    skillsMeta: [
      {
        id: "be_nguyet",
        name: "Bế Nguyệt",
        description: "Giai đoạn kết thúc, bạn có thể rút 1 lá bài.",
        tags: ["Bị Động"],
      },
    ],
  },
  {
    id: "gz_pang_de",
    name: "Bàng Đức",
    title: "Nhân Mã Nhất Thể",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 2,
    gender: "male",
    skillIds: ["ma_thuat"],
    skillsMeta: [
      {
        id: "ma_thuat",
        name: "Mã Thuật",
        description: "Tỏa Định Kỹ. Khoảng cách từ bạn tới người chơi khác -1.",
        tags: ["Tỏa Định Kỹ"],
      },
    ],
  },
];
