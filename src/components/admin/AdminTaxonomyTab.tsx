"use client";

import { useState } from "react";
import { Edit3, Plus, Trash2, X } from "lucide-react";
import type { SkillTaxonomyItem, SkillTaxonomyKind } from "@/types/database";

interface AdminTaxonomyTabProps {
  taxonomy: SkillTaxonomyItem[];
  setTaxonomy: React.Dispatch<React.SetStateAction<SkillTaxonomyItem[]>>;
  onFlash: (type: "ok" | "err", text: string) => void;
}

export function AdminTaxonomyTab({
  taxonomy,
  setTaxonomy,
  onFlash,
}: AdminTaxonomyTabProps) {
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#d4aa58");
  const [newFreqName, setNewFreqName] = useState("");
  const [newFreqColor, setNewFreqColor] = useState("#10b981");
  const [editingTax, setEditingTax] = useState<SkillTaxonomyItem | null>(null);
  const [editTaxName, setEditTaxName] = useState("");
  const [editTaxColor, setEditTaxColor] = useState("#10b981");

  const tagItems = taxonomy.filter((t) => t.kind === "tag");
  const freqItems = taxonomy.filter((t) => t.kind === "frequency");

  const handleAddTaxonomy = async (
    e: React.FormEvent,
    kind: SkillTaxonomyKind
  ) => {
    e.preventDefault();
    const name = (kind === "tag" ? newTagName : newFreqName).trim();
    const color = kind === "tag" ? newTagColor : newFreqColor;
    if (!name) return;

    const res = await fetch("/api/skill-taxonomy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind,
        name,
        color_hex: color || null,
        sort_order: (kind === "tag" ? tagItems.length : freqItems.length) + 1,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Thêm mục thất bại.");
    } else {
      setTaxonomy((prev) => [...prev, data.item]);
      if (kind === "tag") setNewTagName("");
      else setNewFreqName("");
      onFlash("ok", `Đã thêm "${data.item.name}"!`);
    }
  };

  const handleSaveTaxonomyEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTax || !editTaxName.trim()) return;
    const res = await fetch(`/api/skill-taxonomy/${editingTax.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editTaxName.trim(),
        color_hex: editTaxColor || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Cập nhật thất bại.");
    } else {
      setTaxonomy((prev) =>
        prev.map((t) => (t.id === editingTax.id ? data.item : t))
      );
      setEditingTax(null);
      onFlash("ok", `Đã cập nhật "${data.item.name}"!`);
    }
  };

  const handleDeleteTaxonomy = async (item: SkillTaxonomyItem) => {
    if (!confirm(`Xóa "${item.name}" khỏi danh sách?`)) return;
    const res = await fetch(`/api/skill-taxonomy/${item.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Xóa thất bại.");
    } else {
      setTaxonomy((prev) => prev.filter((t) => t.id !== item.id));
      onFlash("ok", `Đã xóa "${item.name}".`);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Skill Type Tags */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
              Nhãn loại Kỹ năng ({tagItems.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Hiển thị dưới dạng nút chọn trong Form và tự động đồng bộ màu badge + OCR.
            </p>
          </div>

          <form
            onSubmit={(e) => handleAddTaxonomy(e, "tag")}
            className="flex gap-2"
          >
            <input
              type="text"
              required
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="vd: Độc Tôn Kỹ, Thức Tỉnh Kỹ..."
              className="flex-1 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
            />
            <input
              type="color"
              value={newTagColor}
              onChange={(e) => setNewTagColor(e.target.value)}
              className="h-8 w-10 rounded cursor-pointer bg-transparent"
              title="Chọn màu nhãn"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm
            </button>
          </form>

          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
            {tagItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold"
                  style={
                    item.name === "Diễn Sinh Kỹ"
                      ? {
                          backgroundColor: "#0a0a0a",
                          borderColor: "#f59e0b",
                          color: "#fcd34d",
                        }
                      : item.color_hex
                      ? {
                          backgroundColor: `${item.color_hex}22`,
                          borderColor: `${item.color_hex}66`,
                          color: item.color_hex,
                        }
                      : undefined
                  }
                >
                  {item.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTax(item);
                      setEditTaxName(item.name);
                      setEditTaxColor(item.color_hex || "#d4aa58");
                    }}
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                    title="Sửa"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTaxonomy(item)}
                    className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                    title="Xóa"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Trigger Frequencies */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-serif-title text-base font-bold text-emerald-400">
              Tần suất / Giới hạn phát động ({freqItems.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Hiển thị trong ô Select riêng của từng kỹ năng và tự động khớp khi quét OCR.
            </p>
          </div>

          <form
            onSubmit={(e) => handleAddTaxonomy(e, "frequency")}
            className="flex gap-2"
          >
            <input
              type="text"
              required
              value={newFreqName}
              onChange={(e) => setNewFreqName(e.target.value)}
              placeholder="vd: Mỗi lượt 1 hạng mục 1 lần..."
              className="flex-1 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
            />
            <input
              type="color"
              value={newFreqColor}
              onChange={(e) => setNewFreqColor(e.target.value)}
              className="h-8 w-10 rounded cursor-pointer bg-transparent"
              title="Chọn màu badge tần suất"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-neutral-950 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm
            </button>
          </form>

          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
            {freqItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <span
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold"
                  style={{
                    backgroundColor: `${item.color_hex || "#10b981"}22`,
                    borderColor: `${item.color_hex || "#10b981"}66`,
                    color: item.color_hex || "#10b981",
                  }}
                >
                  {item.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTax(item);
                      setEditTaxName(item.name);
                      setEditTaxColor(item.color_hex || "#10b981");
                    }}
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                    title="Sửa"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTaxonomy(item)}
                    className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                    title="Xóa"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {editingTax && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-sm rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Sửa {editingTax.kind === "tag" ? "Nhãn kỹ năng" : "Tần suất"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTax(null)}
                className="p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTaxonomyEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editTaxName}
                onChange={(e) => setEditTaxName(e.target.value)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">Màu badge:</span>
                <input
                  type="color"
                  value={editTaxColor}
                  onChange={(e) => setEditTaxColor(e.target.value)}
                  className="h-8 w-12 rounded cursor-pointer bg-transparent"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTax(null)}
                  className="rounded-lg border gold-border px-3 py-1.5 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
