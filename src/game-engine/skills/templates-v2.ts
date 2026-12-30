import type { FlowCardEffectSpecV2, FlowSkillSpecV2 } from "./flow-dsl-v2";

export interface StudioSkillTemplate {
  id: string;
  category:
    | "Rút & Giao bài"
    | "Phán xét & Đấu điểm"
    | "Sát thương & Mục tiêu"
    | "Lượt chơi & Trạng thái"
    | "Chuyển Hóa & Tĩnh";
  title: string;
  exampleGeneral: string;
  spec: FlowSkillSpecV2;
}

export interface StudioCardTemplate {
  id: string;
  title: string;
  category: "scroll" | "equipment";
  isDelayedScroll?: boolean;
  description: string;
  spec: FlowCardEffectSpecV2;
}

/**
 * 25+ QC 2026 Base Skill Templates — 1-click presets for non-coders in Game Studio v2!
 */
export const QC_2026_SKILL_TEMPLATES: StudioSkillTemplate[] = [
  {
    id: "tpl_di_ke",
    category: "Rút & Giao bài",
    title: "Chịu ST → Rút 2 & Chia bài tùy ý",
    exampleGeneral: "Quách Gia (Di Kế)",
    spec: {
      version: 2,
      id: "tpl_di_ke",
      name: "Di Kế (Mẫu)",
      description: "Sau khi bạn chịu Sát thương, bạn có thể rút 2 lá rồi giao tùy ý cho người chơi khác.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["after_damage_taken"],
          conditions: [{ kind: "is_event_target" }],
          steps: [
            { op: "draw", target: "self", amount: { source: "const", value: 2 } },
            { op: "distribute_cards", source: "drawn", promptMessage: "Chọn bài vừa rút và người chơi khác để giao, hoặc Hủy để giữ." },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_gian_hung",
    category: "Rút & Giao bài",
    title: "Chịu ST → Chọn 1 (OR): Thu lá gây ST hoặc Rút 1",
    exampleGeneral: "Tào Tháo (Gian Hùng — Quốc Chiến)",
    spec: {
      version: 2,
      id: "tpl_gian_hung",
      name: "Gian Hùng (Bản QC - OR)",
      description:
        "Sau khi bạn chịu Sát thương, bạn có thể chọn 1 hạng mục: 1. Thu lấy lá bài đã gây Sát thương cho bạn; 2. Rút 1 lá bài.",
      tags: ["Bị Động"],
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
    },
  },
  {
    id: "tpl_gioi_gian_hung",
    category: "Rút & Giao bài",
    title: "Chịu ST → Làm cả 2 (AND): Thu lá gây ST & Rút 1",
    exampleGeneral: "Tào Tháo (Giới Gian Hùng — Võ Tướng)",
    spec: {
      version: 2,
      id: "tpl_gioi_gian_hung",
      name: "Giới Gian Hùng (Bản VT - AND)",
      description:
        "Sau khi bạn chịu Sát thương, bạn có thể thu lấy lá bài đã gây Sát thương cho bạn (nếu còn) và rút 1 lá bài.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["after_damage_taken"],
          conditions: [{ kind: "is_event_target" }],
          conditionLogic: "all",
          stepMode: "all",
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
    },
  },
  {
    id: "tpl_che_hanh",
    category: "Rút & Giao bài",
    title: "Bỏ bài → Rút tương đương (+1 nếu hết tay)",
    exampleGeneral: "Tôn Quyền (Chế Hành)",
    spec: {
      version: 2,
      id: "tpl_che_hanh",
      name: "Chế Hành (Mẫu)",
      description: "Giai đoạn ra bài 1 lần, bỏ 1 lá rồi rút 1 lá (nếu hết tay rút thêm 1 lá).",
      tags: ["Chủ Động"],
      frequency: "Giai đoạn ra bài 1 lần",
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 1,
        targetFilter: "none",
        steps: [
          { op: "draw", target: "self", amount: { source: "cost_count" } },
          {
            op: "if_else",
            conditions: [{ kind: "cost_emptied_hand" }],
            thenSteps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }],
          },
        ],
      },
    },
  },
  {
    id: "tpl_tap_tri",
    category: "Rút & Giao bài",
    title: "Dùng Cẩm Nang → Rút 1 lá",
    exampleGeneral: "Hoàng Nguyệt Anh (Tập Trí)",
    spec: {
      version: 2,
      id: "tpl_tap_tri",
      name: "Tập Trí (Mẫu)",
      description: "Khi bạn sử dụng 1 lá Cẩm Nang, bạn có thể rút 1 lá bài.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["card_used"],
          conditions: [{ kind: "is_event_owner" }, { kind: "event_card_is_scroll" }],
          steps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }],
        },
      ],
    },
  },
  {
    id: "tpl_kieu_co",
    category: "Rút & Giao bài",
    title: "Mất Trang Bị → Rút 2 lá mỗi lá mất",
    exampleGeneral: "Tôn Thượng Hương (Kiêu Cơ)",
    spec: {
      version: 2,
      id: "tpl_kieu_co",
      name: "Kiêu Cơ (Mẫu)",
      description: "Sau khi bạn mất đi 1 lá trong khu Trang Bị, bạn có thể rút 2 lá.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["cards_lost"],
          conditions: [{ kind: "is_event_owner" }, { kind: "lost_equip_gt_zero" }],
          steps: [{ op: "draw", target: "self", amount: { source: "const", value: 2 } }],
        },
      ],
    },
  },
  {
    id: "tpl_hung_di",
    category: "Rút & Giao bài",
    title: "Hạn Định Kỹ: Đồng minh cùng thế lực rút 3 lá",
    exampleGeneral: "Mã Đằng (Hùng Dị)",
    spec: {
      version: 2,
      id: "tpl_hung_di",
      name: "Hùng Dị (Mẫu)",
      description: "Hạn Định Kỹ. Giai đoạn ra bài, tất cả người chơi cùng thế lực rút 3 lá.",
      tags: ["Hạn Định Kỹ", "Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 0,
        targetFilter: "none",
        steps: [
          { op: "draw", target: "all_same_faction", amount: { source: "const", value: 3 } },
        ],
      },
    },
  },
  {
    id: "tpl_quan_tinh",
    category: "Rút & Giao bài",
    title: "Đầu lượt → Quan Tinh (xếp đầu/đáy chồng bài)",
    exampleGeneral: "Gia Cát Lượng (Quan Tinh)",
    spec: {
      version: 2,
      id: "tpl_quan_tinh",
      name: "Quan Tinh (Mẫu)",
      description: "Giai đoạn chuẩn bị, bạn xem X lá đầu chồng bài rút (X = số người sống, tối đa 5) rồi xếp lên đầu hoặc xuống đáy.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["phase_prepare"],
          conditions: [{ kind: "is_event_owner" }],
          steps: [
            {
              op: "start_scry",
              amount: { source: "alive_count", min: 1, max: 5 },
              reason: "Quan Tinh",
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_dinh_minh",
    category: "Rút & Giao bài",
    title: "Hoán đổi bài trên tay với mục tiêu",
    exampleGeneral: "Lỗ Túc (Đính Minh)",
    spec: {
      version: 2,
      id: "tpl_dinh_minh",
      name: "Hoán Đổi Tay (Mẫu)",
      description: "Giai đoạn ra bài 1 lần, chọn 1 người chơi khác và hoán đổi toàn bộ bài trên tay.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 0,
        targetFilter: "other_alive",
        steps: [{ op: "swap_hands", target: "chosen_target" }],
      },
    },
  },
  {
    id: "tpl_cuong_liet",
    category: "Phán xét & Đấu điểm",
    title: "Chịu ST → Phán xét (!♥ gây 1 ST phản đòn)",
    exampleGeneral: "Hạ Hầu Đôn (Cương Liệt)",
    spec: {
      version: 2,
      id: "tpl_cuong_liet",
      name: "Cương Liệt (Mẫu)",
      description: "Sau khi chịu Sát thương, mở phán xét: nếu không phải ♥, gây 1 Sát thương lên nguồn Sát thương.",
      tags: ["Bị Động"],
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
    },
  },
  {
    id: "tpl_quy_tai",
    category: "Phán xét & Đấu điểm",
    title: "Trước khi Phán xét có hiệu lực → Đổi lá Phán xét",
    exampleGeneral: "Tư Mã Ý (Quỷ Tài) / Trương Giác (Quỷ Đạo)",
    spec: {
      version: 2,
      id: "tpl_quy_tai",
      name: "Quỷ Tài (Mẫu)",
      description: "Trước khi 1 lá phán xét có hiệu lực, bạn có thể dùng 1 lá bài trên tay thay thế lá phán xét đó.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["judge_before_effective"],
          conditions: [],
          steps: [{ op: "prompt_modify_judge" }],
        },
      ],
    },
  },
  {
    id: "tpl_bi_ca",
    category: "Phán xét & Đấu điểm",
    title: "Phán xét 4 nhánh theo Chất (♥/♦/♣/♠)",
    exampleGeneral: "Thái Văn Cơ (Bi Ca)",
    spec: {
      version: 2,
      id: "tpl_bi_ca",
      name: "Bi Ca (Mẫu)",
      description: "Khi có người chịu ST, mở phán xét: ♥ hồi 1 máu, ♦ rút 2 lá, ♣ nguồn ST bỏ 2 lá, ♠ nguồn ST đặt chồng tướng.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["after_damage_taken"],
          conditions: [],
          steps: [
            { op: "start_judge", target: "event_target", reason: "Bi Ca" },
            {
              op: "if_else",
              conditions: [{ kind: "judge_suit_is", suit: "heart" }],
              thenSteps: [{ op: "recover_hp", target: "event_target", amount: { source: "const", value: 1 } }],
              elseSteps: [
                {
                  op: "if_else",
                  conditions: [{ kind: "judge_suit_is", suit: "diamond" }],
                  thenSteps: [{ op: "draw", target: "event_target", amount: { source: "const", value: 2 } }],
                  elseSteps: [
                    {
                      op: "if_else",
                      conditions: [{ kind: "judge_suit_is", suit: "club" }],
                      thenSteps: [{ op: "discard_cards", target: "event_source", amount: { source: "const", value: 2 } }],
                      elseSteps: [{ op: "flip_over", target: "event_source" }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_liet_nhan",
    category: "Phán xét & Đấu điểm",
    title: "Đấu điểm (Thắng thu bài / gây Sát thương)",
    exampleGeneral: "Chúc Dung (Liệt Nhận) / Thái Sử Từ (Thiên Nghĩa)",
    spec: {
      version: 2,
      id: "tpl_liet_nhan",
      name: "Đấu Điểm (Mẫu)",
      description: "Giai đoạn ra bài 1 lần, đấu điểm với 1 người chơi khác: nếu thắng, thu ngẫu nhiên 1 lá trên tay họ.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 0,
        targetFilter: "other_alive",
        steps: [
          { op: "start_pindian", target: "chosen_target", reason: "Đấu điểm" },
          {
            op: "if_else",
            conditions: [{ kind: "pindian_won" }],
            thenSteps: [{ op: "steal_random_hand", target: "chosen_target" }],
          },
        ],
      },
    },
  },
  {
    id: "tpl_cuong_cot",
    category: "Sát thương & Mục tiêu",
    title: "Gây ST tầm 1 → Hồi 1 máu (đầy máu rút 1)",
    exampleGeneral: "Ngụy Diên (Cuồng Cốt)",
    spec: {
      version: 2,
      id: "tpl_cuong_cot",
      name: "Cuồng Cốt (Mẫu)",
      description: "Sau khi gây ST cho người khác trong tầm 1, chọn 1 hạng mục: hồi 1 sinh lực hoặc rút 1 lá.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["after_damage_taken"],
          conditions: [{ kind: "is_damage_source" }, { kind: "distance_lte_1" }],
          steps: [
            {
              op: "choose_option",
              chooser: "self",
              message: "[Cuồng Cốt]: Chọn 1 hạng mục:",
              options: [
                { id: "heal", label: "Hồi 1 sinh lực", steps: [{ op: "recover_hp", target: "self", amount: { source: "const", value: 1 } }] },
                { id: "draw", label: "Rút 1 lá bài", steps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }] },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_loa_y",
    category: "Sát thương & Mục tiêu",
    title: "Bỏ 1 bài → Sát thương cả lượt +1",
    exampleGeneral: "Hứa Chử (Lõa Y)",
    spec: {
      version: 2,
      id: "tpl_loa_y",
      name: "Lõa Y (Mẫu)",
      description: "Giai đoạn ra bài 1 lần, bỏ 1 lá: trong lượt này Sát thương bạn gây ra +1.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 1,
        targetFilter: "none",
        steps: [
          { op: "add_temp_modifier", target: "self", modType: "damage_delta", value: 1, expires: "end_of_turn" },
        ],
      },
      triggers: [
        {
          timings: ["damage_inflicting"],
          compulsory: true,
          conditions: [{ kind: "is_damage_source" }, { kind: "has_damage_modifier" }],
          steps: [{ op: "modify_damage", useDamageModifier: true }],
        },
      ],
    },
  },
  {
    id: "tpl_ly_gian",
    category: "Sát thương & Mục tiêu",
    title: "Lệnh 2 người Quyết Đấu (Bài ảo)",
    exampleGeneral: "Điêu Thuyền (Ly Gián)",
    spec: {
      version: 2,
      id: "tpl_ly_gian",
      name: "Ly Gián (Mẫu)",
      description: "Giai đoạn ra bài 1 lần, bỏ 1 lá và chọn 2 người chơi khác: người 1 xem như dùng [Quyết Đấu] lên người 2.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 1,
        targetFilter: "none",
        steps: [
          { op: "pick_target", filter: "other_alive", minTargets: 2, maxTargets: 2, message: "Chọn 2 người chơi khác để Quyết Đấu!" },
          {
            op: "if_else",
            conditions: [{ kind: "not_cancelled" }],
            thenSteps: [{ op: "virtual_use", asKind: "scroll_duel", actor: "target_0", target: "target_1" }],
          },
        ],
      },
    },
  },
  {
    id: "tpl_thiet_ky",
    category: "Sát thương & Mục tiêu",
    title: "Khóa kỹ năng đối thủ đến hết lượt",
    exampleGeneral: "Mã Siêu (Thiết Kỵ)",
    spec: {
      version: 2,
      id: "tpl_thiet_ky",
      name: "Thiết Kỵ (Mẫu)",
      description: "Giai đoạn ra bài 1 lần, chọn 1 người chơi khác: vô hiệu hóa kỹ năng không Tỏa Định của họ đến hết lượt.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 0,
        targetFilter: "other_alive",
        steps: [{ op: "disable_skills", target: "chosen_target", expires: "end_of_turn" }],
      },
    },
  },
  {
    id: "tpl_cuong_tap",
    category: "Sát thương & Mục tiêu",
    title: "Mất 1 sinh lực → Gây 1 Sát thương trực tiếp",
    exampleGeneral: "Điển Vi (Cường Tập)",
    spec: {
      version: 2,
      id: "tpl_cuong_tap",
      name: "Cường Tập (Mẫu)",
      description: "Giai đoạn ra bài 1 lần, tự mất 1 sinh lực để gây 1 Sát thương lên 1 người chơi khác.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 0,
        targetFilter: "other_alive",
        steps: [
          { op: "lose_hp", target: "self", amount: { source: "const", value: 1 } },
          { op: "deal_damage", source: "self", target: "chosen_target", amount: { source: "const", value: 1 }, element: "normal" },
        ],
      },
    },
  },
  {
    id: "tpl_hung_hoach",
    category: "Sát thương & Mục tiêu",
    title: "Tiêu ký [Bạo Lệ] + Rẽ 3 nhánh ngẫu nhiên",
    exampleGeneral: "Từ Vinh (Hung Hoạch)",
    spec: {
      version: 2,
      id: "tpl_hung_hoach",
      name: "Hung Hoạch (Mẫu)",
      description: "Giao tiêu ký [Bạo Lệ]: gây ST lên người có [Bạo Lệ] +1; đầu giai đoạn ra bài của họ chịu ngẫu nhiên 1 trong 3 hiệu ứng.",
      tags: ["Chủ Động", "Tỏa Định Kỹ"],
      compulsory: true,
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 1,
        targetFilter: "other_alive",
        steps: [{ op: "add_mark", target: "chosen_target", mark: "bao_le", amount: 1 }],
      },
      triggers: [
        {
          timings: ["damage_inflicting"],
          compulsory: true,
          conditions: [{ kind: "is_damage_source" }, { kind: "target_has_mark", mark: "bao_le" }],
          steps: [{ op: "modify_damage", delta: 1 }],
        },
        {
          timings: ["phase_play_start"],
          compulsory: true,
          conditions: [{ kind: "is_other_player" }, { kind: "target_has_mark", mark: "bao_le" }],
          steps: [
            { op: "remove_all_marks", target: "event_owner", mark: "bao_le" },
            {
              op: "random_branch",
              branches: [
                {
                  label: "1 Sát thương Hỏa & cấm Sát lên bạn",
                  steps: [
                    { op: "add_temp_modifier", target: "event_owner", modType: "forbid_card_on_target", value: 1, expires: "end_of_turn", againstSelf: true, cardKind: "slash_any" },
                    { op: "deal_damage", source: "self", target: "event_owner", amount: { source: "const", value: 1 }, element: "fire" },
                  ],
                },
                {
                  label: "Mất 1 sinh lực & giới hạn bài -1",
                  steps: [
                    { op: "add_temp_modifier", target: "event_owner", modType: "hand_limit_delta", value: -1, expires: "end_of_turn" },
                    { op: "lose_hp", target: "event_owner", amount: { source: "const", value: 1 } },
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
    },
  },
  {
    id: "tpl_phong_truc",
    category: "Lượt chơi & Trạng thái",
    title: "Chịu ST → Rút theo máu mất + Đặt chồng tướng",
    exampleGeneral: "Tào Phi (Phóng Trục)",
    spec: {
      version: 2,
      id: "tpl_phong_truc",
      name: "Phóng Trục (Mẫu)",
      description: "Sau khi chịu ST, chọn 1 người khác: họ rút X lá (X = sinh lực đã mất của bạn) rồi đặt chồng tướng.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["after_damage_taken"],
          conditions: [{ kind: "is_event_target" }],
          steps: [
            { op: "pick_target", filter: "other_alive", minTargets: 1, maxTargets: 1, message: "[Phóng Trục]: Chọn 1 người chơi khác để rút bài & đặt chồng tướng." },
            {
              op: "if_else",
              conditions: [{ kind: "not_cancelled" }],
              thenSteps: [
                { op: "draw", target: "chosen_target", amount: { source: "self_lost_hp", min: 1 } },
                { op: "flip_over", target: "chosen_target" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_than_toc",
    category: "Lượt chơi & Trạng thái",
    title: "Bỏ qua giai đoạn → Xem như dùng [Sát]",
    exampleGeneral: "Hạ Hầu Uyên (Thần Tốc)",
    spec: {
      version: 2,
      id: "tpl_than_toc",
      name: "Thần Tốc (Mẫu)",
      description: "Giai đoạn chuẩn bị, bạn có thể bỏ qua giai đoạn phán xét & rút bài rồi xem như sử dụng [Sát].",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["phase_prepare"],
          conditions: [{ kind: "is_event_owner" }],
          steps: [
            { op: "pick_target", filter: "other_alive", minTargets: 1, maxTargets: 1, message: "[Thần Tốc]: Chọn mục tiêu sử dụng [Sát] không giới hạn cự ly!" },
            {
              op: "if_else",
              conditions: [{ kind: "not_cancelled" }],
              thenSteps: [
                { op: "skip_phase", target: "self", phase: "judge" },
                { op: "skip_phase", target: "self", phase: "draw" },
                { op: "virtual_use", asKind: "slash_normal", target: "chosen_target" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_phong_quyen",
    category: "Lượt chơi & Trạng thái",
    title: "Bỏ qua Ra bài → Tặng thêm 1 lượt chơi",
    exampleGeneral: "Lưu Thiện (Phóng Quyền)",
    spec: {
      version: 2,
      id: "tpl_phong_quyen",
      name: "Phóng Quyền (Mẫu)",
      description: "Đầu giai đoạn ra bài, bạn có thể bỏ qua giai đoạn ra bài để chọn 1 người chơi khác nhận thêm 1 lượt chơi.",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["phase_play_start"],
          conditions: [{ kind: "is_event_owner" }],
          steps: [
            { op: "pick_target", filter: "other_alive", minTargets: 1, maxTargets: 1, message: "[Phóng Quyền]: Chọn 1 người chơi khác nhận thêm 1 lượt!" },
            {
              op: "if_else",
              conditions: [{ kind: "not_cancelled" }],
              thenSteps: [
                { op: "skip_phase", target: "self", phase: "play" },
                { op: "grant_extra_turn", target: "chosen_target" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_khuynh_thanh",
    category: "Lượt chơi & Trạng thái",
    title: "Úp 1 lá tướng đang mở của đối thủ",
    exampleGeneral: "Trâu Thị (Khuynh Thành)",
    spec: {
      version: 2,
      id: "tpl_khuynh_thanh",
      name: "Khuynh Thành (Mẫu)",
      description:
        "Giai đoạn ra bài, bỏ 1 lá màu Đen (tay/Trang Bị) và chọn 1 người chơi khác đã mở 2 tướng: úp Phó tướng của họ.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 1,
        cost: {
          cardAction: "discard",
          zones: ["hand", "equip"],
          minCards: 1,
          maxCards: 1,
          color: "black",
        },
        targetFilter: "other_alive",
        targetSpec: {
          scope: "other_alive",
          minTargets: 1,
          maxTargets: 1,
          faction: "revealed_both",
        },
        steps: [{ op: "hide_general", target: "chosen_target", slot: "deputy" }],
      },
    },
  },
  {
    id: "tpl_ket_nhan",
    category: "Rút & Giao bài",
    title: "Bỏ 2 lá tay → Nam đang bị thương → Cả 2 hồi 1 SL",
    exampleGeneral: "Tôn Thượng Hương (Kết Nhân)",
    spec: {
      version: 2,
      id: "tpl_ket_nhan",
      name: "Kết Nhân (Mẫu)",
      description:
        "Giai đoạn ra bài 1 lần, bỏ 2 lá trên tay và chọn 1 người chơi Nam khác đang bị thương: bạn và họ mỗi người hồi 1 sinh lực.",
      tags: ["Chủ Động"],
      frequency: "Giai đoạn ra bài 1 lần",
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 2,
        cost: {
          cardAction: "discard",
          zones: ["hand"],
          minCards: 2,
          maxCards: 2,
        },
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
    },
  },
  {
    id: "tpl_kho_nhuc_pack",
    category: "Rút & Giao bài",
    title: "Bỏ 1 lá + Mất 1 SL → Rút 3 lá & [Sát] +1",
    exampleGeneral: "Hoàng Cái (Khổ Nhục — Giới / Quyền)",
    spec: {
      version: 2,
      id: "tpl_kho_nhuc_pack",
      name: "Khổ Nhục (Mẫu Chi phí kép)",
      description:
        "Giai đoạn ra bài 1 lần, bỏ 1 lá và tự mất 1 sinh lực: rút 3 lá bài và giới hạn dùng [Sát] lượt này +1.",
      tags: ["Chủ Động"],
      frequency: "Giai đoạn ra bài 1 lần",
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
        targetSpec: { scope: "none", minTargets: 0, maxTargets: 0 },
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
    },
  },
  {
    id: "tpl_nhan_duc",
    category: "Rút & Giao bài",
    title: "Giao 1–X bài tay cho người khác (Chi phí Giao bài)",
    exampleGeneral: "Lưu Bị (Nhân Đức — Tiêu Chuẩn / Tung Hoành)",
    spec: {
      version: 2,
      id: "tpl_nhan_duc",
      name: "Nhân Đức (Mẫu Giao bài)",
      description:
        "Giai đoạn ra bài, giao 1–2 lá bài trên tay cho 1 người chơi khác.",
      tags: ["Chủ Động"],
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 1,
        cost: {
          cardAction: "give_to_target",
          zones: ["hand"],
          minCards: 1,
          maxCards: 2,
        },
        targetFilter: "other_alive",
        targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1 },
        steps: [
          {
            op: "if_else",
            conditions: [{ kind: "self_wounded" }],
            thenSteps: [
              { op: "recover_hp", target: "self", amount: { source: "const", value: 1 } },
            ],
          },
        ],
      },
    },
  },
  {
    id: "tpl_cau_hien",
    category: "Rút & Giao bài",
    title: "Bỏ 2 lá khác chất → Đồng minh cùng thế lực rút 3",
    exampleGeneral: "Tào Tháo (Cầu Hiền — Tung Hoành / Quân Chủ)",
    spec: {
      version: 2,
      id: "tpl_cau_hien",
      name: "Cầu Hiền (Mẫu Khác chất)",
      description:
        "Giai đoạn ra bài 1 lần, bỏ 2 lá bài khác chất và chọn 1 người chơi cùng thế lực: họ rút 3 lá bài.",
      tags: ["Chủ Động"],
      frequency: "Giai đoạn ra bài 1 lần",
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 2,
        cost: {
          cardAction: "discard",
          zones: ["hand", "equip"],
          minCards: 2,
          maxCards: 2,
          multiCardRule: "diff_suit",
        },
        targetFilter: "same_faction",
        targetSpec: {
          scope: "other_alive",
          minTargets: 1,
          maxTargets: 1,
          faction: "same_faction",
        },
        steps: [
          { op: "draw", target: "chosen_target", amount: { source: "const", value: 3 } },
        ],
      },
    },
  },
  {
    id: "tpl_cuong_tap",
    category: "Sát thương & Mục tiêu",
    title: "Mất 1 SL → Gây 1 ST cho mục tiêu trong tầm đánh",
    exampleGeneral: "Điển Vi (Cường Tập — Tiêu Chuẩn / OL)",
    spec: {
      version: 2,
      id: "tpl_cuong_tap",
      name: "Cường Tập (Mẫu Tầm đánh)",
      description:
        "Giai đoạn ra bài 1 lần, mất 1 sinh lực và chọn 1 người chơi khác trong phạm vi công kích: gây 1 Sát thương cho họ.",
      tags: ["Chủ Động"],
      frequency: "Giai đoạn ra bài 1 lần",
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 0,
        cost: { loseHp: 1 },
        targetFilter: "other_alive",
        targetSpec: {
          scope: "other_alive",
          minTargets: 1,
          maxTargets: 1,
          range: "in_attack_range",
        },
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
    },
  },
  {
    id: "tpl_khu_ho",
    category: "Phán xét & Đấu điểm",
    title: "Đấu điểm người có sinh lực > bạn (Thắng gây 1 ST)",
    exampleGeneral: "Tuân Úc (Khu Hổ — Bất Thần / OL / Mobile)",
    spec: {
      version: 2,
      id: "tpl_khu_ho",
      name: "Khu Hổ (Mẫu SL > bạn)",
      description:
        "Giai đoạn ra bài 1 lần, đấu điểm với 1 người chơi khác có sinh lực lớn hơn bạn (có bài tay): nếu thắng, gây 1 Sát thương lên họ.",
      tags: ["Chủ Động"],
      frequency: "Giai đoạn ra bài 1 lần",
      active: {
        maxUsesPerPlayPhase: 1,
        discardCount: 0,
        targetFilter: "other_alive",
        targetSpec: {
          scope: "other_alive",
          minTargets: 1,
          maxTargets: 1,
          hp: "hp_gt_self",
          cards: "has_hand",
        },
        steps: [
          { op: "start_pindian", target: "chosen_target", reason: "Khu Hổ" },
          {
            op: "if_else",
            conditions: [{ kind: "pindian_won" }],
            thenSteps: [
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
                source: "event_source",
                target: "self",
                amount: { source: "const", value: 1 },
                element: "normal",
              },
            ],
          },
        ],
      },
    },
  },
  {
    id: "tpl_bat_than_marker",
    category: "Lượt chơi & Trạng thái",
    title: "Rút cho đủ giới hạn SL + Nhận tiêu ký Châu Liên",
    exampleGeneral: "Pack Bất Thần / Tử Khí Đông Lai / Thập Chu Niên",
    spec: {
      version: 2,
      id: "tpl_bat_than_marker",
      name: "Tử Khí Đông Lai (Mẫu Tiêu ký)",
      description:
        "Giai đoạn kết thúc, nếu sinh lực của bạn = 1 hoặc bài trên tay trống (OR): rút bài cho đến khi đủ giới hạn sinh lực và nhận 1 tiêu ký [Châu Liên].",
      tags: ["Bị Động"],
      triggers: [
        {
          timings: ["phase_finish"],
          conditions: [{ kind: "is_event_owner" }],
          conditionLogic: "all",
          steps: [
            {
              op: "if_else",
              conditions: [{ kind: "self_hp_is_1" }, { kind: "hand_is_empty" }],
              conditionLogic: "any",
              thenSteps: [
                {
                  op: "draw_up_to",
                  target: "self",
                  amount: { source: "self_hp_max" },
                },
                { op: "gain_marker", target: "self", marker: "chau_lien" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_chuyen_hoan",
    category: "Lượt chơi & Trạng thái",
    title: "Chuyển Hoán Kỹ (Dương rút 2 / Âm hồi 1)",
    exampleGeneral: "Kỹ năng Chuyển Hoán Quốc Chiến",
    spec: {
      version: 2,
      id: "tpl_chuyen_hoan",
      name: "Âm Dương Chuyển (Mẫu)",
      description: "Chuyển Hoán Kỹ. Giai đoạn chuẩn bị: Dương — rút 2 lá; Âm — hồi 1 sinh lực.",
      tags: ["Chuyển Hoán Kỹ", "Bị Động"],
      triggers: [
        {
          timings: ["phase_prepare"],
          conditions: [{ kind: "is_event_owner" }],
          steps: [
            {
              op: "if_else",
              conditions: [{ kind: "switch_state_is", switchState: "yang" }],
              thenSteps: [{ op: "draw", target: "self", amount: { source: "const", value: 2 } }],
              elseSteps: [{ op: "recover_hp", target: "self", amount: { source: "const", value: 1 } }],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_an_nac",
    category: "Lượt chơi & Trạng thái",
    title: "Ẩn Nặc Kỹ (Mở tướng lần đầu → Rút 2 lá)",
    exampleGeneral: "Ẩn Nặc Kỹ Quốc Chiến",
    spec: {
      version: 2,
      id: "tpl_an_nac",
      name: "Ẩn Nặc Rút (Mẫu)",
      description: "Ẩn Nặc Kỹ. Khi bạn lật mở tướng này, bạn rút 2 lá bài.",
      tags: ["Ẩn Nặc Kỹ"],
      triggers: [
        {
          timings: ["general_revealed"],
          conditions: [{ kind: "is_event_owner" }],
          steps: [{ op: "draw", target: "self", amount: { source: "const", value: 2 } }],
        },
      ],
    },
  },
  {
    id: "tpl_long_dam",
    category: "Chuyển Hóa & Tĩnh",
    title: "Chuyển Hóa 2 chiều ([Sát] ↔ [Thiểm])",
    exampleGeneral: "Triệu Vân (Long Đảm)",
    spec: {
      version: 2,
      id: "tpl_long_dam",
      name: "Long Đảm (Mẫu)",
      description: "Bạn có thể xem [Sát] như [Thiểm] hoặc xem [Thiểm] như [Sát] để sử dụng/đả xuất.",
      tags: ["Chuyển Hóa Bài"],
      viewAs: [
        { asKind: "slash_normal", usages: ["play_phase", "respond_slash"], cardCount: 1, filter: { kinds: ["dodge"], zones: ["hand"] } },
        { asKind: "dodge", usages: ["respond_dodge"], cardCount: 1, filter: { isSlash: true, zones: ["hand"] } },
      ],
    },
  },
  {
    id: "tpl_luan_kich",
    category: "Chuyển Hóa & Tĩnh",
    title: "2 lá cùng chất → [Vạn Tiễn Tề Phát]",
    exampleGeneral: "Viên Thiệu (Loạn Kích)",
    spec: {
      version: 2,
      id: "tpl_luan_kich",
      name: "Loạn Kích (Mẫu)",
      description: "Giai đoạn ra bài, dùng 2 lá trên tay cùng chất xem như sử dụng [Vạn Tiễn Tề Phát].",
      tags: ["Chuyển Hóa Bài"],
      viewAs: [
        { asKind: "scroll_archery", usages: ["play_phase"], cardCount: 2, sameSuitOnly: true, filter: { zones: ["hand"] } },
      ],
    },
  },
  {
    id: "tpl_lac_than_loop",
    category: "Phán xét & Đấu điểm",
    title: "Lặp Phán xét Bước 1 → 2 đến khi ra Đỏ",
    exampleGeneral: "Chân Cơ (Lạc Thần)",
    spec: {
      version: 2,
      id: "tpl_lac_than_loop",
      name: "Lạc Thần (Vòng lặp Mẫu)",
      description: "Giai đoạn chuẩn bị, bạn có thể phán xét; nếu kết quả màu Đen, bạn thu lấy lá phán xét và có thể lặp lại Bước 1 → Bước 2.",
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
                  confirmMessage: "Phán xét ra màu Đen! Bạn có muốn tiếp tục phát động [Lạc Thần]?",
                  maxIterations: 20,
                },
              ],
            },
          ],
        },
      ],
    },
  },
];

export const QC_2026_CARD_TEMPLATES: StudioCardTemplate[] = [
  {
    id: "card_lac_bat_tu_thuc",
    title: "Cẩm nang Thời gian: Lạc Bất Tư Thục (!♥ bỏ qua Ra bài)",
    category: "scroll",
    isDelayedScroll: true,
    description: "Đặt vào khu phán xét mục tiêu: tới lượt họ mở phán xét, nếu không phải ♥ thì bỏ qua giai đoạn ra bài.",
    spec: {
      version: 2,
      targetScope: "other_alive",
      steps: [
        {
          op: "if_else",
          conditions: [{ kind: "judge_suit_not", suit: "heart" }],
          thenSteps: [{ op: "skip_phase", target: "self", phase: "play" }],
        },
      ],
    },
  },
  {
    id: "card_binh_luong",
    title: "Cẩm nang Thời gian: Binh Lương Thốn Đoạn (!♣ bỏ qua Rút bài)",
    category: "scroll",
    isDelayedScroll: true,
    description: "Đặt vào khu phán xét mục tiêu trong tầm 1: tới lượt họ mở phán xét, nếu không phải ♣ thì bỏ qua giai đoạn rút bài.",
    spec: {
      version: 2,
      targetScope: "other_in_range",
      steps: [
        {
          op: "if_else",
          conditions: [{ kind: "judge_suit_not", suit: "club" }],
          thenSteps: [{ op: "skip_phase", target: "self", phase: "draw" }],
        },
      ],
    },
  },
  {
    id: "card_thiem_dien",
    title: "Cẩm nang Thời gian: Thiểm Điện (♠ gây 3 Sát thương Lôi)",
    category: "scroll",
    isDelayedScroll: true,
    description: "Đặt vào khu phán xét: nếu phán xét ra ♠ thì chịu 3 Sát thương Lôi.",
    spec: {
      version: 2,
      targetScope: "self",
      steps: [
        {
          op: "if_else",
          conditions: [{ kind: "judge_suit_is", suit: "spade" }],
          thenSteps: [
            { op: "deal_damage", source: "self", target: "self", amount: { source: "const", value: 3 }, element: "thunder" },
          ],
        },
      ],
    },
  },
  {
    id: "card_thuy_yem",
    title: "Cẩm nang Chọn hạng mục: Thủy Yêm Thất Quân (Bỏ trang bị hoặc mất 1 máu)",
    category: "scroll",
    isDelayedScroll: false,
    description: "Chọn 1 người chơi khác, lệnh họ chọn: bỏ 2 lá trên tay hoặc chịu 1 Sát thương Lôi.",
    spec: {
      version: 2,
      targetScope: "other_alive",
      steps: [
        {
          op: "choose_option",
          chooser: "chosen_target",
          message: "[Thủy Yêm Thất Quân]: Chọn bỏ 2 lá trên tay hoặc chịu 1 Sát thương Lôi!",
          options: [
            { id: "drop", label: "Bỏ 2 lá trên tay", steps: [{ op: "discard_cards", target: "chosen_target", amount: { source: "const", value: 2 } }] },
            { id: "dmg", label: "Chịu 1 Sát thương Lôi", steps: [{ op: "deal_damage", source: "self", target: "chosen_target", amount: { source: "const", value: 1 }, element: "thunder" }] },
          ],
        },
      ],
    },
  },
  {
    id: "card_thiet_tac",
    title: "Cẩm nang Trạng thái: Thiết Tác Liên Hoàn (Nối xích)",
    category: "scroll",
    isDelayedScroll: false,
    description: "Nối xích (Hoành Trí) mục tiêu đã chọn.",
    spec: {
      version: 2,
      targetScope: "other_alive",
      steps: [{ op: "set_chained", target: "chosen_target", chained: true }],
    },
  },
];
