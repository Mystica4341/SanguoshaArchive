"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Edit3, ExternalLink, Plus, Trash2, X } from "lucide-react";
import type { SkillTaxonomyItem, SkillTaxonomyKind } from "@/types/database";
import { SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS } from "@/lib/utils";
import { SkillTagBadge } from "../SkillTagBadge";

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
  const [newTagColor, setNewTagColor] = useState("#bb86fc");
  const [newTagDesc, setNewTagDesc] = useState("");

  const [newFreqName, setNewFreqName] = useState("");
  const [newFreqColor, setNewFreqColor] = useState("#10b981");
  const [newFreqDesc, setNewFreqDesc] = useState("");

  const [editingTax, setEditingTax] = useState<SkillTaxonomyItem | null>(null);
  const [editTaxName, setEditTaxName] = useState("");
  const [editTaxColor, setEditTaxColor] = useState("#10b981");
  const [editTaxDesc, setEditTaxDesc] = useState("");
  const [missingAlert, setMissingAlert] = useState<{
    deletedName: string;
    deletedKind: SkillTaxonomyKind;
    affectedCards: Array<{
      id: string;
      slug: string;
      name: string;
      card_code: string | null;
      skillNames: string[];
    }>;
  } | null>(null);

  const tagItems = taxonomy.filter((t) => t.kind === "tag");
  const freqItems = taxonomy
    .filter((t) => t.kind === "frequency")
    .sort((a, b) =>
      a.name.localeCompare(b.name, "vi", { numeric: true, sensitivity: "base" })
    );

  const getEffectiveDesc = (item: SkillTaxonomyItem) =>
    item.description !== undefined
      ? item.description
      : SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[item.name] ?? null;

  const handleAddTaxonomy = async (
    e: React.FormEvent,
    kind: SkillTaxonomyKind
  ) => {
    e.preventDefault();
    const name = (kind === "tag" ? newTagName : newFreqName).trim();
    const color = kind === "tag" ? newTagColor : newFreqColor;
    const description = (kind === "tag" ? newTagDesc : newFreqDesc).trim();
    if (!name) return;

    const res = await fetch("/api/skill-taxonomy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind,
        name,
        color_hex: color || null,
        description: description || null,
        sort_order: (kind === "tag" ? tagItems.length : freqItems.length) + 1,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Thêm mục thất bại.");
    } else {
      setTaxonomy((prev) => [...prev, data.item]);
      if (kind === "tag") {
        setNewTagName("");
        setNewTagDesc("");
      } else {
        setNewFreqName("");
        setNewFreqDesc("");
      }
      onFlash("ok", `Đã thêm "${data.item.name}"!`);
    }
  };

  const openEditModal = (item: SkillTaxonomyItem) => {
    setEditingTax(item);
    setEditTaxName(item.name);
    setEditTaxColor(
      item.color_hex || (item.kind === "frequency" ? "#10b981" : "#bb86fc")
    );
    setEditTaxDesc(getEffectiveDesc(item) ?? "");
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
        description: editTaxDesc.trim() || null,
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
      const synced =
        typeof data.updatedCardsCount === "number" && data.updatedCardsCount > 0
          ? ` (đã tự động đồng bộ sang ${data.updatedCardsCount} lá bài)`
          : "";
      onFlash("ok", `Đã cập nhật "${data.item.name}"${synced}!`);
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
      const affected = Array.isArray(data.affectedCards)
        ? data.affectedCards
        : [];
      if (affected.length > 0) {
        setMissingAlert({
          deletedName: data.deletedName || item.name,
          deletedKind: (data.deletedKind || item.kind) as SkillTaxonomyKind,
          affectedCards: affected,
        });
        onFlash(
          "err",
          `Đã xóa "${item.name}", nhưng có ${affected.length} tướng đang bị MISSING (xem danh sách bên dưới để sửa).`
        );
      } else {
        onFlash("ok", `Đã xóa "${item.name}".`);
      }
    }
  };

  return (
    <>
      {missingAlert && missingAlert.affectedCards.length > 0 && (
        <div className="mb-5 rounded-2xl border-2 border-rose-500/60 bg-rose-500/10 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-400" />
              <div>
                <h3 className="text-sm font-bold text-rose-300">
                  ⚠ MISSING: {missingAlert.affectedCards.length} tướng đang dùng{" "}
                  {missingAlert.deletedKind === "frequency"
                    ? "tần suất"
                    : "tag"}{" "}
                  &ldquo;{missingAlert.deletedName}&rdquo; vừa xóa
                </h3>
                <p className="text-xs text-rose-200/80">
                  Các tướng dưới đây sẽ tự động gắn nhãn đỏ <strong>⚠ MISSING</strong> trên trang chi tiết &amp; form sửa. Bấm trực tiếp vào từng tướng để cập nhật:
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMissingAlert(null)}
              className="rounded-lg p-1 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
              title="Đóng thông báo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {missingAlert.affectedCards.map((c) => (
              <Link
                key={c.id}
                href={`/cards/${c.slug}/edit`}
                target="_blank"
                className="inline-flex items-center gap-2 rounded-xl border border-rose-400/50 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-rose-200 hover:border-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <span>{c.name}</span>
                {c.card_code && (
                  <span className="font-mono text-xs text-[var(--text-secondary)]">
                    ({c.card_code})
                  </span>
                )}
                <span className="text-xs font-normal text-rose-300/85">
                  • {c.skillNames.join(", ")}
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-rose-300" />
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Skill Type Tags */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
              Nhãn loại Kỹ năng ({tagItems.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Đồng bộ màu badge, OCR và <strong>Tooltip giải thích khái niệm</strong> khi người dùng di chuột / chạm vào tag.
            </p>
          </div>

          <form
            onSubmit={(e) => handleAddTaxonomy(e, "tag")}
            className="space-y-2"
          >
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Tên tag (vd: Độc Tôn Kỹ, Thức Tỉnh Kỹ...)"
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
            </div>
            <input
              type="text"
              value={newTagDesc}
              onChange={(e) => setNewTagDesc(e.target.value)}
              placeholder="Giải thích khái niệm hiện trong Tooltip khi hover (tùy chọn)..."
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
            />
          </form>

          <div className="max-h-[460px] overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
            {tagItems.map((item) => {
              const desc = getEffectiveDesc(item);
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <SkillTagBadge
                      name={item.name}
                      kind="tag"
                      colorHex={item.color_hex}
                      description={desc}
                    />
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {desc || (
                        <span className="italic opacity-60">
                          Chưa có giải thích tooltip
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                      title="Sửa tên, màu & giải thích tooltip"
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
              );
            })}
          </div>
        </section>

        {/* Trigger Frequencies */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-serif-title text-base font-bold text-emerald-400">
              Tần suất / Giới hạn phát động ({freqItems.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Hiển thị trong ô Select riêng của kỹ năng, khớp OCR và hiện <strong>Tooltip giải thích</strong> khi hover/chạm.
            </p>
          </div>

          <form
            onSubmit={(e) => handleAddTaxonomy(e, "frequency")}
            className="space-y-2"
          >
            <div className="flex gap-2">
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
            </div>
            <input
              type="text"
              value={newFreqDesc}
              onChange={(e) => setNewFreqDesc(e.target.value)}
              placeholder="Giải thích tần suất hiện trong Tooltip khi hover (tùy chọn)..."
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
            />
          </form>

          <div className="max-h-[460px] overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
            {freqItems.map((item) => {
              const desc = getEffectiveDesc(item);
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <SkillTagBadge
                      name={item.name}
                      kind="frequency"
                      colorHex={item.color_hex || "#10b981"}
                      description={desc}
                    />
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {desc || (
                        <span className="italic opacity-60">
                          Chưa có giải thích tooltip
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                      title="Sửa tên, màu & giải thích tooltip"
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
              );
            })}
          </div>
        </section>
      </div>

      {editingTax && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl">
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
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  required
                  value={editTaxName}
                  onChange={(e) => setEditTaxName(e.target.value)}
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">Màu badge:</span>
                <input
                  type="color"
                  value={editTaxColor}
                  onChange={(e) => setEditTaxColor(e.target.value)}
                  className="h-8 w-12 rounded cursor-pointer bg-transparent"
                />
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  {editTaxColor}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Giải thích khái niệm (hiện trong Tooltip khi hover/chạm)
                </label>
                <textarea
                  rows={4}
                  maxLength={600}
                  value={editTaxDesc}
                  onChange={(e) => setEditTaxDesc(e.target.value)}
                  placeholder="Nhập định nghĩa hoặc luật của loại kỹ năng này (để trống nếu không cần hiện tooltip)..."
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] p-2.5 text-xs leading-relaxed focus:border-[var(--accent-gold)] focus:outline-none"
                />
                <span className="block text-right text-xs text-[var(--text-secondary)]">
                  {editTaxDesc.length}/600 ký tự
                </span>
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
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
