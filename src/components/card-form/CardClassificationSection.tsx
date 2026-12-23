"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Faction, Pack } from "@/types/database";
import { formatCardCode, formatPackNumber } from "@/lib/utils";

interface CardClassificationSectionProps {
  gameMode: "guozhan" | "standard";
  setGameMode: (v: "guozhan" | "standard") => void;
  isDiy: boolean;
  setIsDiy: (v: boolean) => void;
  factions: Faction[];
  factionId: string;
  setFactionId: (v: string) => void;
  secondaryFactionId: string;
  setSecondaryFactionId: (v: string) => void;
  visiblePacks: Pack[];
  packId: string;
  setPackId: (v: string) => void;
  packNumber: string;
  setPackNumber: (v: string) => void;
  cardCode: string;
  setCardCode: (v: string) => void;
  autoCardCode: boolean;
  setAutoCardCode: (v: boolean) => void;
  generatedCardCode: string;
  onCreatePack: (name: string, prefix: string) => Promise<boolean>;
}

export function CardClassificationSection({
  gameMode,
  setGameMode,
  isDiy,
  setIsDiy,
  factions,
  factionId,
  setFactionId,
  secondaryFactionId,
  setSecondaryFactionId,
  visiblePacks,
  packId,
  setPackId,
  packNumber,
  setPackNumber,
  cardCode,
  setCardCode,
  autoCardCode,
  setAutoCardCode,
  generatedCardCode,
  onCreatePack,
}: CardClassificationSectionProps) {
  const [showNewPack, setShowNewPack] = useState(false);
  const [newPackName, setNewPackName] = useState("");
  const [newPackPrefix, setNewPackPrefix] = useState("");
  const [creatingPack, setCreatingPack] = useState(false);

  const handleCreate = async () => {
    if (!newPackName.trim()) return;
    setCreatingPack(true);
    try {
      const ok = await onCreatePack(newPackName.trim(), newPackPrefix.trim());
      if (ok) {
        setNewPackName("");
        setNewPackPrefix("");
        setShowNewPack(false);
      }
    } finally {
      setCreatingPack(false);
    }
  };

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
        2. Phân Loại
      </h2>

      {/* Game Mode + Official/DIY toggles */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Chế độ chính:
          </span>
          <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setGameMode("guozhan")}
              className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                gameMode === "guozhan"
                  ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Quốc Chiến
            </button>
            <button
              type="button"
              onClick={() => setGameMode("standard")}
              className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                gameMode === "standard"
                  ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Vương Triều
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Nguồn bài:
          </span>
          <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setIsDiy(false)}
              className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                !isDiy
                  ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Chính thức
            </button>
            <button
              type="button"
              onClick={() => setIsDiy(true)}
              className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                isDiy
                  ? "diy-solid"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              ✦ DIY
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Thế lực chính *
          </label>
          <select
            required
            value={factionId}
            onChange={(e) => setFactionId(e.target.value)}
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
          >
            {factions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} {f.name_zh ? `(${f.name_zh})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Thế lực phụ (Song thế lực Quốc Chiến — tùy chọn)
          </label>
          <select
            value={secondaryFactionId}
            onChange={(e) => setSecondaryFactionId(e.target.value)}
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
          >
            <option value="">(Không có)</option>
            {factions
              .filter((f) => f.id !== factionId)
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.name_zh ? `(${f.name_zh})` : ""}
                </option>
              ))}
          </select>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Pack (Phiên bản) *
            </label>
            <button
              type="button"
              onClick={() => setShowNewPack((v) => !v)}
              className="text-[11px] font-semibold text-[var(--accent-gold)] hover:underline cursor-pointer"
            >
              + Tạo Pack mới
            </button>
          </div>
          <select
            required
            value={packId}
            onChange={(e) => setPackId(e.target.value)}
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
          >
            {visiblePacks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.code_prefix ? `[${p.code_prefix}]` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inline Create Pack Box */}
      {showNewPack && (
        <div className="rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)]/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--accent-gold)]">
              Tạo nhanh Pack{" "}
              {gameMode === "guozhan" ? "Quốc Chiến" : "Vương Triều"}{" "}
              {isDiy ? "(DIY)" : "(Chính thức)"}
            </span>
            <button
              type="button"
              onClick={() => setShowNewPack(false)}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={newPackName}
              onChange={(e) => setNewPackName(e.target.value)}
              placeholder="Tên Pack (vd: Âm, Lôi, Phong, Hỏa, DIY...)"
              className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={newPackPrefix}
              onChange={(e) => setNewPackPrefix(e.target.value)}
              placeholder="Mã tiền tố tùy chọn (vd: ÂM, LÔI)"
              className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={creatingPack || !newPackName.trim()}
            onClick={handleCreate}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] disabled:opacity-50 cursor-pointer"
          >
            {creatingPack ? "Đang tạo..." : "Lưu Pack mới"}
          </button>
        </div>
      )}

      {/* Pack Number & Auto-synced Card Code */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Số thứ tự trong Pack (tự đệm 3 chữ số — vd: 001, 014, 015a)
          </label>
          <input
            type="text"
            value={packNumber}
            onChange={(e) => setPackNumber(e.target.value)}
            onBlur={(e) => {
              const formatted = formatPackNumber(e.target.value);
              if (formatted !== packNumber) setPackNumber(formatted);
            }}
            placeholder="vd: 014"
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Mã thẻ (tự động: WEI, SHU, WU, QUN, JIN + số)
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-gold)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoCardCode}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoCardCode(next);
                  if (next && generatedCardCode) {
                    setCardCode(generatedCardCode);
                  }
                }}
              />
              Tự động
            </label>
          </div>
          <input
            type="text"
            value={cardCode}
            onChange={(e) => {
              setAutoCardCode(false);
              setCardCode(e.target.value);
            }}
            onBlur={(e) => {
              const formatted = formatCardCode(e.target.value);
              if (formatted !== cardCode) setCardCode(formatted);
            }}
            placeholder={generatedCardCode || "vd: WEI 014"}
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>
      </div>
    </section>
  );
}
