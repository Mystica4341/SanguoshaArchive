import type { GeneralVariant } from "../../core/types";
import type { RuntimeSkill } from "../framework";
import { compileFlowSkillV2 } from "../flow-dsl-v2";

/**
 * ============================================================================
 * FULL 60 QUỐC CHIẾN TIÊU CHUẨN SKILLS & GENERALS (15 Ngụy / 15 Thục / 15 Ngô / 15 Quần)
 * ============================================================================
 * Synced directly from Sanguosha Archive DB (`Quốc Chiến – Tiêu Chuẩn`),
 * authored primarily in Flow DSL v2 so every skill is inspectable & editable
 * directly inside Game Studio v2!
 */

// ==================== 1. UPGRADED SKILLS FOR BASE 23 QC GENERALS ====================

export const QC_LAC_THAN_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "lac_than",
  name: "Lạc Thần",
  description:
    "Giai đoạn chuẩn bị, bạn có thể mở phán xét; nếu kết quả là màu Đen thì bạn thu lấy lá phán xét đó và có thể lặp lại quá trình trên.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["phase_prepare"],
      conditions: [{ kind: "event_role", role: "owner" }],
      steps: [
        { op: "start_judge", target: "self", reason: "Lạc Thần" },
        {
          op: "if_else",
          conditions: [{ kind: "judge_result_matches", judgeCheck: "black" }],
          thenSteps: [
            { op: "obtain_judge_card" },
            {
              op: "repeat_steps",
              fromStep: 1,
              span: 1,
              askConfirm: true,
              confirmMessage:
                "[Lạc Thần]: Phán xét ra màu Đen! Bạn có muốn tiếp tục phán xét không?",
              maxIterations: 20,
            },
          ],
        },
      ],
    },
  ],
});

export const QC_CU_THU_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "cu_thu",
  name: "Cự Thủ",
  description:
    "Giai đoạn kết thúc, bạn có thể rút X lá (X là số thế lực còn sống trên bàn chơi). Nếu làm vậy, bạn tự bỏ 1 lá; nếu X > 3 thì bạn đặt chồng tướng.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["phase_finish"],
      conditions: [{ kind: "event_role", role: "owner" }],
      steps: [
        { op: "draw", target: "self", amount: { source: "alive_faction_count" } },
        {
          op: "pay_cost_interactive",
          label: "Cự Thủ",
          cost: { cardAction: "discard", zones: ["hand"], minCards: 1, maxCards: 1 },
        },
        {
          op: "if_else",
          conditions: [
            {
              kind: "compare_dynamic",
              left: { source: "alive_faction_count" },
              operator: ">",
              rightValue: 3,
            },
          ],
          thenSteps: [{ op: "flip_over", target: "self" }],
        },
      ],
    },
  ],
});

export const QC_KHOA_Y_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "loa_y",
  name: "Khỏa Y",
  description:
    "Cuối giai đoạn rút bài, bạn có thể bỏ 1 lá. Nếu làm vậy, cho đến hết lượt này, khi bạn sử dụng [Sát]/[Quyết Đấu] gây Sát thương thì bạn lệnh Sát thương này +1.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["phase_draw_end"],
      conditions: [{ kind: "event_role", role: "owner" }],
      cost: {
        cardAction: "discard",
        zones: ["hand", "equip"],
        minCards: 1,
        maxCards: 1,
      },
      steps: [
        {
          op: "add_temp_modifier",
          target: "self",
          modType: "damage_delta",
          value: 1,
          expires: "end_of_turn",
        },
      ],
    },
    {
      timings: ["damage_inflicting"],
      compulsory: true,
      conditions: [
        { kind: "event_role", role: "damage_source" },
        { kind: "player_status_check", statusCheck: "has_damage_mod" },
        {
          kind: "event_card_matches",
          cardGroups: ["slash"],
          cardKinds: ["scroll_duel"],
        },
      ],
      steps: [{ op: "modify_damage", useDamageModifier: true }],
    },
  ],
});

export const QC_CUONG_LIET_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "cuong_liet",
  name: "Cương Liệt",
  description:
    "Sau khi nhận Sát thương, bạn có thể mở phán xét: nếu kết quả là Màu Đỏ, bạn gây 1 Sát thương cho nguồn Sát thương; nếu là Màu Đen, bạn hủy 1 lá của nguồn Sát thương.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["after_damage_taken"],
      conditions: [{ kind: "event_role", role: "target" }],
      steps: [
        { op: "start_judge", target: "self", reason: "Cương Liệt" },
        {
          op: "if_else",
          conditions: [{ kind: "judge_result_matches", judgeCheck: "red" }],
          thenSteps: [
            {
              op: "deal_damage",
              source: "self",
              target: "event_source",
              amount: { source: "const", value: 1 },
              element: "normal",
            },
          ],
          elseSteps: [
            { op: "discard_zone_card", target: "event_source", zone: "any" },
          ],
        },
      ],
    },
  ],
});

export const QC_BAO_HAO_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "bao_hao",
  name: "Bào Hao",
  description:
    "Tỏa Định Kỹ. Bạn sử dụng [Sát] không giới hạn số lần; Khi bạn sử dụng lá [Sát] thứ 2 trong lượt hiện tại, bạn rút 1 lá.",
  tags: ["Tỏa Định Kỹ"],
  frequency: null,
  compulsory: true,
  passiveModifiers: [{ type: "slash_limit_delta", value: 999 }],
  triggers: [
    {
      timings: ["card_used"],
      compulsory: true,
      conditions: [
        { kind: "event_role", role: "owner" },
        { kind: "event_card_matches", cardGroups: ["slash"], nthSlashInTurn: 2 },
      ],
      steps: [
        { op: "draw", target: "self", amount: { source: "const", value: 1 } },
      ],
    },
  ],
});

export const QC_VO_THANH_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "vu_thanh",
  name: "Võ Thánh",
  description:
    "Bạn có thể đem lá màu Đỏ sử dụng/đả xuất như [Sát]; Bạn sử dụng [Sát] chất ♦ không hạn chế cự ly.",
  tags: ["Chuyển Hóa Bài"],
  frequency: null,
  compulsory: false,
  viewAs: [
    {
      asKind: "slash_normal",
      usages: ["play_phase", "respond_slash"],
      cardCount: 1,
      filter: { color: "red", zones: ["hand", "equip"] },
    },
  ],
});

export const QC_LONG_DAM_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "long_dam",
  name: "Long Đảm",
  description:
    "Bạn có thể sử dụng/đả xuất [Sát] như [Thiểm] và ngược lại; Khi phát động Long Đảm: dùng [Sát] bị [Thiểm] triệt tiêu gây 1 ST cho 1 người khác; dùng [Thiểm] triệt tiêu [Sát] lệnh 1 người khác hồi 1 SL.",
  tags: ["Chuyển Hóa Bài"],
  frequency: null,
  compulsory: false,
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
});

export const QC_THIET_KY_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "thiet_ky",
  name: "Thiết Kỵ",
  description:
    "Sau khi sử dụng [Sát] chỉ định mục tiêu, bạn có thể mở 1 lá phán xét và vô hiệu hóa kỹ năng phi Tỏa Định Kỹ của mục tiêu đến hết lượt; nếu mục tiêu không bỏ lá cùng chất thì không thể [Thiểm].",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["card_used"],
      conditions: [
        { kind: "event_role", role: "owner" },
        { kind: "event_card_matches", cardGroups: ["slash"] },
      ],
      steps: [
        { op: "disable_skills", target: "event_target", expires: "end_of_turn" },
        { op: "start_judge", target: "self", reason: "Thiết Kỵ" },
        {
          op: "if_else",
          conditions: [{ kind: "judge_result_matches", judgeCheck: "red" }],
          thenSteps: [{ op: "unrespondable_slash" }],
        },
      ],
    },
  ],
});

export const QC_TAP_TRI_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "tap_tri",
  name: "Tập Trí",
  description:
    "Khi bạn sử dụng 1 lá [Cẩm Nang] phổ thông không chuyển hóa, bạn có thể rút 1 lá.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["card_used"],
      conditions: [
        { kind: "event_role", role: "owner" },
        {
          kind: "event_card_matches",
          cardGroups: ["normal_scroll"],
          nonConvertedOnly: true,
        },
      ],
      steps: [
        { op: "draw", target: "self", amount: { source: "const", value: 1 } },
      ],
    },
  ],
});

export const QC_KY_TAI_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "ky_tai",
  name: "Kỳ Tài",
  description: "Tỏa Định Kỹ. Bạn sử dụng [Cẩm Nang] không hạn chế cự ly.",
  tags: ["Tỏa Định Kỹ"],
  frequency: null,
  compulsory: true,
});

export const QC_CUONG_COT_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "cuong_cot",
  name: "Cuồng Cốt",
  description:
    "Sau khi bạn gây 1 Sát thương cho 1 người chơi khác trong tầm 1, bạn có thể chọn 1 hạng mục: Rút 1 lá hoặc Hồi 1 sinh lực.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["after_damage_taken"],
      perDamagePoint: true,
      conditions: [
        { kind: "event_role", role: "damage_source" },
        { kind: "target_relation_check", relation: "dist_lte_1" },
      ],
      stepMode: "choose_one",
      steps: [
        {
          op: "draw",
          target: "self",
          amount: { source: "const", value: 1 },
          optionLabel: "Rút 1 lá bài",
        },
        {
          op: "recover_hp",
          target: "self",
          amount: { source: "const", value: 1 },
          optionLabel: "Hồi 1 sinh lực",
          when: [{ kind: "player_hp_check", subject: "self", hpState: "wounded" }],
        },
      ],
    },
  ],
});

