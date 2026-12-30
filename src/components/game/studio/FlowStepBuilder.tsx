"use client";

import React from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  CARD_DEFINITIONS,
  type CardKind,
  type ConditionLogic,
  type DynamicNumberExpr,
  type EventCardGroup,
  type FlowConditionExpr,
  type FlowStep,
  type StepExecutionMode,
  type TargetSelector,
} from "@/game-engine";
import { TargetFilterEditor } from "./ActiveFilterEditors";

export const TARGET_OPTIONS: Array<{ value: TargetSelector; label: string }> = [
  { value: "self", label: "Bản thân (self)" },
  { value: "chosen_target", label: "Mục tiêu đã chọn ($targets)" },
  { value: "event_owner", label: "Chủ sự kiện ($event.owner)" },
  { value: "event_target", label: "Mục tiêu sự kiện ($event.target)" },
  { value: "event_source", label: "Nguồn Sát thương ($event.source)" },
  { value: "target_0", label: "Mục tiêu #1 ($targets[0])" },
  { value: "target_1", label: "Mục tiêu #2 ($targets[1])" },
  { value: "all_other", label: "Tất cả người chơi khác" },
  { value: "all_same_faction", label: "Tất cả cùng thế lực" },
  { value: "all_alive", label: "Tất cả người còn sống" },
];

export const DYNAMIC_NUMBER_SOURCES: Array<{
  value: DynamicNumberExpr["source"];
  label: string;
}> = [
  { value: "const", label: "Số cố định" },
  { value: "self_lost_hp", label: "X = Sinh lực đã mất" },
  { value: "self_hp", label: "X = Sinh lực hiện tại" },
  { value: "self_hp_max", label: "X = Giới hạn sinh lực" },
  { value: "self_hand_count", label: "X = Số bài trên tay" },
  { value: "cost_count", label: "X = Số lá chi phí vừa bỏ" },
  { value: "drawn_count", label: "X = Số lá vừa rút" },
  { value: "general_pile_count", label: "X = Số lá kho trên tướng" },
  { value: "mark_count", label: "X = Số tiêu ký đang giữ" },
  { value: "alive_count", label: "X = Số người còn sống" },
  { value: "alive_faction_count", label: "X = Số thế lực còn sống" },
  { value: "same_faction_count", label: "X = Số người cùng thế lực" },
  { value: "damage_amount", label: "X = Điểm Sát thương" },
  { value: "lost_equip_count", label: "X = Số Trang bị vừa mất" },
];

/**
 * 11 Consolidated Parameterized Condition Groups (clean UI; legacy kinds still supported!)
 */
export const CONDITION_KINDS: Array<{
  value: FlowConditionExpr["kind"];
  label: string;
}> = [
  { value: "event_role", label: "1. Vai trò trong sự kiện (Chủ / Mục tiêu / Nguồn ST...)" },
  { value: "event_card_matches", label: "2. Lá bài sự kiện khớp nhóm / tên bài cụ thể (OR)" },
  { value: "turn_state", label: "3. Thời điểm lượt (Trong lượt / Ngoài lượt)" },
  { value: "player_cards_check", label: "4. Bài tay & Trang bị (Trống / Có / Mất TB / So tay)" },
  { value: "player_hp_check", label: "5. Sinh lực (Bị thương / Đầy / =1 / ≤X / ≥X)" },
  { value: "target_relation_check", label: "6. Quan hệ, Giới tính & Cự ly (Nam/Nữ/Tầm 1/Tầm đánh/Thế lực)" },
  { value: "player_status_check", label: "7. Trạng thái & Buff (Xích / Chồng / Buff ST / Tiêu ký / Chuyển Hoán)" },
  { value: "judge_result_matches", label: "8. Kết quả Phán xét (Đỏ / Đen / Chất / Limbo)" },
  { value: "cost_card_matches", label: "9. Lá chi phí vừa bỏ (Đỏ / Đen / Trang Bị / Chất / Hết tay)" },
  { value: "compare_dynamic", label: "10. So sánh giá trị động X (>, ≥, =, ≤, <)" },
  { value: "interaction_check", label: "11. Kết quả tương tác (Đấu điểm / Bị Thiểm / Không Hủy / Limbo)" },
];

const EVENT_CARD_GROUP_CHIPS: Array<{ value: EventCardGroup; label: string }> = [
  { value: "slash", label: "Sát (mọi loại)" },
  { value: "basic", label: "Cơ Bản" },
  { value: "normal_scroll", label: "Cẩm Nang thường" },
  { value: "delayed_scroll", label: "Cẩm Nang Thời Gian" },
  { value: "equipment", label: "Trang Bị" },
  { value: "weapon", label: "Vũ Khí" },
  { value: "armor", label: "Phòng Cụ" },
  { value: "red", label: "Màu Đỏ" },
  { value: "black", label: "Màu Đen" },
];

const QUICK_SPECIFIC_CARDS: Array<{ kind: CardKind; label: string }> = [
  { kind: "scroll_duel", label: "Quyết Đấu" },
  { kind: "scroll_fire_attack", label: "Hỏa Công" },
  { kind: "scroll_savage", label: "Nam Man" },
  { kind: "scroll_archery", label: "Vạn Tiễn" },
  { kind: "scroll_snatch", label: "Thuận Thủ" },
  { kind: "dismantle", label: "Quá Hà" },
  { kind: "scroll_indulgence", label: "Lạc Bất Tư Thục" },
  { kind: "scroll_supply_shortage", label: "Binh Lương" },
  { kind: "peach", label: "Đào" },
  { kind: "dodge", label: "Thiểm" },
  { kind: "alcohol", label: "Tửu" },
];

const LEGACY_CONDITION_LABELS: Partial<Record<FlowConditionExpr["kind"], string>> = {
  is_event_owner: "[Cũ] Sự kiện của bản thân",
  is_event_target: "[Cũ] Bản thân là mục tiêu",
  is_damage_source: "[Cũ] Bản thân là nguồn gây Sát thương",
  is_other_player: "[Cũ] Sự kiện của người chơi khác",
  is_own_turn: "[Cũ] Trong lượt của bản thân",
  outside_own_turn: "[Cũ] Ngoài lượt của bản thân",
  hand_is_empty: "[Cũ] Bài trên tay đang trống",
  had_hand_before_loss: "[Cũ] Trước khi mất có bài trên tay",
  event_has_limbo_cards: "[Cũ] Có lá gây ST trong kết toán / chồng bỏ",
  judge_card_in_limbo: "[Cũ] Có lá Phán xét trong vùng kết toán",
  event_card_is_scroll: "[Cũ] Lá bài sự kiện là [Cẩm Nang]",
  event_card_is_slash: "[Cũ] Lá bài sự kiện là [Sát]",
  lost_equip_gt_zero: "[Cũ] Vừa mất ít nhất 1 Trang Bị",
  distance_lte_1: "[Cũ] Mục tiêu ở cự ly ≤ 1",
  target_in_attack_range: "[Cũ] Mục tiêu trong tầm đánh",
  target_out_attack_range: "[Cũ] Mục tiêu ngoài tầm đánh",
  target_is_male: "[Cũ] Mục tiêu là Nam",
  target_is_female: "[Cũ] Mục tiêu là Nữ",
  target_has_equip: "[Cũ] Mục tiêu có Trang bị",
  target_has_hand: "[Cũ] Mục tiêu có bài trên tay",
  self_wounded: "[Cũ] Bản thân đang bị thương",
  self_full_hp: "[Cũ] Bản thân đang đầy sinh lực",
  self_hp_is_1: "[Cũ] Sinh lực bản thân = 1",
  self_has_equip: "[Cũ] Bản thân có Trang bị",
  self_no_equip: "[Cũ] Bản thân không có Trang bị",
  self_is_chained: "[Cũ] Bản thân đang nối xích",
  self_is_flipped: "[Cũ] Bản thân đang chồng tướng",
  self_faction_smallest: "[Cũ] Thế lực ít người nhất",
  switch_state_is: "[Cũ] Trạng thái Chuyển Hoán là...",
  target_has_mark: "[Cũ] Mục tiêu có tiêu ký...",
  has_damage_modifier: "[Cũ] Đang có buff tăng Sát thương",
  judge_suit_is: "[Cũ] Kết quả Phán xét LÀ chất...",
  judge_suit_not: "[Cũ] Kết quả Phán xét KHÔNG PHẢI chất...",
  judge_color_is: "[Cũ] Kết quả Phán xét màu...",
  pindian_won: "[Cũ] Đấu điểm THẮNG",
  cost_emptied_hand: "[Cũ] Vừa bỏ lá cuối cùng trên tay",
  cost_card_is_red: "[Cũ] Lá chi phí màu Đỏ",
  cost_card_is_black: "[Cũ] Lá chi phí màu Đen",
  cost_card_is_equip: "[Cũ] Lá chi phí là Trang Bị",
  not_cancelled: "[Cũ] Không bấm Hủy chọn mục tiêu",
};

