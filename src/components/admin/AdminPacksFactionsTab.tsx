"use client";

import { useState } from "react";
import { Edit3, Plus, Trash2, X } from "lucide-react";
import type { Faction, Pack } from "@/types/database";
import { GAME_MODE_LABELS, getEffectiveGameMode, slugify } from "@/lib/utils";

interface AdminPacksFactionsTabProps {
  packs: Pack[];
  setPacks: React.Dispatch<React.SetStateAction<Pack[]>>;
  factions: Faction[];
  setFactions: React.Dispatch<React.SetStateAction<Faction[]>>;
  onFlash: (type: "ok" | "err", text: string) => void;
}

export function AdminPacksFactionsTab({
  packs,
  setPacks,
  factions,
  setFactions,
  onFlash,
}: AdminPacksFactionsTabProps) {
  const [packName, setPackName] = useState("");
  const [packPrefix, setPackPrefix] = useState("");
  const [packGameMode, setPackGameMode] = useState<"guozhan" | "standard">(
    "guozhan"
  );
  const [packIsDiy, setPackIsDiy] = useState(false);
  const [editingPack, setEditingPack] = useState<Pack | null>(null);
  const [editPackName, setEditPackName] = useState("");
  const [editPackPrefix, setEditPackPrefix] = useState("");
  const [editPackMode, setEditPackMode] = useState<"guozhan" | "standard">(
    "guozhan"
  );
  const [editPackIsDiy, setEditPackIsDiy] = useState(false);
  const [editPackSort, setEditPackSort] = useState("50");

  const [facName, setFacName] = useState("");
  const [facSlug, setFacSlug] = useState("");
  const [facZh, setFacZh] = useState("");
  const [facColor, setFacColor] = useState("#eab308");
  const [editingFaction, setEditingFaction] = useState<Faction | null>(null);
  const [editFacName, setEditFacName] = useState("");
  const [editFacSlug, setEditFacSlug] = useState("");
  const [editFacZh, setEditFacZh] = useState("");
  const [editFacColor, setEditFacColor] = useState("#64748b");
  const [editFacSort, setEditFacSort] = useState("1");

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packName.trim()) return;
    const res = await fetch("/api/packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: packName.trim(),
        code_prefix: packPrefix.trim() || null,
        is_diy: packIsDiy,
        game_mode: packGameMode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Tạo Pack thất bại.");
    } else {
      setPacks((prev) => [...prev, data.pack]);
      setPackName("");
      setPackPrefix("");
      onFlash("ok", `Đã tạo Pack "${data.pack.name}".`);
    }
  };

  const openEditPack = (p: Pack) => {
    setEditingPack(p);
    setEditPackName(p.name);
    setEditPackPrefix(p.code_prefix ?? "");
    setEditPackMode(getEffectiveGameMode(p.game_mode));
    setEditPackIsDiy(p.is_diy);
    setEditPackSort(String(p.sort_order ?? 50));
  };

  const handleSavePackEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPack || !editPackName.trim()) return;
    const res = await fetch(`/api/packs/${editingPack.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editPackName.trim(),
        code_prefix: editPackPrefix.trim() || null,
        game_mode: editPackMode,
        is_diy: editPackIsDiy,
        sort_order: parseInt(editPackSort, 10) || 50,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Sửa Pack thất bại.");
    } else {
      setPacks((prev) =>
        prev.map((p) => (p.id === editingPack.id ? data.pack : p))
      );
      setEditingPack(null);
      onFlash("ok", `Đã cập nhật Pack "${data.pack.name}".`);
    }
  };

  const handleDeletePack = async (id: string, name: string) => {
    if (
      !confirm(
        `Xóa Pack "${name}"? (Chỉ xóa được khi không còn lá bài bên trong)`
      )
    )
      return;
    const res = await fetch(`/api/packs/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Không thể xóa Pack.");
    } else {
      setPacks((prev) => prev.filter((p) => p.id !== id));
      onFlash("ok", `Đã xóa Pack "${name}".`);
    }
  };

  const handleCreateFaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facName.trim()) return;
    const res = await fetch("/api/factions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: facName.trim(),
        slug: facSlug.trim() || undefined,
        name_zh: facZh.trim() || null,
        color_hex: facColor,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Thêm thế lực thất bại.");
    } else {
      setFactions((prev) => [...prev, data.faction]);
      setFacName("");
      setFacSlug("");
      setFacZh("");
      onFlash("ok", `Đã thêm thế lực "${data.faction.name}" (slug: ${data.faction.slug}).`);
    }
  };

  const openEditFaction = (f: Faction) => {
    setEditingFaction(f);
    setEditFacName(f.name);
    setEditFacSlug(f.slug);
    setEditFacZh(f.name_zh ?? "");
    setEditFacColor(f.color_hex);
    setEditFacSort(String(f.sort_order ?? 1));
  };

  const handleSaveFactionEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFaction || !editFacName.trim()) return;
    const res = await fetch(`/api/factions/${editingFaction.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editFacName.trim(),
        slug: editFacSlug.trim(),
        name_zh: editFacZh.trim() || null,
        color_hex: editFacColor,
        sort_order: parseInt(editFacSort, 10) || 1,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Sửa thế lực thất bại.");
    } else {
      setFactions((prev) =>
        prev.map((f) => (f.id === editingFaction.id ? data.faction : f))
      );
      setEditingFaction(null);
      onFlash("ok", `Đã cập nhật thế lực "${data.faction.name}" (slug: ${data.faction.slug}).`);
    }
  };

  const handleDeleteFaction = async (f: Faction) => {
    if (
      !confirm(
        `Xóa thế lực "${f.name}"? (Chỉ xóa được khi không còn lá bài nào thuộc thế lực này)`
      )
    )
      return;
    const res = await fetch(`/api/factions/${f.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Không thể xóa thế lực.");
    } else {
      setFactions((prev) => prev.filter((item) => item.id !== f.id));
      onFlash("ok", `Đã xóa thế lực "${f.name}".`);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Packs */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Quản lý Pack ({packs.length})
          </h2>

          <form onSubmit={handleCreatePack} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              required
              value={packName}
              onChange={(e) => setPackName(e.target.value)}
              placeholder="Tên Pack mới..."
              className="col-span-4 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
            />
            <select
              value={packGameMode}
              onChange={(e) =>
                setPackGameMode(e.target.value as "guozhan" | "standard")
              }
              className="col-span-3 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
            >
              <option value="guozhan">Quốc Chiến</option>
              <option value="standard">Vương Triều</option>
            </select>
            <input
              type="text"
              value={packPrefix}
              onChange={(e) => setPackPrefix(e.target.value)}
              placeholder="Tiền tố"
              className="col-span-2 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
            />
            <label className="col-span-2 flex items-center justify-center gap-1 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={packIsDiy}
                onChange={(e) => setPackIsDiy(e.target.checked)}
              />
              DIY
            </label>
            <button
              type="submit"
              className="col-span-1 inline-flex items-center justify-center rounded-lg bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold text-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
            {packs.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold">{p.name}</span>
                  {p.code_prefix && (
                    <span className="ml-1.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      [{p.code_prefix}]
                    </span>
                  )}
                  <span className="ml-1.5 rounded border gold-border px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                    {GAME_MODE_LABELS[getEffectiveGameMode(p.game_mode)]}
                  </span>
                  <span
                    className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      p.is_diy
                        ? "bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
                        : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    {p.is_diy ? "DIY" : "Chính thức"}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditPack(p)}
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                    title="Sửa Pack"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePack(p.id, p.name)}
                    className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                    title="Xóa Pack"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Factions */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Quản lý Thế lực ({factions.length})
          </h2>

          <form
            onSubmit={handleCreateFaction}
            className="grid grid-cols-12 gap-2"
          >
            <input
              type="text"
              required
              value={facName}
              onChange={(e) => setFacName(e.target.value)}
              placeholder="Tên thế lực (vd: Thần)"
              className="col-span-4 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={facSlug}
              onChange={(e) => setFacSlug(e.target.value)}
              placeholder="Slug (vd: god, ye)"
              title="Mã slug viết thường dùng tạo mã thẻ tự động (bỏ trống sẽ tự tạo)"
              className="col-span-3 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              value={facZh}
              onChange={(e) => setFacZh(e.target.value)}
              placeholder="Hán (神)"
              className="col-span-2 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
            />
            <input
              type="color"
              value={facColor}
              onChange={(e) => setFacColor(e.target.value)}
              className="col-span-2 h-8 w-full rounded cursor-pointer bg-transparent"
            />
            <button
              type="submit"
              className="col-span-1 inline-flex items-center justify-center rounded-lg bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold text-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
            {factions.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-white"
                    style={{ backgroundColor: f.color_hex }}
                  >
                    {f.name_zh && (
                      <span className="font-serif-title">{f.name_zh}</span>
                    )}
                    <span>{f.name}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                    slug: {f.slug} • #{f.sort_order}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditFaction(f)}
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                    title="Sửa Thế lực"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteFaction(f)}
                    className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                    title="Xóa Thế lực"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {editingPack && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Sửa Pack: {editingPack.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPack(null)}
                className="p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSavePackEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editPackName}
                onChange={(e) => setEditPackName(e.target.value)}
                placeholder="Tên Pack"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editPackMode}
                  onChange={(e) =>
                    setEditPackMode(e.target.value as "guozhan" | "standard")
                  }
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                >
                  <option value="guozhan">Quốc Chiến</option>
                  <option value="standard">Vương Triều</option>
                </select>
                <select
                  value={editPackIsDiy ? "diy" : "official"}
                  onChange={(e) => setEditPackIsDiy(e.target.value === "diy")}
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                >
                  <option value="official">Chính thức</option>
                  <option value="diy">DIY</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={editPackPrefix}
                  onChange={(e) => setEditPackPrefix(e.target.value)}
                  placeholder="Mã tiền tố"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-mono"
                />
                <input
                  type="number"
                  value={editPackSort}
                  onChange={(e) => setEditPackSort(e.target.value)}
                  placeholder="Thứ tự sắp xếp"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPack(null)}
                  className="rounded-lg border gold-border px-3 py-1.5 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] cursor-pointer"
                >
                  Lưu Pack
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingFaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-sm rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Sửa Thế lực: {editingFaction.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingFaction(null)}
                className="p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFactionEdit} className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Tên thế lực
                </label>
                <input
                  type="text"
                  required
                  value={editFacName}
                  onChange={(e) => setEditFacName(e.target.value)}
                  placeholder="Tên thế lực"
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Slug (dùng tạo mã thẻ tự động, vd: wei, ye, god)
                </label>
                <input
                  type="text"
                  required
                  value={editFacSlug}
                  onChange={(e) => setEditFacSlug(e.target.value)}
                  placeholder="vd: ye"
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono"
                />
                {slugify(editFacSlug) && (
                  <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                    Mã thẻ tự động:{" "}
                    <code className="text-[var(--accent-gold)]">
                      G.{slugify(editFacSlug).toUpperCase()} 001
                    </code>{" "}
                    /{" "}
                    <code className="text-[var(--accent-gold)]">
                      {slugify(editFacSlug).toUpperCase()} 001
                    </code>
                    {editingFaction.is_default && (
                      <span className="block mt-0.5 text-amber-300/80">
                        Lưu ý: 5 thế lực mặc định (wei, shu, wu, qun, jin) dùng để khớp OCR tự động.
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={editFacZh}
                  onChange={(e) => setEditFacZh(e.target.value)}
                  placeholder="Chữ Hán"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                />
                <input
                  type="color"
                  value={editFacColor}
                  onChange={(e) => setEditFacColor(e.target.value)}
                  className="h-9 w-full rounded cursor-pointer bg-transparent"
                />
                <input
                  type="number"
                  value={editFacSort}
                  onChange={(e) => setEditFacSort(e.target.value)}
                  placeholder="Thứ tự"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingFaction(null)}
                  className="rounded-lg border gold-border px-3 py-1.5 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] cursor-pointer"
                >
                  Lưu Thế lực
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