export const QC_PHAN_UY_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "phan_uy",
  name: "Phân Uy",
  description:
    "Hạn Định Kỹ. Khi 1 lá [Cẩm Nang] phổ thông chỉ định đa mục tiêu, bạn có thể lệnh lá này vô hiệu lên tùy ý mục tiêu.",
  tags: ["Hạn Định Kỹ", "Bị Động"],
  frequency: "Hạn Định Kỹ",
  compulsory: false,
  triggers: [
    {
      timings: ["card_used"],
      conditions: [
        {
          kind: "event_card_matches",
          cardGroups: ["normal_scroll"],
          multiTargetOnly: true,
        },
      ],
      steps: [
        {
          op: "draw",
          target: "self",
          amount: { source: "const", value: 1 },
        },
      ],
    },
  ],
});

export const QC_KHIEM_TON_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "khiem_ton",
  name: "Khiêm Tốn",
  description:
    "Tỏa Định Kỹ. [Thuận Thủ Khiên Dương] và [Lạc Bất Tư Thục] đối với bạn vô hiệu.",
  tags: ["Tỏa Định Kỹ"],
  frequency: null,
  compulsory: true,
});

export const QC_DO_THE_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "do_the",
  name: "Độ Thế",
  description:
    "Giai đoạn ra bài 4 lần, bạn có thể đem 1 lá màu Đỏ trên tay sử dụng như [Dĩ Dật Đãi Lao].",
  tags: ["Chuyển Hóa Bài"],
  frequency: "Giai đoạn ra bài 4 lần",
  compulsory: false,
  viewAs: [
    {
      asKind: "scroll_await_exhausted",
      usages: ["play_phase"],
      cardCount: 1,
      filter: { color: "red", zones: ["hand"] },
    },
  ],
});

export const QC_ANH_TU_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "anh_tu",
  name: "Anh Tư",
  description:
    "Tỏa Định Kỹ. Giai đoạn rút bài, bạn rút thêm 1 lá; Giới hạn trữ bài của bạn luôn bằng giới hạn sinh lực.",
  tags: ["Tỏa Định Kỹ"],
  frequency: null,
  compulsory: true,
  triggers: [
    {
      timings: ["phase_draw"],
      compulsory: true,
      conditions: [{ kind: "is_event_owner" }],
      steps: [
        { op: "draw", target: "self", amount: { source: "const", value: 1 } },
      ],
    },
  ],
});

export const QC_PHAN_GIAN_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "phan_gian",
  name: "Phản Gián",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể mở 1 lá trên tay và giao cho 1 người chơi khác. Họ chọn: tự mất 1 sinh lực, hoặc mở toàn bộ bài trên tay và bỏ hết các lá cùng chất với lá bạn giao.",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: false,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    cost: { cardAction: "give_to_target", zones: ["hand"], minCards: 1, maxCards: 1 },
    targetFilter: "other_alive",
    targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1 },
    steps: [
      {
        op: "choose_option",
        chooser: "chosen_target",
        message: "[Phản Gián]: Chọn tự mất 1 sinh lực hoặc bỏ 2 lá bài trên tay!",
        options: [
          {
            id: "fg_lose_hp",
            label: "Tự mất 1 sinh lực",
            steps: [
              { op: "lose_hp", target: "chosen_target", amount: { source: "const", value: 1 } },
            ],
          },
          {
            id: "fg_discard",
            label: "Mở tay & bỏ bài cùng chất",
            steps: [
              { op: "discard_cards", target: "chosen_target", amount: { source: "const", value: 2 } },
            ],
          },
        ],
      },
    ],
  },
});

export const QC_KHO_NHUC_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "kho_nhuc",
  name: "Khổ Nhục",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể tự bỏ 1 lá và tự mất 1 sinh lực. Nếu làm vậy, bạn rút 3 lá và giới hạn dùng [Sát] lượt này của bạn +1.",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: false,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    cost: {
      cardAction: "discard",
      zones: ["hand", "equip"],
      minCards: 1,
      maxCards: 1,
      loseHp: 1,
    },
    targetFilter: "none",
    steps: [
      { op: "draw", target: "self", amount: { source: "const", value: 3 } },
      {
        op: "add_temp_modifier",
        target: "self",
        modType: "slash_limit_delta",
        value: 1,
        expires: "end_of_turn",
      },
    ],
  },
});

export const QC_CHE_HANH_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "che_hanh",
  name: "Chế Hành",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể tự bỏ tối đa X lá (X là giới hạn sinh lực của bạn), sau đó rút lại lượng bài tương đương.",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: false,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    cost: {
      cardAction: "discard",
      zones: ["hand", "equip"],
      minCards: 1,
      maxCards: 4,
    },
    targetFilter: "none",
    steps: [{ op: "draw", target: "self", amount: { source: "cost_count" } }],
  },
});

export const QC_KIEU_CO_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "kieu_co",
  name: "Kiêu Cơ",
  description:
    "Khi bạn mất bài trong khu trang bị: Trong lượt của bạn rút 1 lá; Ngoài lượt của bạn rút 3 lá.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["cards_lost"],
      conditions: [
        { kind: "event_role", role: "owner" },
        { kind: "player_cards_check", subject: "self", cardsState: "lost_equip" },
      ],
      steps: [
        {
          op: "if_else",
          conditions: [{ kind: "turn_state", turnScope: "own" }],
          thenSteps: [
            { op: "draw", target: "self", amount: { source: "lost_equip_count", multiplier: 1 } },
          ],
          elseSteps: [
            { op: "draw", target: "self", amount: { source: "lost_equip_count", multiplier: 3 } },
          ],
        },
      ],
    },
  ],
});

export const QC_KET_NHAN_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "ket_nhan",
  name: "Kết Nhân",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể chọn 1 người chơi Nam khác đang bị thương và tự bỏ 2 lá trên tay, sau đó bạn và họ hồi 1 sinh lực.",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: false,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 2,
    cost: { cardAction: "discard", zones: ["hand"], minCards: 2, maxCards: 2 },
    targetFilter: "other_alive",
    targetSpec: {
      scope: "other_alive",
      minTargets: 1,
      maxTargets: 1,
      gender: "male",
      hp: "wounded",
    },
    steps: [
      { op: "recover_hp", target: "self", amount: { source: "const", value: 1 } },
      { op: "recover_hp", target: "chosen_target", amount: { source: "const", value: 1 } },
    ],
  },
});

export const QC_TRU_LE_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "tru_le",
  name: "Trừ Lệ",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể chọn tối đa 3 người chơi khác thế lực/ẩn, bỏ 1 lá của bạn và hủy 1 lá của họ; ai mất bài chất ♠ thì rút 1 lá.",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: false,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    cost: { cardAction: "discard", zones: ["hand", "equip"], minCards: 1, maxCards: 1 },
    targetFilter: "other_alive",
    targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 3, cards: "has_any_card" },
    steps: [
      { op: "discard_zone_card", target: "chosen_target", zone: "any" },
      {
        op: "if_else",
        conditions: [{ kind: "cost_card_matches", costCheck: "spade" }],
        thenSteps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }],
      },
    ],
  },
});

export const QC_LY_GIAN_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "ly_gian",
  name: "Ly Gián",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể bỏ 1 lá và chọn 2 người chơi Nam khác, lệnh 1 người xem như sử dụng [Quyết Đấu] lên người còn lại.",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: false,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    cost: { cardAction: "discard", zones: ["hand", "equip"], minCards: 1, maxCards: 1 },
    targetFilter: "other_alive",
    targetSpec: { scope: "other_alive", minTargets: 2, maxTargets: 2, gender: "male" },
    steps: [
      { op: "virtual_use", asKind: "scroll_duel", actor: "target_0", target: "target_1" },
    ],
  },
});

export const QC_KIEN_XUAT_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "kien_xuat",
  name: "Kiện Xuất",
  description:
    "Sau khi bạn sử dụng [Sát] chỉ định mục tiêu, bạn có thể hủy 1 lá của họ: nếu là [Trang Bị] thì mục tiêu không thể [Thiểm]; không phải [Trang Bị] thì mục tiêu thu lấy lá [Sát].",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["card_used"],
      conditions: [
        { kind: "event_role", role: "owner" },
        { kind: "event_card_matches", cardGroups: ["slash"] },
        { kind: "player_cards_check", subject: "target", cardsState: "has_hand" },
      ],
      steps: [
        { op: "discard_zone_card", target: "event_target", zone: "any" },
        { op: "unrespondable_slash" },
      ],
    },
  ],
});

// ==================== 2. SKILLS FOR THE 37 NEW QC STANDARD GENERALS ====================

