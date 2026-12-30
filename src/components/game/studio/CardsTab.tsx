"use client";

import { useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Code2,
  Loader2,
  Play,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  QC_2026_CARD_TEMPLATES,
  type FlowCardEffectSpecV2,
} from "@/game-engine";
import type {
  StudioCardEffectDsl,
  StudioCardRecord,
} from "@/lib/game-studio/types";
import { FlowStepBuilder } from "./FlowStepBuilder";

interface CardsTabProps {
  cards: StudioCardRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const DEFAULT_CARD_CODE = `// Trả về object chứa getLegalTargets và onResolveTarget
return {
  getLegalTargets(state, actorSeat) {
    return state.players
      .filter((p) => p.alive && p.seatIndex !== actorSeat)
      .map((p) => p.seatIndex);
  },
  onResolveTarget(ctx) {
    ctx.primitives.dealDamage(ctx.actorSeat, ctx.targetSeat, 1, "normal", ctx.cardIds);
    ctx.primitives.drawCards(ctx.actorSeat, 1, "Hiệu ứng lá bài");
  },
};`;

function defaultCardDsl(): StudioCardEffectDsl {
  return {
    targetScope: "other_alive",
    effects: [
      { op: "deal_damage", target: "target", amount: 1, element: "normal" },
    ],
  };
}

function slugifyKind(name: string): string {
  return (
    "custom_" +
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
  );
}

function defaultCardFlow(): FlowCardEffectSpecV2 {
  return {
    version: 2,
    targetScope: "other_alive",
    steps: [
      {
        op: "deal_damage",
        source: "self",
        target: "chosen_target",
        amount: { source: "const", value: 1 },
        element: "normal",
      },
    ],
  };
}

function emptyCard(): StudioCardRecord {
  return {
    kind: "",
    name: "",
    shortSubTitle: null,
    category: "scroll",
    isDelayedScroll: false,
    packLabel: "Tùy chỉnh · Studio",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "1 người chơi khác",
    effectLabel: "Gây 1 Sát thương cho mục tiêu.",
    description: "Giai đoạn ra bài, chọn 1 người chơi khác: gây 1 Sát thương.",
    element: null,
    equipSlot: null,
    weaponRange: null,
    imagePath: null,
    isSlash: false,
    isAoeScroll: false,
    effectMode: "dsl",
    effectDsl: null,
    effectFlow: defaultCardFlow(),
    effectCode: DEFAULT_CARD_CODE,
    deckCopies: [{ suit: "heart", rank: 7 }],
    enabled: true,
    isBuiltIn: false,
  };
}

export function CardsTab({ cards, onRefresh, onToast }: CardsTabProps) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [selectedKind, setSelectedKind] = useState<string>(cards[0]?.kind ?? "");
  const [draft, setDraft] = useState<StudioCardRecord>(cards[0] ?? emptyCard());
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    error?: string;
    durationMs?: number;
    logs?: string[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (catFilter !== "all" && c.category !== catFilter) return false;
      if (q && !`${c.name} ${c.kind}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cards, search, catFilter]);

  const selectCard = (c: StudioCardRecord) => {
    setSelectedKind(c.kind);
    setDraft({
      ...c,
      effectDsl: c.effectDsl ? structuredClone(c.effectDsl) : defaultCardDsl(),
      effectFlow: c.effectFlow ? structuredClone(c.effectFlow) : defaultCardFlow(),
      effectCode: c.effectCode ?? DEFAULT_CARD_CODE,
      deckCopies: c.deckCopies ? [...c.deckCopies] : [],
    });
    setTestResult(null);
  };

  const handleNew = () => {
    setSelectedKind("__new__");
    setDraft(emptyCard());
    setTestResult(null);
  };

  const handleUploadImage = async (file: File | null | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const kind = draft.kind.trim() || slugifyKind(draft.name || "card");
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Đọc file thất bại"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/game/studio/cards/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, imageDataUrl: dataUrl }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        imagePath?: string;
        sizeKb?: number;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.imagePath) {
        onToast(`Lỗi upload ảnh: ${data.error ?? "Thất bại"}`);
        return;
      }
      setDraft((prev) => ({
        ...prev,
        kind: prev.kind || kind,
        imagePath: data.imagePath!,
      }));
      onToast(`Đã nén & tải ảnh lá bài (${data.sizeKb ?? "?"} KB WebP)!`);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      onToast("Vui lòng nhập Tên lá bài.");
      return;
    }
    const finalKind = draft.kind.trim() || slugifyKind(draft.name);
    setSaving(true);
    try {
      const payload: StudioCardRecord = { ...draft, kind: finalKind };
      const res = await fetch("/api/game/studio/cards", {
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
        onToast(`Lỗi lưu bài: ${data.error ?? "Thất bại"}`);
        return;
      }
      await onRefresh();
      setSelectedKind(finalKind);
      setDraft(payload);
      onToast(
        `Đã lưu lá bài [${payload.name}] (${data.backend === "supabase" ? "Supabase" : "Local JSON"} · ${data.hotReloaded ? "Hot-reload OK" : "Chưa sync"})!`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft.kind || saving) return;
    if (
      !window.confirm(
        draft.isBuiltIn
          ? `Reset lá bài [${draft.name}] về mặc định?`
          : `Xóa lá bài [${draft.name}]?`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/game/studio/cards?kind=${encodeURIComponent(draft.kind)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await onRefresh();
        onToast(`Đã xóa/reset lá bài [${draft.name}].`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRunTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const finalKind = draft.kind.trim() || slugifyKind(draft.name || "test_card");
      const res = await fetch("/api/game/studio/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "card",
          card: { ...draft, kind: finalKind, name: draft.name || "Lá Thử" },
        }),
      });
      setTestResult(await res.json());
    } catch {
      setTestResult({ ok: false, error: "Lỗi kết nối API Test Runner." });
    } finally {
      setTesting(false);
    }
  };

  const cardFlow = draft.effectFlow ?? defaultCardFlow();

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[310px_1fr]">
      {/* LEFT LIST */}
      <aside className="flex min-h-0 flex-col border-b border-amber-500/20 bg-[#15110d] lg:border-b-0 lg:border-r">
        <div className="space-y-2 border-b border-amber-500/15 p-3">
          <button
            type="button"
            onClick={handleNew}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-black text-black hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Tạo Lá Bài Đánh Mới
          </button>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên / mã lá bài..."
              className="w-full rounded-lg border border-stone-700 bg-black/50 py-1.5 pl-8 pr-2.5 text-xs text-stone-100 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ["all", `Tất cả (${cards.length})`],
                ["basic", "Cơ bản"],
                ["scroll", "Cẩm nang"],
                ["equipment", "Trang bị"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCatFilter(k)}
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  catFilter === k
                    ? "border border-amber-400/60 bg-amber-500/25 text-amber-200"
                    : "border border-stone-800 bg-stone-900 text-stone-400 hover:text-stone-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.map((c) => {
            const active = selectedKind === c.kind;
            return (
              <button
                key={c.kind}
                type="button"
                onClick={() => selectCard(c)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? "border-amber-400 bg-amber-500/20 text-amber-100"
                    : "border-transparent bg-black/25 text-stone-300 hover:bg-black/45"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">{c.name}</p>
                  <p className="truncate font-mono text-[10px] text-stone-400">
                    {c.kind} · {c.deckCopies?.length ?? 0} lá
                  </p>
                </div>
                <span className="shrink-0 rounded bg-stone-900 px-1.5 py-0.5 text-[9.5px] font-bold text-stone-400">
                  {c.effectMode === "builtin"
                    ? "Core"
                    : c.effectMode.toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* RIGHT EDITOR */}
      <main className="min-h-0 overflow-y-auto bg-[#0e0b09] p-5">
        <div className="mx-auto max-w-4xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 pb-3">
            <div>
              <h2 className="font-serif-title text-base font-black text-amber-200">
                {selectedKind === "__new__"
                  ? "TẠO LÁ BÀI ĐÁNH MỚI"
                  : `LÁ BÀI: ${draft.name}`}
              </h2>
              <p className="text-[11px] text-stone-400">
                Sửa thông số, ảnh art WebP, và hiệu ứng (Core / Visual DSL / JS Sandbox) — chỉnh số lá ở tab Bộ bài.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {draft.kind && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {draft.isBuiltIn ? "Reset mặc định" : "Xóa"}
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-1.5 text-xs font-black text-black shadow hover:from-amber-300 hover:to-amber-500 disabled:opacity-40"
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

          {/* Preview + Core Metadata */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[150px_1fr]">
            <div className="flex flex-col items-center gap-2">
              <div className="relative h-[206px] w-[144px] overflow-hidden rounded-xl border border-amber-500/40 bg-stone-950 shadow-xl">
                {draft.imagePath ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={draft.imagePath}
                    alt={draft.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-3 text-center text-[11px] text-stone-500">
                    Chưa có ảnh art
                  </div>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUploadImage(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Tải ảnh (WebP)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Tên lá bài *
                </label>
                <input
                  value={draft.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setDraft((prev) => ({
                      ...prev,
                      name,
                      kind: selectedKind === "__new__" ? slugifyKind(name) : prev.kind,
                    }));
                  }}
                  placeholder="vd: Thủy Yêm Thất Quân"
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Mã lá bài (kind) *
                </label>
                <input
                  value={draft.kind}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, kind: e.target.value }))
                  }
                  placeholder="vd: scroll_drowning"
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-amber-200"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Loại bài
                </label>
                <select
                  value={draft.category}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      category: e.target.value as StudioCardRecord["category"],
                    }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2"
                >
                  <option value="basic">Cơ bản</option>
                  <option value="scroll">Cẩm nang</option>
                  <option value="equipment">Trang bị</option>
                </select>
              </div>

              {draft.category === "equipment" ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-bold text-stone-300">
                      Ô Trang bị
                    </label>
                    <select
                      value={draft.equipSlot ?? "weapon"}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          equipSlot: e.target.value as StudioCardRecord["equipSlot"],
                        }))
                      }
                      className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-2"
                    >
                      <option value="weapon">Vũ khí</option>
                      <option value="armor">Phòng cụ</option>
                      <option value="horse_minus">Ngựa Công (-1)</option>
                      <option value="horse_plus">Ngựa Thủ (+1)</option>
                      <option value="treasure">Bảo vật</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-stone-300">
                      Tầm đánh
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={9}
                      value={draft.weaponRange ?? 1}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          weaponRange: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-2"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block font-bold text-stone-300">
                    Thuộc tính Sát thương
                  </label>
                  <select
                    value={draft.element ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        element: e.target.value
                          ? (e.target.value as StudioCardRecord["element"])
                          : null,
                      }))
                    }
                    className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2"
                  >
                    <option value="">Không có</option>
                    <option value="normal">Thường</option>
                    <option value="fire">Hỏa</option>
                    <option value="thunder">Lôi</option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Thời điểm dùng
                </label>
                <input
                  value={draft.timingLabel}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, timingLabel: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Mục tiêu
                </label>
                <input
                  value={draft.targetLabel}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, targetLabel: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-stone-300">
                  Mô tả đầy đủ
                </label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      description: e.target.value,
                      effectLabel: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="accent-amber-400"
                  />
                  Bật lá bài này trong bộ bài
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.isDelayedScroll}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        isDelayedScroll: e.target.checked,
                      }))
                    }
                    className="accent-sky-400"
                  />
                  Cẩm nang Thời gian (đặt vào khu Phán xét)
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.isAoeScroll}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        isAoeScroll: e.target.checked,
                      }))
                    }
                    className="accent-amber-400"
                  />
                  Cẩm nang toàn bàn (AOE)
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.isSlash}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, isSlash: e.target.checked }))
                    }
                    className="accent-amber-400"
                  />
                  Tính là lá [Sát]
                </label>
              </div>
            </div>
          </div>

          {/* Card Effect Mode */}
          <div className="rounded-xl border border-amber-500/25 bg-[#15110d] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap rounded-lg border border-stone-700 bg-black/50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, effectMode: "builtin" }))
                  }
                  className={`rounded-md px-3 py-1.5 font-bold ${
                    draft.effectMode === "builtin"
                      ? "bg-amber-500 text-black"
                      : "text-stone-300"
                  }`}
                >
                  Mặc định Core
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      effectMode: "dsl",
                      effectFlow: prev.effectFlow ?? defaultCardFlow(),
                    }))
                  }
                  className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-bold ${
                    draft.effectMode === "dsl"
                      ? "bg-emerald-500 text-black"
                      : "text-stone-300"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Visual Flow v2 (No-Code)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      effectMode: "code",
                      effectCode: prev.effectCode ?? DEFAULT_CARD_CODE,
                    }))
                  }
                  className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-bold ${
                    draft.effectMode === "code"
                      ? "bg-purple-500 text-white"
                      : "text-stone-300"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Code JS Sandbox
                </button>
              </div>
            </div>

            {draft.effectMode === "builtin" && (
              <div className="space-y-1.5 rounded-lg border border-amber-500/25 bg-black/40 p-3 text-xs text-stone-300">
                <p className="font-bold text-amber-200">
                  ⚙ Logic Core đang chạy trong Engine (`engine.ts` &amp; `deck-v1.ts`):
                </p>
                <p>
                  • <strong>Thời điểm:</strong> {draft.timingLabel}
                </p>
                <p>
                  • <strong>Mục tiêu:</strong> {draft.targetLabel}
                </p>
                <p>
                  • <strong>Hiệu quả:</strong> {draft.effectLabel || draft.description}
                </p>
                <p className="pt-1 text-[11px] text-stone-400">
                  Muốn chỉnh sửa hoặc ghi đè hiệu ứng lá bài này mà không sửa file code? Chuyển sang tab{" "}
                  <strong className="text-emerald-300">Visual Flow v2</strong> hoặc{" "}
                  <strong className="text-purple-300">Code JS Sandbox</strong> ở trên.
                </p>
              </div>
            )}

            {draft.effectMode === "dsl" && (
              <div className="space-y-3 text-xs">
                {/* 5 QC 2026 Card Templates */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-950/20 p-2.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                    <BookOpen className="h-3.5 w-3.5" />
                    Mẫu nhanh QC 2026:
                  </span>
                  {QC_2026_CARD_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({
                          ...prev,
                          isDelayedScroll: Boolean(tpl.isDelayedScroll),
                          description: prev.description || tpl.description,
                          effectFlow: structuredClone(tpl.spec),
                        }));
                        onToast(`Đã nạp mẫu lá bài [${tpl.title}]!`);
                      }}
                      className="rounded border border-emerald-400/40 bg-black/40 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/20"
                    >
                      {tpl.title.split(":")[0]}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block font-bold text-stone-300">
                    Phạm vi chọn mục tiêu
                  </label>
                  <select
                    value={cardFlow.targetScope}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        effectFlow: {
                          ...cardFlow,
                          targetScope: e.target.value as FlowCardEffectSpecV2["targetScope"],
                        },
                      }))
                    }
                    className="rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5"
                  >
                    <option value="other_alive">1 người chơi khác bất kỳ</option>
                    <option value="other_in_range">1 người chơi khác trong cự ly 1</option>
                    <option value="self">Bản thân</option>
                    <option value="all_other_alive">Tất cả người chơi khác (AOE)</option>
                    <option value="all_alive">Tất cả mọi người (AOE)</option>
                  </select>
                </div>

                <FlowStepBuilder
                  title="Chuỗi bước hành động khi lá bài có hiệu lực (hoặc sau khi Phán xét với Cẩm nang Thời gian)"
                  steps={cardFlow.steps}
                  onChange={(steps) =>
                    setDraft((prev) => ({
                      ...prev,
                      effectFlow: { ...cardFlow, steps },
                    }))
                  }
                />
              </div>
            )}

            {draft.effectMode === "code" && (
              <textarea
                rows={11}
                spellCheck={false}
                value={draft.effectCode ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, effectCode: e.target.value }))
                }
                className="w-full rounded-xl border border-purple-400/35 bg-[#09080c] p-3 font-mono text-xs text-emerald-200 focus:border-purple-400 focus:outline-none"
              />
            )}
          </div>

          {/* Card Test Runner */}
          <div className="rounded-xl border border-sky-500/30 bg-[#10161c] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-black text-sky-200">
                <Play className="h-4 w-4 text-sky-400" />
                TEST ĐÁNH THỬ LÁ BÀI TRONG SANDBOX
              </h3>
              <button
                type="button"
                disabled={testing}
                onClick={handleRunTest}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-black text-black hover:bg-sky-400 disabled:opacity-40"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                Đánh thử ngay
              </button>
            </div>
            {testResult && (
              <div
                className={`rounded-lg border p-3 text-xs ${
                  testResult.ok
                    ? "border-emerald-500/40 bg-emerald-950/25"
                    : "border-red-500/40 bg-red-950/35"
                }`}
              >
                <p
                  className={`font-bold ${
                    testResult.ok ? "text-emerald-300" : "text-red-300"
                  }`}
                >
                  {testResult.ok
                    ? `✓ Đánh thử thành công (${testResult.durationMs ?? 0}ms)`
                    : `✗ Lỗi: ${testResult.error}`}
                </p>
                {testResult.logs && testResult.logs.length > 0 && (
                  <div className="mt-2 max-h-36 overflow-y-auto rounded bg-black/60 p-2 font-mono text-[10.5px] text-stone-300">
                    {testResult.logs.map((l, i) => (
                      <div key={i}>{l}</div>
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