const STEP_PALETTE: Array<{ label: string; create: () => FlowStep }> = [
  { label: "Rút bài (X lá)", create: () => ({ op: "draw", target: "self", amount: { source: "const", value: 1 } }) },
  { label: "Rút cho đến khi đủ X lá trên tay", create: () => ({ op: "draw_up_to", target: "self", amount: { source: "self_hp_max" } }) },
  { label: "Chia/Giao bài vừa rút (Di Kế)", create: () => ({ op: "distribute_cards", source: "drawn" }) },
  { label: "Hồi sinh lực (X)", create: () => ({ op: "recover_hp", target: "self", amount: { source: "const", value: 1 } }) },
  { label: "Mất sinh lực (X)", create: () => ({ op: "lose_hp", target: "self", amount: { source: "const", value: 1 } }) },
  { label: "Gây Sát thương", create: () => ({ op: "deal_damage", source: "self", target: "chosen_target", amount: { source: "const", value: 1 }, element: "normal" }) },
  { label: "Tăng/Giảm/Chặn Sát thương", create: () => ({ op: "modify_damage", delta: 1 }) },
  { label: "Bỏ bài (X lá / tất cả)", create: () => ({ op: "discard_cards", target: "chosen_target", amount: { source: "const", value: 1 } }) },
  { label: "Hủy 1 lá trong khu vực mục tiêu", create: () => ({ op: "discard_zone_card", target: "chosen_target", zone: "any" }) },
  { label: "Thu 1 lá Trang Bị của mục tiêu (Cuồng Phủ)", create: () => ({ op: "steal_equip", target: "chosen_target" }) },
  { label: "Thu lá gây Sát thương (Gian Hùng)", create: () => ({ op: "obtain_damage_cards" }) },
  { label: "Thu lá Phán xét (Thiên Đố)", create: () => ({ op: "obtain_judge_card" }) },
  { label: "Thu ngẫu nhiên 1 lá tay mục tiêu", create: () => ({ op: "steal_random_hand", target: "chosen_target" }) },
  { label: "Trọng chú X lá bài trên tay (Liên Hoàn)", create: () => ({ op: "recast_cards", amount: { source: "const", value: 1 } }) },
  { label: "Mở Phán xét (lưu $judge)", create: () => ({ op: "start_judge", target: "self" }) },
  { label: "Đổi lá Phán xét (Quỷ Tài/Quỷ Đạo)", create: () => ({ op: "prompt_modify_judge" }) },
  { label: "Quan Tinh xếp X lá chồng bài rút", create: () => ({ op: "start_scry", amount: { source: "alive_count", min: 1, max: 5 } }) },
  { label: "Đấu điểm (lưu $pindian)", create: () => ({ op: "start_pindian", target: "chosen_target" }) },
  { label: "Chọn 1–N mục tiêu theo Bộ lọc (lưu $targets)", create: () => ({ op: "pick_target", filter: "other_alive", targetSpec: { scope: "other_alive", minTargets: 1, maxTargets: 1 }, minTargets: 1, maxTargets: 1 }) },
  { label: "Đặt chồng tướng / Khôi phục (Lật mặt)", create: () => ({ op: "flip_over", target: "chosen_target" }) },
  { label: "Nối / Gỡ xích (Hoành Trí)", create: () => ({ op: "set_chained", target: "chosen_target", chained: true }) },
  { label: "Úp 1 lá tướng (Khuynh Thành)", create: () => ({ op: "hide_general", target: "chosen_target", slot: "deputy" }) },
  { label: "Bỏ qua giai đoạn (Thần Tốc/Lạc Bất)", create: () => ({ op: "skip_phase", target: "self", phase: "play" }) },
  { label: "Tặng thêm 1 lượt chơi (Phóng Quyền)", create: () => ({ op: "grant_extra_turn", target: "chosen_target" }) },
  { label: "Đặt bài lên Võ Tướng (Điền/Lý/Tuyệt)", create: () => ({ op: "put_on_general_pile", pileKey: "dien", label: "Điền", visibility: "public" }) },
  { label: "Hoán đổi bài trên tay (Đính Minh)", create: () => ({ op: "swap_hands", target: "chosen_target" }) },
  { label: "Dùng lá bài ảo (Ly Gián/Thần Tốc)", create: () => ({ op: "virtual_use", asKind: "slash_normal", target: "chosen_target" }) },
  { label: "Giao / Gỡ Tiêu ký (Mark)", create: () => ({ op: "add_mark", target: "chosen_target", mark: "bao_le", amount: 1 }) },
  { label: "Nhận tiêu ký QC (Âm Dương Ngư / Châu Liên / Tiên Phong)", create: () => ({ op: "gain_marker", target: "self", marker: "chau_lien" }) },
  { label: "Đảo trạng thái Chuyển Hoán Kỹ (Dương ↔ Âm)", create: () => ({ op: "toggle_switch_state" }) },
  { label: "[Sát] lượt này không thể né bằng [Thiểm]", create: () => ({ op: "unrespondable_slash" }) },
  { label: "Hiệu ứng tạm thời (Modifier)", create: () => ({ op: "add_temp_modifier", target: "self", modType: "damage_delta", value: 1, expires: "end_of_turn" }) },
  { label: "Khóa kỹ năng đối thủ (Thiết Kỵ)", create: () => ({ op: "disable_skills", target: "chosen_target", expires: "end_of_turn" }) },
  { label: "Tăng/Giảm giới hạn sinh lực", create: () => ({ op: "change_max_hp", target: "self", delta: -1 }) },
  { label: "Rẽ nhánh NẾU... THÌ... NGƯỢC LẠI", create: () => ({ op: "if_else", conditions: [{ kind: "judge_suit_not", suit: "heart" }], thenSteps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }], elseSteps: [] }) },
  { label: "Chọn 1 trong N hạng mục", create: () => ({ op: "choose_option", chooser: "self", message: "Chọn 1 hạng mục:", options: [{ id: "opt1", label: "Hạng mục 1: Rút 1 lá", steps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }] }, { id: "opt2", label: "Hạng mục 2: Hồi 1 sinh lực", steps: [{ op: "recover_hp", target: "self", amount: { source: "const", value: 1 } }] }] }) },
  { label: "Nhánh ngẫu nhiên (Hung Hoạch)", create: () => ({ op: "random_branch", branches: [{ label: "Nhánh 1", steps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }] }, { label: "Nhánh 2", steps: [{ op: "lose_hp", target: "chosen_target", amount: { source: "const", value: 1 } }] }] }) },
  { label: "🔁 Lặp lại đoạn Bước N → N + X (Lạc Thần)", create: () => ({ op: "repeat_steps", fromStep: 1, span: 1, askConfirm: true, confirmMessage: "Tiếp tục phát động lặp lại?", maxIterations: 20 }) },
];