export const QC_EXTRA_SKILLS: RuntimeSkill[] = [
  // === NGỤY (9 new generals) ===
  // Tư Mã Ý: Phản Quỹ + Quỷ Tài
  compileFlowSkillV2({
    version: 2,
    id: "phan_quy",
    name: "Phản Quỹ",
    description: "Sau khi nhận Sát thương, bạn có thể thu lấy 1 lá của nguồn Sát thương.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["after_damage_taken"],
        conditions: [{ kind: "event_role", role: "target" }],
        steps: [{ op: "steal_random_hand", target: "event_source" }],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "quy_tai",
    name: "Quỷ Tài",
    description: "Trước khi lá phán xét có hiệu lực, bạn có thể đả xuất 1 lá để thay thế kết quả phán xét.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["judge_before_effective"],
        conditions: [{ kind: "player_cards_check", subject: "self", cardsState: "has_hand" }],
        steps: [{ op: "prompt_modify_judge" }],
      },
    ],
  }),
  // Trương Liêu: Đột Tập
  compileFlowSkillV2({
    version: 2,
    id: "dot_tap",
    name: "Đột Tập",
    description:
      "Đầu giai đoạn rút bài, bạn có thể bỏ qua rút bài và chọn tối đa 2 người chơi khác có bài trên tay để thu lấy mỗi người 1 lá.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_draw_start"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          {
            op: "pick_target",
            filter: "other_alive",
            targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 2, cards: "has_hand" },
            message: "[Đột Tập]: Chọn 1–2 người chơi khác để thu lấy mỗi người 1 lá (bỏ qua rút bài)!",
          },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "skip_phase", target: "self", phase: "draw" },
              { op: "steal_random_hand", target: "chosen_target" },
            ],
          },
        ],
      },
    ],
  }),
  // Hạ Hầu Uyên: Thần Tốc
  compileFlowSkillV2({
    version: 2,
    id: "than_toc",
    name: "Thần Tốc",
    description:
      "Bạn có thể chọn 1 trong 3 hạng mục để xem như sử dụng 1 [Sát] không hạn chế cự ly: (1) Bỏ qua giai đoạn phán xét & rút bài; (2) Bỏ 1 lá Trang bị và bỏ qua giai đoạn ra bài; (3) Chồng tướng và bỏ qua giai đoạn bỏ bài.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_judge_start"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          {
            op: "pick_target",
            filter: "other_alive",
            message: "[Thần Tốc ①]: Bỏ qua Phán xét & Rút bài → xem như dùng [Sát] không hạn chế cự ly!",
          },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "skip_phase", target: "self", phase: "judge" },
              { op: "skip_phase", target: "self", phase: "draw" },
              { op: "virtual_use", asKind: "slash_normal", target: "chosen_target" },
            ],
          },
        ],
      },
      {
        timings: ["phase_play_start"],
        conditions: [{ kind: "event_role", role: "owner" }],
        cost: {
          cardAction: "discard",
          zones: ["hand", "equip"],
          cardCategory: "equipment",
          minCards: 1,
          maxCards: 1,
        },
        steps: [
          {
            op: "pick_target",
            filter: "other_alive",
            message: "[Thần Tốc ②]: Bỏ 1 lá Trang bị & bỏ qua giai đoạn ra bài → xem như dùng [Sát] không hạn chế cự ly!",
          },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "skip_phase", target: "self", phase: "play" },
              { op: "virtual_use", asKind: "slash_normal", target: "chosen_target" },
            ],
          },
        ],
      },
      {
        timings: ["phase_discard_start"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          {
            op: "pick_target",
            filter: "other_alive",
            message: "[Thần Tốc ③]: Chồng tướng & bỏ qua giai đoạn bỏ bài → xem như dùng [Sát] không hạn chế cự ly!",
          },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "flip_over", target: "self" },
              { op: "skip_phase", target: "self", phase: "discard" },
              { op: "virtual_use", asKind: "slash_normal", target: "chosen_target" },
            ],
          },
        ],
      },
    ],
  }),
  // Điển Vi: Cường Tập
  compileFlowSkillV2({
    version: 2,
    id: "cuong_tap",
    name: "Cường Tập",
    description:
      "Giai đoạn ra bài 1 lần, bạn có thể tự mất 1 sinh lực (hoặc bỏ 1 Vũ Khí) để gây 1 Sát thương cho 1 người chơi khác trong tầm đánh.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 0,
      cost: { loseHp: 1 },
      targetFilter: "other_alive",
      targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1, range: "in_attack_range" },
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
  }),
  // Tuân Úc: Khu Hổ + Tiết Mệnh
  compileFlowSkillV2({
    version: 2,
    id: "khu_ho",
    name: "Khu Hổ",
    description:
      "Giai đoạn ra bài 1 lần, bạn có thể đấu điểm với 1 người chơi khác có sinh lực > bạn: Thắng → lệnh họ gây 1 ST lên 1 mục tiêu; Thua → họ gây 1 ST lên bạn.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 0,
      targetFilter: "other_alive",
      targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1, hp: "hp_gt_self", cards: "has_hand" },
      steps: [
        { op: "start_pindian", target: "chosen_target", reason: "Khu Hổ" },
        {
          op: "if_else",
          conditions: [{ kind: "interaction_check", interaction: "pindian_won" }],
          thenSteps: [
            { op: "pick_target", filter: "other_alive", message: "[Khu Hổ thắng]: Chọn mục tiêu nhận 1 Sát thương!" },
            {
              op: "deal_damage",
              source: "self",
              target: "chosen_target",
              amount: { source: "const", value: 1 },
              element: "normal",
            },
          ],
          elseSteps: [
            {
              op: "deal_damage",
              source: "self",
              target: "self",
              amount: { source: "const", value: 1 },
              element: "normal",
            },
          ],
        },
      ],
    },
  }),
  compileFlowSkillV2({
    version: 2,
    id: "tiet_menh",
    name: "Tiết Mệnh",
    description:
      "Sau khi nhận Sát thương, bạn có thể lệnh 1 người chơi bổ sung bài trên tay đến bằng giới hạn sinh lực (tối đa 5 lá).",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["after_damage_taken"],
        conditions: [{ kind: "event_role", role: "target" }],
        steps: [
          { op: "pick_target", filter: "any_alive", message: "[Tiết Mệnh]: Chọn 1 người chơi bổ sung bài đến giới hạn sinh lực!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "draw_up_to", target: "chosen_target", amount: { source: "self_hp_max", max: 5 } },
            ],
          },
        ],
      },
    ],
  }),
  // Tào Phi: Phóng Trục + Hành Thương
  compileFlowSkillV2({
    version: 2,
    id: "phong_truc",
    name: "Phóng Trục",
    description:
      "Sau khi nhận Sát thương, bạn có thể lệnh 1 người chơi khác chọn: Rút X lá & đặt chồng tướng, hoặc Bỏ X lá & tự mất 1 sinh lực (X = sinh lực bạn đã mất).",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["after_damage_taken"],
        conditions: [{ kind: "event_role", role: "target" }],
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Phóng Trục]: Chọn 1 người chơi khác!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              {
                op: "choose_option",
                chooser: "chosen_target",
                message: "[Phóng Trục]: Chọn rút X lá & chồng tướng, hoặc mất 1 sinh lực & bỏ X lá!",
                options: [
                  {
                    id: "pt_flip",
                    label: "Rút X lá và chồng tướng",
                    steps: [
                      { op: "draw", target: "chosen_target", amount: { source: "self_lost_hp", min: 1 } },
                      { op: "flip_over", target: "chosen_target" },
                    ],
                  },
                  {
                    id: "pt_lose",
                    label: "Bỏ X lá và tự mất 1 sinh lực",
                    steps: [
                      { op: "discard_cards", target: "chosen_target", amount: { source: "self_lost_hp", min: 1 } },
                      { op: "lose_hp", target: "chosen_target", amount: { source: "const", value: 1 } },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "hanh_thuong",
    name: "Hành Thương",
    description: "Khi 1 người chơi khác trận vong, bạn có thể thu lấy tất cả bài của người đó.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["death"],
        conditions: [{ kind: "event_role", role: "other_player" }],
        steps: [{ op: "draw", target: "self", amount: { source: "const", value: 2 } }],
      },
    ],
  }),
  // Từ Hoảng: Đoạn Lương
  compileFlowSkillV2({
    version: 2,
    id: "doan_luong",
    name: "Đoạn Lương",
    description:
      "Bạn có thể đem lá [Cơ Bản]/[Trang Bị] màu Đen sử dụng như [Binh Lương Thốn Đoạn] (tầm 2).",
    tags: ["Chuyển Hóa Bài"],
    viewAs: [
      {
        asKind: "scroll_supply_shortage",
        usages: ["play_phase"],
        cardCount: 1,
        filter: { color: "black", zones: ["hand", "equip"] },
      },
    ],
  }),
  // Trương Cáp: Xảo Biến
  compileFlowSkillV2({
    version: 2,
    id: "xao_bien",
    name: "Xảo Biến",
    description:
      "Đầu giai đoạn rút bài, bạn có thể bỏ 1 lá trên tay để bỏ qua giai đoạn rút bài và thu lấy mỗi người 1 lá của tối đa 2 người chơi khác.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_draw_start"],
        conditions: [{ kind: "event_role", role: "owner" }],
        cost: { cardAction: "discard", zones: ["hand"], minCards: 1, maxCards: 1 },
        steps: [
          {
            op: "pick_target",
            filter: "other_alive",
            targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 2, cards: "has_hand" },
            message: "[Xảo Biến]: Chọn 1–2 người chơi khác để thu 1 lá bài trên tay!",
          },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "skip_phase", target: "self", phase: "draw" },
              { op: "steal_random_hand", target: "chosen_target" },
            ],
          },
        ],
      },
    ],
  }),
  // Nhạc Tiến: Kiêu Quả
  compileFlowSkillV2({
    version: 2,
    id: "kieu_qua",
    name: "Kiêu Quả",
    description:
      "Giai đoạn kết thúc của 1 người chơi khác, bạn có thể bỏ 1 lá [Cơ Bản] trên tay để gây 1 Sát thương cho họ.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_finish"],
        conditions: [{ kind: "event_role", role: "other_player" }],
        cost: { cardAction: "discard", zones: ["hand"], cardCategory: "basic", minCards: 1, maxCards: 1 },
        steps: [
          {
            op: "deal_damage",
            source: "self",
            target: "event_owner",
            amount: { source: "const", value: 1 },
            element: "normal",
          },
        ],
      },
    ],
  }),

  // === THỤC (9 new generals) ===
  // Lưu Bị: Nhân Đức
  compileFlowSkillV2({
    version: 2,
    id: "nhan_duc",
    name: "Nhân Đức",
    description:
      "Giai đoạn ra bài, bạn có thể đem tùy ý bài trên tay giao cho 1 người chơi khác; nếu giao từ 2 lá trở lên bạn hồi 1 sinh lực.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 1,
      cost: { cardAction: "give_to_target", zones: ["hand"], minCards: 1, maxCards: 5 },
      targetFilter: "other_alive",
      targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1 },
      steps: [
        {
          op: "if_else",
          conditions: [
            { kind: "compare_dynamic", left: { source: "cost_count" }, operator: ">=", rightValue: 2 },
          ],
          thenSteps: [
            { op: "recover_hp", target: "self", amount: { source: "const", value: 1 } },
          ],
        },
      ],
    },
  }),
  // Gia Cát Lượng: Quan Tinh + Không Thành
  compileFlowSkillV2({
    version: 2,
    id: "quan_tinh",
    name: "Quan Tinh",
    description:
      "Giai đoạn chuẩn bị, bạn có thể xem X lá trên đầu chồng bài rút (X là số người chơi còn sống, tối đa 5) và xếp tùy ý lên đầu hoặc đáy chồng bài rút.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_prepare"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "start_scry", amount: { source: "alive_count", min: 1, max: 5 }, reason: "Quan Tinh" },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "khong_thanh",
    name: "Không Thành",
    description: "Tỏa Định Kỹ. Nếu bạn không có bài trên tay, [Sát] và [Quyết Đấu] đối với bạn vô hiệu.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  // Hoàng Trung: Liệt Cung
  compileFlowSkillV2({
    version: 2,
    id: "liet_cung",
    name: "Liệt Cung",
    description:
      "Bạn dùng [Sát] lên người có bài tay ≤ bạn không hạn chế cự ly; nếu sinh lực họ ≥ bạn, có thể chọn khiến [Sát] không thể né bằng [Thiểm] hoặc tăng +1 Sát thương.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["card_used"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "event_card_matches", cardGroups: ["slash"] },
        ],
        steps: [{ op: "unrespondable_slash" }],
      },
    ],
  }),
  // Bàng Thống: Liên Hoàn + Niết Bàn
  compileFlowSkillV2({
    version: 2,
    id: "lien_hoan",
    name: "Liên Hoàn",
    description: "Giai đoạn ra bài, bạn có thể đem lá chất ♣ trên tay sử dụng như [Thiết Tác Liên Hoàn] hoặc Trọng Chú lá đó.",
    tags: ["Chuyển Hóa Bài"],
    viewAs: [
      {
        asKind: "scroll_iron_chain",
        usages: ["play_phase"],
        cardCount: 1,
        filter: { suits: ["club"], zones: ["hand"] },
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "niet_ban",
    name: "Niết Bàn",
    description: "Hạn Định Kỹ. Khi bạn hấp hối, bạn có thể bỏ tất cả bài, khôi phục võ tướng, rút 3 lá và hồi sinh lực đến 3.",
    tags: ["Hạn Định Kỹ", "Bị Động"],
    frequency: "Hạn Định Kỹ",
    triggers: [
      {
        timings: ["dying"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "discard_cards", target: "self", amount: { source: "self_hand_count" }, all: true },
          { op: "draw", target: "self", amount: { source: "const", value: 3 } },
          { op: "recover_hp", target: "self", amount: { source: "const", value: 3 } },
        ],
      },
    ],
  }),
  // Khổng Minh: Bát Trận + Hỏa Kế + Khán Phá
  compileFlowSkillV2({
    version: 2,
    id: "bat_tran",
    name: "Bát Trận",
    description:
      "Tỏa Định Kỹ. Nếu trong khu trang bị của bạn không có [Phòng Cụ] thì xem như bạn đang trang bị [Bát Quái Trận].",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  compileFlowSkillV2({
    version: 2,
    id: "hoa_ke",
    name: "Hỏa Kế",
    description: "Bạn có thể đem 1 lá màu Đỏ trên tay sử dụng như lá [Hỏa Công].",
    tags: ["Chuyển Hóa Bài"],
    viewAs: [
      {
        asKind: "scroll_fire_attack",
        usages: ["play_phase"],
        cardCount: 1,
        filter: { color: "red", zones: ["hand"] },
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "khan_pha",
    name: "Khán Phá",
    description:
      "Bạn có thể đem 1 lá màu Đen trên tay sử dụng như lá [Vô Giải Khả Kích].",
    tags: ["Chuyển Hóa Bài"],
    viewAs: [
      {
        asKind: "scroll_nullification",
        usages: ["play_phase"],
        cardCount: 1,
        filter: { color: "black", zones: ["hand"] },
      },
    ],
  }),
  // Lưu Thiện: Hưởng Lạc + Phóng Quyền
  compileFlowSkillV2({
    version: 2,
    id: "huong_lac",
    name: "Hưởng Lạc",
    description: "Tỏa Định Kỹ. Sau khi bạn trở thành mục tiêu của [Sát], người dùng [Sát] phải bỏ 1 lá [Cơ Bản] hoặc [Sát] vô hiệu.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  compileFlowSkillV2({
    version: 2,
    id: "phong_quyen",
    name: "Phóng Quyền",
    description:
      "Đầu giai đoạn ra bài, bạn có thể bỏ qua giai đoạn ra bài; bỏ 1 lá trên tay và lệnh 1 người chơi khác nhận thêm 1 lượt chơi.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_play_start"],
        conditions: [{ kind: "event_role", role: "owner" }],
        cost: { cardAction: "discard", zones: ["hand"], minCards: 1, maxCards: 1 },
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Phóng Quyền]: Chọn 1 người chơi nhận thêm 1 lượt chơi!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "skip_phase", target: "self", phase: "play" },
              { op: "grant_extra_turn", target: "chosen_target" },
            ],
          },
        ],
      },
    ],
  }),
  // Mạnh Hoạch: Họa Thủ + Tái Khởi
  compileFlowSkillV2({
    version: 2,
    id: "hoa_thu",
    name: "Họa Thủ",
    description: "Tỏa Định Kỹ. [Nam Man Nhập Xâm] đối với bạn vô hiệu; bạn trở thành nguồn Sát thương của [Nam Man Nhập Xâm] do người khác dùng.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  compileFlowSkillV2({
    version: 2,
    id: "tai_khoi",
    name: "Tái Khởi",
    description: "Cuối giai đoạn bỏ bài, bạn có thể chọn hồi 1 sinh lực hoặc rút 1 lá bài.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_discard_end"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "player_hp_check", subject: "self", hpState: "wounded" },
        ],
        stepMode: "choose_one",
        steps: [
          { op: "recover_hp", target: "self", amount: { source: "const", value: 1 }, optionLabel: "Hồi 1 sinh lực" },
          { op: "draw", target: "self", amount: { source: "const", value: 1 }, optionLabel: "Rút 1 lá bài" },
        ],
      },
    ],
  }),
  // Chúc Dung: Cự Tượng + Liệt Nhận
  compileFlowSkillV2({
    version: 2,
    id: "cu_tuong",
    name: "Cự Tượng",
    description: "Tỏa Định Kỹ. [Nam Man Nhập Xâm] đối với bạn vô hiệu; sau khi người khác dùng [Nam Man Nhập Xâm] kết toán xong bạn thu lấy lá đó.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  compileFlowSkillV2({
    version: 2,
    id: "liet_nhan",
    name: "Liệt Nhận",
    description: "Sau khi bạn sử dụng [Sát] gây Sát thương, bạn có thể đấu điểm với mục tiêu; nếu thắng, bạn thu lấy 1 lá của họ.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["after_damage_taken"],
        conditions: [
          { kind: "event_role", role: "damage_source" },
          { kind: "event_card_matches", cardGroups: ["slash"] },
          { kind: "player_cards_check", subject: "self", cardsState: "has_hand" },
          { kind: "player_cards_check", subject: "target", cardsState: "has_hand" },
        ],
        steps: [
          { op: "start_pindian", target: "event_target", reason: "Liệt Nhận" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "pindian_won" }],
            thenSteps: [{ op: "steal_random_hand", target: "event_target" }],
          },
        ],
      },
    ],
  }),
  // Cam Phu Nhân: Thần Trí + Thục Thận
  compileFlowSkillV2({
    version: 2,
    id: "than_tri",
    name: "Thần Trí",
    description: "Giai đoạn chuẩn bị, bạn có thể bỏ toàn bộ bài trên tay (≥ giới hạn sinh lực) để hồi 1 sinh lực.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_prepare"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "player_hp_check", subject: "self", hpState: "wounded" },
          { kind: "player_cards_check", subject: "self", cardsState: "has_hand" },
        ],
        steps: [
          { op: "discard_cards", target: "self", amount: { source: "const", value: 1 } },
          { op: "recover_hp", target: "self", amount: { source: "const", value: 1 } },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "thuc_than",
    name: "Thục Thận",
    description: "Mỗi lượt 1 lần, sau khi bạn hồi sinh lực, bạn có thể lệnh 1 người chơi khác rút 2 lá.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["hp_recovered"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Thục Thận]: Chọn 1 người chơi khác rút 2 lá!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [{ op: "draw", target: "chosen_target", amount: { source: "const", value: 2 } }],
          },
        ],
      },
    ],
  }),

  // === NGÔ (9 new generals) ===
  // Lữ Mông: Khắc Kỷ + Mưu Đoạn
  compileFlowSkillV2({
    version: 2,
    id: "khac_ky",
    name: "Khắc Kỷ",
    description:
      "Tỏa Định Kỹ. Đầu giai đoạn bỏ bài, nếu trong lượt này bạn không sử dụng hoặc đả xuất bài khác màu nhau, giới hạn trữ bài lượt này +4.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
    triggers: [
      {
        timings: ["phase_discard_start"],
        compulsory: true,
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "turn_state", turnScope: "same_color_or_none" },
        ],
        steps: [
          {
            op: "add_temp_modifier",
            target: "self",
            modType: "hand_limit_delta",
            value: 4,
            expires: "end_of_turn",
          },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "muu_doan",
    name: "Mưu Đoạn",
    description:
      "Giai đoạn kết thúc, nếu trong lượt này bạn đã sử dụng ít nhất 4 chất hoặc 3 loại bài, bạn có thể di dời 1 lá bài trên bàn chơi.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_finish"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "turn_state", turnScope: "used_4_suits_or_3_types" },
        ],
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Mưu Đoạn]: Chọn 1 người chơi để di dời/hủy 1 lá bài!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [{ op: "discard_zone_card", target: "chosen_target", zone: "any" }],
          },
        ],
      },
    ],
  }),
  // Đại Kiều: Quốc Sắc + Lưu Ly
  compileFlowSkillV2({
    version: 2,
    id: "quoc_sac",
    name: "Quốc Sắc",
    description: "Giai đoạn ra bài, bạn có thể đem lá chất ♦ sử dụng như [Lạc Bất Tư Thục].",
    tags: ["Chuyển Hóa Bài"],
    viewAs: [
      {
        asKind: "scroll_indulgence",
        usages: ["play_phase"],
        cardCount: 1,
        filter: { suits: ["diamond"], zones: ["hand", "equip"] },
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "luu_ly",
    name: "Lưu Ly",
    description: "Khi bạn trở thành mục tiêu của [Sát], bạn có thể bỏ 1 lá để chuyển mục tiêu sang 1 người chơi khác trong tầm đánh.",
    tags: ["Bị Động"],
  }),
  // Tôn Kiên: Anh Hồn (không cần bị thương — X = sinh lực đã mất, kể cả X = 0)
  compileFlowSkillV2({
    version: 2,
    id: "anh_hon",
    name: "Anh Hồn",
    description:
      "Giai đoạn chuẩn bị, bạn có thể chọn 1 người chơi khác: lệnh họ rút X lá rồi bỏ 1 lá, HOẶC rút 1 lá rồi bỏ X lá (X = sinh lực bạn đã mất).",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_prepare"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Anh Hồn]: Chọn 1 người chơi khác!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              {
                op: "choose_option",
                chooser: "self",
                message: "[Anh Hồn]: Chọn 1 hạng mục cho mục tiêu:",
                options: [
                  {
                    id: "ah_draw_x",
                    label: "Rút X lá, sau đó bỏ 1 lá",
                    steps: [
                      { op: "draw", target: "chosen_target", amount: { source: "self_lost_hp", min: 0 } },
                      { op: "discard_cards", target: "chosen_target", amount: { source: "const", value: 1 } },
                    ],
                  },
                  {
                    id: "ah_drop_x",
                    label: "Rút 1 lá, sau đó bỏ X lá",
                    steps: [
                      { op: "draw", target: "chosen_target", amount: { source: "const", value: 1 } },
                      { op: "discard_cards", target: "chosen_target", amount: { source: "self_lost_hp", min: 0 } },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }),
  // Tiểu Kiều: Thiên Hương + Hồng Nhan
  compileFlowSkillV2({
    version: 2,
    id: "thien_huong",
    name: "Thiên Hương",
    description:
      "Khi nhận Sát thương, bạn có thể bỏ 1 lá chất ♥ trên tay để chặn Sát thương đó và chuyển sang 1 người chơi khác (họ rút bài theo sinh lực đã mất).",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["damage_before"],
        conditions: [{ kind: "event_role", role: "target" }],
        cost: { cardAction: "discard", zones: ["hand"], suits: ["heart", "spade"], minCards: 1, maxCards: 1 },
        steps: [
          { op: "modify_damage", prevent: true },
          { op: "pick_target", filter: "other_alive", message: "[Thiên Hương]: Chọn người nhận Sát thương thay!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "lose_hp", target: "chosen_target", amount: { source: "const", value: 1 } },
              { op: "draw", target: "chosen_target", amount: { source: "const", value: 1 } },
            ],
          },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "hong_nhan",
    name: "Hồng Nhan",
    description: "Tỏa Định Kỹ. Bài chất ♠ của bạn xem như chất ♥; nếu có bài chất ♥ trong khu trang bị thì giới hạn trữ bài +1.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  // Thái Sử Từ: Thiên Nghĩa
  compileFlowSkillV2({
    version: 2,
    id: "thien_nghia",
    name: "Thiên Nghĩa",
    description:
      "Giai đoạn ra bài 1 lần, bạn có thể đấu điểm với 1 người chơi khác: Thắng → giới hạn dùng [Sát] +1 & không giới hạn cự ly; Thua → không thể dùng [Sát] lượt này.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 0,
      conditions: [{ kind: "player_cards_check", subject: "self", cardsState: "has_hand" }],
      targetFilter: "other_alive",
      targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1, cards: "has_hand" },
      steps: [
        { op: "start_pindian", target: "chosen_target", reason: "Thiên Nghĩa" },
        {
          op: "if_else",
          conditions: [{ kind: "interaction_check", interaction: "pindian_won" }],
          thenSteps: [
            { op: "add_temp_modifier", target: "self", modType: "slash_limit_delta", value: 1, expires: "end_of_turn" },
            { op: "add_temp_modifier", target: "self", modType: "distance_offense_delta", value: -99, expires: "end_of_turn" },
          ],
          elseSteps: [
            { op: "add_temp_modifier", target: "self", modType: "slash_limit_delta", value: -99, expires: "end_of_turn" },
          ],
        },
      ],
    },
  }),
  // Chu Thái: Bất Khuất + Phấn Kích
  compileFlowSkillV2({
    version: 2,
    id: "bat_khuat",
    name: "Bất Khuất",
    description: "Tỏa Định Kỹ. Khi bạn hấp hối, đặt 1 lá trên đầu chồng bài rút lên võ tướng gọi là \"Sang\"; nếu khác điểm các lá trước, hồi sinh lực đến 1.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
    triggers: [
      {
        timings: ["dying"],
        compulsory: true,
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "recover_hp", target: "self", amount: { source: "const", value: 1 } },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "phan_kich",
    name: "Phấn Kích",
    description: "Giai đoạn kết thúc của 1 người chơi, nếu họ không có bài trên tay, bạn có thể lệnh họ rút 2 lá rồi bạn tự mất 1 sinh lực.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_finish"],
        conditions: [
          { kind: "player_cards_check", subject: "owner", cardsState: "empty_hand" },
        ],
        steps: [
          { op: "draw", target: "event_owner", amount: { source: "const", value: 2 } },
          { op: "lose_hp", target: "self", amount: { source: "const", value: 1 } },
        ],
      },
    ],
  }),
  // Lỗ Túc: Hảo Thí + Đính Minh
  compileFlowSkillV2({
    version: 2,
    id: "hao_thi",
    name: "Hảo Thí",
    description: "Đầu giai đoạn rút bài, bạn có thể rút thêm 2 lá bài; nếu tay > 5 lá thì giao một nửa cho người ít bài nhất.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_draw_end"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "draw", target: "self", amount: { source: "const", value: 2 } },
          {
            op: "if_else",
            conditions: [
              { kind: "compare_dynamic", left: { source: "self_hand_count" }, operator: ">", rightValue: 5 },
            ],
            thenSteps: [
              { op: "distribute_cards", source: "hand", promptMessage: "[Hảo Thí]: Chọn giao bài cho người chơi khác!" },
            ],
          },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "dinh_minh",
    name: "Đính Minh",
    description: "Giai đoạn ra bài 1 lần, bạn chọn 2 người chơi khác và bỏ bài chênh lệch để hoán đổi bài trên tay của họ.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 1,
      cost: { cardAction: "discard", zones: ["hand", "equip"], minCards: 1, maxCards: 1 },
      targetFilter: "other_alive",
      targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1 },
      steps: [{ op: "swap_hands", target: "chosen_target" }],
    },
  }),
  // Trương Chiêu & Trương Hoành: Trực Gián + Cố Chinh
  compileFlowSkillV2({
    version: 2,
    id: "truc_gian",
    name: "Trực Gián",
    description: "Giai đoạn ra bài, bạn có thể giao 1 lá [Trang Bị] trên tay cho 1 người chơi khác, sau đó bạn rút 1 lá.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 2,
      discardCount: 1,
      cost: { cardAction: "give_to_target", zones: ["hand"], cardCategory: "equipment", minCards: 1, maxCards: 1 },
      targetFilter: "other_alive",
      targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1 },
      steps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }],
    },
  }),
  compileFlowSkillV2({
    version: 2,
    id: "co_chinh",
    name: "Cố Chinh",
    description: "Cuối giai đoạn bỏ bài của người chơi khác, nếu họ có bỏ bài thì bạn rút 1 lá và lệnh họ rút 1 lá.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_discard_end"],
        conditions: [{ kind: "event_role", role: "other_player" }],
        steps: [
          { op: "draw", target: "event_owner", amount: { source: "const", value: 1 } },
          { op: "draw", target: "self", amount: { source: "const", value: 1 } },
        ],
      },
    ],
  }),
  // Đinh Phụng: Đoản Binh + Phấn Tấn
  compileFlowSkillV2({
    version: 2,
    id: "doan_binh",
    name: "Đoản Binh",
    description: "Bạn sử dụng [Sát] có thể chỉ định thêm 1 người chơi khác trong tầm 1 làm mục tiêu.",
    tags: ["Bị Động"],
    passiveModifiers: [{ type: "distance_offense_delta", value: 0 }],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "phan_tan",
    name: "Phấn Tấn",
    description: "Giai đoạn ra bài 1 lần, bạn có thể bỏ 1 lá trên tay để tính toán cự ly đến mọi người chơi khác thành 1 trong lượt này.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 1,
      cost: { cardAction: "discard", zones: ["hand"], minCards: 1, maxCards: 1 },
      targetFilter: "none",
      steps: [
        { op: "add_temp_modifier", target: "self", modType: "distance_offense_delta", value: -99, expires: "end_of_turn" },
      ],
    },
  }),

  // === QUẦN (10 new generals) ===
  // Nhan Lương & Văn Xú: Song Hùng
  compileFlowSkillV2({
    version: 2,
    id: "song_hung",
    name: "Song Hùng",
    description: "Đầu giai đoạn ra bài, bạn có thể mở phán xét và dùng bài trên tay xem như [Quyết Đấu] đến hết lượt.",
    tags: ["Chuyển Hóa Bài", "Bị Động"],
    viewAs: [
      {
        asKind: "scroll_duel",
        usages: ["play_phase"],
        cardCount: 1,
        filter: { color: "red", zones: ["hand"] },
      },
    ],
  }),
  // Giả Hủ: Hoàn Sát + Loạn Vũ + Duy Mạc
  compileFlowSkillV2({
    version: 2,
    id: "hoan_sat",
    name: "Hoàn Sát",
    description: "Tỏa Định Kỹ. Trong lượt của bạn, chỉ có bạn và người chơi hấp hối được sử dụng [Đào].",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  compileFlowSkillV2({
    version: 2,
    id: "loan_vu",
    name: "Loạn Vũ",
    description: "Hạn Định Kỹ. Giai đoạn ra bài, lệnh tất cả người chơi khác bỏ 1 lá hoặc tự mất 1 sinh lực.",
    tags: ["Hạn Định Kỹ", "Chủ Động"],
    frequency: "Hạn Định Kỹ",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 0,
      targetFilter: "none",
      steps: [
        { op: "lose_hp", target: "all_other", amount: { source: "const", value: 1 } },
      ],
    },
  }),
  compileFlowSkillV2({
    version: 2,
    id: "duy_mac",
    name: "Duy Mạc",
    description: "Tỏa Định Kỹ. Lá [Cẩm Nang] màu Đen đối với bạn vô hiệu.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  // Trương Giác: Lôi Kích + Quỷ Đạo
  compileFlowSkillV2({
    version: 2,
    id: "loi_kich",
    name: "Lôi Kích",
    description: "Khi bạn sử dụng/đả xuất [Thiểm], bạn có thể lệnh 1 người chơi khác mở phán xét; nếu kết quả là chất ♠ thì gây 2 Sát thương Lôi cho họ.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["card_responded", "card_used"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "event_card_matches", cardKinds: ["dodge"] },
        ],
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Lôi Kích]: Chọn 1 người chơi khác để mở phán xét (♠ gây 2 Sát thương Lôi)!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "start_judge", target: "chosen_target", reason: "Lôi Kích" },
              {
                op: "if_else",
                conditions: [{ kind: "judge_result_matches", judgeCheck: "spade" }],
                thenSteps: [
                  { op: "deal_damage", source: "self", target: "chosen_target", amount: { source: "const", value: 2 }, element: "thunder" },
                ],
              },
            ],
          },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "quy_dao",
    name: "Quỷ Đạo",
    description: "Trước khi 1 lá phán xét có hiệu lực, bạn có thể đả xuất 1 lá màu Đen để hoán đổi kết quả phán xét.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["judge_before_effective"],
        conditions: [{ kind: "player_cards_check", subject: "self", cardsState: "has_hand" }],
        steps: [{ op: "prompt_modify_judge", color: "black" }],
      },
    ],
  }),
  // Thái Văn Cơ: Bi Ca + Đoạn Trường
  compileFlowSkillV2({
    version: 2,
    id: "bi_ca",
    name: "Bi Ca",
    description:
      "Sau khi 1 người chơi nhận Sát thương từ [Sát], bạn có thể bỏ 1 lá để lệnh họ mở phán xét: ♥ hồi 1 SL, ♦ rút 2 lá, ♣ nguồn ST bỏ 2 lá, ♠ nguồn ST chồng tướng.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["after_damage_taken"],
        conditions: [{ kind: "event_card_matches", cardGroups: ["slash"] }],
        cost: { cardAction: "discard", zones: ["hand", "equip"], minCards: 1, maxCards: 1 },
        steps: [
          { op: "start_judge", target: "event_target", reason: "Bi Ca" },
          {
            op: "if_else",
            conditions: [{ kind: "judge_result_matches", judgeCheck: "heart" }],
            thenSteps: [{ op: "recover_hp", target: "event_target", amount: { source: "const", value: 1 } }],
          },
          {
            op: "if_else",
            conditions: [{ kind: "judge_result_matches", judgeCheck: "diamond" }],
            thenSteps: [{ op: "draw", target: "event_target", amount: { source: "const", value: 2 } }],
          },
          {
            op: "if_else",
            conditions: [{ kind: "judge_result_matches", judgeCheck: "club" }],
            thenSteps: [{ op: "discard_cards", target: "event_source", amount: { source: "const", value: 2 } }],
          },
          {
            op: "if_else",
            conditions: [{ kind: "judge_result_matches", judgeCheck: "spade" }],
            thenSteps: [{ op: "flip_over", target: "event_source" }],
          },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "doan_truong",
    name: "Đoạn Trường",
    description: "Tỏa Định Kỹ. Khi trận vong, bạn chọn 1 lá tướng của nguồn Sát thương và lệnh họ mất tất cả kỹ năng của lá tướng đó.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
    triggers: [
      {
        timings: ["death"],
        compulsory: true,
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "remove_general_skills", target: "event_source", slot: "primary" },
        ],
      },
    ],
  }),
  // Mã Đằng: Hùng Dị (uses shared ma_thuat!)
  compileFlowSkillV2({
    version: 2,
    id: "hung_di",
    name: "Hùng Dị",
    description: "Hạn Định Kỹ. Giai đoạn ra bài, lệnh tất cả người chơi cùng thế lực rút 3 lá; nếu thế lực của bạn ít nhất thì bạn hồi 1 sinh lực.",
    tags: ["Hạn Định Kỹ", "Chủ Động"],
    frequency: "Hạn Định Kỹ",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 0,
      targetFilter: "none",
      steps: [
        { op: "draw", target: "all_same_faction", amount: { source: "const", value: 3 } },
        {
          op: "if_else",
          conditions: [{ kind: "player_status_check", statusCheck: "smallest_faction" }],
          thenSteps: [{ op: "recover_hp", target: "self", amount: { source: "const", value: 1 } }],
        },
      ],
    },
  }),
  // Khổng Dung: Danh Sĩ + Lễ Nhượng
  compileFlowSkillV2({
    version: 2,
    id: "danh_si",
    name: "Danh Sĩ",
    description: "Tỏa Định Kỹ. Khi 1 người chơi có Tướng úp gây Sát thương cho bạn, Sát thương này -1.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  compileFlowSkillV2({
    version: 2,
    id: "le_nhuong",
    name: "Lễ Nhượng",
    description: "Cuối giai đoạn bỏ bài, bạn có thể lệnh 1 người chơi khác rút 1 lá.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_discard_end"],
        conditions: [{ kind: "event_role", role: "owner" }],
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Lễ Nhượng]: Chọn 1 người chơi khác nhận bài!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [{ op: "draw", target: "chosen_target", amount: { source: "const", value: 1 } }],
          },
        ],
      },
    ],
  }),
  // Kỷ Linh: Song Nhận
  compileFlowSkillV2({
    version: 2,
    id: "song_nhan",
    name: "Song Nhận",
    description: "Đầu giai đoạn ra bài, bạn có thể đấu điểm với 1 người chơi khác: Thắng → xem như dùng [Sát] không hạn chế cự ly; Thua → kết thúc giai đoạn ra bài.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["phase_play_start"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "player_cards_check", subject: "self", cardsState: "has_hand" },
        ],
        steps: [
          {
            op: "pick_target",
            filter: "other_alive",
            targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1, cards: "has_hand" },
            message: "[Song Nhận]: Chọn 1 người chơi khác để Đấu điểm!",
          },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [
              { op: "start_pindian", target: "chosen_target", reason: "Song Nhận" },
              {
                op: "if_else",
                conditions: [{ kind: "interaction_check", interaction: "pindian_won" }],
                thenSteps: [{ op: "virtual_use", asKind: "slash_normal", target: "chosen_target" }],
                elseSteps: [{ op: "skip_phase", target: "self", phase: "play" }],
              },
            ],
          },
        ],
      },
    ],
  }),
  // Điền Phong: Tử Gián + Tùy Thế
  compileFlowSkillV2({
    version: 2,
    id: "tu_gian",
    name: "Tử Gián",
    description: "Khi bạn mất lá cuối cùng trên tay, bạn có thể hủy 1 lá của 1 người chơi khác.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["cards_lost"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "player_cards_check", subject: "self", cardsState: "empty_hand" },
          { kind: "player_cards_check", subject: "self", cardsState: "had_hand_before_loss" },
        ],
        steps: [
          { op: "pick_target", filter: "other_alive", message: "[Tử Gián]: Chọn 1 người chơi khác để hủy 1 lá bài!" },
          {
            op: "if_else",
            conditions: [{ kind: "interaction_check", interaction: "not_cancelled" }],
            thenSteps: [{ op: "discard_zone_card", target: "chosen_target", zone: "any" }],
          },
        ],
      },
    ],
  }),
  compileFlowSkillV2({
    version: 2,
    id: "tuy_the",
    name: "Tùy Thế",
    description: "Tỏa Định Kỹ. Khi 1 người chơi khác hấp hối, nếu nguồn ST cùng thế lực bạn rút 1 lá; khi đồng minh trận vong bạn mất 1 SL.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
    triggers: [
      {
        timings: ["death"],
        compulsory: true,
        conditions: [{ kind: "event_role", role: "same_faction" }],
        steps: [{ op: "lose_hp", target: "self", amount: { source: "const", value: 1 } }],
      },
    ],
  }),
  // Phan Phượng: Cuồng Phủ
  compileFlowSkillV2({
    version: 2,
    id: "cuong_phu",
    name: "Cuồng Phủ",
    description: "Sau khi bạn sử dụng [Sát] chỉ định mục tiêu có Trang Bị, bạn có thể thu lấy 1 lá trong khu trang bị của họ.",
    tags: ["Bị Động"],
    triggers: [
      {
        timings: ["card_used"],
        conditions: [
          { kind: "event_role", role: "owner" },
          { kind: "event_card_matches", cardGroups: ["slash"] },
          { kind: "player_cards_check", subject: "target", cardsState: "has_equip" },
        ],
        steps: [{ op: "steal_equip", target: "event_target" }],
      },
    ],
  }),
  // Trâu Thị: Họa Thủy + Khuynh Thành
  compileFlowSkillV2({
    version: 2,
    id: "hoa_thuy",
    name: "Họa Thủy",
    description: "Tỏa Định Kỹ. Trong lượt của bạn, người chơi khác không thể chủ động mở tướng.",
    tags: ["Tỏa Định Kỹ"],
    compulsory: true,
  }),
  compileFlowSkillV2({
    version: 2,
    id: "khuynh_thanh",
    name: "Khuynh Thành",
    description: "Giai đoạn ra bài, bạn có thể bỏ 1 lá màu Đen và chọn 1 người chơi khác đã mở 2 tướng để úp 1 lá tướng của họ.",
    tags: ["Chủ Động"],
    frequency: "Giai đoạn ra bài 1 lần",
    active: {
      maxUsesPerPlayPhase: 1,
      discardCount: 1,
      cost: { cardAction: "discard", zones: ["hand", "equip"], color: "black", minCards: 1, maxCards: 1 },
      targetFilter: "other_alive",
      targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1, faction: "revealed_both" },
      steps: [{ op: "hide_general", target: "chosen_target", slot: "deputy" }],
    },
  }),
];

