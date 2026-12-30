"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Crop,
  Download,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { FACTION_COLORS, FACTION_LABELS } from "@/game-engine";
import type {
  StudioGeneralRecord,
  StudioSkillRecord,
} from "@/lib/game-studio/types";

export interface ArchiveGeneralSummary {
  id: string;
  name: string;
  title: string | null;
  hp: number | null;
  gender: string | null;
  factionSlug: string | null;
  secondaryFactionSlug: string | null;
  packName: string | null;
  companion: string | null;
  imageUrl: string | null;
  skills: Array<{
    name: string;
    description: string;
    tags?: string[];
    frequency?: string | null;
  }>;
}

interface GeneralsTabProps {
  generals: StudioGeneralRecord[];
  skills: StudioSkillRecord[];
  archiveGenerals: ArchiveGeneralSummary[];
  onRefresh: () => Promise<void>;
  onJumpToNewSkill: (suggestedName?: string, suggestedDesc?: string, suggestedTags?: string[]) => void;
  onToast: (msg: string) => void;
}

function slugifyId(name: string): string {
  return (
    "gz_" +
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

function mapArchiveFaction(
  slug?: string | null
): "wei" | "shu" | "wu" | "qun" {
  const s = (slug ?? "").toLowerCase();
  if (s.includes("wei") || s.includes("nguy")) return "wei";
  if (s.includes("shu") || s.includes("thuc")) return "shu";
  if (s.includes("wu") || s.includes("ngo")) return "wu";
  return "qun";
}

function emptyGeneral(): StudioGeneralRecord {
  return {
    id: "",
    archiveCardId: null,
    name: "",
    title: "",
    packName: "Studio Custom",
    faction: "wei",
    secondaryFaction: null,
    hp: 2,
    gender: "male",
    imageUrl: "",
    skillIds: [],
    companionNames: [],
    enabled: true,
    isBuiltIn: false,
  };
}

export function GeneralsTab({
  generals,
  skills,
  archiveGenerals,
  onRefresh,
  onJumpToNewSkill,
  onToast,
}: GeneralsTabProps) {
  const [search, setSearch] = useState("");
  const [factionFilter, setFactionFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string>(generals[0]?.id ?? "");
  const [draft, setDraft] = useState<StudioGeneralRecord>(
    generals[0] ?? emptyGeneral()
  );
  const [companionText, setCompanionText] = useState<string>(
    (generals[0]?.companionNames ?? []).join(", ")
  );
  const [saving, setSaving] = useState(false);

  // Archive Import Drawer
  const [importOpen, setImportOpen] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return generals.filter((g) => {
      if (factionFilter !== "all" && g.faction !== factionFilter) return false;
      if (
        q &&
        !`${g.name} ${g.title ?? ""} ${g.id}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [generals, search, factionFilter]);

  const filteredArchive = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return archiveGenerals.slice(0, 40);
    return archiveGenerals
      .filter((a) =>
        `${a.name} ${a.title ?? ""} ${a.packName ?? ""}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 40);
  }, [archiveGenerals, archiveSearch]);

  const selectGeneral = (g: StudioGeneralRecord) => {
    setSelectedId(g.id);
    setDraft({ ...g, skillIds: [...g.skillIds], companionNames: [...g.companionNames] });
    setCompanionText(g.companionNames.join(", "));
  };

  const handleNew = () => {
    const blank = emptyGeneral();
    setSelectedId("__new__");
    setDraft(blank);
    setCompanionText("");
  };

  const handleImportFromArchive = (row: ArchiveGeneralSummary) => {
    const genId = slugifyId(row.name);
    const companions = row.companion
      ? row.companion
          .split(/[,;/|]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    // Match any existing skill by normalized name
    const matchedSkillIds: string[] = [];
    for (const ask of row.skills) {
      const found = skills.find(
        (s) => s.name.trim().toLowerCase() === ask.name.trim().toLowerCase()
      );
      if (found) matchedSkillIds.push(found.id);
    }

    const next: StudioGeneralRecord = {
      id: genId,
      archiveCardId: row.id,
      name: row.name,
      title: row.title ?? "",
      packName: row.packName ?? "Quốc Chiến",
      faction: mapArchiveFaction(row.factionSlug),
      secondaryFaction: row.secondaryFactionSlug
        ? mapArchiveFaction(row.secondaryFactionSlug)
        : null,
      hp: row.hp && row.hp > 0 ? row.hp : 2,
      gender:
        row.gender === "female"
          ? "female"
          : row.gender === "unknown"
            ? "unknown"
            : "male",
      imageUrl: row.imageUrl ?? "",
      skillIds: matchedSkillIds,
      companionNames: companions,
      enabled: true,
      isBuiltIn: false,
    };
    setSelectedId("__new__");
    setDraft(next);
    setCompanionText(companions.join(", "));
    setImportOpen(false);
    onToast(
      `Đã kéo dữ liệu [${row.name}] từ Archive (${matchedSkillIds.length}/${row.skills.length} kỹ năng khớp sẵn).`
    );
  };

  const toggleSkill = (sid: string) => {
    setDraft((prev) => ({
      ...prev,
      skillIds: prev.skillIds.includes(sid)
        ? prev.skillIds.filter((x) => x !== sid)
        : [...prev.skillIds, sid],
    }));
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      onToast("Vui lòng nhập Tên tướng.");
      return;
    }
    const finalId = draft.id.trim() || slugifyId(draft.name);
    setSaving(true);
    try {
      const payload: StudioGeneralRecord = {
        ...draft,
        id: finalId,
        companionNames: companionText
          .split(/[,;/|]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = await fetch("/api/game/studio/generals", {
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
        onToast(`Lỗi: ${data.error ?? "Lưu thất bại"}`);
        return;
      }
      await onRefresh();
      setSelectedId(finalId);
      setDraft(payload);
      onToast(
        `Đã lưu tướng [${payload.name}] (${data.backend === "supabase" ? "Supabase" : "Local JSON"} · ${data.hotReloaded ? "Hot-reload OK" : "Chưa sync game-server"})!`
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
          ? `Xóa bản chỉnh sửa của tướng [${draft.name}] (quay về mặc định)?`
          : `Xóa tướng tùy chỉnh [${draft.name}]?`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/game/studio/generals?id=${encodeURIComponent(draft.id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await onRefresh();
        onToast(`Đã xóa/reset tướng [${draft.name}].`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[310px_1fr]">
      {/* LEFT LIST */}
      <aside className="flex min-h-0 flex-col border-b border-amber-500/20 bg-[#15110d] lg:border-b-0 lg:border-r">
        <div className="space-y-2 border-b border-amber-500/15 p-3">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={handleNew}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-black text-black hover:bg-amber-400"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Tướng mới
            </button>
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              Import Archive
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tướng..."
              className="w-full rounded-lg border border-stone-700 bg-black/50 py-1.5 pl-8 pr-2.5 text-xs text-stone-100 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(["all", "wei", "shu", "wu", "qun"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFactionFilter(f)}
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  factionFilter === f
                    ? "border border-amber-400/60 bg-amber-500/25 text-amber-200"
                    : "border border-stone-800 bg-stone-900 text-stone-400 hover:text-stone-200"
                }`}
              >
                {f === "all" ? `Tất cả (${generals.length})` : FACTION_LABELS[f]}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.map((g) => {
            const active = selectedId === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => selectGeneral(g)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? "border-amber-400 bg-amber-500/20 text-amber-100"
                    : "border-transparent bg-black/25 text-stone-300 hover:bg-black/45"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: FACTION_COLORS[g.faction] }}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{g.name}</p>
                    <p className="truncate text-[10px] text-stone-400">
                      {g.hp}♥ · {g.skillIds.length} kỹ năng
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded bg-stone-900 px-1.5 py-0.5 text-[10px] text-stone-400">
                  {g.enabled ? (g.isBuiltIn ? "Core" : "Custom") : "Ẩn"}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* RIGHT EDITOR */}
      <main className="min-h-0 overflow-y-auto bg-[#0e0b09] p-5">
        {importOpen && (
          <div className="mb-5 rounded-xl border border-sky-400/40 bg-sky-950/25 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black text-sky-200">
                📥 IMPORT TƯỚNG TỪ SANGUOSHA ARCHIVE ({archiveGenerals.length} lá)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="text-xs text-stone-400 hover:text-white"
              >
                Đóng
              </button>
            </div>
            <input
              value={archiveSearch}
              onChange={(e) => setArchiveSearch(e.target.value)}
              placeholder="Gõ tên tướng trong Archive để kéo về (vd: Tư Mã Ý, Lục Tốn, Giả Hủ)..."
              className="mt-2.5 w-full rounded-lg border border-sky-400/40 bg-black/60 px-3 py-2 text-xs text-stone-100 focus:border-sky-300 focus:outline-none"
            />
            <div className="mt-2.5 grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2 md:grid-cols-3">
              {filteredArchive.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => handleImportFromArchive(row)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-stone-800 bg-black/45 px-2.5 py-2 text-left text-xs hover:border-sky-400"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-amber-100">
                      {row.name}
                    </p>
                    <p className="truncate text-[10px] text-stone-400">
                      {row.packName ?? "Archive"} · {row.hp ?? "?"}♥ ·{" "}
                      {row.skills.length} skill
                    </p>
                  </div>
                  <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                    Chọn
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mx-auto max-w-4xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 pb-3">
            <div>
              <h2 className="font-serif-title text-base font-black text-amber-200">
                {selectedId === "__new__"
                  ? "TẠO NHÂN VẬT MỚI"
                  : `CHỈNH SỬA: ${draft.name}`}
              </h2>
              <p className="text-[11px] text-stone-400">
                Lưu xong sẽ hot-reload thẳng vào phòng chơi (không cần restart server).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {draft.id && (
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

          {/* Core Fields Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Tên Tướng *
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
                placeholder="vd: Tư Mã Ý"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                ID (duy nhất) *
              </label>
              <input
                value={draft.id}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, id: e.target.value }))
                }
                placeholder="vd: gz_si_ma_yi"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-amber-200 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Danh hiệu
              </label>
              <input
                value={draft.title ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="vd: Lang Cố Chi Quỷ"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Thế lực chính
              </label>
              <select
                value={draft.faction}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    faction: e.target.value as StudioGeneralRecord["faction"],
                  }))
                }
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="wei">Ngụy</option>
                <option value="shu">Thục</option>
                <option value="wu">Ngô</option>
                <option value="qun">Quần</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Thế lực phụ (Song thế lực)
              </label>
              <select
                value={draft.secondaryFaction ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    secondaryFaction: e.target.value
                      ? (e.target.value as StudioGeneralRecord["faction"])
                      : null,
                  }))
                }
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="">Không có</option>
                <option value="wei">Ngụy</option>
                <option value="shu">Thục</option>
                <option value="wu">Ngô</option>
                <option value="qun">Quần</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Sinh lực (♥)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="10"
                  value={draft.hp}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      hp: Number(e.target.value) || 2,
                    }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Giới tính
                </label>
                <select
                  value={draft.gender}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      gender: e.target.value as StudioGeneralRecord["gender"],
                    }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
                >
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                  <option value="unknown">Ẩn</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Gói mở rộng
              </label>
              <input
                value={draft.packName ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, packName: e.target.value }))
                }
                placeholder="Quốc Chiến – Tiêu Chuẩn"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-stone-300">
                Cặp Châu Liên (cách nhau bởi dấu phẩy)
              </label>
              <input
                value={companionText}
                onChange={(e) => setCompanionText(e.target.value)}
                placeholder="vd: Trương Xuân Hoa, Gia Cát Lượng"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 flex items-center justify-between font-bold text-stone-300">
                <span>Ảnh chân dung (tự ưu tiên ảnh đã cắt tại Cắt ảnh tướng)</span>
                <Link
                  href="/play/portrait-cropper"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-300 hover:underline"
                >
                  <Crop className="h-3 w-3" />
                  Mở Studio Cắt ảnh
                </Link>
              </label>
              <input
                value={draft.imageUrl ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, imageUrl: e.target.value }))
                }
                placeholder="Để trống nếu đã cắt tại /play/portrait-cropper hoặc dán URL ảnh..."
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Enabled Toggle */}
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-stone-200">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
              }
              className="accent-amber-400"
            />
            Bật tướng này trong pool chọn tướng của ván đấu
          </label>

          {/* Skill Picker */}
          <div className="rounded-xl border border-amber-500/25 bg-[#15110d] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-black text-amber-200">
                  KỸ NĂNG GẮN CHO TƯỚNG ({draft.skillIds.length} đã chọn)
                </h3>
                <p className="text-[11px] text-stone-400">
                  Tick chọn từ kho kỹ năng hoặc tạo kỹ năng mới ở tab Kỹ năng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToNewSkill()}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo kỹ năng mới
              </button>
            </div>

            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {skills.map((sk) => {
                const checked = draft.skillIds.includes(sk.id);
                return (
                  <label
                    key={sk.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-xs transition-colors ${
                      checked
                        ? "border-amber-400 bg-amber-500/15 text-amber-50"
                        : "border-stone-800 bg-black/30 text-stone-300 hover:border-stone-600"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSkill(sk.id)}
                      className="mt-0.5 accent-amber-400"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold">{sk.name}</span>
                        <span className="font-mono text-[10px] text-stone-400">
                          {sk.id}
                        </span>
                        {sk.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-200"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[10.5px] text-stone-400">
                        {sk.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
