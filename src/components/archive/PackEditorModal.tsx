"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import type { Pack } from "@/types/database";
import { getEffectiveGameMode } from "@/lib/utils";

interface PackEditorModalProps {
  open: boolean;
  editingPack: Pack | null;
  defaultMode: "guozhan" | "standard";
  defaultIsDiy: boolean;
  onClose: () => void;
  onSaved: (pack: Pack, isNew: boolean) => void;
}

export function PackEditorModal({
  open,
  editingPack,
  defaultMode,
  defaultIsDiy,
  onClose,
  onSaved,
}: PackEditorModalProps) {
  const [name, setName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [desc, setDesc] = useState("");
  const [gameMode, setGameMode] = useState<"guozhan" | "standard">(defaultMode);
  const [isDiy, setIsDiy] = useState(defaultIsDiy);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingPack) {
      setName(editingPack.name);
      setPrefix(editingPack.code_prefix ?? "");
      setDesc(editingPack.description ?? "");
      setGameMode(getEffectiveGameMode(editingPack.game_mode));
      setIsDiy(editingPack.is_diy);
    } else {
      setName("");
      setPrefix("");
      setDesc("");
      setGameMode(defaultMode);
      setIsDiy(defaultIsDiy);
    }
    setError(null);
  }, [open, editingPack, defaultMode, defaultIsDiy]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const url = editingPack ? `/api/packs/${editingPack.id}` : "/api/packs";
      const method = editingPack ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          code_prefix: prefix.trim() || null,
          description: desc.trim() || null,
          is_diy: isDiy,
          game_mode: gameMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu Pack thất bại.");
      onSaved(data.pack as Pack, !editingPack);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lưu Pack thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="surface-card w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
            {editingPack ? `Sửa Pack: ${editingPack.name}` : "Thêm Pack mới"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border gold-border p-1 hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Tên Pack *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="vd: Âm, Lôi, Phong, Hỏa, DIY Tam Quốc..."
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Chế độ chính *
              </label>
              <select
                value={gameMode}
                onChange={(e) =>
                  setGameMode(e.target.value as "guozhan" | "standard")
                }
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <option value="guozhan">Quốc Chiến</option>
                <option value="standard">Vương Triều</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Loại bài *
              </label>
              <select
                value={isDiy ? "diy" : "official"}
                onChange={(e) => setIsDiy(e.target.value === "diy")}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <option value="official">Chính thức</option>
                <option value="diy">DIY (Gắn tag DIY)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Mã tiền tố (tùy chọn — vd: ÂM, LÔI, DIY-GZ)
            </label>
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="vd: LÔI"
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Mô tả ngắn (tùy chọn)
            </label>
            <textarea
              rows={2}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Giới thiệu nhanh về Pack mở rộng này..."
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] p-2.5 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border gold-border px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingPack ? "Lưu thay đổi" : "Tạo Pack"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
