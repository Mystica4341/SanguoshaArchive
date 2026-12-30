"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Code2,
  Download,
  Loader2,
  Play,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  ALL_STUDIO_SKILL_TAGS,
  CARD_DEFINITIONS,
  CORE_ENFORCED_SKILL_TAGS,
  QC_2026_SKILL_TEMPLATES,
  convertLegacyDslToFlowV2,
  describeFlowSkillVietnamese,
  type FlowSkillSpecV2,
  type FlowStep,
  type TriggerTiming,
} from "@/game-engine";
import type { StudioSkillRecord } from "@/lib/game-studio/types";
import type { ArchiveGeneralSummary } from "./GeneralsTab";
import { ConditionListEditor, FlowStepBuilder } from "./FlowStepBuilder";
import { ActiveCostEditor, TargetFilterEditor } from "./ActiveFilterEditors";

interface SkillsTabProps {
  skills: StudioSkillRecord[];
  archiveGenerals?: ArchiveGeneralSummary[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

/**
 * Lightweight zero-dependency heuristic parser that drafts a starter FlowSkillSpecV2
 * from a Vietnamese Sanguosha skill description imported from Archive!
 */
function suggestFlowFromArchiveText(
  id: string,
  name: string,
  description: string,
  tags: string[],
  frequency: string | null
): FlowSkillSpecV2 {
  const txt = `${frequency ?? ""} ${description}`;
  const lower = txt.toLowerCase();
  const base: FlowSkillSpecV2 = {
    version: 2,
    id,
    name,
    description,
    tags: [...tags],
    frequency,
    compulsory: tags.includes("Tỏa Định Kỹ") || tags.includes("Giác Tỉnh Kỹ"),
  };

  // Detect simple ViewAs ("[Sát]", "[Thiểm]", "[Đào]")
  if (/xem\s+.*như\s+\[(sát|thiểm|đào|quá hà)/i.test(lower)) {
    const asKind = lower.includes("[thiểm]")
      ? "dodge"
      : lower.includes("[đào]")
        ? "peach"
        : lower.includes("[quá hà")
          ? "dismantle"
          : "slash_normal";
    const color = /màu đỏ/i.test(lower)
      ? "red"
      : /màu đen/i.test(lower)
        ? "black"
        : undefined;
    base.viewAs = [
      {
        asKind,
        usages:
          asKind === "dodge"
            ? ["respond_dodge"]
            : asKind === "peach"
              ? ["respond_dying"]
              : ["play_phase", "respond_slash"],
        cardCount: 1,
        filter: { color, zones: ["hand"] },
      },
    ];
    return base;
  }

  // Extract common action steps from description text
  const steps: FlowStep[] = [];

  const drawMatch = lower.match(/rút\s+(?:thêm\s+)?(\d+)\s+lá/);
  if (drawMatch) {
    steps.push({
      op: "draw",
      target: /họ\s+rút|mục tiêu\s+rút|người đó\s+rút/i.test(lower)
        ? "chosen_target"
        : "self",
      amount: { source: "const", value: Math.max(1, Number(drawMatch[1]) || 1) },
    });
  }
  const healMatch = lower.match(/hồi\s+(?:phục\s+)?(\d+)\s+(?:điểm\s+)?sinh lực/);
  if (healMatch) {
    steps.push({
      op: "recover_hp",
      target: /họ\s+.*hồi|mục tiêu\s+.*hồi/i.test(lower) ? "chosen_target" : "self",
      amount: { source: "const", value: Math.max(1, Number(healMatch[1]) || 1) },
    });
  }
  const dmgMatch = lower.match(/gây\s+(\d+)\s+(?:điểm\s+)?sát thương/);
  if (dmgMatch) {
    steps.push({
      op: "deal_damage",
      source: "self",
      target: "chosen_target",
      amount: { source: "const", value: Math.max(1, Number(dmgMatch[1]) || 1) },
      element: /sát thương hỏa/i.test(lower)
        ? "fire"
        : /sát thương lôi/i.test(lower)
          ? "thunder"
          : "normal",
    });
  }
  if (/phán xét/i.test(lower)) {
    steps.push({ op: "start_judge", target: "self", reason: name });
  }
  if (/đấu điểm/i.test(lower)) {
    steps.push({ op: "start_pindian", target: "chosen_target", reason: name });
  }
  if (steps.length === 0) {
    steps.push({ op: "draw", target: "self", amount: { source: "const", value: 1 } });
  }

  // Detect Active Play Phase skill
  if (/giai đoạn ra bài/i.test(lower) && !/đầu giai đoạn ra bài/i.test(lower)) {
    const discMatch = lower.match(/bỏ\s+(?:đi\s+)?(\d+)\s+lá/);
    const loseHpMatch = lower.match(/tự\s*mất\s+(\d+)\s+sinh lực/);
    const discardCount = discMatch ? Math.max(0, Number(discMatch[1]) || 0) : 0;
    const gender = /nam/i.test(lower)
      ? ("male" as const)
      : /nữ/i.test(lower)
        ? ("female" as const)
        : undefined;
    const hp = /bị thương|đã mất sinh lực/i.test(lower)
      ? ("wounded" as const)
      : undefined;
    const range = /trong phạm vi công kích/i.test(lower)
      ? ("in_attack_range" as const)
      : /cự ly\s*(?:≤|<=|là)?\s*1|tầm\s*1/i.test(lower)
        ? ("dist_lte_1" as const)
        : undefined;
    const needsOther = /người chơi khác|mục tiêu|đấu điểm/i.test(lower);

    base.active = {
      maxUsesPerPlayPhase: 1,
      discardCount,
      cost: {
        cardAction: /giao\s+.*lá/i.test(lower) ? "give_to_target" : "discard",
        zones: /trang bị/i.test(lower) ? ["hand", "equip"] : ["hand"],
        minCards: discardCount,
        maxCards: discardCount,
        color: /màu đỏ/i.test(lower)
          ? "red"
          : /màu đen/i.test(lower)
            ? "black"
            : undefined,
        loseHp: loseHpMatch ? Number(loseHpMatch[1]) : undefined,
      },
      targetFilter: needsOther ? "other_alive" : "none",
      targetSpec: needsOther
        ? {
            scope: "other_alive",
            minTargets: 1,
            maxTargets: 1,
            gender,
            hp,
            range,
          }
        : { scope: "none", minTargets: 0, maxTargets: 0 },
      steps,
    };
    return base;
  }

  // Otherwise detect Trigger timing
  let timing: TriggerTiming = "phase_finish";
  let condKind: "is_event_owner" | "is_event_target" | "is_damage_source" = "is_event_owner";
  const perDamagePoint = /1\s*(điểm\s*)?sát thương/i.test(lower);
  if (/sau khi bạn chịu sát thương|khi bạn chịu sát thương|sau khi nhận sát thương|khi bạn nhận.*sát thương/i.test(lower)) {
    timing = "after_damage_taken";
    condKind = "is_event_target";
  } else if (/khi bạn gây.*sát thương|sau khi bạn gây.*sát thương/i.test(lower)) {
    timing = "after_damage_dealt";
    condKind = "is_damage_source";
  } else if (/giai đoạn chuẩn bị/i.test(lower)) {
    timing = "phase_prepare";
  } else if (/giai đoạn rút bài/i.test(lower)) {
    timing = "phase_draw";
  } else if (/đầu giai đoạn ra bài/i.test(lower)) {
    timing = "phase_play_start";
  } else if (/mất đi.*lá|mất bài/i.test(lower)) {
    timing = "cards_lost";
  } else if (/sử dụng.*cẩm nang|sử dụng.*bài/i.test(lower)) {
    timing = "card_used";
  } else if (/phán xét.*hiệu lực/i.test(lower)) {
    timing = "after_judge_resolved";
  }

  base.triggers = [
    {
      timings: [timing],
      ...(timing === "after_damage_taken" || timing === "after_damage_dealt"
        ? { perDamagePoint }
        : {}),
      conditions: [{ kind: condKind }],
      conditionLogic: "all",
      stepMode: /chọn\s+1\s+hạng mục/i.test(lower) ? "choose_one" : "all",
      steps,
    },
  ];
  return base;
}

const TIMING_OPTIONS: Array<{ value: TriggerTiming; label: string }> = [
  { value: "turn_start", label: "Đầu lượt (turn_start)" },
  { value: "phase_prepare", label: "Giai đoạn chuẩn bị (phase_prepare)" },
  { value: "phase_judge_start", label: "Đầu giai đoạn phán xét (phase_judge_start)" },
  { value: "phase_judge", label: "Cuối giai đoạn phán xét (phase_judge)" },
  { value: "phase_draw_start", label: "Đầu giai đoạn rút bài (phase_draw_start)" },
  { value: "phase_draw", label: "Giai đoạn rút bài (phase_draw)" },
  { value: "phase_draw_end", label: "Cuối giai đoạn rút bài (phase_draw_end)" },
  { value: "phase_play_start", label: "Đầu giai đoạn ra bài (phase_play_start)" },
  { value: "phase_play_end", label: "Cuối giai đoạn ra bài (phase_play_end)" },
  { value: "phase_discard_start", label: "Đầu giai đoạn bỏ bài (phase_discard_start)" },
  { value: "phase_discard_end", label: "Cuối giai đoạn bỏ bài (phase_discard_end)" },
  { value: "phase_finish", label: "Giai đoạn kết thúc (phase_finish)" },
  { value: "turn_end", label: "Cuối lượt (turn_end)" },
  { value: "card_used", label: "Khi sử dụng bài (card_used)" },
  { value: "card_missed", label: "Khi bài bị né/vô hiệu (card_missed)" },
  { value: "damage_before", label: "Trước khi nhận Sát thương (damage_before)" },
  { value: "damage_inflicting", label: "Khi gây Sát thương (damage_inflicting)" },
  { value: "after_damage_taken", label: "Sau khi chịu Sát thương (after_damage_taken)" },
  { value: "after_damage_dealt", label: "Sau khi gây Sát thương (after_damage_dealt)" },
  { value: "judge_before_effective", label: "Trước khi Phán xét có hiệu lực (Quỷ Tài)" },
  { value: "after_judge_resolved", label: "Sau khi Phán xét xong (Thiên Đố)" },
  { value: "cards_lost", label: "Sau khi mất bài (cards_lost)" },
  { value: "hp_recovered", label: "Sau khi hồi sinh lực (hp_recovered)" },
  { value: "hp_lost", label: "Sau khi mất sinh lực (hp_lost)" },
  { value: "dying", label: "Khi Hấp hối (dying)" },
  { value: "death", label: "Khi Trận vong (death)" },
  { value: "general_revealed", label: "Khi lật mở tướng (general_revealed)" },
  { value: "general_flipped", label: "Khi đặt chồng tướng (general_flipped)" },
  { value: "pindian_resolved", label: "Sau khi Đấu điểm xong (pindian_resolved)" },
];

const ACTIVE_TIMING_OPTIONS: Array<{ value: "play_phase" | TriggerTiming; label: string }> = [
  { value: "play_phase", label: "Giai đoạn ra bài (Nút bấm chủ động)" },
  { value: "turn_start", label: "Đầu lượt (turn_start)" },
  { value: "phase_prepare", label: "Giai đoạn chuẩn bị (phase_prepare)" },
  { value: "phase_draw_start", label: "Đầu giai đoạn rút bài (phase_draw_start)" },
  { value: "phase_draw_end", label: "Cuối giai đoạn rút bài (phase_draw_end — Khỏa Y)" },
  { value: "phase_play_start", label: "Đầu giai đoạn ra bài (phase_play_start)" },
  { value: "phase_play_end", label: "Cuối giai đoạn ra bài (phase_play_end)" },
  { value: "phase_discard_start", label: "Đầu giai đoạn bỏ bài (phase_discard_start)" },
  { value: "phase_discard_end", label: "Cuối giai đoạn bỏ bài (phase_discard_end)" },
  { value: "phase_finish", label: "Giai đoạn kết thúc (phase_finish)" },
  { value: "turn_end", label: "Cuối lượt (turn_end)" },
];

const DEFAULT_JS_CODE = `// Viết logic kỹ năng bằng JavaScript (Node VM sandbox an toàn).
// ctx.primitives hỗ trợ đầy đủ 30+ API: drawCards, drawFromBottom, discardCards, discardAllHand,
// moveCardsToHand, dealDamage, recoverHp, loseHp, changeMaxHp, startJudge, modifyJudgeCard,
// startScry, startPindian, flipOver, setChained, hideGeneral, skipPhase, grantExtraTurn,
// putOnGeneralPile, takeFromGeneralPile, recastCard, swapHands, virtualUseCard,
// disableSkillsTemporarily, removeGeneralSkills, grantSkill, addMark, addModifier, revealGeneral

return {
  timings: ["phase_finish"],
  canTrigger(ctx) {
    return ctx.event?.seatIndex === ctx.seatIndex;
  },
  onTrigger(ctx) {
    ctx.primitives.drawCards(ctx.seatIndex, 1, ctx.skillId);
  },
};`;

function slugifyId(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function defaultFlowV2(id = "custom_skill", name = "Kỹ Năng Mới"): FlowSkillSpecV2 {
  return {
    version: 2,
    id,
    name,
    description: "Giai đoạn kết thúc, bạn có thể rút 1 lá bài.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    triggers: [
      {
        timings: ["phase_finish"],
        conditions: [{ kind: "is_event_owner" }],
        steps: [
          { op: "draw", target: "self", amount: { source: "const", value: 1 } },
        ],
      },
    ],
  };
}

function resolveFlowFromRecord(sk: StudioSkillRecord): FlowSkillSpecV2 {
  if (sk.flowSpec) return structuredClone(sk.flowSpec);
  if (sk.dslSpec) return convertLegacyDslToFlowV2(sk.dslSpec);
  return defaultFlowV2(sk.id || "custom", sk.name || "Kỹ Năng Mới");
}

function emptySkill(): StudioSkillRecord {
  const flow = defaultFlowV2("", "");
  return {
    id: "",
    name: "",
    description: "Giai đoạn kết thúc, bạn có thể rút 1 lá bài.",
    tags: ["Bị Động"],
    frequency: null,
    compulsory: false,
    authorMode: "dsl",
    dslSpec: null,
    flowSpec: flow,
    codeSource: DEFAULT_JS_CODE,
    enabled: true,
    isBuiltIn: false,
  };
}

const TEMPLATE_CATEGORIES = [
  "Tất cả",
  "Rút & Giao bài",
  "Phán xét & Đấu điểm",
  "Sát thương & Mục tiêu",
  "Lượt chơi & Trạng thái",
  "Chuyển Hóa & Tĩnh",
] as const;

export function SkillsTab({
  skills,
  archiveGenerals = [],
  onRefresh,
  onToast,
}: SkillsTabProps) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(skills[0]?.id ?? "");
  const [draft, setDraft] = useState<StudioSkillRecord>(() =>
    skills[0]
      ? {
          ...skills[0],
          flowSpec: resolveFlowFromRecord(skills[0]),
          codeSource: skills[0].codeSource ?? DEFAULT_JS_CODE,
        }
      : emptySkill()
  );
  const [saving, setSaving] = useState(false);

  // Template Library drawer
  const [tplOpen, setTplOpen] = useState(false);
  const [tplCat, setTplCat] = useState<(typeof TEMPLATE_CATEGORIES)[number]>("Tất cả");

  // Archive Skill Importer modal
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveQuery, setArchiveQuery] = useState("");
  const [autoSuggestFlow, setAutoSuggestFlow] = useState(true);

  const flatArchiveSkills = useMemo(() => {
    const out: Array<{
      key: string;
      generalName: string;
      packName: string | null;
      name: string;
      description: string;
      tags: string[];
      frequency: string | null;
      searchText: string;
    }> = [];
    for (const g of archiveGenerals) {
      for (let i = 0; i < (g.skills ?? []).length; i += 1) {
        const s = g.skills[i];
        if (!s?.name) continue;
        out.push({
          key: `${g.id}_${i}_${s.name}`,
          generalName: g.name,
          packName: g.packName,
          name: s.name,
          description: s.description ?? "",
          tags: Array.isArray(s.tags) ? s.tags : [],
          frequency: s.frequency ?? null,
          searchText: `${g.name} ${s.name} ${s.description ?? ""} ${g.packName ?? ""}`.toLowerCase(),
        });
      }
    }
    return out;
  }, [archiveGenerals]);

  const filteredArchiveSkills = useMemo(() => {
    const q = archiveQuery.trim().toLowerCase();
    if (!q) return flatArchiveSkills.slice(0, 60);
    return flatArchiveSkills.filter((item) => item.searchText.includes(q)).slice(0, 80);
  }, [flatArchiveSkills, archiveQuery]);

  const importSkillFromArchive = (item: (typeof flatArchiveSkills)[number]) => {
    const nextId = slugifyId(item.name);
    const nextTags = item.tags.length > 0 ? [...item.tags] : ["Bị Động"];
    const nextFlow = autoSuggestFlow
      ? suggestFlowFromArchiveText(
          nextId,
          item.name,
          item.description,
          nextTags,
          item.frequency
        )
      : {
          ...(draft.flowSpec ?? defaultFlowV2(nextId, item.name)),
          id: nextId,
          name: item.name,
          description: item.description,
          tags: nextTags,
          frequency: item.frequency,
        };
    setSelectedId("__new__");
    setDraft((prev) => ({
      ...prev,
      id: nextId,
      name: item.name,
      description: item.description,
      tags: nextTags,
      frequency: item.frequency,
      compulsory: nextTags.includes("Tỏa Định Kỹ") || nextTags.includes("Giác Tỉnh Kỹ"),
      isBuiltIn: false,
      authorMode: "dsl",
      flowSpec: nextFlow,
    }));
    setArchiveOpen(false);
    onToast(
      `Đã import [${item.name}] của ${item.generalName} từ Archive${
        autoSuggestFlow ? " (kèm gợi ý khung logic)" : ""
      }!`
    );
  };

  // Live Test Runner
  const [testScenario, setTestScenario] = useState<
    "play_phase" | "phase_prepare" | "phase_finish" | "after_damage" | "judge"
  >("after_damage");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    error?: string;
    durationMs?: number;
    logs?: string[];
    players?: Array<{ name: string; hp: number; hpMax: number; handCount: number }>;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return skills;
    return skills.filter((s) =>
      `${s.name} ${s.id} ${s.tags.join(" ")}`.toLowerCase().includes(q)
    );
  }, [skills, search]);

  const flow = useMemo(
    () => draft.flowSpec ?? defaultFlowV2(draft.id || "custom", draft.name || "Skill"),
    [draft.flowSpec, draft.id, draft.name]
  );

  const autoPreviewVi = useMemo(
    () =>
      describeFlowSkillVietnamese({
        ...flow,
        tags: draft.tags,
      }),
    [flow, draft.tags]
  );

  const selectSkill = (sk: StudioSkillRecord) => {
    setSelectedId(sk.id);
    setDraft({
      ...sk,
      tags: [...sk.tags],
      flowSpec: resolveFlowFromRecord(sk),
      codeSource: sk.codeSource ?? DEFAULT_JS_CODE,
    });
    setTestResult(null);
  };

  const handleNew = () => {
    setSelectedId("__new__");
    setDraft(emptySkill());
    setTestResult(null);
  };

  const updateFlow = (patch: Partial<FlowSkillSpecV2>) => {
    setDraft((prev) => ({
      ...prev,
      flowSpec: {
        ...(prev.flowSpec ?? defaultFlowV2(prev.id || "custom", prev.name || "Skill")),
        ...patch,
      },
    }));
  };

  const applyTemplate = (tplSpec: FlowSkillSpecV2) => {
    const cloned = structuredClone(tplSpec);
    const keepId = selectedId !== "__new__" && draft.id ? draft.id : cloned.id;
    const keepName = selectedId !== "__new__" && draft.name ? draft.name : cloned.name;
    setDraft((prev) => ({
      ...prev,
      id: keepId,
      name: keepName,
      description: cloned.description,
      tags: [...cloned.tags],
      frequency: cloned.frequency ?? null,
      compulsory: Boolean(cloned.compulsory),
      authorMode: "dsl",
      flowSpec: { ...cloned, id: keepId, name: keepName },
    }));
    setTplOpen(false);
    onToast(`Đã nạp khuôn mẫu [${tplSpec.name}] — bạn có thể chỉnh lại số/chất/mục tiêu ngay!`);
  };

  const toggleTag = (tag: string) => {
    setDraft((prev) => {
      const has = prev.tags.includes(tag);
      const nextTags = has
        ? prev.tags.filter((t) => t !== tag)
        : [...prev.tags, tag];
      const nextCompulsory =
        nextTags.includes("Tỏa Định Kỹ") || nextTags.includes("Giác Tỉnh Kỹ");
      return {
        ...prev,
        tags: nextTags,
        compulsory: nextCompulsory,
      };
    });
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      onToast("Vui lòng nhập Tên kỹ năng.");
      return;
    }
    const finalId = draft.id.trim() || slugifyId(draft.name);
    setSaving(true);
    try {
      const payload: StudioSkillRecord = {
        ...draft,
        id: finalId,
        dslSpec: null,
        flowSpec:
          draft.authorMode === "dsl"
            ? {
                ...flow,
                version: 2,
                id: finalId,
                name: draft.name.trim(),
                description: draft.description.trim() || autoPreviewVi,
                tags: draft.tags,
                frequency: draft.frequency,
                compulsory: draft.compulsory,
              }
            : draft.flowSpec,
      };
      const res = await fetch("/api/game/studio/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        hotReloaded?: boolean;
        backend?: string;
      };
      if (!res.ok || !data.ok) {
        onToast(`Lỗi biên dịch/lưu: ${data.error ?? "Thất bại"}`);
        return;
      }
      await onRefresh();
      setSelectedId(finalId);
      setDraft(payload);
      onToast(
        `Đã lưu kỹ năng [${payload.name}] (${data.backend === "supabase" ? "Supabase" : "Local JSON"} · ${data.hotReloaded ? "Hot-reload OK" : "Chưa sync"})!`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft.id || saving) return;
    if (
      !window.confirm(
        draft.isBuiltIn
          ? `Reset kỹ năng [${draft.name}] về mặc định?`
          : `Xóa kỹ năng [${draft.name}]?`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/game/studio/skills?id=${encodeURIComponent(draft.id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await onRefresh();
        onToast(`Đã xóa/reset kỹ năng [${draft.name}].`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRunTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const finalId = draft.id.trim() || slugifyId(draft.name || "test_skill");
      const res = await fetch("/api/game/studio/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "skill",
          scenario: testScenario,
          skill: {
            ...draft,
            id: finalId,
            name: draft.name.trim() || "Test Skill",
            flowSpec: draft.authorMode === "dsl" ? { ...flow, id: finalId } : null,
          },
        }),
      });
      setTestResult(await res.json());
    } catch {
      setTestResult({ ok: false, error: "Lỗi kết nối API Test Runner." });
    } finally {
      setTesting(false);
    }
  };

  const filteredTemplates = useMemo(
    () =>
      tplCat === "Tất cả"
        ? QC_2026_SKILL_TEMPLATES
        : QC_2026_SKILL_TEMPLATES.filter((t) => t.category === tplCat),
    [tplCat]
  );

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[290px_1fr]">
      {/* LEFT LIST */}
      <aside className="flex min-h-0 flex-col border-b border-slate-700/50 bg-[#171b22] lg:border-b-0 lg:border-r">
        <div className="space-y-2 border-b border-slate-700/50 p-3">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={handleNew}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Mới
            </button>
            <button
              type="button"
              onClick={() => setArchiveOpen(true)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/12 px-2 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
              title="Import tên, mô tả, tần suất & tag kỹ năng từ Archive DB"
            >
              <Download className="h-3.5 w-3.5" />
              Archive
            </button>
            <button
              type="button"
              onClick={() => setTplOpen((v) => !v)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-600/80 bg-[#222733] px-2 py-1.5 text-xs font-semibold text-emerald-300 hover:border-emerald-400/60"
            >
              <BookOpen className="h-3.5 w-3.5" />
              {QC_2026_SKILL_TEMPLATES.length} Mẫu
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kỹ năng / tag..."
              className="w-full rounded-lg border border-slate-700/80 bg-[#13161d] py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.map((sk) => {
            const active = selectedId === sk.id;
            return (
              <button
                key={sk.id}
                type="button"
                onClick={() => selectSkill(sk)}
                className={`flex w-full items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? "border-amber-400/70 bg-amber-400/12 text-amber-100"
                    : "border-transparent bg-transparent text-slate-300 hover:bg-[#202530]"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{sk.name}</p>
                  <p className="truncate font-mono text-[10.5px] text-slate-400">
                    {sk.id}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    sk.authorMode === "code"
                      ? "bg-purple-500/15 text-purple-300"
                      : "bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {sk.authorMode === "code" ? "CODE" : "FLOW"}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* RIGHT EDITOR */}
      <main className="min-h-0 overflow-y-auto bg-[#12151b] p-5 sm:p-6">
        <div className="mx-auto max-w-5xl space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 pb-3.5">
            <div>
              <h2 className="font-serif-title text-lg font-bold text-slate-100">
                {selectedId === "__new__"
                  ? "SOẠN KỸ NĂNG MỚI (FLOW BUILDER v2)"
                  : `KỸ NĂNG: ${draft.name}`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Ghép khối No-Code hỗ trợ Chi phí đa dạng, Bộ lọc mục tiêu (Nam/Nữ/Tầm/HP/Thế lực), Giá trị động X &amp; {QC_2026_SKILL_TEMPLATES.length} khuôn mẫu QC 2026.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {draft.id && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {draft.isBuiltIn ? "Reset mặc định" : "Xóa"}
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-300 disabled:opacity-40"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                LƯU &amp; HOT-RELOAD
              </button>
            </div>
          </div>

          {/* Archive Skill Importer Modal */}
          {archiveOpen && (
            <div
              onClick={() => setArchiveOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[85vh] w-full max-w-4xl flex-col space-y-3 rounded-2xl border border-slate-600/70 bg-[#1a1f28] p-5 shadow-2xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-3">
                  <div>
                    <h3 className="font-serif-title text-sm font-bold text-slate-100">
                      📥 IMPORT KỸ NĂNG TỪ SANGUOSHA ARCHIVE ({flatArchiveSkills.length} kỹ năng)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Tìm theo tên Tướng hoặc tên Kỹ năng → 1 click điền sẵn Tên, Skill ID, Mô tả, Tần suất &amp; Tags.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setArchiveOpen(false)}
                    className="rounded-lg border border-slate-600 bg-[#242a36] px-3 py-1 text-xs font-semibold text-slate-200 hover:border-amber-400/70"
                  >
                    Đóng
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      autoFocus
                      value={archiveQuery}
                      onChange={(e) => setArchiveQuery(e.target.value)}
                      placeholder="Gõ tên tướng (vd: Tôn Thượng Hương, Tào Tháo) hoặc tên kỹ năng (vd: Kết Nhân, Khuynh Thành)..."
                      className="w-full rounded-lg border border-slate-600/70 bg-[#13161d] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-[#151820] px-3 py-2 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={autoSuggestFlow}
                      onChange={(e) => setAutoSuggestFlow(e.target.checked)}
                      className="accent-sky-400"
                    />
                    Tự gợi ý khung logic từ mô tả
                  </label>
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredArchiveSkills.length === 0 ? (
                    <div className="col-span-2 py-8 text-center text-xs text-slate-400">
                      {flatArchiveSkills.length === 0
                        ? "Chưa kết nối Archive DB hoặc chưa có kỹ năng nào."
                        : "Không tìm thấy kỹ năng khớp từ khóa."}
                    </div>
                  ) : (
                    filteredArchiveSkills.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => importSkillFromArchive(item)}
                        className="flex flex-col justify-between rounded-xl border border-slate-700/70 bg-[#202632] p-3 text-left text-xs transition-all hover:border-sky-400/70 hover:bg-[#262d3c]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-200">{item.name}</span>
                            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                              {item.generalName}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-slate-300">
                            {item.description || "(Chưa có mô tả)"}
                          </p>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {item.frequency && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                              {item.frequency}
                            </span>
                          )}
                          {item.tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[10px] text-emerald-300"
                            >
                              {t}
                            </span>
                          ))}
                          {item.packName && (
                            <span className="ml-auto text-[10px] text-slate-500">
                              {item.packName}
                            </span>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Templates Modal */}
          {tplOpen && (
            <div
              onClick={() => setTplOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[85vh] w-full max-w-4xl flex-col space-y-3 rounded-2xl border border-slate-600/70 bg-[#1a1f28] p-5 shadow-2xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-3">
                  <div>
                    <h3 className="font-serif-title text-sm font-bold text-slate-100">
                      📚 THƯ VIỆN {QC_2026_SKILL_TEMPLATES.length} KHUÔN MẪU KỸ NĂNG CHUẨN QC 2026 &amp; EXPANSIONS
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Bao hàm Quyền, Tung Hoành, Bất Thần, Tử Khí Đông Lai, Thập Chu Niên, OL, Mobile — bấm 1 mẫu để nạp sẵn vào trình dựng.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTplOpen(false)}
                    className="rounded-lg border border-slate-600 bg-[#242a36] px-3 py-1 text-xs font-semibold text-slate-200 hover:border-amber-400/70"
                  >
                    Đóng
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATE_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTplCat(c)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        tplCat === c
                          ? "bg-amber-400 text-slate-950"
                          : "bg-[#232936] text-slate-300 hover:text-white"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.spec)}
                      className="flex flex-col justify-between rounded-xl border border-slate-700/70 bg-[#202632] p-3 text-left text-xs transition-all hover:border-amber-400/70 hover:bg-[#262d3c]"
                    >
                      <div>
                        <p className="font-bold text-slate-100">{tpl.title}</p>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                          {tpl.spec.description}
                        </p>
                      </div>
                      <p className="mt-2 text-[11px] font-medium text-emerald-300">
                        Ví dụ: {tpl.exampleGeneral}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Metadata */}
          <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-slate-700/50 bg-[#181c24] p-4 sm:grid-cols-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Tên kỹ năng *
              </label>
              <input
                value={draft.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setDraft((prev) => ({
                    ...prev,
                    name,
                    id: selectedId === "__new__" ? slugifyId(name) : prev.id,
                  }));
                }}
                placeholder="vd: Kết Nhân"
                className="w-full rounded-lg border border-slate-600/60 bg-[#13161d] px-3 py-2 text-slate-100 focus:border-amber-400/70 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Skill ID *
              </label>
              <input
                value={draft.id}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, id: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-600/60 bg-[#13161d] px-3 py-2 font-mono text-amber-200 focus:border-amber-400/70 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Tần suất (tùy chọn)
              </label>
              <input
                value={draft.frequency ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    frequency: e.target.value || null,
                  }))
                }
                placeholder="vd: Giai đoạn ra bài 1 lần"
                className="w-full rounded-lg border border-slate-600/60 bg-[#13161d] px-3 py-2 text-slate-100 focus:border-amber-400/70 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block font-semibold text-slate-300">
                Mô tả kỹ năng
              </label>
              <textarea
                rows={2}
                value={draft.description}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, description: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-600/60 bg-[#13161d] px-3 py-2 leading-relaxed text-slate-100 focus:border-amber-400/70 focus:outline-none"
              />
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2.5 rounded-xl border border-slate-700/50 bg-[#181c24] p-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/90">
                7 Tag Kỹ Năng Cốt Lõi (Engine tự áp luật)
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CORE_ENFORCED_SKILL_TAGS.map((tag) => {
                  const active = draft.tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? "border-emerald-400/60 bg-emerald-500/18 text-emerald-200"
                          : "border-slate-700 bg-[#1f242e] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {ALL_STUDIO_SKILL_TAGS.filter(
                (t) => !(CORE_ENFORCED_SKILL_TAGS as readonly string[]).includes(t)
              ).map((tag) => {
                const active = draft.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      active
                        ? "border-amber-400/60 bg-amber-400/15 text-amber-200"
                        : "border-slate-700/70 bg-[#141820] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Author Mode Switcher */}
          <div className="space-y-4 rounded-xl border border-slate-700/50 bg-[#181c24] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-700 bg-[#13161d] p-1">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, authorMode: "dsl" }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    draft.authorMode === "dsl"
                      ? "bg-emerald-500/90 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Visual Flow Builder v2 (No-Code)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, authorMode: "code" }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    draft.authorMode === "code"
                      ? "bg-purple-500 text-white"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Code Editor (JS Sandbox)
                </button>
              </div>
              <button
                type="button"
                onClick={() => setTplOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600/80 bg-[#222733] px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:border-emerald-400/60"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Chọn từ {QC_2026_SKILL_TEMPLATES.length} Khuôn mẫu QC 2026
              </button>
            </div>

            {draft.authorMode === "dsl" ? (
              <div className="space-y-4 text-xs">
                {/* Live Auto-Preview */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-400/8 px-3.5 py-2.5">
                  <div className="text-xs leading-relaxed text-slate-200">
                    <span className="font-bold text-amber-300">Tóm tắt tự động: </span>
                    {autoPreviewVi || "Chưa có khối logic nào."}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, description: autoPreviewVi }))
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/25"
                  >
                    <Wand2 className="h-3 w-3" />
                    Áp vào Mô tả
                  </button>
                </div>

                {/* Add/Enable Modular Mechanic Blocks (can combine multiple on 1 skill!) */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateFlow({
                        triggers: [
                          ...(flow.triggers ?? []),
                          {
                            timings: ["phase_finish"],
                            conditions: [{ kind: "is_event_owner" }],
                            steps: [
                              {
                                op: "draw",
                                target: "self",
                                amount: { source: "const", value: 1 },
                              },
                            ],
                          },
                        ],
                      })
                    }
                    className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    + Khối Trigger (Thời điểm)
                  </button>
                  {!flow.active && (
                    <button
                      type="button"
                      onClick={() =>
                        updateFlow({
                          active: {
                            maxUsesPerPlayPhase: 1,
                            discardCount: 1,
                            targetFilter: "other_alive",
                            steps: [
                              {
                                op: "draw",
                                target: "self",
                                amount: { source: "const", value: 1 },
                              },
                            ],
                          },
                        })
                      }
                      className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-1 font-bold text-sky-200 hover:bg-sky-500/25"
                    >
                      + Khối Chủ Động (Ra bài)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateFlow({
                        viewAs: [
                          ...(flow.viewAs ?? []),
                          {
                            asKind: "slash_normal",
                            usages: ["play_phase", "respond_slash"],
                            cardCount: 1,
                            filter: { color: "red", zones: ["hand"] },
                          },
                        ],
                      })
                    }
                    className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    + Quy tắc Chuyển Hóa (ViewAs)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateFlow({
                        passiveModifiers: [
                          ...(flow.passiveModifiers ?? []),
                          { type: "distance_offense_delta", value: -1 },
                        ],
                      })
                    }
                    className="rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1 font-bold text-purple-200 hover:bg-purple-500/25"
                  >
                    + Chỉ số tĩnh (Tỏa Định)
                  </button>
                </div>

                {/* A. TRIGGER BLOCKS */}
                {(flow.triggers ?? []).map((trig, tIdx) => (
                  <div
                    key={`trig_${tIdx}`}
                    className="space-y-3.5 rounded-xl border border-slate-700/60 border-l-4 border-l-emerald-400/70 bg-[#1d222c] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 pb-2.5">
                      <span className="text-xs font-bold text-emerald-300">
                        ⚡ KHỐI TRIGGER #{tIdx + 1} · Khi nào → Điều kiện → Chuỗi hành động
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateFlow({
                            triggers: (flow.triggers ?? []).filter((_, i) => i !== tIdx),
                          })
                        }
                        className="text-xs font-semibold text-red-400/90 hover:text-red-300"
                      >
                        Xóa khối
                      </button>
                    </div>

                    <div>
                      <label className="mb-1 block font-semibold text-slate-300">
                        1. Thời điểm kích hoạt (Timing)
                      </label>
                      <select
                        value={trig.timings[0] ?? "phase_finish"}
                        onChange={(e) => {
                          const next = [...(flow.triggers ?? [])];
                          next[tIdx] = {
                            ...trig,
                            timings: [e.target.value as TriggerTiming],
                          };
                          updateFlow({ triggers: next });
                        }}
                        className="w-full rounded-lg border border-slate-600/60 bg-[#151820] px-3 py-2 text-xs text-slate-100 focus:border-amber-400/70 focus:outline-none"
                      >
                        {TIMING_OPTIONS.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>

                      {(trig.timings[0] === "after_damage_taken" ||
                        trig.timings[0] === "after_damage_dealt") && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2">
                          <span className="text-[11px] font-semibold text-amber-200">
                            Số lần kích khi ăn/gây nhiều điểm Sát thương:
                          </span>
                          <div className="inline-flex overflow-hidden rounded-md border border-slate-600/70 bg-[#151820] text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...(flow.triggers ?? [])];
                                next[tIdx] = { ...trig, perDamagePoint: false };
                                updateFlow({ triggers: next });
                              }}
                              className={`px-2.5 py-1 font-bold transition-colors ${
                                !trig.perDamagePoint
                                  ? "bg-amber-400 text-slate-950"
                                  : "text-slate-300 hover:text-white"
                              }`}
                              title="Mô tả ghi 'chịu/gây Sát thương' (không ghi 1 điểm) -> ăn 2 ST cũng chỉ kích 1 lần"
                            >
                              1 lần / cú đánh
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...(flow.triggers ?? [])];
                                next[tIdx] = { ...trig, perDamagePoint: true };
                                updateFlow({ triggers: next });
                              }}
                              className={`border-l border-slate-600/70 px-2.5 py-1 font-bold transition-colors ${
                                trig.perDamagePoint
                                  ? "bg-emerald-400 text-slate-950"
                                  : "text-slate-300 hover:text-white"
                              }`}
                              title="Mô tả ghi cụ thể '1 điểm Sát thương' (vd: Di Kế, Cuồng Cốt) -> ăn 2 ST kích 2 lần"
                            >
                              Mỗi 1 điểm ST
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <ConditionListEditor
                      label="2. Điều kiện kích hoạt Trigger"
                      conditions={trig.conditions}
                      logic={trig.conditionLogic ?? "all"}
                      onLogicChange={(conditionLogic) => {
                        const next = [...(flow.triggers ?? [])];
                        next[tIdx] = { ...trig, conditionLogic };
                        updateFlow({ triggers: next });
                      }}
                      onChange={(conditions) => {
                        const next = [...(flow.triggers ?? [])];
                        next[tIdx] = { ...trig, conditions };
                        updateFlow({ triggers: next });
                      }}
                    />

                    {/* Optional Activation Cost for Trigger (e.g. discard 1 at phase_draw_end for [Khỏa Y]) */}
                    <div className="space-y-2 rounded-lg border border-slate-700/50 bg-[#151820]/70 p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-amber-200/90">
                          2b. Chi phí kích hoạt Trigger (tùy chọn — bỏ bài / mất máu...)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...(flow.triggers ?? [])];
                            next[tIdx] = {
                              ...trig,
                              cost: trig.cost
                                ? undefined
                                : { cardAction: "discard", zones: ["hand", "equip"], minCards: 1, maxCards: 1 },
                            };
                            updateFlow({ triggers: next });
                          }}
                          className={`rounded border px-2 py-0.5 text-[10.5px] font-bold ${
                            trig.cost
                              ? "border-red-500/40 bg-red-950/30 text-red-300"
                              : "border-amber-500/40 bg-amber-500/15 text-amber-200"
                          }`}
                        >
                          {trig.cost ? "Gỡ chi phí" : "+ Thêm chi phí kích hoạt"}
                        </button>
                      </div>
                      {trig.cost && (
                        <ActiveCostEditor
                          cost={trig.cost}
                          legacyDiscardCount={trig.cost.minCards ?? 0}
                          onChange={(cost) => {
                            const next = [...(flow.triggers ?? [])];
                            next[tIdx] = { ...trig, cost };
                            updateFlow({ triggers: next });
                          }}
                        />
                      )}
                    </div>

                    <FlowStepBuilder
                      title="3. Chuỗi bước hành động"
                      steps={trig.steps}
                      stepMode={trig.stepMode ?? "all"}
                      onStepModeChange={(stepMode) => {
                        const next = [...(flow.triggers ?? [])];
                        next[tIdx] = { ...trig, stepMode };
                        updateFlow({ triggers: next });
                      }}
                      onChange={(steps) => {
                        const next = [...(flow.triggers ?? [])];
                        next[tIdx] = { ...trig, steps };
                        updateFlow({ triggers: next });
                      }}
                    />
                  </div>
                ))}

                {/* B. ACTIVE BLOCK */}
                {flow.active && (
                  <div className="space-y-4 rounded-xl border border-slate-700/60 border-l-4 border-l-sky-400/70 bg-[#1d222c] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 pb-2.5">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs font-bold text-sky-300">
                          🎯 KHỐI CHỦ ĐỘNG (Hỗ trợ mọi mốc giai đoạn)
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                          <span>Thời điểm:</span>
                          <select
                            value={flow.active.activationTiming ?? "play_phase"}
                            onChange={(e) =>
                              updateFlow({
                                active: {
                                  ...flow.active!,
                                  activationTiming: e.target.value as "play_phase" | TriggerTiming,
                                },
                              })
                            }
                            className="rounded-lg border border-slate-600/60 bg-[#151820] px-2 py-1 text-xs text-amber-200"
                          >
                            {ACTIVE_TIMING_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {(!flow.active.activationTiming || flow.active.activationTiming === "play_phase") && (
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                            <span>Số lần / ra bài:</span>
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={flow.active.maxUsesPerPlayPhase}
                              onChange={(e) =>
                                updateFlow({
                                  active: {
                                    ...flow.active!,
                                    maxUsesPerPlayPhase: Math.max(1, Number(e.target.value) || 1),
                                  },
                                })
                              }
                              className="w-16 rounded-lg border border-slate-600/60 bg-[#151820] px-2 py-1 text-center text-xs text-slate-100"
                            />
                          </label>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateFlow({ active: undefined })}
                        className="text-xs font-semibold text-red-400/90 hover:text-red-300"
                      >
                        Xóa khối
                      </button>
                    </div>

                    {/* 1. Universal Active Cost Editor */}
                    <ActiveCostEditor
                      cost={flow.active.cost}
                      legacyDiscardCount={flow.active.discardCount}
                      onChange={(cost, syncedDiscardCount) =>
                        updateFlow({
                          active: {
                            ...flow.active!,
                            cost,
                            discardCount: syncedDiscardCount,
                          },
                        })
                      }
                    />

                    {/* 2. Composable Target Filter Editor */}
                    <TargetFilterEditor
                      value={flow.active.targetSpec}
                      legacyFallback={flow.active.targetFilter}
                      onChange={(targetSpec) =>
                        updateFlow({
                          active: {
                            ...flow.active!,
                            targetSpec,
                            targetFilter:
                              targetSpec.scope === "none"
                                ? "none"
                                : targetSpec.scope === "other_alive"
                                  ? "other_alive"
                                  : "any_alive",
                          },
                        })
                      }
                    />

                    {/* 3. Optional Pre-Activation Conditions */}
                    <div className="rounded-xl border border-slate-700/50 bg-[#1a1e26] p-3">
                      <ConditionListEditor
                        label="Điều kiện kích hoạt Chủ Động (tùy chọn — vd sinh lực = 1, có Trang bị...)"
                        conditions={flow.active.conditions ?? []}
                        logic={flow.active.conditionLogic ?? "all"}
                        onLogicChange={(conditionLogic) =>
                          updateFlow({
                            active: { ...flow.active!, conditionLogic },
                          })
                        }
                        onChange={(conditions) =>
                          updateFlow({
                            active: {
                              ...flow.active!,
                              conditions: conditions.length > 0 ? conditions : undefined,
                            },
                          })
                        }
                      />
                    </div>

                    {/* 4. Action Steps */}
                    <FlowStepBuilder
                      title="Chuỗi hành động khi bấm kích hoạt"
                      steps={flow.active.steps}
                      stepMode={flow.active.stepMode ?? "all"}
                      onStepModeChange={(stepMode) =>
                        updateFlow({ active: { ...flow.active!, stepMode } })
                      }
                      onChange={(steps) =>
                        updateFlow({ active: { ...flow.active!, steps } })
                      }
                    />
                  </div>
                )}

                {/* C. VIEW-AS RULES */}
                {(flow.viewAs ?? []).length > 0 && (
                  <div className="space-y-3 rounded-xl border border-slate-700/60 border-l-4 border-l-amber-400/70 bg-[#1d222c] p-4">
                    <span className="text-xs font-bold text-amber-300">
                      🔄 QUY TẮC CHUYỂN HÓA ({flow.viewAs!.length} quy tắc)
                    </span>
                    {flow.viewAs!.map((rule, rIdx) => {
                      const updateRule = (patch: Partial<(typeof rule)>) => {
                        const list = [...flow.viewAs!];
                        list[rIdx] = { ...rule, ...patch };
                        updateFlow({ viewAs: list });
                      };
                      const inputMode = rule.filter.isSlash
                        ? "is_slash"
                        : rule.filter.kinds?.length
                          ? "specific_kind"
                          : "any";

                      return (
                        <div
                          key={rIdx}
                          className="space-y-2.5 rounded-lg border border-stone-800 bg-stone-950/80 p-3"
                        >
                          <div className="flex items-center justify-between border-b border-stone-800 pb-1.5">
                            <span className="font-bold text-amber-200">
                              Quy tắc #{rIdx + 1}: → [{CARD_DEFINITIONS[rule.asKind]?.name ?? rule.asKind}]
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateFlow({
                                  viewAs: flow.viewAs!.filter((_, i) => i !== rIdx),
                                })
                              }
                              className="text-[11px] font-bold text-red-400"
                            >
                              Xóa
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                            <select
                              value={inputMode}
                              onChange={(e) => {
                                const m = e.target.value;
                                if (m === "is_slash") {
                                  updateRule({ filter: { ...rule.filter, isSlash: true, kinds: undefined } });
                                } else if (m === "specific_kind") {
                                  updateRule({ filter: { ...rule.filter, isSlash: undefined, kinds: [rule.filter.kinds?.[0] ?? "dodge"] } });
                                } else {
                                  updateRule({ filter: { ...rule.filter, isSlash: undefined, kinds: undefined } });
                                }
                              }}
                              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5"
                            >
                              <option value="any">Bất kỳ lá nào (lọc màu)</option>
                              <option value="is_slash">Mọi lá [Sát]</option>
                              <option value="specific_kind">Lá cụ thể...</option>
                            </select>

                            {inputMode === "specific_kind" ? (
                              <select
                                value={rule.filter.kinds?.[0] ?? "dodge"}
                                onChange={(e) =>
                                  updateRule({ filter: { ...rule.filter, kinds: [e.target.value] } })
                                }
                                className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5"
                              >
                                {Object.values(CARD_DEFINITIONS).map((c) => (
                                  <option key={c.kind} value={c.kind}>{c.name}</option>
                                ))}
                              </select>
                            ) : (
                              <select
                                value={rule.filter.color ?? ""}
                                onChange={(e) =>
                                  updateRule({
                                    filter: {
                                      ...rule.filter,
                                      color: e.target.value ? (e.target.value as "red" | "black") : undefined,
                                    },
                                  })
                                }
                                className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5"
                              >
                                <option value="">Mọi màu</option>
                                <option value="red">Đỏ (♥ ♦)</option>
                                <option value="black">Đen (♠ ♣)</option>
                              </select>
                            )}

                            <select
                              value={rule.asKind}
                              onChange={(e) => updateRule({ asKind: e.target.value })}
                              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5"
                            >
                              {Object.values(CARD_DEFINITIONS).map((c) => (
                                <option key={c.kind} value={c.kind}>
                                  Xem như: {c.name}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                max={4}
                                value={rule.cardCount}
                                onChange={(e) =>
                                  updateRule({ cardCount: Math.max(1, Number(e.target.value) || 1) })
                                }
                                className="w-16 rounded border border-stone-700 bg-stone-900 px-2 py-1.5"
                              />
                              <label className="inline-flex items-center gap-1 text-[11px] text-amber-200">
                                <input
                                  type="checkbox"
                                  checked={Boolean(rule.sameSuitOnly)}
                                  onChange={(e) =>
                                    updateRule({ sameSuitOnly: e.target.checked || undefined })
                                  }
                                  className="accent-amber-400"
                                />
                                Cùng chất
                              </label>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-stone-300">
                            {(
                              [
                                ["hand", "Tay"],
                                ["equip", "Trang bị"],
                              ] as const
                            ).map(([z, lbl]) => (
                              <label key={z} className="inline-flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={rule.filter.zones.includes(z)}
                                  onChange={(e) => {
                                    const nz = e.target.checked
                                      ? Array.from(new Set([...rule.filter.zones, z]))
                                      : rule.filter.zones.filter((x) => x !== z);
                                    updateRule({
                                      filter: { ...rule.filter, zones: nz.length ? nz : ["hand"] },
                                    });
                                  }}
                                  className="accent-emerald-400"
                                />
                                {lbl}
                              </label>
                            ))}
                            <span className="text-stone-600">|</span>
                            {(
                              [
                                ["play_phase", "Ra bài"],
                                ["respond_slash", "Đả xuất Sát"],
                                ["respond_dodge", "Đả xuất Thiểm"],
                                ["respond_dying", "Cứu hấp hối"],
                              ] as const
                            ).map(([u, lbl]) => (
                              <label key={u} className="inline-flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={rule.usages.includes(u)}
                                  onChange={(e) => {
                                    const nu = e.target.checked
                                      ? Array.from(new Set([...rule.usages, u]))
                                      : rule.usages.filter((x) => x !== u);
                                    updateRule({ usages: nu.length ? nu : ["play_phase"] });
                                  }}
                                  className="accent-amber-400"
                                />
                                {lbl}
                              </label>
                            ))}
                            <label className="inline-flex items-center gap-1 text-amber-200">
                              <input
                                type="checkbox"
                                checked={Boolean(rule.outsideOwnTurnOnly)}
                                onChange={(e) =>
                                  updateRule({ outsideOwnTurnOnly: e.target.checked || undefined })
                                }
                                className="accent-amber-400"
                              />
                              Ngoài lượt
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* D. PASSIVE MODIFIERS */}
                {(flow.passiveModifiers ?? []).length > 0 && (
                  <div className="space-y-2.5 rounded-xl border border-slate-700/60 border-l-4 border-l-purple-400/70 bg-[#1d222c] p-4">
                    <span className="text-xs font-bold text-purple-300">
                      🛡 CHỈ SỐ TĨNH / TỎA ĐỊNH ({flow.passiveModifiers!.length})
                    </span>
                    {flow.passiveModifiers!.map((pm, pIdx) => (
                      <div
                        key={pIdx}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/50 bg-[#232936] p-2.5"
                      >
                        <select
                          value={pm.type}
                          onChange={(e) => {
                            const list = [...flow.passiveModifiers!];
                            list[pIdx] = {
                              ...pm,
                              type: e.target.value as (typeof pm)["type"],
                            };
                            updateFlow({ passiveModifiers: list });
                          }}
                          className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
                        >
                          <option value="distance_offense_delta">Khoảng cách công kích (-1 = Mã Thuật)</option>
                          <option value="distance_defense_delta">Khoảng cách phòng thủ (+1)</option>
                          <option value="slash_limit_delta">Giới hạn dùng [Sát] (+999 = Bào Hao)</option>
                          <option value="hand_limit_delta">Giới hạn trữ bài trên tay</option>
                          <option value="require_extra_dodge">Yêu cầu thêm [Thiểm] (1 = Vô Song)</option>
                          <option value="immune_card_color">Miễn nhiễm bài màu...</option>
                          <option value="immune_card_kind">Miễn nhiễm loại bài...</option>
                        </select>
                        <input
                          type="number"
                          value={pm.value}
                          onChange={(e) => {
                            const list = [...flow.passiveModifiers!];
                            list[pIdx] = { ...pm, value: Number(e.target.value) || 0 };
                            updateFlow({ passiveModifiers: list });
                          }}
                          className="w-20 rounded border border-stone-700 bg-stone-900 px-2 py-1"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateFlow({
                              passiveModifiers: flow.passiveModifiers!.filter(
                                (_, i) => i !== pIdx
                              ),
                            })
                          }
                          className="ml-auto text-red-400"
                        >
                          Xóa
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <textarea
                  rows={14}
                  spellCheck={false}
                  value={draft.codeSource ?? ""}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, codeSource: e.target.value }))
                  }
                  className="w-full rounded-xl border border-purple-400/35 bg-[#09080c] p-3 font-mono text-xs leading-relaxed text-emerald-200 focus:border-purple-400 focus:outline-none"
                />
                <p className="text-[10.5px] text-stone-400">
                  Dùng cùng bộ 30+ <code className="text-amber-300">ctx.primitives</code> (chạy Node VM sandbox timeout 120ms).
                </p>
              </div>
            )}
          </div>

          {/* LIVE TEST RUNNER */}
          <div className="space-y-3 rounded-xl border border-slate-700/60 bg-[#181e27] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-bold text-sky-300">
                <Play className="h-4 w-4 text-sky-400" />
                TEST CHẠY THỬ KỸ NĂNG TRONG SANDBOX
              </h3>
              <div className="flex items-center gap-2">
                <select
                  value={testScenario}
                  onChange={(e) => setTestScenario(e.target.value as typeof testScenario)}
                  className="rounded-lg border border-slate-600/70 bg-[#13161d] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  <option value="after_damage">Kịch bản: Sau khi nhận 1 Sát thương</option>
                  <option value="play_phase">Kịch bản: Giai đoạn ra bài (Chủ động)</option>
                  <option value="phase_finish">Kịch bản: Kết thúc lượt (phase_finish)</option>
                  <option value="judge">Kịch bản: Mở Phán xét</option>
                  <option value="phase_prepare">Kịch bản: Giai đoạn chuẩn bị</option>
                </select>
                <button
                  type="button"
                  disabled={testing}
                  onClick={handleRunTest}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-black text-black hover:bg-sky-400 disabled:opacity-40"
                >
                  {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  Chạy Test
                </button>
              </div>
            </div>

            {testResult && (
              <div
                className={`rounded-lg border p-3 text-xs ${
                  testResult.ok
                    ? "border-emerald-500/40 bg-emerald-950/25"
                    : "border-red-500/40 bg-red-950/35"
                }`}
              >
                <p className={`font-bold ${testResult.ok ? "text-emerald-300" : "text-red-300"}`}>
                  {testResult.ok
                    ? `✓ Biên dịch & chạy thử thành công (${testResult.durationMs ?? 0}ms)`
                    : `✗ Lỗi: ${testResult.error}`}
                </p>
                {testResult.players && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {testResult.players.map((p, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-stone-700 bg-black/50 px-2 py-1 text-[11px] text-stone-200"
                      >
                        {p.name}: <strong>{p.hp}/{p.hpMax}♥</strong> · <strong>{p.handCount} lá</strong>
                      </span>
                    ))}
                  </div>
                )}
                {testResult.logs && testResult.logs.length > 0 && (
                  <div className="mt-2 max-h-40 overflow-y-auto rounded bg-black/60 p-2 font-mono text-[10.5px] text-stone-300">
                    {testResult.logs.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