export const ALL_QC_UPGRADED_SKILLS: RuntimeSkill[] = [
  QC_LAC_THAN_SKILL,
  QC_CU_THU_SKILL,
  QC_KHOA_Y_SKILL,
  QC_CUONG_LIET_SKILL,
  QC_BAO_HAO_SKILL,
  QC_VO_THANH_SKILL,
  QC_LONG_DAM_SKILL,
  QC_THIET_KY_SKILL,
  QC_TAP_TRI_SKILL,
  QC_KY_TAI_SKILL,
  QC_CUONG_COT_SKILL,
  QC_PHAN_UY_SKILL,
  QC_KHIEM_TON_SKILL,
  QC_DO_THE_SKILL,
  QC_ANH_TU_SKILL,
  QC_PHAN_GIAN_SKILL,
  QC_KHO_NHUC_SKILL,
  QC_CHE_HANH_SKILL,
  QC_KIEU_CO_SKILL,
  QC_KET_NHAN_SKILL,
  QC_TRU_LE_SKILL,
  QC_LY_GIAN_SKILL,
  QC_KIEN_XUAT_SKILL,
  ...QC_EXTRA_SKILLS,
];

function buildSkillMetaLookup(): Map<
  string,
  { id: string; name: string; description: string; tags?: string[] }
