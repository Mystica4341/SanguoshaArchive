import type { GeneralVariant } from "../../core/types";
import { compileDeclarativeSkill } from "../dsl-interpreter";
import { compileFlowSkillV2 } from "../flow-dsl-v2";
import {
  ALL_QC_UPGRADED_SKILLS,
  EXTRA_37_QC_STANDARD_GENERALS,
} from "./guozhan-standard-60";
import {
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
    tags: ["Chuyển Hóa Bài"],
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
    tags: ["Chuyển Hóa Bài"],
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
    tags: ["Chuyển Hóa Bài"],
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
    tags: ["Chuyển Hóa Bài"],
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
    tags: ["Chuyển Hóa Bài"],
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
 * Flow DSL v2 Migrated Official Skills — ALL formerly-custom & branching skills are now
 * 100% pure No-Code Flow DSL v2 definitions so non-coders can inspect & clone them in Studio!
 */
export const GIAN_HUNG_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "gian_hung",
  name: "Gian Hùng",
  description:
    "Sau khi bạn chịu Sát thương, bạn có thể chọn 1 hạng mục: 1. Thu lấy lá bài đã gây Sát thương cho bạn; 2. Rút 1 lá bài.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["after_damage_taken"],
      conditions: [{ kind: "is_event_target" }],
      conditionLogic: "all",
      stepMode: "choose_one",
      steps: [
        {
          op: "obtain_damage_cards",
          optionLabel: "Thu lấy lá bài gây Sát thương",
          when: [{ kind: "event_has_limbo_cards" }],
          whenLogic: "all",
        },
        {
          op: "draw",
          target: "self",
          amount: { source: "const", value: 1 },
          optionLabel: "Rút 1 lá bài",
        },
      ],
    },
  ],
});

export const DI_KE_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "di_ke",
  name: "Di Kế",
  description:
    "Sau khi bạn chịu 1 điểm Sát thương, bạn có thể rút 2 lá bài rồi giao tùy ý số lá trong số đó cho người chơi khác.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["after_damage_taken"],
      perDamagePoint: true,
      conditions: [{ kind: "is_event_target" }],
      steps: [
        { op: "draw", target: "self", amount: { source: "const", value: 2 } },
        {
          op: "distribute_cards",
          source: "drawn",
          promptMessage:
            "[Di Kế]: Chọn 1–2 lá vừa rút và 1 người chơi khác để giao bài, hoặc bấm Hủy để giữ lại.",
        },
      ],
    },
  ],
});

export const HUNG_HOACH_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "hung_hoach",
  name: "Hung Hoạch",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể giao 1 tiêu ký [Bạo Lệ] cho 1 người chơi khác (bỏ 1 bài trên tay). Khi bạn gây Sát thương cho người có [Bạo Lệ], Sát thương +1. Đầu giai đoạn ra bài của người có [Bạo Lệ], họ bỏ hết [Bạo Lệ] và chịu ngẫu nhiên 1 hiệu ứng: (1) 1 Sát thương Hỏa & cấm dùng [Sát] lên bạn lượt này; (2) Mất 1 sinh lực & giới hạn bài trên tay -1 lượt này; (3) Bạn lấy ngẫu nhiên 1 lá trên tay họ.",
  tags: ["Chủ Động", "Tỏa Định Kỹ"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: true,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    targetFilter: "other_alive",
    steps: [
      { op: "add_mark", target: "chosen_target", mark: "bao_le", amount: 1 },
    ],
  },
  triggers: [
    {
      timings: ["damage_inflicting"],
      compulsory: true,
      conditions: [
        { kind: "is_damage_source" },
        { kind: "target_has_mark", mark: "bao_le" },
      ],
      steps: [{ op: "modify_damage", delta: 1 }],
    },
    {
      timings: ["phase_play_start"],
      compulsory: true,
      conditions: [
        { kind: "is_other_player" },
        { kind: "target_has_mark", mark: "bao_le" },
      ],
      steps: [
        { op: "remove_all_marks", target: "event_owner", mark: "bao_le" },
        {
          op: "random_branch",
          branches: [
            {
              label: "1 Sát thương Hỏa & cấm dùng [Sát] lên bạn lượt này",
              steps: [
                {
                  op: "add_temp_modifier",
                  target: "event_owner",
                  modType: "forbid_card_on_target",
                  cardKind: "slash_any",
                  againstSelf: true,
                  value: 1,
                  expires: "end_of_turn",
                },
                {
                  op: "deal_damage",
                  source: "self",
                  target: "event_owner",
                  amount: { source: "const", value: 1 },
                  element: "fire",
                },
              ],
            },
            {
              label: "Mất 1 sinh lực & giới hạn bài trên tay -1 lượt này",
              steps: [
                {
                  op: "add_temp_modifier",
                  target: "event_owner",
                  modType: "hand_limit_delta",
                  value: -1,
                  expires: "end_of_turn",
                },
                {
                  op: "lose_hp",
                  target: "event_owner",
                  amount: { source: "const", value: 1 },
                },
              ],
            },
            {
              label: "Thu ngẫu nhiên 1 lá bài trên tay họ",
              steps: [{ op: "steal_random_hand", target: "event_owner" }],
            },
          ],
        },
      ],
    },
  ],
});

