"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Send, X } from "lucide-react";
import type { CardEditProposal, CardImage } from "@/types/database";
import { CardArtworkFrame } from "../CardArtworkFrame";

const QUICK_ISSUE_CHIPS = [
  "Ảnh sai máu",
  "Sai chữ / chính tả kỹ năng",
  "Ảnh mờ / vỡ nét",
  "Sai thế lực / khung",
  "Sai mã thẻ / STT",
  "Sai Châu Liên",
];

interface ImageReportModalProps {
  open: boolean;
  cardId: string;
  cardName: string;
  image: CardImage | null;
  onClose: () => void;
  onSubmitted: (proposal: CardEditProposal) => void;
}

export function ImageReportModal({
  open,
  cardId,
  cardName,
  image,
  onClose,
  onSubmitted,
}: ImageReportModalProps) {
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNote("");
      setError(null);
    }
  }, [open, image?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !image) return null;

  const appendChip = (chip: string) => {
    setNote((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return prev;
      return `${trimmed}; ${chip}`;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = note.trim();
    if (!cleaned) {
      setError("Vui lòng nhập hoặc chọn lỗi của ảnh này.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/cards/${cardId}/proposals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "image_note_only",
          image_notes: [
            {
              image_id: image.id,
              image_label: image.label || "Ảnh lá bài",
              note: cleaned,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể gửi báo lỗi ảnh.");
      }
      onSubmitted(data.proposal as CardEditProposal);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể gửi báo lỗi ảnh."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif-title text-base font-bold text-rose-400 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Báo lỗi ảnh — {cardName}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Ghi chú lỗi sẽ gắn cảnh báo lên ảnh này và gửi vào hàng đợi Đề xuất để Admin kiểm tra &amp; sửa ảnh.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border gold-border p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Target image preview */}
        <div className="flex items-center gap-3 rounded-xl border gold-border bg-[var(--bg-canvas)] p-2.5">
          <div className="w-16 shrink-0 overflow-hidden rounded-lg border gold-border">
            <CardArtworkFrame
              src={image.url}
              alt={image.label}
              targetWidth={480}
              compact
            />
          </div>
          <div className="min-w-0 text-xs space-y-0.5">
            <div className="font-semibold text-[var(--text-primary)] truncate">
              {image.label || "Ảnh lá bài"}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {image.is_primary ? "Ảnh chính của lá bài" : "Ảnh phụ trong thư viện"}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Chọn nhanh lỗi phổ biến:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ISSUE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendChip(chip)}
                  className="rounded-full border border-rose-400/35 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer transition-colors"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Mô tả chi tiết lỗi trên ảnh *
            </label>
            <textarea
              rows={3}
              required
              autoFocus
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="vd: Ảnh bị sai máu (trên ảnh ghi 2 máu nhưng đúng phải là 1.5 máu)..."
              className="w-full rounded-xl border gold-border bg-[var(--bg-canvas)] p-3 text-sm focus:border-rose-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border gold-border px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || !note.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Gửi báo lỗi ảnh cho Admin
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