> {
  const m = new Map<
    string,
    { id: string; name: string; description: string; tags?: string[] }
  >();
  for (const sk of ALL_QC_UPGRADED_SKILLS) {
    m.set(sk.id, {
      id: sk.id,
      name: sk.name,
      description: sk.description,
      tags: sk.tags,
    });
  }
  return m;
}

const META_MAP = buildSkillMetaLookup();

function metaOf(
  id: string,
  fallback?: { name: string; description: string; tags?: string[] }
): { id: string; name: string; description: string; tags?: string[] } {
  const found = META_MAP.get(id);
  if (found) return found;
  return {
    id,
    name: fallback?.name ?? id,
    description: fallback?.description ?? "",
    tags: fallback?.tags,
  };
}

/**
 * 37 Additional Quốc Chiến Standard Generals (bringing each faction from 6 -> 15 exact!)
 * Combined with the 23 upgraded base generals + Từ Vinh = 61 complete playable generals!
 */
export const EXTRA_37_QC_STANDARD_GENERALS: GeneralVariant[] = [
  // ==================== NGỤY (+9 => 15 tổng) ====================
  {
    id: "gz_sima_yi",
    name: "Tư Mã Ý",
    title: "Lang Cố Chi Quỷ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["phan_quy", "quy_tai"],
    skillsMeta: [metaOf("phan_quy"), metaOf("quy_tai")],
  },
  {
    id: "gz_zhang_liao",
    name: "Trương Liêu",
    title: "Tiền Tướng Quân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["dot_tap"],
    skillsMeta: [metaOf("dot_tap")],
  },
  {
    id: "gz_xiahou_yuan",
    name: "Hạ Hầu Uyên",
    title: "Tật Hành Đích Liệp Thủ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2.5,
    gender: "male",
    companionNames: ["Hạ Hầu Đôn"],
    skillIds: ["than_toc"],
    skillsMeta: [metaOf("than_toc")],
  },
  {
    id: "gz_dian_wei",
    name: "Điển Vi",
    title: "Cổ Chi Ác Lai",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    companionNames: ["Tào Tháo"],
    skillIds: ["cuong_tap"],
    skillsMeta: [metaOf("cuong_tap")],
  },
  {
    id: "gz_xun_yu",
    name: "Tuân Úc",
    title: "Vương Tá Chi Tài",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["khu_ho", "tiet_menh"],
    skillsMeta: [metaOf("khu_ho"), metaOf("tiet_menh")],
  },
  {
    id: "gz_cao_pi",
    name: "Tào Phi",
    title: "Bá Nghiệp Đích Kế Thừa Giả",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 1.5,
    gender: "male",
    companionNames: ["Chân Cơ"],
    skillIds: ["phong_truc", "hanh_thuong"],
    skillsMeta: [metaOf("phong_truc"), metaOf("hanh_thuong")],
  },
  {
    id: "gz_xu_huang",
    name: "Từ Hoảng",
    title: "Chu Á Phu Chi Phong",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["doan_luong"],
    skillsMeta: [metaOf("doan_luong")],
  },
  {
    id: "gz_zhang_he",
    name: "Trương Cáp",
    title: "Liệu Địch Cơ Tiên",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["xao_bien"],
    skillsMeta: [metaOf("xao_bien")],
  },
  {
    id: "gz_yue_jin",
    name: "Nhạc Tiến",
    title: "Phấn Cường Kiêu Quả",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["kieu_qua"],
    skillsMeta: [metaOf("kieu_qua")],
  },

  // ==================== THỤC (+9 => 15 tổng) ====================
  {
    id: "gz_liu_bei",
    name: "Lưu Bị",
    title: "Loạn Thế Đích Kiêu Hùng",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    companionNames: ["Quan Vũ", "Trương Phi", "Cam Phu Nhân"],
    skillIds: ["nhan_duc"],
    skillsMeta: [metaOf("nhan_duc")],
  },
  {
    id: "gz_zhuge_liang",
    name: "Gia Cát Lượng",
    title: "Trì Mộ Đích Thừa Tướng",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 1.5,
    gender: "male",
    companionNames: ["Hoàng Nguyệt Anh"],
    skillIds: ["quan_tinh", "khong_thanh"],
    skillsMeta: [metaOf("quan_tinh"), metaOf("khong_thanh")],
  },
  {
    id: "gz_huang_zhong",
    name: "Hoàng Trung",
    title: "Lão Đương Ích Tráng",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    companionNames: ["Ngụy Diên"],
    skillIds: ["liet_cung"],
    skillsMeta: [metaOf("liet_cung")],
  },
  {
    id: "gz_pang_tong",
    name: "Bàng Thống",
    title: "Phượng Sồ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["lien_hoan", "niet_ban"],
    skillsMeta: [metaOf("lien_hoan"), metaOf("niet_ban")],
  },
  {
    id: "gz_wolong_zhuge",
    name: "Khổng Minh",
    title: "Ngọa Long",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 1.5,
    gender: "male",
    companionNames: ["Hoàng Nguyệt Anh"],
    skillIds: ["bat_tran", "hoa_ke", "khan_pha"],
    skillsMeta: [metaOf("bat_tran"), metaOf("hoa_ke"), metaOf("khan_pha")],
  },
  {
    id: "gz_liu_shan",
    name: "Lưu Thiện",
    title: "Vô Vi Đích Chân Mệnh Chủ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 1.5,
    gender: "male",
    companionNames: ["Triệu Vân"],
    skillIds: ["huong_lac", "phong_quyen"],
    skillsMeta: [metaOf("huong_lac"), metaOf("phong_quyen")],
  },
  {
    id: "gz_meng_huo",
    name: "Mạnh Hoạch",
    title: "Nam Man Vương",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    companionNames: ["Chúc Dung"],
    skillIds: ["hoa_thu", "tai_khoi"],
    skillsMeta: [metaOf("hoa_thu"), metaOf("tai_khoi")],
  },
  {
    id: "gz_zhu_rong",
    name: "Chúc Dung",
    title: "Dã Tính Đích Nữ Vương",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "female",
    companionNames: ["Mạnh Hoạch"],
    skillIds: ["cu_tuong", "liet_nhan"],
    skillsMeta: [metaOf("cu_tuong"), metaOf("liet_nhan")],
  },
  {
    id: "gz_gan_furen",
    name: "Cam Phu Nhân",
    title: "Chiêu Liệt Hoàng Hậu",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 1.5,
    gender: "female",
    companionNames: ["Lưu Bị"],
    skillIds: ["than_tri", "thuc_than"],
    skillsMeta: [metaOf("than_tri"), metaOf("thuc_than")],
  },

  // ==================== NGÔ (+9 => 15 tổng) ====================
  {
    id: "gz_lv_meng",
    name: "Lữ Mông",
    title: "Bạch Y Độ Giang",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["khac_ky", "muu_doan"],
    skillsMeta: [metaOf("khac_ky"), metaOf("muu_doan")],
  },
  {
    id: "gz_da_qiao",
    name: "Đại Kiều",
    title: "Căng Trì Chi Hoa",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 1.5,
    gender: "female",
    companionNames: ["Tiểu Kiều"],
    skillIds: ["quoc_sac", "luu_ly"],
    skillsMeta: [metaOf("quoc_sac"), metaOf("luu_ly")],
  },
  {
    id: "gz_sun_jian",
    name: "Tôn Kiên",
    title: "Vũ Liệt Đế",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2.5,
    gender: "male",
    companionNames: [],
    skillIds: ["anh_hon"],
    skillsMeta: [metaOf("anh_hon")],
  },
  {
    id: "gz_xiao_qiao",
    name: "Tiểu Kiều",
    title: "Kiều Tiếu Chi Hoa",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 1.5,
    gender: "female",
    companionNames: ["Chu Du", "Đại Kiều"],
    skillIds: ["thien_huong", "hong_nhan"],
    skillsMeta: [metaOf("thien_huong"), metaOf("hong_nhan")],
  },
  {
    id: "gz_taishi_ci",
    name: "Thái Sử Từ",
    title: "Đốc Liệt Chi Sĩ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["thien_nghia"],
    skillsMeta: [metaOf("thien_nghia")],
  },
  {
    id: "gz_zhou_tai",
    name: "Chu Thái",
    title: "Lịch Chiến Chi Khu",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2,
    gender: "male",
    companionNames: ["Tôn Quyền"],
    skillIds: ["bat_khuat", "phan_kich"],
    skillsMeta: [metaOf("bat_khuat"), metaOf("phan_kich")],
  },
  {
    id: "gz_lu_su",
    name: "Lỗ Túc",
    title: "Độc Đoán Đích Ngoại Giao Gia",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["hao_thi", "dinh_minh"],
    skillsMeta: [metaOf("hao_thi"), metaOf("dinh_minh")],
  },
  {
    id: "gz_zhang_zhao_zhang_hong",
    name: "Trương Chiêu & Trương Hoành",
    title: "Kinh Thiên Vĩ Địa",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["truc_gian", "co_chinh"],
    skillsMeta: [metaOf("truc_gian"), metaOf("co_chinh")],
  },
  {
    id: "gz_ding_feng",
    name: "Đinh Phụng",
    title: "Thanh Trắc Đích Trọng Thần",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["doan_binh", "phan_tan"],
    skillsMeta: [metaOf("doan_binh"), metaOf("phan_tan")],
  },

  // ==================== QUẦN (+10 => 15 chuẩn + Từ Vinh = 16) ====================
  {
    id: "gz_yan_liang_wen_chou",
    name: "Nhan Lương & Văn Xú",
    title: "Hổ Lang Huynh Đệ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 2,
    gender: "male",
    companionNames: ["Viên Thiệu"],
    skillIds: ["song_hung"],
    skillsMeta: [metaOf("song_hung")],
  },
  {
    id: "gz_jia_xu",
    name: "Giả Hủ",
    title: "Lãnh Khốc Đích Độc Sĩ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["hoan_sat", "loan_vu", "duy_mac"],
    skillsMeta: [metaOf("hoan_sat"), metaOf("loan_vu"), metaOf("duy_mac")],
  },
  {
    id: "gz_zhang_jiao",
    name: "Trương Giác",
    title: "Thiên Công Tướng Quân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["loi_kich", "quy_dao"],
    skillsMeta: [metaOf("loi_kich"), metaOf("quy_dao")],
  },
  {
    id: "gz_cai_wenji",
    name: "Thái Văn Cơ",
    title: "Dị Hương Đích Cô Nữ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "female",
    companionNames: [],
    skillIds: ["bi_ca", "doan_truong"],
    skillsMeta: [metaOf("bi_ca"), metaOf("doan_truong")],
  },
  {
    id: "gz_ma_teng",
    name: "Mã Đằng",
    title: "Trì Sính Tây Thùy",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["ma_thuat", "hung_di"],
    skillsMeta: [
      metaOf("ma_thuat", {
        name: "Mã Thuật",
        description: "Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
        tags: ["Tỏa Định Kỹ"],
      }),
      metaOf("hung_di"),
    ],
  },
  {
    id: "gz_kong_rong",
    name: "Khổng Dung",
    title: "Lẫm Nhiên Trọng Nghĩa",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["danh_si", "le_nhuong"],
    skillsMeta: [metaOf("danh_si"), metaOf("le_nhuong")],
  },
  {
    id: "gz_ji_ling",
    name: "Kỷ Linh",
    title: "Trọng Nam Tướng Quân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["song_nhan"],
    skillsMeta: [metaOf("song_nhan")],
  },
  {
    id: "gz_tian_feng",
    name: "Điền Phong",
    title: "Hà Bắc Cự Phách",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "male",
    companionNames: [],
    skillIds: ["tu_gian", "tuy_the"],
    skillsMeta: [metaOf("tu_gian"), metaOf("tuy_the")],
  },
  {
    id: "gz_pan_feng",
    name: "Phan Phượng",
    title: "Liên Quân Thượng Tướng",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["cuong_phu"],
    skillsMeta: [metaOf("cuong_phu")],
  },
  {
    id: "gz_zou_shi",
    name: "Trâu Thị",
    title: "Hoặc Tâm Chi Mị",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "female",
    companionNames: [],
    skillIds: ["hoa_thuy", "khuynh_thanh"],
    skillsMeta: [metaOf("hoa_thuy"), metaOf("khuynh_thanh")],
  },
];