export const LOA_Y_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "loa_y",
  name: "Lõa Y",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể bỏ 1 lá bài trên tay: trong lượt này, Sát thương bạn gây ra tăng +1.",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: true,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    targetFilter: "none",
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
  triggers: [
    {
      timings: ["damage_inflicting"],
      compulsory: true,
      conditions: [
        { kind: "is_damage_source" },
        { kind: "has_damage_modifier" },
      ],
      steps: [{ op: "modify_damage", useDamageModifier: true }],
    },
  ],
});

export const CUONG_LIET_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "cuong_liet",
  name: "Cương Liệt",
  description:
    "Sau khi bạn chịu Sát thương, bạn có thể mở phán xét: nếu kết quả không phải ♥, bạn gây 1 Sát thương lên nguồn gây Sát thương.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["after_damage_taken"],
      conditions: [{ kind: "is_event_target" }],
      steps: [
        { op: "start_judge", target: "self", reason: "Cương Liệt" },
        {
          op: "if_else",
          conditions: [{ kind: "judge_suit_not", suit: "heart" }],
          thenSteps: [
            {
              op: "deal_damage",
              source: "self",
              target: "event_source",
              amount: { source: "const", value: 1 },
              element: "normal",
            },
          ],
        },
      ],
    },
  ],
});

export const TAP_TRI_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "tap_tri",
  name: "Tập Trí",
  description: "Khi bạn sử dụng 1 lá Cẩm Nang, bạn có thể rút 1 lá bài.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["card_used"],
      conditions: [
        { kind: "is_event_owner" },
        { kind: "event_card_is_scroll" },
      ],
      steps: [
        { op: "draw", target: "self", amount: { source: "const", value: 1 } },
      ],
    },
  ],
});

export const CUONG_COT_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "cuong_cot",
  name: "Cuồng Cốt",
  description:
    "Sau khi bạn gây Sát thương cho người chơi khác ở cự ly ≤ 1, bạn có thể hồi 1 sinh lực (hoặc rút 1 lá bài nếu đang đầy máu).",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["after_damage_taken"],
      conditions: [{ kind: "is_damage_source" }, { kind: "distance_lte_1" }],
      steps: [
        {
          op: "if_else",
          conditions: [{ kind: "self_wounded" }],
          thenSteps: [
            {
              op: "recover_hp",
              target: "self",
              amount: { source: "const", value: 1 },
            },
          ],
          elseSteps: [
            {
              op: "draw",
              target: "self",
              amount: { source: "const", value: 1 },
            },
          ],
        },
      ],
    },
  ],
});