export function DynamicNumberEditor({
  value,
  onChange,
}: {
  value: DynamicNumberExpr;
  onChange: (next: DynamicNumberExpr) => void;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1">
      <select
        value={value.source}
        onChange={(e) =>
          onChange({
            ...value,
            source: e.target.value as DynamicNumberExpr["source"],
            value: e.target.value === "const" ? (value.value ?? 1) : value.value,
          })
        }
        className="rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] text-amber-100"
      >
        {DYNAMIC_NUMBER_SOURCES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>

      {value.source === "const" && (
        <input
          type="number"
          min={0}
          max={20}
          value={value.value ?? 1}
          onChange={(e) =>
            onChange({ ...value, value: Math.max(0, Number(e.target.value) || 0) })
          }
          className="w-14 rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] text-stone-100"
        />
      )}

      {(value.source === "general_pile_count" || value.source === "mark_count") && (
        <input
          value={value.key ?? ""}
          onChange={(e) => onChange({ ...value, key: e.target.value })}
          placeholder="tên kho/tiêu ký"
          className="w-24 rounded border border-stone-700 bg-stone-900 px-1.5 py-1 font-mono text-[11px]"
        />
      )}

      {value.source !== "const" && (
        <>
          <input
            type="number"
            value={value.multiplier ?? 1}
            onChange={(e) =>
              onChange({
                ...value,
                multiplier: Number(e.target.value) || 1,
              })
            }
            title="Hệ số nhân (vd ×2)"
            className="w-12 rounded border border-stone-700 bg-stone-900 px-1 py-1 text-[10.5px] text-stone-300"
          />
          <input
            type="number"
            value={value.max ?? ""}
            placeholder="max"
            onChange={(e) =>
              onChange({
                ...value,
                max: e.target.value === "" ? undefined : Number(e.target.value),
              })
            }
            title="Giới hạn tối đa"
            className="w-12 rounded border border-stone-700 bg-stone-900 px-1 py-1 text-[10.5px] text-stone-300"
          />
        </>
      )}
    </div>
  );
}

export const ConditionListEditor = React.memo(function ConditionListEditor({
  conditions,
  onChange,
  logic = "all",
  onLogicChange,
  label = "Điều kiện thỏa mãn",
}: {
  conditions: FlowConditionExpr[];
  onChange: (next: FlowConditionExpr[]) => void;
  logic?: ConditionLogic;
  onLogicChange?: (next: ConditionLogic) => void;
  label?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-stone-300">
            {label} ({conditions.length === 0 ? "Luôn thỏa" : `${conditions.length} điều kiện`})
          </span>
          {onLogicChange && conditions.length > 0 && (
            <div className="inline-flex rounded border border-stone-700 bg-black/60 p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => onLogicChange("all")}
                className={`rounded px-1.5 py-0.5 transition-colors ${
                  logic !== "any"
                    ? "bg-sky-500/30 text-sky-200"
                    : "text-stone-400 hover:text-stone-200"
                }`}
                title="Phải thỏa MỌI điều kiện bên dưới (AND)"
              >
                TẤT CẢ (AND)
              </button>
              <button
                type="button"
                onClick={() => onLogicChange("any")}
                className={`rounded px-1.5 py-0.5 transition-colors ${
                  logic === "any"
                    ? "bg-purple-500/35 text-purple-200"
                    : "text-stone-400 hover:text-stone-200"
                }`}
                title="Chỉ cần thỏa ÍT NHẤT 1 điều kiện bên dưới (OR)"
              >
                BẤT KỲ (OR)
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onChange([...conditions, { kind: "event_role", role: "owner" }])}
          className="inline-flex items-center gap-1 rounded border border-sky-400/50 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-bold text-sky-200 hover:bg-sky-500/25"
        >
          <Plus className="h-3 w-3" />
          Thêm điều kiện
        </button>
      </div>
      {conditions.map((c, idx) => {
        const updateCond = (patch: Partial<FlowConditionExpr>) => {
          const next = [...conditions];
          next[idx] = { ...c, ...patch };
          onChange(next);
        };
        const isLegacy = !CONDITION_KINDS.some((k) => k.value === c.kind);
        return (
        <div
          key={idx}
          className="flex flex-col gap-1.5 rounded border border-slate-700/70 bg-black/45 p-2 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1 text-[10px] text-slate-400">
              <input
                type="checkbox"
                checked={Boolean(c.negate)}
                onChange={(e) => updateCond({ negate: e.target.checked || undefined })}
                className="accent-red-400"
              />
              KHÔNG
            </label>
            <select
              value={c.kind}
              onChange={(e) => {
                const newKind = e.target.value as FlowConditionExpr["kind"];
                const defaults: Partial<FlowConditionExpr> =
                  newKind === "event_role"
                    ? { role: "owner" }
                    : newKind === "event_card_matches"
                      ? { cardGroups: ["slash"], cardKinds: [] }
                      : newKind === "turn_state"
                        ? { turnScope: "own" }
                        : newKind === "player_cards_check"
                          ? { subject: "self", cardsState: "has_hand" }
                          : newKind === "player_hp_check"
                            ? { subject: "self", hpState: "wounded" }
                            : newKind === "target_relation_check"
                              ? { relation: "dist_lte_1" }
                              : newKind === "player_status_check"
                                ? { statusCheck: "has_damage_mod" }
                                : newKind === "judge_result_matches"
                                  ? { judgeCheck: "black" }
                                  : newKind === "cost_card_matches"
                                    ? { costCheck: "equip" }
                                    : newKind === "compare_dynamic"
                                      ? { left: { source: "alive_faction_count" }, operator: ">", rightValue: 3 }
                                      : newKind === "interaction_check"
                                        ? { interaction: "pindian_won" }
                                        : {};
                const next = [...conditions];
                next[idx] = { kind: newKind, negate: c.negate, ...defaults };
                onChange(next);
              }}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            >
              {isLegacy && (
                <option value={c.kind}>
                  {LEGACY_CONDITION_LABELS[c.kind] ?? c.kind}
                </option>
              )}
              {CONDITION_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>

            {/* Sub-selectors for the 11 Consolidated Conditions */}
            {c.kind === "event_role" && (
              <select
                value={c.role ?? "owner"}
                onChange={(e) => updateCond({ role: e.target.value as FlowConditionExpr["role"] })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
              >
                <option value="owner">Bản thân là chủ sự kiện</option>
                <option value="target">Bản thân là mục tiêu</option>
                <option value="damage_source">Bản thân là nguồn gây Sát thương</option>
                <option value="other_player">Là người chơi khác</option>
                <option value="same_faction">Là người cùng thế lực</option>
                <option value="other_faction">Là người khác thế lực</option>
              </select>
            )}

            {c.kind === "turn_state" && (
              <select
                value={c.turnScope ?? "own"}
                onChange={(e) => updateCond({ turnScope: e.target.value as "own" | "outside" })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
              >
                <option value="own">Trong lượt của bản thân</option>
                <option value="outside">Ngoài lượt của bản thân</option>
              </select>
            )}

            {c.kind === "player_cards_check" && (
              <>
                <select
                  value={c.subject ?? "self"}
                  onChange={(e) => updateCond({ subject: e.target.value as "self" | "target" | "owner" })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                >
                  <option value="self">Bản thân</option>
                  <option value="target">Mục tiêu</option>
                  <option value="owner">Chủ sự kiện</option>
                </select>
                <select
                  value={c.cardsState ?? "has_hand"}
                  onChange={(e) => updateCond({ cardsState: e.target.value as FlowConditionExpr["cardsState"] })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
                >
                  <option value="empty_hand">Bài trên tay trống (0 lá)</option>
                  <option value="has_hand">Có bài trên tay (≥ 1)</option>
                  <option value="has_equip">Có Trang Bị</option>
                  <option value="no_equip">Không có Trang Bị</option>
                  <option value="lost_equip">Vừa mất ít nhất 1 Trang Bị</option>
                  <option value="had_hand_before_loss">Trước khi mất có bài trên tay</option>
                  <option value="hand_gt_other">Nhiều bài tay hơn đối phương</option>
                  <option value="hand_lt_other">Ít bài tay hơn đối phương</option>
                </select>
              </>
            )}

            {c.kind === "player_hp_check" && (
              <>
                <select
                  value={c.subject ?? "self"}
                  onChange={(e) => updateCond({ subject: e.target.value as "self" | "target" })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                >
                  <option value="self">Bản thân</option>
                  <option value="target">Mục tiêu</option>
                </select>
                <select
                  value={c.hpState ?? "wounded"}
                  onChange={(e) => updateCond({ hpState: e.target.value as FlowConditionExpr["hpState"] })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
                >
                  <option value="wounded">Đang bị thương</option>
                  <option value="full">Đang đầy sinh lực</option>
                  <option value="hp_is_1">Sinh lực = 1</option>
                  <option value="hp_lte">Sinh lực ≤ X</option>
                  <option value="hp_gte">Sinh lực ≥ X</option>
                </select>
                {(c.hpState === "hp_lte" || c.hpState === "hp_gte") && (
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={c.value ?? 2}
                    onChange={(e) => updateCond({ value: Number(e.target.value) || 0 })}
                    className="w-14 rounded border border-slate-700 bg-slate-900 px-1.5 py-1"
                  />
                )}
              </>
            )}

            {c.kind === "target_relation_check" && (
              <select
                value={c.relation ?? "dist_lte_1"}
                onChange={(e) => updateCond({ relation: e.target.value as FlowConditionExpr["relation"] })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
              >
                <option value="male">Mục tiêu là Nam</option>
                <option value="female">Mục tiêu là Nữ</option>
                <option value="diff_gender">Khác giới tính với bản thân</option>
                <option value="same_gender">Cùng giới tính với bản thân</option>
                <option value="dist_lte_1">Ở cự ly ≤ 1 (Tầm 1)</option>
                <option value="in_range">Trong phạm vi công kích</option>
                <option value="out_range">Ngoài phạm vi công kích</option>
                <option value="same_faction">Cùng thế lực</option>
                <option value="other_faction">Khác thế lực</option>
              </select>
            )}

            {c.kind === "player_status_check" && (
              <>
                <select
                  value={c.statusCheck ?? "has_damage_mod"}
                  onChange={(e) => updateCond({ statusCheck: e.target.value as FlowConditionExpr["statusCheck"] })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
                >
                  <option value="has_damage_mod">Đang có buff tăng Sát thương</option>
                  <option value="chained">Đang nối xích (Hoành Trí)</option>
                  <option value="flipped">Đang chồng tướng</option>
                  <option value="smallest_faction">Thế lực ít người nhất</option>
                  <option value="switch_yang">Chuyển Hoán Kỹ đang ở Dương</option>
                  <option value="switch_yin">Chuyển Hoán Kỹ đang ở Âm</option>
                  <option value="has_mark">Có tiêu ký...</option>
                </select>
                {c.statusCheck === "has_mark" && (
                  <input
                    value={c.mark ?? ""}
                    onChange={(e) => updateCond({ mark: e.target.value })}
                    placeholder="tên tiêu ký"
                    className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono"
                  />
                )}
              </>
            )}

            {c.kind === "judge_result_matches" && (
              <select
                value={c.judgeCheck ?? "black"}
                onChange={(e) => updateCond({ judgeCheck: e.target.value as FlowConditionExpr["judgeCheck"] })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
              >
                <option value="red">Màu Đỏ (♥ ♦)</option>
                <option value="black">Màu Đen (♠ ♣)</option>
                <option value="spade">Chất ♠ Bích</option>
                <option value="heart">Chất ♥ Cơ</option>
                <option value="club">Chất ♣ Tép</option>
                <option value="diamond">Chất ♦ Rô</option>
                <option value="in_limbo">Lá phán xét còn trong vùng kết toán</option>
              </select>
            )}

            {c.kind === "cost_card_matches" && (
              <select
                value={c.costCheck ?? "equip"}
                onChange={(e) => updateCond({ costCheck: e.target.value as FlowConditionExpr["costCheck"] })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
              >
                <option value="equip">Là [Trang Bị]</option>
                <option value="basic">Là [Cơ Bản]</option>
                <option value="scroll">Là [Cẩm Nang]</option>
                <option value="red">Màu Đỏ (♥ ♦)</option>
                <option value="black">Màu Đen (♠ ♣)</option>
                <option value="spade">Chất ♠ Bích</option>
                <option value="heart">Chất ♥ Cơ</option>
                <option value="club">Chất ♣ Tép</option>
                <option value="diamond">Chất ♦ Rô</option>
                <option value="emptied_hand">Vừa bỏ lá cuối cùng trên tay</option>
              </select>
            )}

            {c.kind === "compare_dynamic" && (
              <div className="flex flex-wrap items-center gap-1">
                <DynamicNumberEditor
                  value={c.left ?? { source: "alive_faction_count" }}
                  onChange={(left) => updateCond({ left })}
                />
                <select
                  value={c.operator ?? ">"}
                  onChange={(e) => updateCond({ operator: e.target.value as FlowConditionExpr["operator"] })}
                  className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 font-bold text-amber-300"
                >
                  <option value=">">&gt;</option>
                  <option value=">=">≥</option>
                  <option value="=">=</option>
                  <option value="<=">≤</option>
                  <option value="<">&lt;</option>
                </select>
                <input
                  type="number"
                  value={c.rightValue ?? 3}
                  onChange={(e) => updateCond({ rightValue: Number(e.target.value) || 0 })}
                  className="w-14 rounded border border-slate-700 bg-slate-900 px-1.5 py-1"
                />
              </div>
            )}

            {c.kind === "interaction_check" && (
              <select
                value={c.interaction ?? "pindian_won"}
                onChange={(e) => updateCond({ interaction: e.target.value as FlowConditionExpr["interaction"] })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sky-200"
              >
                <option value="pindian_won">Đấu điểm THẮNG</option>
                <option value="not_cancelled">Không bấm Hủy chọn mục tiêu</option>
                <option value="has_limbo_cards">Có lá gây ST trong kết toán / chồng bỏ</option>
                <option value="slash_dodged">Lá [Sát] vừa bị [Thiểm] triệt tiêu</option>
              </select>
            )}

            {/* Legacy Sub-selectors */}
            {(c.kind === "judge_suit_is" || c.kind === "judge_suit_not") && (
              <select
                value={c.suit ?? "heart"}
                onChange={(e) => updateCond({ suit: e.target.value as FlowConditionExpr["suit"] })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
              >
                <option value="heart">♥ Cơ</option>
                <option value="diamond">♦ Rô</option>
                <option value="spade">♠ Bích</option>
                <option value="club">♣ Tép</option>
              </select>
            )}
            {c.kind === "judge_color_is" && (
              <select
                value={c.color ?? "red"}
                onChange={(e) => updateCond({ color: e.target.value as "red" | "black" })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
              >
                <option value="red">Đỏ (♥ ♦)</option>
                <option value="black">Đen (♠ ♣)</option>
              </select>
            )}
            {c.kind === "switch_state_is" && (
              <select
                value={c.switchState ?? "yang"}
                onChange={(e) => updateCond({ switchState: e.target.value as "yang" | "yin" })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
              >
                <option value="yang">Dương</option>
                <option value="yin">Âm</option>
              </select>
            )}
            {c.kind === "target_has_mark" && (
              <input
                value={c.mark ?? ""}
                onChange={(e) => updateCond({ mark: e.target.value })}
                placeholder="vd: bao_le"
                className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono"
              />
            )}

            <button
              type="button"
              onClick={() => onChange(conditions.filter((_, i) => i !== idx))}
              className="ml-auto text-red-400 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Multi-Select Card Groups & Specific Cards Editor for `event_card_matches` */}
          {c.kind === "event_card_matches" && (
            <div className="space-y-1.5 rounded border border-sky-500/25 bg-slate-950/65 p-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-bold text-slate-400 mr-1">Nhóm nhanh (OR):</span>
                {EVENT_CARD_GROUP_CHIPS.map((g) => {
                  const active = (c.cardGroups ?? []).includes(g.value);
                  return (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => {
                        const prev = c.cardGroups ?? [];
                        updateCond({
                          cardGroups: active
                            ? prev.filter((x) => x !== g.value)
                            : [...prev, g.value],
                        });
                      }}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                        active
                          ? "border-amber-400 bg-amber-500/25 text-amber-200"
                          : "border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-bold text-slate-400 mr-1">Lá cụ thể (OR):</span>
                {QUICK_SPECIFIC_CARDS.map((sc) => {
                  const active = (c.cardKinds ?? []).includes(sc.kind);
                  return (
                    <button
                      key={sc.kind}
                      type="button"
                      onClick={() => {
                        const prev = c.cardKinds ?? [];
                        updateCond({
                          cardKinds: active
                            ? prev.filter((x) => x !== sc.kind)
                            : [...prev, sc.kind],
                        });
                      }}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                        active
                          ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                          : "border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      [{sc.label}]
                    </button>
                  );
                })}
                <select
                  value=""
                  onChange={(e) => {
                    const k = e.target.value as CardKind;
                    if (!k) return;
                    const prev = c.cardKinds ?? [];
                    if (!prev.includes(k)) updateCond({ cardKinds: [...prev, k] });
                  }}
                  className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300"
                >
                  <option value="">+ Thêm lá khác...</option>
                  {Object.values(CARD_DEFINITIONS).map((def) => (
                    <option key={def.kind} value={def.kind}>
                      {def.name}
                    </option>
                  ))}
                </select>
              </div>
              {(c.cardKinds ?? []).filter((k) => !QUICK_SPECIFIC_CARDS.some((q) => q.kind === k)).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {(c.cardKinds ?? [])
                    .filter((k) => !QUICK_SPECIFIC_CARDS.some((q) => q.kind === k))
                    .map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() =>
                          updateCond({ cardKinds: (c.cardKinds ?? []).filter((x) => x !== k) })
                        }
                        className="rounded border border-emerald-400/60 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200"
                      >
                        [{CARD_DEFINITIONS[k]?.name ?? k}] ×
                      </button>
                    ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[10px] text-slate-300">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(c.nonConvertedOnly)}
                    onChange={(e) => updateCond({ nonConvertedOnly: e.target.checked || undefined })}
                  />
                  Không phải bài chuyển hóa
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(c.multiTargetOnly)}
                    onChange={(e) => updateCond({ multiTargetOnly: e.target.checked || undefined })}
                  />
                  Chỉ định ≥ 2 mục tiêu
                </label>
                <label className="inline-flex items-center gap-1">
                  <span>Lần dùng [Sát] thứ:</span>
                  <input
                    type="number"
                    min={1}
                    max={9}
                    placeholder="bất kỳ"
                    value={c.nthSlashInTurn ?? ""}
                    onChange={(e) =>
                      updateCond({
                        nthSlashInTurn: e.target.value === "" ? undefined : Number(e.target.value),
                      })
                    }
                    className="w-14 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-[10px]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
        );
      })}
    </div>
  );
});

export const FlowStepBuilder = React.memo(function FlowStepBuilder({
  steps,
  onChange,
  depth = 0,
  title = "Chuỗi bước hành động",
  stepMode = "all",
  onStepModeChange,
}: {
  steps: FlowStep[];
  onChange: (next: FlowStep[]) => void;
  depth?: number;
  title?: string;
  stepMode?: StepExecutionMode;
  onStepModeChange?: (next: StepExecutionMode) => void;
}) {
  const updateAt = (idx: number, nextStep: FlowStep) => {
    const copy = [...steps];
    copy[idx] = nextStep;
    onChange(copy);
  };

  const moveAt = (idx: number, delta: number) => {
    const t = idx + delta;
    if (t < 0 || t >= steps.length) return;
    const copy = [...steps];
    const [item] = copy.splice(idx, 1);
    copy.splice(t, 0, item);
    onChange(copy);
  };

  const removeAt = (idx: number) => {
    onChange(steps.filter((_, i) => i !== idx));
  };

  const addFromPalette = (paletteIdx: number) => {
    const item = STEP_PALETTE[paletteIdx];
    if (!item) return;
    onChange([...steps, item.create()]);
  };

  const isOrMode = stepMode === "choose_one";

  return (
    <div
      className={`space-y-2 ${
        depth > 0 ? "border-l-2 border-amber-500/40 pl-3" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-black text-amber-200">
            {title} ({steps.length} {isOrMode ? "hạng mục" : "bước"})
          </span>
          {onStepModeChange && (
            <div className="inline-flex rounded-lg border border-stone-700 bg-black/60 p-0.5 text-[10.5px] font-bold">
              <button
                type="button"
                onClick={() => onStepModeChange("all")}
                className={`rounded px-2 py-0.5 transition-colors ${
                  !isOrMode
                    ? "bg-emerald-500/30 text-emerald-200"
                    : "text-stone-400 hover:text-stone-200"
                }`}
                title="Chạy lần lượt tất cả các bước hợp lệ (AND)"
              >
                Chạy tất cả (AND)
              </button>
              <button
                type="button"
                onClick={() => onStepModeChange("choose_one")}
                className={`rounded px-2 py-0.5 transition-colors ${
                  isOrMode
                    ? "bg-amber-500/35 text-amber-100"
                    : "text-stone-400 hover:text-stone-200"
                }`}
                title="Cho người chơi chọn 1 trong các bước thỏa điều kiện (OR — tự chạy nếu chỉ còn 1 bước hợp lệ)"
              >
                Chọn 1 bước (OR)
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {depth < 2 && (
            <>
              <button
                type="button"
                onClick={() =>
                  onChange([
                    ...steps,
                    {
                      op: "if_else",
                      conditions: [{ kind: "event_has_limbo_cards" }],
                      conditionLogic: "all",
                      thenSteps: [{ op: "obtain_damage_cards" }],
                      elseSteps: [
                        { op: "draw", target: "self", amount: { source: "const", value: 1 } },
                      ],
                    },
                  ])
                }
                className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2 py-1 text-[10.5px] font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                + NẾU / THÌ
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange([
                    ...steps,
                    {
                      op: "choose_option",
                      chooser: "self",
                      message: "Chọn 1 hạng mục:",
                      options: [
                        {
                          id: "opt1",
                          label: "Hạng mục 1: Rút 1 lá",
                          steps: [{ op: "draw", target: "self", amount: { source: "const", value: 1 } }],
                        },
                        {
                          id: "opt2",
                          label: "Hạng mục 2: Hồi 1 sinh lực",
                          steps: [{ op: "recover_hp", target: "self", amount: { source: "const", value: 1 } }],
                        },
                      ],
                    },
                  ])
                }
                className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/25"
              >
                + Chọn 1 (OR)
              </button>
            </>
          )}
          <select
            value=""
            onChange={(e) => {
              if (e.target.value !== "") {
                addFromPalette(Number(e.target.value));
              }
            }}
            className="rounded-lg border border-emerald-400/60 bg-emerald-950/60 px-2.5 py-1 text-[11px] font-bold text-emerald-200 focus:border-emerald-300 focus:outline-none"
          >
            <option value="">+ Thêm bước hành động...</option>
            {STEP_PALETTE.map((p, idx) => (
              <option key={p.label} value={idx}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isOrMode && steps.length > 0 && (
        <p className="rounded-lg border border-amber-400/30 bg-amber-950/20 px-2.5 py-1.5 text-[10.5px] text-amber-200/90">
          Chế độ <strong>OR (Chọn 1 hạng mục)</strong>: Khi kích hoạt, game lọc các hạng mục đủ{" "}
          <em>Điều kiện riêng</em> — còn ≥ 2 hạng mục thì hỏi người chơi chọn, còn đúng 1 hạng mục thì{" "}
          <strong>tự động thực hiện luôn</strong>!
        </p>
      )}

      {steps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-700/70 bg-[#181c24] px-3 py-2.5 text-xs italic text-slate-400">
          Chưa có bước hành động nào — chọn từ danh sách &ldquo;+ Thêm bước hành động&rdquo; ở trên.
        </div>
      ) : (
        steps.map((step, idx) => (
          <div
            key={idx}
            className={`space-y-2.5 rounded-xl border bg-[#212631] p-3 text-xs ${
              isOrMode ? "border-amber-400/35" : "border-slate-700/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`font-black ${
                    isOrMode ? "text-amber-300" : "text-emerald-300"
                  }`}
                >
                  {isOrMode ? `Hạng mục ${idx + 1}` : `Bước ${idx + 1}`} ·{" "}
                  <span className="font-mono text-amber-200">{step.op}</span>
                </span>
                {isOrMode && (
                  <input
                    value={step.optionLabel ?? ""}
                    onChange={(e) =>
                      updateAt(idx, {
                        ...step,
                        optionLabel: e.target.value || undefined,
                      })
                    }
                    placeholder="Nhãn nút chọn (tùy chọn)..."
                    className="w-48 rounded border border-amber-500/40 bg-stone-900 px-2 py-0.5 text-[10.5px] text-amber-100 placeholder:text-stone-500"
                  />
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (step.when && step.when.length > 0) {
                      updateAt(idx, {
                        ...step,
                        when: undefined,
                        whenLogic: undefined,
                      });
                    } else {
                      updateAt(idx, {
                        ...step,
                        when: [{ kind: "event_has_limbo_cards" }],
                        whenLogic: "all",
                      });
                    }
                  }}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                    step.when && step.when.length > 0
                      ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                      : "border-stone-700 bg-stone-900 text-stone-400 hover:border-cyan-400/50 hover:text-cyan-200"
                  }`}
                  title="Gắn điều kiện riêng cho hành động này (không thỏa chỉ bỏ qua bước này, không chặn kích hoạt skill)"
                >
                  {step.when && step.when.length > 0
                    ? `ĐK riêng (${step.when.length})`
                    : "+ ĐK riêng"}
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveAt(idx, -1)}
                  className="rounded bg-stone-800 p-1 text-stone-300 disabled:opacity-30"
                  title="Đẩy lên"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === steps.length - 1}
                  onClick={() => moveAt(idx, 1)}
                  className="rounded bg-stone-800 p-1 text-stone-300 disabled:opacity-30"
                  title="Đẩy xuống"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => removeAt(idx)}
                  className="rounded bg-red-950/60 p-1 text-red-300 hover:bg-red-900/60"
                  title="Xóa bước"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Optional Per-Step Condition Guard */}
            {step.when && step.when.length > 0 && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/15 p-2">
                <ConditionListEditor
                  label="Điều kiện riêng của bước này (không thỏa sẽ bỏ qua bước này)"
                  conditions={step.when}
                  logic={step.whenLogic ?? "all"}
                  onLogicChange={(whenLogic) =>
                    updateAt(idx, { ...step, whenLogic })
                  }
                  onChange={(when) =>
                    updateAt(idx, {
                      ...step,
                      when: when.length > 0 ? when : undefined,
                    })
                  }
                />
              </div>
            )}

            {/* Step-specific controls */}
            {(step.op === "draw" ||
              step.op === "recover_hp" ||
              step.op === "lose_hp" ||
              step.op === "discard_cards") && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-stone-400">Đối tượng:</span>
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, {
                      ...step,
                      target: e.target.value as TargetSelector,
                    })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <span className="text-stone-400">Số lượng:</span>
                <DynamicNumberEditor
                  value={step.amount}
                  onChange={(amount) => updateAt(idx, { ...step, amount })}
                />
                {step.op === "draw" && (
                  <label className="inline-flex items-center gap-1 text-stone-300">
                    <input
                      type="checkbox"
                      checked={Boolean(step.fromBottom)}
                      onChange={(e) =>
                        updateAt(idx, {
                          ...step,
                          fromBottom: e.target.checked || undefined,
                        })
                      }
                      className="accent-amber-400"
                    />
                    Rút đáy
                  </label>
                )}
                {step.op === "discard_cards" && (
                  <label className="inline-flex items-center gap-1 text-stone-300">
                    <input
                      type="checkbox"
                      checked={Boolean(step.all)}
                      onChange={(e) =>
                        updateAt(idx, { ...step, all: e.target.checked || undefined })
                      }
                      className="accent-amber-400"
                    />
                    Bỏ tất cả tay
                  </label>
                )}
              </div>
            )}

            {step.op === "deal_damage" && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-stone-400">Mục tiêu:</span>
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, { ...step, target: e.target.value as TargetSelector })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <span className="text-stone-400">Lượng:</span>
                <DynamicNumberEditor
                  value={step.amount}
                  onChange={(amount) => updateAt(idx, { ...step, amount })}
                />
                <select
                  value={step.element ?? "normal"}
                  onChange={(e) =>
                    updateAt(idx, {
                      ...step,
                      element: e.target.value as "normal" | "fire" | "thunder",
                    })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  <option value="normal">ST Thường</option>
                  <option value="fire">ST Hỏa</option>
                  <option value="thunder">ST Lôi</option>
                </select>
              </div>
            )}

            {step.op === "modify_damage" && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={Boolean(step.prevent)}
                    onChange={(e) =>
                      updateAt(idx, { ...step, prevent: e.target.checked || undefined })
                    }
                    className="accent-amber-400"
                  />
                  Chặn toàn bộ Sát thương
                </label>
                {!step.prevent && (
                  <input
                    type="number"
                    value={step.delta ?? 1}
                    onChange={(e) =>
                      updateAt(idx, { ...step, delta: Number(e.target.value) || 0 })
                    }
                    className="w-16 rounded border border-stone-700 bg-stone-900 px-2 py-1"
                  />
                )}
              </div>
            )}

            {step.op === "distribute_cards" && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-stone-400">Nguồn bài chia:</span>
                <select
                  value={step.source}
                  onChange={(e) =>
                    updateAt(idx, { ...step, source: e.target.value as "drawn" | "hand" })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  <option value="drawn">Lá vừa rút ở bước trước ($drawn)</option>
                  <option value="hand">Toàn bộ bài trên tay</option>
                </select>
              </div>
            )}

            {(step.op === "start_judge" ||
              step.op === "start_pindian" ||
              step.op === "flip_over" ||
              step.op === "grant_extra_turn" ||
              step.op === "swap_hands" ||
              step.op === "steal_random_hand" ||
              step.op === "disable_skills") && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-stone-400">Đối tượng:</span>
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, {
                      ...step,
                      target: e.target.value as TargetSelector,
                    } as FlowStep)
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {step.op === "start_scry" && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-stone-400">Số lá Quan Tinh:</span>
                <DynamicNumberEditor
                  value={step.amount}
                  onChange={(amount) => updateAt(idx, { ...step, amount })}
                />
              </div>
            )}

            {step.op === "skip_phase" && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, { ...step, target: e.target.value as TargetSelector })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <select
                  value={step.phase}
                  onChange={(e) =>
                    updateAt(idx, {
                      ...step,
                      phase: e.target.value as "judge" | "draw" | "play" | "discard",
                    })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  <option value="judge">Giai đoạn Phán xét</option>
                  <option value="draw">Giai đoạn Rút bài</option>
                  <option value="play">Giai đoạn Ra bài</option>
                  <option value="discard">Giai đoạn Bỏ bài</option>
                </select>
              </div>
            )}

            {step.op === "pick_target" && (
              <TargetFilterEditor
                compact
                value={step.targetSpec}
                legacyFallback={step.filter}
                onChange={(targetSpec) =>
                  updateAt(idx, {
                    ...step,
                    targetSpec,
                    minTargets: targetSpec.minTargets ?? 1,
                    maxTargets: targetSpec.maxTargets ?? 1,
                  })
                }
              />
            )}

            {(step.op === "draw_up_to" || step.op === "recast_cards") && (
              <div className="flex flex-wrap items-center gap-2">
                {step.op === "draw_up_to" && (
                  <>
                    <span className="text-slate-400">Đối tượng:</span>
                    <select
                      value={step.target}
                      onChange={(e) =>
                        updateAt(idx, {
                          ...step,
                          target: e.target.value as TargetSelector,
                        })
                      }
                      className="rounded-lg border border-slate-600/60 bg-[#151820] px-2 py-1 text-slate-100"
                    >
                      {TARGET_OPTIONS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                <span className="text-slate-400">
                  {step.op === "draw_up_to" ? "Rút cho đến khi đủ:" : "Số lá trọng chú:"}
                </span>
                <DynamicNumberEditor
                  value={step.amount}
                  onChange={(amount) => updateAt(idx, { ...step, amount })}
                />
              </div>
            )}

            {(step.op === "steal_equip" || step.op === "discard_zone_card") && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-400">Đối tượng:</span>
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, {
                      ...step,
                      target: e.target.value as TargetSelector,
                    } as FlowStep)
                  }
                  className="rounded-lg border border-slate-600/60 bg-[#151820] px-2 py-1 text-slate-100"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {step.op === "discard_zone_card" && (
                  <select
                    value={step.zone ?? "any"}
                    onChange={(e) =>
                      updateAt(idx, {
                        ...step,
                        zone: e.target.value as "any" | "hand" | "equip",
                      })
                    }
                    className="rounded-lg border border-slate-600/60 bg-[#151820] px-2 py-1 text-slate-100"
                  >
                    <option value="any">Tay hoặc Trang bị</option>
                    <option value="hand">Chỉ bài trên tay</option>
                    <option value="equip">Chỉ khu Trang bị</option>
                  </select>
                )}
              </div>
            )}

            {step.op === "gain_marker" && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-400">Người nhận:</span>
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, {
                      ...step,
                      target: e.target.value as TargetSelector,
                    })
                  }
                  className="rounded-lg border border-slate-600/60 bg-[#151820] px-2 py-1 text-slate-100"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <select
                  value={step.marker}
                  onChange={(e) =>
                    updateAt(idx, {
                      ...step,
                      marker: e.target.value as "am_duong_ngu" | "chau_lien" | "tien_phong",
                    })
                  }
                  className="rounded-lg border border-slate-600/60 bg-[#151820] px-2 py-1 text-slate-100"
                >
                  <option value="chau_lien">Tiêu ký [Châu Liên]</option>
                  <option value="am_duong_ngu">Tiêu ký [Âm Dương Ngư]</option>
                  <option value="tien_phong">Tiêu ký [Tiên Phong]</option>
                </select>
              </div>
            )}

            {step.op === "virtual_use" && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-stone-400">Lá ảo:</span>
                <select
                  value={step.asKind}
                  onChange={(e) => updateAt(idx, { ...step, asKind: e.target.value })}
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  {Object.values(CARD_DEFINITIONS).map((c) => (
                    <option key={c.kind} value={c.kind}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <span className="text-stone-400">Mục tiêu:</span>
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, { ...step, target: e.target.value as TargetSelector })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {step.op === "add_mark" && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={step.target}
                  onChange={(e) =>
                    updateAt(idx, { ...step, target: e.target.value as TargetSelector })
                  }
                  className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input
                  value={step.mark}
                  onChange={(e) => updateAt(idx, { ...step, mark: e.target.value })}
                  placeholder="tên tiêu ký"
                  className="w-28 rounded border border-stone-700 bg-stone-900 px-2 py-1 font-mono"
                />
                <input
                  type="number"
                  value={step.amount}
                  onChange={(e) =>
                    updateAt(idx, { ...step, amount: Number(e.target.value) || 1 })
                  }
                  className="w-16 rounded border border-stone-700 bg-stone-900 px-2 py-1"
                />
              </div>
            )}

            {step.op === "if_else" && depth < 3 && (
              <div className="space-y-3 pt-1">
                <ConditionListEditor
                  label="NẾU thỏa điều kiện"
                  conditions={step.conditions}
                  logic={step.conditionLogic ?? "all"}
                  onLogicChange={(conditionLogic) =>
                    updateAt(idx, { ...step, conditionLogic })
                  }
                  onChange={(conditions) => updateAt(idx, { ...step, conditions })}
                />
                <FlowStepBuilder
                  title="→ THÌ thực hiện"
                  steps={step.thenSteps}
                  depth={depth + 1}
                  onChange={(thenSteps) => updateAt(idx, { ...step, thenSteps })}
                />
                <FlowStepBuilder
                  title="→ NGƯỢC LẠI (tùy chọn)"
                  steps={step.elseSteps ?? []}
                  depth={depth + 1}
                  onChange={(elseSteps) => updateAt(idx, { ...step, elseSteps })}
                />
              </div>
            )}

            {step.op === "choose_option" && depth < 2 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-stone-400">Người chọn:</span>
                  <select
                    value={step.chooser}
                    onChange={(e) =>
                      updateAt(idx, {
                        ...step,
                        chooser: e.target.value as Extract<FlowStep, { op: "choose_option" }>["chooser"],
                      })
                    }
                    className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                  >
                    <option value="self">Bản thân</option>
                    <option value="chosen_target">Mục tiêu đã chọn</option>
                    <option value="event_source">Nguồn Sát thương</option>
                    <option value="event_target">Mục tiêu sự kiện</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      updateAt(idx, {
                        ...step,
                        options: [
                          ...step.options,
                          {
                            id: `opt_${step.options.length + 1}`,
                            label: `Hạng mục ${step.options.length + 1}`,
                            steps: [],
                          },
                        ],
                      })
                    }
                    className="rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-200"
                  >
                    + Thêm hạng mục
                  </button>
                </div>
                {step.options.map((opt, oIdx) => (
                  <div
                    key={opt.id}
                    className="space-y-2 rounded border border-amber-500/20 bg-black/35 p-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={opt.label}
                        onChange={(e) => {
                          const nextOpts = [...step.options];
                          nextOpts[oIdx] = { ...opt, label: e.target.value };
                          updateAt(idx, { ...step, options: nextOpts });
                        }}
                        className="flex-1 rounded border border-stone-700 bg-stone-900 px-2 py-1 font-bold text-amber-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextOpts = [...step.options];
                          if (opt.conditions && opt.conditions.length > 0) {
                            nextOpts[oIdx] = {
                              ...opt,
                              conditions: undefined,
                              conditionLogic: undefined,
                            };
                          } else {
                            nextOpts[oIdx] = {
                              ...opt,
                              conditions: [{ kind: "event_has_limbo_cards" }],
                              conditionLogic: "all",
                            };
                          }
                          updateAt(idx, { ...step, options: nextOpts });
                        }}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                          opt.conditions && opt.conditions.length > 0
                            ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                            : "border-stone-700 bg-stone-900 text-stone-400 hover:text-cyan-200"
                        }`}
                      >
                        {opt.conditions && opt.conditions.length > 0
                          ? `ĐK bật (${opt.conditions.length})`
                          : "+ ĐK bật mục"}
                      </button>
                      {step.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateAt(idx, {
                              ...step,
                              options: step.options.filter((_, i) => i !== oIdx),
                            })
                          }
                          className="text-red-400"
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                    {opt.conditions && opt.conditions.length > 0 && (
                      <div className="rounded border border-cyan-500/25 bg-cyan-950/15 p-1.5">
                        <ConditionListEditor
                          label="Điều kiện hiển thị hạng mục này"
                          conditions={opt.conditions}
                          logic={opt.conditionLogic ?? "all"}
                          onLogicChange={(conditionLogic) => {
                            const nextOpts = [...step.options];
                            nextOpts[oIdx] = { ...opt, conditionLogic };
                            updateAt(idx, { ...step, options: nextOpts });
                          }}
                          onChange={(conditions) => {
                            const nextOpts = [...step.options];
                            nextOpts[oIdx] = {
                              ...opt,
                              conditions: conditions.length > 0 ? conditions : undefined,
                            };
                            updateAt(idx, { ...step, options: nextOpts });
                          }}
                        />
                      </div>
                    )}
                    <FlowStepBuilder
                      title={`Hành động của "${opt.label}"`}
                      steps={opt.steps}
                      depth={depth + 1}
                      onChange={(optSteps) => {
                        const nextOpts = [...step.options];
                        nextOpts[oIdx] = { ...opt, steps: optSteps };
                        updateAt(idx, { ...step, options: nextOpts });
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {step.op === "random_branch" && depth < 2 && (
              <div className="space-y-2 pt-1">
                {step.branches.map((br, bIdx) => (
                  <div
                    key={bIdx}
                    className="space-y-2 rounded border border-purple-500/25 bg-black/35 p-2"
                  >
                    <input
                      value={br.label}
                      onChange={(e) => {
                        const nextB = [...step.branches];
                        nextB[bIdx] = { ...br, label: e.target.value };
                        updateAt(idx, { ...step, branches: nextB });
                      }}
                      className="w-full rounded border border-stone-700 bg-stone-900 px-2 py-1 font-bold text-purple-200"
                    />
                    <FlowStepBuilder
                      title={`Nhánh ngẫu nhiên #${bIdx + 1}`}
                      steps={br.steps}
                      depth={depth + 1}
                      onChange={(bSteps) => {
                        const nextB = [...step.branches];
                        nextB[bIdx] = { ...br, steps: bSteps };
                        updateAt(idx, { ...step, branches: nextB });
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {step.op === "repeat_steps" && (
              <div className="space-y-2 rounded border border-emerald-500/35 bg-emerald-950/20 p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-300">Từ Bước (N):</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={step.fromStep}
                    onChange={(e) =>
                      updateAt(idx, {
                        ...step,
                        fromStep: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                  <span className="text-slate-300">+ Số bước thêm (X):</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={step.span}
                    onChange={(e) =>
                      updateAt(idx, {
                        ...step,
                        span: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-300">
                    🔁 Lặp Bước {step.fromStep} → Bước {step.fromStep + step.span}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(step.askConfirm)}
                      onChange={(e) =>
                        updateAt(idx, { ...step, askConfirm: e.target.checked })
                      }
                    />
                    Hỏi xác nhận trước khi lặp tiếp
                  </label>
                  <span className="text-slate-400">Giới hạn vòng:</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={step.maxIterations ?? 20}
                    onChange={(e) =>
                      updateAt(idx, {
                        ...step,
                        maxIterations: Math.max(
                          1,
                          Math.min(30, Number(e.target.value) || 20)
                        ),
                      })
                    }
                    className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </div>
                {step.askConfirm && (
                  <input
                    value={step.confirmMessage ?? ""}
                    onChange={(e) =>
                      updateAt(idx, { ...step, confirmMessage: e.target.value })
                    }
                    placeholder="Câu hỏi xác nhận (vd: Phán xét ra Đen! Tiếp tục Lạc Thần?)"
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                )}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
});
