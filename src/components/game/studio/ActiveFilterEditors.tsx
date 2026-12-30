"use client";

import React from "react";
import {
  describeTargetFilterVi,
  legacyTargetFilterToSpec,
  type ActiveCostSpec,
  type CardColor,
  type LegacyTargetFilter,
  type Suit,
  type TargetFilterSpec,
} from "@/game-engine";

const SELECT_CLS =
  "rounded-lg border border-slate-600/60 bg-[#151820] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400/70 focus:outline-none";

const INPUT_CLS =
  "rounded-lg border border-slate-600/60 bg-[#151820] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none";

/**
 * Calm, composable Target Filter Editor used by BOTH Active blocks AND pick_target steps!
 */
export const TargetFilterEditor = React.memo(function TargetFilterEditor({
  value,
  legacyFallback,
  onChange,
  compact = false,
}: {
  value?: TargetFilterSpec;
  legacyFallback?: LegacyTargetFilter;
  onChange: (next: TargetFilterSpec) => void;
  compact?: boolean;
}) {
  const spec: TargetFilterSpec = value ?? legacyTargetFilterToSpec(legacyFallback);
  const update = (patch: Partial<TargetFilterSpec>) => {
    const next: TargetFilterSpec = { ...spec, ...patch };
    if (next.scope === "none") {
      onChange({ scope: "none", minTargets: 0, maxTargets: 0 });
      return;
    }
    if (next.scope === "self") {
      onChange({ scope: "self", minTargets: 1, maxTargets: 1 });
      return;
    }
    const minT = Math.max(1, next.minTargets ?? 1);
    const maxT = Math.max(minT, next.maxTargets ?? minT);
    onChange({ ...next, minTargets: minT, maxTargets: maxT });
  };

  const summary = describeTargetFilterVi(spec);

  return (
    <div className="space-y-3 rounded-xl border border-slate-700/60 bg-[#1a1e26] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-200">
          Bộ lọc mục tiêu
        </span>
        {summary && (
          <span className="rounded-md bg-sky-500/12 px-2 py-0.5 text-[11px] font-medium text-sky-300">
            → Chọn {summary}
          </span>
        )}
      </div>

      {/* Row 1: Scope + Min/Max target count */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            Phạm vi đối tượng
          </label>
          <select
            value={spec.scope}
            onChange={(e) =>
              update({ scope: e.target.value as TargetFilterSpec["scope"] })
            }
            className={`${SELECT_CLS} w-full`}
          >
            <option value="none">Không cần chọn mục tiêu</option>
            <option value="other_alive">Người chơi khác còn sống</option>
            <option value="any_alive">Bất kỳ người sống (gồm bản thân)</option>
            <option value="self">Chỉ bản thân</option>
          </select>
        </div>

        {spec.scope !== "none" && spec.scope !== "self" && (
          <>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Số mục tiêu tối thiểu
              </label>
              <input
                type="number"
                min={1}
                max={6}
                value={spec.minTargets ?? 1}
                onChange={(e) => {
                  const n = Math.max(1, Number(e.target.value) || 1);
                  update({
                    minTargets: n,
                    maxTargets: Math.max(n, spec.maxTargets ?? n),
                  });
                }}
                className={`${INPUT_CLS} w-full`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Số mục tiêu tối đa
              </label>
              <input
                type="number"
                min={spec.minTargets ?? 1}
                max={8}
                value={spec.maxTargets ?? spec.minTargets ?? 1}
                onChange={(e) =>
                  update({
                    maxTargets: Math.max(
                      spec.minTargets ?? 1,
                      Number(e.target.value) || 1
                    ),
                  })
                }
                className={`${INPUT_CLS} w-full`}
              />
            </div>
          </>
        )}
      </div>

      {/* Row 2: Rich composable qualifiers (Gender, Range, HP, Faction, Cards, Status) */}
      {spec.scope !== "none" && spec.scope !== "self" && (
        <div
          className={`grid grid-cols-1 gap-2.5 pt-1 ${
            compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Giới tính
            </label>
            <select
              value={spec.gender ?? "any"}
              onChange={(e) =>
                update({
                  gender:
                    e.target.value === "any"
                      ? undefined
                      : (e.target.value as TargetFilterSpec["gender"]),
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Mọi giới tính</option>
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="same_as_self">Cùng giới tính với bạn</option>
              <option value="diff_from_self">Khác giới tính với bạn</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Cự ly &amp; Tầm đánh
            </label>
            <select
              value={spec.range ?? "any"}
              onChange={(e) =>
                update({
                  range:
                    e.target.value === "any"
                      ? undefined
                      : (e.target.value as TargetFilterSpec["range"]),
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Không giới hạn tầm</option>
              <option value="dist_lte_1">Trong cự ly ≤ 1 (Tầm 1)</option>
              <option value="dist_gt_1">Ngoài cự ly 1</option>
              <option value="in_attack_range">Trong phạm vi công kích</option>
              <option value="out_attack_range">Ngoài phạm vi công kích</option>
              <option value="target_can_reach_self">
                Bạn nằm trong tầm đánh của họ
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Sinh lực (HP)
            </label>
            <select
              value={spec.hp ?? "any"}
              onChange={(e) =>
                update({
                  hp:
                    e.target.value === "any"
                      ? undefined
                      : (e.target.value as TargetFilterSpec["hp"]),
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Mọi mức sinh lực</option>
              <option value="wounded">Đang bị thương (đã mất SL)</option>
              <option value="full_hp">Đầy sinh lực (chưa mất SL)</option>
              <option value="hp_gt_self">Sinh lực &gt; bản thân</option>
              <option value="hp_gte_self">Sinh lực ≥ bản thân</option>
              <option value="hp_lt_self">Sinh lực &lt; bản thân</option>
              <option value="hp_lte_self">Sinh lực ≤ bản thân</option>
              <option value="hp_highest">Sinh lực cao nhất bàn</option>
              <option value="hp_lowest">Sinh lực thấp nhất bàn</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Thế lực &amp; Trạng thái mở tướng
            </label>
            <select
              value={spec.faction ?? "any"}
              onChange={(e) =>
                update({
                  faction:
                    e.target.value === "any"
                      ? undefined
                      : (e.target.value as TargetFilterSpec["faction"]),
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Mọi thế lực</option>
              <option value="same_faction">Cùng thế lực với bạn</option>
              <option value="other_faction">Khác thế lực với bạn</option>
              <option value="unrevealed">Chưa mở tướng (Vô thế lực)</option>
              <option value="revealed_any">Đã mở ít nhất 1 tướng</option>
              <option value="revealed_both">Đã mở cả 2 tướng</option>
              <option value="careerist">Dã Tâm Gia</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Bài &amp; Khu Trang Bị
            </label>
            <select
              value={spec.cards ?? "any"}
              onChange={(e) =>
                update({
                  cards:
                    e.target.value === "any"
                      ? undefined
                      : (e.target.value as TargetFilterSpec["cards"]),
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Không yêu cầu bài</option>
              <option value="has_hand">Có bài trên tay</option>
              <option value="no_hand">Không có bài trên tay</option>
              <option value="has_any_card">Có bài (tay hoặc Trang bị)</option>
              <option value="has_equip">Có ít nhất 1 Trang bị</option>
              <option value="has_empty_equip">Có ô Trang bị trống</option>
              <option value="hand_gt_self">Nhiều bài tay hơn bạn</option>
              <option value="hand_lt_self">Ít bài tay hơn bạn</option>
              <option value="hand_highest">Nhiều bài tay nhất bàn</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Trạng thái / Tiêu ký
            </label>
            <div className="flex gap-1.5">
              <select
                value={spec.status ?? "any"}
                onChange={(e) =>
                  update({
                    status:
                      e.target.value === "any"
                        ? undefined
                        : (e.target.value as TargetFilterSpec["status"]),
                  })
                }
                className={`${SELECT_CLS} min-w-0 flex-1`}
              >
                <option value="any">Mọi trạng thái</option>
                <option value="chained">Đang nối xích</option>
                <option value="unchained">Chưa nối xích</option>
                <option value="flipped">Đang chồng tướng</option>
                <option value="not_flipped">Đang ngửa mặt</option>
              </select>
              <input
                value={spec.hasMark ?? ""}
                onChange={(e) =>
                  update({ hasMark: e.target.value.trim() || undefined })
                }
                placeholder="Tiêu ký..."
                title="Chỉ chọn người có tiêu ký này (vd: bao_le)"
                className={`${INPUT_CLS} w-24 font-mono`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

/**
 * Calm, Universal Active Skill Cost Editor (Cards + HP + Flip + Chain + Hide + Mark)
 */
export const ActiveCostEditor = React.memo(function ActiveCostEditor({
  cost,
  legacyDiscardCount,
  onChange,
}: {
  cost?: ActiveCostSpec;
  legacyDiscardCount: number;
  onChange: (nextCost: ActiveCostSpec, syncedDiscardCount: number) => void;
}) {
  const c: ActiveCostSpec = cost ?? {
    cardAction: "discard",
    zones: ["hand"],
    minCards: legacyDiscardCount,
    maxCards: legacyDiscardCount,
  };

  const minC = c.allHand ? 1 : (c.minCards ?? legacyDiscardCount ?? 0);
  const maxC = c.allHand ? 1 : Math.max(minC, c.maxCards ?? minC);
  const usesCards = Boolean(c.allHand) || minC > 0 || maxC > 0;
  const zones = c.zones && c.zones.length > 0 ? c.zones : ["hand"];
  const zoneMode =
    zones.includes("hand") && zones.includes("equip")
      ? "both"
      : zones.includes("equip")
        ? "equip"
        : "hand";

  const update = (patch: Partial<ActiveCostSpec>) => {
    const next: ActiveCostSpec = { ...c, ...patch };
    const synced = next.allHand ? 1 : Math.max(0, next.minCards ?? 0);
    onChange(next, synced);
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-700/60 bg-[#1a1e26] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-200">
          Chi phí kích hoạt (Bài &amp; Phi bài — có thể kết hợp nhiều loại)
        </span>
        <span className="text-[11px] text-slate-400">
          Bỏ bài / Giao bài / Trưng bày / Mất sinh lực / Lật mặt / Tiêu ký...
        </span>
      </div>

      {/* Card Cost Row */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            Thao tác với bài
          </label>
          <select
            value={usesCards ? (c.cardAction ?? "discard") : "none"}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "none") {
                update({
                  cardAction: "discard",
                  minCards: 0,
                  maxCards: 0,
                  allHand: undefined,
                });
              } else {
                update({
                  cardAction: v as ActiveCostSpec["cardAction"],
                  minCards: Math.max(1, minC),
                  maxCards: Math.max(1, maxC),
                });
              }
            }}
            className={`${SELECT_CLS} w-full`}
          >
            <option value="none">Không tốn lá bài</option>
            <option value="discard">Bỏ bài</option>
            <option value="give_to_target">Giao bài cho mục tiêu</option>
            <option value="show">Trưng bày bài (không mất)</option>
            <option value="put_on_general">Đặt bài lên Võ Tướng</option>
            <option value="recast">Trọng chú (bỏ &amp; rút lại)</option>
          </select>
        </div>

        {usesCards && (
          <>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Số lá (Tối thiểu – Tối đa)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={10}
                  disabled={Boolean(c.allHand)}
                  value={minC}
                  onChange={(e) => {
                    const n = Math.max(1, Number(e.target.value) || 1);
                    update({ minCards: n, maxCards: Math.max(n, maxC) });
                  }}
                  className={`${INPUT_CLS} w-16 disabled:opacity-40`}
                />
                <span className="text-slate-500">–</span>
                <input
                  type="number"
                  min={minC}
                  max={10}
                  disabled={Boolean(c.allHand)}
                  value={maxC}
                  onChange={(e) =>
                    update({
                      maxCards: Math.max(minC, Number(e.target.value) || minC),
                    })
                  }
                  className={`${INPUT_CLS} w-16 disabled:opacity-40`}
                />
                <label className="ml-1 inline-flex cursor-pointer items-center gap-1 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(c.allHand)}
                    onChange={(e) =>
                      update({ allHand: e.target.checked || undefined })
                    }
                    className="accent-amber-400"
                  />
                  Hết tay
                </label>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Vùng chọn bài
              </label>
              <select
                value={zoneMode}
                onChange={(e) => {
                  const v = e.target.value;
                  update({
                    zones:
                      v === "both"
                        ? ["hand", "equip"]
                        : v === "equip"
                          ? ["equip"]
                          : ["hand"],
                  });
                }}
                className={`${SELECT_CLS} w-full`}
              >
                <option value="hand">Chỉ bài trên tay</option>
                <option value="equip">Chỉ khu Trang Bị</option>
                <option value="both">Tay hoặc Trang Bị</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Loại bài yêu cầu
              </label>
              <select
                value={c.cardCategory ?? "any"}
                onChange={(e) =>
                  update({
                    cardCategory:
                      e.target.value === "any"
                        ? undefined
                        : (e.target.value as ActiveCostSpec["cardCategory"]),
                  })
                }
                className={`${SELECT_CLS} w-full`}
              >
                <option value="any">Mọi loại bài</option>
                <option value="basic">Bài Cơ Bản</option>
                <option value="scroll">Bài Cẩm Nang</option>
                <option value="equipment">Bài Trang Bị</option>
                <option value="weapon">Chỉ Vũ Khí</option>
                <option value="slash">Chỉ lá [Sát]</option>
              </select>
            </div>
          </>
        )}
      </div>

      {/* Secondary Card Filters (Color, Suit, Multi-card rule, Pile name) */}
      {usesCards && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Màu bài
            </label>
            <select
              value={c.color ?? "any"}
              onChange={(e) =>
                update({
                  color:
                    e.target.value === "any"
                      ? undefined
                      : (e.target.value as CardColor),
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Mọi màu</option>
              <option value="red">Màu Đỏ (♥ ♦)</option>
              <option value="black">Màu Đen (♠ ♣)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Chất bài cụ thể
            </label>
            <select
              value={c.suits?.[0] ?? "any"}
              onChange={(e) =>
                update({
                  suits:
                    e.target.value === "any"
                      ? undefined
                      : [e.target.value as Suit],
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Mọi chất</option>
              <option value="spade">♠ Bích</option>
              <option value="heart">♥ Cơ</option>
              <option value="club">♣ Tép</option>
              <option value="diamond">♦ Rô</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Quy tắc nhiều lá (khi ≥ 2 lá)
            </label>
            <select
              value={c.multiCardRule ?? "any"}
              onChange={(e) =>
                update({
                  multiCardRule:
                    e.target.value === "any"
                      ? undefined
                      : (e.target.value as ActiveCostSpec["multiCardRule"]),
                })
              }
              className={`${SELECT_CLS} w-full`}
            >
              <option value="any">Không ràng buộc</option>
              <option value="same_suit">Phải cùng chất</option>
              <option value="diff_suit">Phải khác chất nhau</option>
              <option value="same_color">Phải cùng màu</option>
              <option value="diff_color">Phải khác màu nhau</option>
            </select>
          </div>

          {c.cardAction === "put_on_general" && (
            <div className="sm:col-span-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-400">Tên kho trên tướng:</span>
              <input
                value={c.pileLabel ?? ""}
                onChange={(e) =>
                  update({
                    pileLabel: e.target.value,
                    pileKey: e.target.value
                      .normalize("NFD")
                      .replace(/[\u0300-\u036f]/g, "")
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "_"),
                  })
                }
                placeholder="vd: Điền, Tuyệt, Mộc..."
                className={`${INPUT_CLS} w-44`}
              />
            </div>
          )}
        </div>
      )}

      {/* Non-Card Costs Row (HP, MaxHP, Flip, Chain, Hide General, Spend Mark) */}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-700/50 pt-2.5 text-xs">
        <span className="text-[11px] font-semibold text-slate-400">
          Chi phí bổ sung:
        </span>

        <label className="inline-flex items-center gap-1.5 text-slate-300">
          <span>Mất SL:</span>
          <input
            type="number"
            min={0}
            max={5}
            value={c.loseHp ?? 0}
            onChange={(e) => {
              const n = Math.max(0, Number(e.target.value) || 0);
              update({ loseHp: n > 0 ? n : undefined });
            }}
            className={`${INPUT_CLS} w-14 py-1 text-center`}
          />
        </label>

        <label className="inline-flex items-center gap-1.5 text-slate-300">
          <span>Giảm Max SL:</span>
          <input
            type="number"
            min={0}
            max={3}
            value={c.loseMaxHp ?? 0}
            onChange={(e) => {
              const n = Math.max(0, Number(e.target.value) || 0);
              update({ loseMaxHp: n > 0 ? n : undefined });
            }}
            className={`${INPUT_CLS} w-14 py-1 text-center`}
          />
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#151820] px-2.5 py-1 text-slate-200 hover:border-slate-500">
          <input
            type="checkbox"
            checked={Boolean(c.flipOver)}
            onChange={(e) => update({ flipOver: e.target.checked || undefined })}
            className="accent-amber-400"
          />
          Đặt chồng tướng
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#151820] px-2.5 py-1 text-slate-200 hover:border-slate-500">
          <input
            type="checkbox"
            checked={Boolean(c.chainSelf)}
            onChange={(e) =>
              update({ chainSelf: e.target.checked || undefined })
            }
            className="accent-amber-400"
          />
          Nối xích bản thân
        </label>

        <select
          value={c.hideGeneral ?? "none"}
          onChange={(e) =>
            update({
              hideGeneral:
                e.target.value === "none"
                  ? undefined
                  : (e.target.value as "primary" | "deputy"),
            })
          }
          className={`${SELECT_CLS} py-1`}
        >
          <option value="none">Không úp tướng</option>
          <option value="primary">Úp Chủ tướng</option>
          <option value="deputy">Úp Phó tướng</option>
        </select>

        <div className="inline-flex items-center gap-1">
          <span className="text-[11px] text-slate-400">Bỏ tiêu ký:</span>
          <input
            value={c.spendMark?.mark ?? ""}
            onChange={(e) => {
              const mark = e.target.value.trim();
              update({
                spendMark: mark
                  ? { mark, amount: c.spendMark?.amount ?? 1 }
                  : undefined,
              });
            }}
            placeholder="tên tiêu ký"
            className={`${INPUT_CLS} w-24 py-1 font-mono`}
          />
        </div>
      </div>
    </div>
  );
});