export const CHE_HANH_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "che_hanh",
  name: "Chế Hành",
  description:
    "Giai đoạn ra bài 1 lần, bạn có thể bỏ 1 lá bài trên tay rồi rút 1 lá bài (rút 2 lá nếu đó là lá bài cuối cùng trên tay).",
  tags: ["Chủ Động"],
  frequency: "Giai đoạn ra bài 1 lần",
  compulsory: false,
  active: {
    maxUsesPerPlayPhase: 1,
    discardCount: 1,
    targetFilter: "none",
    steps: [
      { op: "draw", target: "self", amount: { source: "cost_count" } },
      {
        op: "if_else",
        conditions: [{ kind: "cost_emptied_hand" }],
        thenSteps: [
          {
            op: "draw",
            target: "self",
            amount: { source: "const", value: 1 },
          },
        ],
      },
    ],
  },
});

export const KIEU_CO_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "kieu_co",
  name: "Kiêu Cơ",
  description:
    "Sau khi bạn mất đi 1 lá bài trong khu vực Trang Bị, bạn có thể rút 2 lá bài.",
  tags: ["Bị Động"],
  frequency: null,
  compulsory: false,
  triggers: [
    {
      timings: ["cards_lost"],
      conditions: [
        { kind: "is_event_owner" },
        { kind: "lost_equip_gt_zero" },
      ],
      steps: [
        {
          op: "draw",
          target: "self",
          amount: { source: "lost_equip_count", multiplier: 2, min: 2 },
        },
      ],
    },
  ],
});

export const VO_SONG_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "vo_song",
  name: "Vô Song",
  description:
    "Tỏa Định Kỹ. Khi bạn sử dụng [Sát] nhắm vào mục tiêu, mục tiêu cần đả xuất liên tiếp 2 lá [Thiểm] mới có thể né tránh.",
  tags: ["Tỏa Định Kỹ"],
  frequency: null,
  compulsory: true,
  passiveModifiers: [{ type: "require_extra_dodge", value: 1 }],
});

export const LUAN_KICH_SKILL: RuntimeSkill = compileFlowSkillV2({
  version: 2,
  id: "luan_kich",
  name: "Loạn Kích",
  description:
    "Giai đoạn ra bài, bạn có thể dùng 2 lá bài trên tay cùng chất xem như sử dụng [Vạn Tiễn Tề Phát].",
  tags: ["Chuyển Hóa Bài"],
  frequency: null,
  compulsory: false,
  viewAs: [
    {
      asKind: "scroll_archery",
      usages: ["play_phase"],
      cardCount: 2,
      sameSuitOnly: true,
      filter: { zones: ["hand"] },
    },
  ],
});

export function createDefaultSkillRegistry(): SkillRegistry {
  const registry = new SkillRegistry();
  for (const spec of OFFICIAL_DSL_SKILLS) {
    registry.register(compileDeclarativeSkill(spec));
  }
  registry.register(GIAN_HUNG_SKILL);
  registry.register(DI_KE_SKILL);
  registry.register(HUNG_HOACH_SKILL);
  registry.register(LOA_Y_SKILL);
  registry.register(CUONG_LIET_SKILL);
  registry.register(TAP_TRI_SKILL);
  registry.register(CUONG_COT_SKILL);
  registry.register(CHE_HANH_SKILL);
  registry.register(KIEU_CO_SKILL);
  registry.register(VO_SONG_SKILL);
  registry.register(LUAN_KICH_SKILL);
  // Register all upgraded GuoZhan Standard skills (overriding base IDs to exact QC Standard rules + 37 new generals' skills!)
  for (const sk of ALL_QC_UPGRADED_SKILLS) {
    registry.register(sk);
  }
  return registry;
}

const QC_SKILL_BY_ID = new Map(ALL_QC_UPGRADED_SKILLS.map((s) => [s.id, s]));
function qcMeta(
  id: string,
  fallbackName: string,
  fallbackDesc: string,
  fallbackTags: string[] = ["Bị Động"],
  frequency?: string | null
) {
  const s = QC_SKILL_BY_ID.get(id);
  return {
    id,
    name: s?.name ?? fallbackName,
    description: s?.description ?? fallbackDesc,
    tags: s?.tags ?? fallbackTags,
    ...(s?.frequency ?? frequency ? { frequency: (s?.frequency ?? frequency) as string } : {}),
  };
}

/**
 * Full 60 Quốc Chiến – Tiêu Chuẩn Generals (15 Ngụy / 15 Thục / 15 Ngô / 15 Quần)
 * + Từ Vinh showcase = 61 playable official generals!
 * All companionNames are explicitly populated so Game Studio shows exact Châu Liên pairs.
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
    companionNames: ["Hứa Chử", "Điển Vi"],
    skillIds: ["gian_hung"],
    skillsMeta: [
      {
        id: "gian_hung",
        name: "Gian Hùng",
        description:
          "Sau khi nhận Sát thương, bạn có thể thu lấy lá đã gây Sát thương hoặc rút 1 lá.",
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
    companionNames: [],
    skillIds: ["thien_do", "di_ke"],
    skillsMeta: [
      {
        id: "thien_do",
        name: "Thiên Đố",
        description:
          "Sau khi lá phán xét của bạn có hiệu lực, bạn có thể thu lấy lá phán xét đó.",
        tags: ["Bị Động"],
      },
      {
        id: "di_ke",
        name: "Di Kế",
        description:
          "Sau khi nhận Sát thương, bạn có thể xem 2 lá, sau đó đem tùy ý các lá đó giao cho tùy ý người chơi.",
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
    companionNames: ["Lưu Bị", "Quan Vũ"],
    skillIds: ["bao_hao"],
    skillsMeta: [
      qcMeta(
        "bao_hao",
        "Bào Hao",
        "Tỏa Định Kỹ. Bạn sử dụng [Sát] không giới hạn số lần; Khi bạn sử dụng lá [Sát] thứ 2 trong lượt hiện tại, bạn rút 1 lá.",
        ["Tỏa Định Kỹ"]
      ),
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
    companionNames: ["Lưu Bị", "Trương Phi"],
    skillIds: ["vu_thanh"],
    skillsMeta: [
      qcMeta(
        "vu_thanh",
        "Võ Thánh",
        "Bạn có thể đem lá màu Đỏ sử dụng/đả xuất như [Sát]; Bạn sử dụng [Sát] chất ♦ không hạn chế cự ly.",
        ["Chuyển Hóa Bài"]
      ),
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
    companionNames: ["Lưu Thiện"],
    skillIds: ["long_dam"],
    skillsMeta: [
      qcMeta(
        "long_dam",
        "Long Đảm",
        "Bạn có thể sử dụng/đả xuất [Sát] như [Thiểm] và ngược lại.",
        ["Chuyển Hóa Bài"]
      ),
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
    companionNames: [],
    skillIds: ["ky_tap", "phan_uy"],
    skillsMeta: [
      {
        id: "ky_tap",
        name: "Kỳ Tập",
        description:
          "Giai đoạn ra bài, bạn có thể đem 1 lá màu Đen sử dụng như [Quá Hà Sách Kiều].",
        tags: ["Chuyển Hóa Bài"],
      },
      qcMeta("phan_uy", "Phân Uy", "Hạn Định Kỹ.", ["Hạn Định Kỹ", "Bị Động"]),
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
    companionNames: [],
    skillIds: ["khiem_ton", "do_the"],
    skillsMeta: [
      qcMeta("khiem_ton", "Khiêm Tốn", "Tỏa Định Kỹ.", ["Tỏa Định Kỹ"]),
      qcMeta("do_the", "Độ Thế", "Giai đoạn ra bài 4 lần.", ["Chuyển Hóa Bài"]),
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
    companionNames: [],
    skillIds: ["cap_cuu", "tru_le"],
    skillsMeta: [
      {
        id: "cap_cuu",
        name: "Cấp Cứu",
        description:
          "Ngoài lượt của bạn, bạn có thể đem 1 lá màu Đỏ sử dụng như [Đào].",
        tags: ["Chuyển Hóa Bài"],
      },
      qcMeta("tru_le", "Trừ Lệ", "Giai đoạn ra bài 1 lần.", ["Chủ Động"]),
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
    companionNames: [],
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
  {
    id: "gz_zhen_ji",
    name: "Chân Cơ",
    title: "Bạc Hạnh Đích Mỹ Nhân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 1.5,
    gender: "female",
    companionNames: ["Tào Phi"],
    skillIds: ["khuynh_quoc", "lac_than"],
    skillsMeta: [
      {
        id: "khuynh_quoc",
        name: "Khuynh Quốc",
        description:
          "Bạn có thể đem 1 lá màu Đen trên tay sử dụng/đả xuất như [Thiểm].",
        tags: ["Chuyển Hóa Bài"],
      },
      qcMeta("lac_than", "Lạc Thần", "Giai đoạn chuẩn bị phán xét Đen.", ["Bị Động"]),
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
    companionNames: [],
    skillIds: ["cu_thu"],
    skillsMeta: [qcMeta("cu_thu", "Cự Thủ", "Giai đoạn kết thúc.", ["Bị Động"])],
  },
  {
    id: "gz_ma_chao",
    name: "Mã Siêu",
    title: "Nhất Kỵ Đương Thiên",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    companionNames: [],
    skillIds: ["ma_thuat", "thiet_ky"],
    skillsMeta: [
      {
        id: "ma_thuat",
        name: "Mã Thuật",
        description: "Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
        tags: ["Tỏa Định Kỹ"],
      },
      qcMeta("thiet_ky", "Thiết Kỵ", "Sau khi sử dụng [Sát] chỉ định mục tiêu.", ["Bị Động"]),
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
    companionNames: ["Hoàng Cái", "Tiểu Kiều"],
    skillIds: ["anh_tu", "phan_gian"],
    skillsMeta: [
      qcMeta("anh_tu", "Anh Tư", "Tỏa Định Kỹ.", ["Tỏa Định Kỹ"]),
      qcMeta("phan_gian", "Phản Gián", "Giai đoạn ra bài 1 lần.", ["Chủ Động"]),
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
    companionNames: ["Chu Du"],
    skillIds: ["kho_nhuc"],
    skillsMeta: [qcMeta("kho_nhuc", "Khổ Nhục", "Giai đoạn ra bài 1 lần.", ["Chủ Động"])],
  },
  {
    id: "gz_diao_chan",
    name: "Điêu Thuyền",
    title: "Tuyệt Thế Đích Vũ Cơ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 1.5,
    gender: "female",
    companionNames: ["Lữ Bố"],
    skillIds: ["ly_gian", "be_nguyet"],
    skillsMeta: [
      qcMeta("ly_gian", "Ly Gián", "Giai đoạn ra bài 1 lần.", ["Chủ Động"]),
      {
        id: "be_nguyet",
        name: "Bế Nguyệt",
        description: "Giai đoạn kết thúc, bạn có thể rút 1 lá.",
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
    companionNames: [],
    skillIds: ["ma_thuat", "kien_xuat"],
    skillsMeta: [
      {
        id: "ma_thuat",
        name: "Mã Thuật",
        description: "Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
        tags: ["Tỏa Định Kỹ"],
      },
      qcMeta("kien_xuat", "Kiện Xuất", "Sau khi bạn sử dụng [Sát].", ["Bị Động"]),
    ],
  },
  {
    id: "gz_xu_chu",
    name: "Hứa Chử",
    title: "Hổ Si",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    companionNames: ["Tào Tháo"],
    skillIds: ["loa_y"],
    skillsMeta: [qcMeta("loa_y", "Khỏa Y", "Cuối giai đoạn rút bài.", ["Bị Động"])],
  },
  {
    id: "gz_xiahou_dun",
    name: "Hạ Hầu Đôn",
    title: "Độc Nhãn Đích La Sát",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wei",
    hp: 2,
    gender: "male",
    companionNames: ["Hạ Hầu Uyên"],
    skillIds: ["cuong_liet"],
    skillsMeta: [qcMeta("cuong_liet", "Cương Liệt", "Sau khi nhận Sát thương.", ["Bị Động"])],
  },
  {
    id: "gz_huang_yueying",
    name: "Hoàng Nguyệt Anh",
    title: "Quy Ẩn Đích Kiệt Nữ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 1.5,
    gender: "female",
    companionNames: ["Gia Cát Lượng", "Khổng Minh"],
    skillIds: ["tap_tri", "ky_tai"],
    skillsMeta: [
      qcMeta("tap_tri", "Tập Trí", "Khi dùng Cẩm Nang phổ thông.", ["Bị Động"]),
      qcMeta("ky_tai", "Kỳ Tài", "Tỏa Định Kỹ.", ["Tỏa Định Kỹ"]),
    ],
  },
  {
    id: "gz_wei_yan",
    name: "Ngụy Diên",
    title: "Thị Huyết Đích Độc Lang",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "shu",
    hp: 2,
    gender: "male",
    companionNames: ["Hoàng Trung"],
    skillIds: ["cuong_cot"],
    skillsMeta: [qcMeta("cuong_cot", "Cuồng Cốt", "Sau khi gây 1 ST trong tầm 1.", ["Bị Động"])],
  },
  {
    id: "gz_sun_quan",
    name: "Tôn Quyền",
    title: "Niên Khinh Đích Hiền Quân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 2,
    gender: "male",
    companionNames: ["Chu Thái"],
    skillIds: ["che_hanh"],
    skillsMeta: [qcMeta("che_hanh", "Chế Hành", "Giai đoạn ra bài 1 lần.", ["Chủ Động"])],
  },
  {
    id: "gz_sun_shangxiang",
    name: "Tôn Thượng Hương",
    title: "Cung Yêu Cơ",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "wu",
    hp: 1.5,
    gender: "female",
    companionNames: [],
    skillIds: ["ket_nhan", "kieu_co"],
    skillsMeta: [
      qcMeta("ket_nhan", "Kết Nhân", "Giai đoạn ra bài 1 lần.", ["Chủ Động"]),
      qcMeta("kieu_co", "Kiêu Cơ", "Khi mất bài trong khu trang bị.", ["Bị Động"]),
    ],
  },
  {
    id: "gz_lv_bu",
    name: "Lữ Bố",
    title: "Võ Đích Hóa Thân",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 2.5,
    gender: "male",
    companionNames: ["Điêu Thuyền"],
    skillIds: ["vo_song"],
    skillsMeta: [
      {
        id: "vo_song",
        name: "Vô Song",
        description:
          "Tỏa Định Kỹ. Sau khi bạn sử dụng [Sát] chỉ định mục tiêu họ cần sử dụng 2 [Thiểm]; người chơi khác [Quyết Đấu] với bạn cần đả xuất 2 [Sát].",
        tags: ["Tỏa Định Kỹ"],
      },
    ],
  },
  {
    id: "gz_yuan_shao",
    name: "Viên Thiệu",
    title: "Cao Quý Đích Danh Môn",
    packName: "Quốc Chiến – Tiêu Chuẩn",
    faction: "qun",
    hp: 2,
    gender: "male",
    companionNames: ["Nhan Lương & Văn Xú"],
    skillIds: ["luan_kich"],
    skillsMeta: [
      {
        id: "luan_kich",
        name: "Loạn Kích",
        description:
          "Giai đoạn ra bài, bạn có thể đem 2 lá trên tay cùng chất sử dụng như [Vạn Tiễn Tề Phát]; đồng minh cùng thế lực đả xuất [Thiểm] hưởng ứng có thể rút 1 lá.",
        tags: ["Chuyển Hóa Bài"],
      },
    ],
  },
  ...EXTRA_37_QC_STANDARD_GENERALS,
];
