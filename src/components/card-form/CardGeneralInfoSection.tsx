"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Link2, Plus, Search, X } from "lucide-react";
import type { CardGender, CardWithRelations, HpMode } from "@/types/database";
import {
  getEffectiveGameMode,
  getPrimaryImage,
  normalizeName,
} from "@/lib/utils";

interface CardGeneralInfoSectionProps {
  name: string;
  setName: (v: string) => void;
  nameZh: string;
  setNameZh: (v: string) => void;
  title: string;
  setTitle: (v: string) => void;
  titleZh: string;
  setTitleZh: (v: string) => void;
  hpMode: HpMode;
  setHpMode: (v: HpMode) => void;
  hp: string;
  setHp: (v: string) => void;
  hpMax: string;
  setHpMax: (v: string) => void;
  gender: CardGender;
  setGender: (v: CardGender) => void;
  factionId: string;
  initialCardId?: string;
  availableCards: CardWithRelations[];
  companionIds: string[];
  setCompanionIds: React.Dispatch<React.SetStateAction<string[]>>;
  companionFallbackNames: string[];
  setCompanionFallbackNames: React.Dispatch<React.SetStateAction<string[]>>;
}

export function CardGeneralInfoSection({
  name,
  setName,
  nameZh,
  setNameZh,
  title,
  setTitle,
  titleZh,
  setTitleZh,
  hpMode,
  setHpMode,
  hp,
  setHp,
  hpMax,
  setHpMax,
  gender,
  setGender,
  factionId,
  initialCardId,
  availableCards,
  companionIds,
  setCompanionIds,
  companionFallbackNames,
  setCompanionFallbackNames,
}: CardGeneralInfoSectionProps) {
  const [companionSearch, setCompanionSearch] = useState("");
  const [companionDropdownOpen, setCompanionDropdownOpen] = useState(false);
  const companionPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (
        companionPickerRef.current &&
        !companionPickerRef.current.contains(e.target as Node)
      ) {
        setCompanionDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const companionCandidates = useMemo(() => {
    const q = normalizeName(companionSearch);
    const list = availableCards.filter((c) => {
      if (initialCardId && c.id === initialCardId) return false;
      if (!q) return true;
      const hay = normalizeName(
        `${c.name} ${c.title ?? ""} ${c.pack?.name ?? ""} ${c.faction?.name ?? ""} ${c.card_code ?? ""}`
      );
      return (
        hay.includes(q) ||
        (c.name_zh ?? "")
          .toLowerCase()
          .includes(companionSearch.trim().toLowerCase())
      );
    });

    list.sort((a, b) => {
      const aSameFac =
        a.faction_id === factionId || a.secondary_faction_id === factionId
          ? 0
          : 1;
      const bSameFac =
        b.faction_id === factionId || b.secondary_faction_id === factionId
          ? 0
          : 1;
      if (aSameFac !== bSameFac) return aSameFac - bSameFac;

      const aGz = getEffectiveGameMode(a.pack?.game_mode) === "guozhan" ? 0 : 1;
      const bGz = getEffectiveGameMode(b.pack?.game_mode) === "guozhan" ? 0 : 1;
      if (aGz !== bGz) return aGz - bGz;

      return a.name.localeCompare(b.name, "vi");
    });
    return list;
  }, [availableCards, initialCardId, companionSearch, factionId]);

  const selectedCompanionCards = useMemo(() => {
    const map = new Map(availableCards.map((c) => [c.id, c]));
    return companionIds
      .map((id) => map.get(id))
      .filter((c): c is CardWithRelations => Boolean(c));
  }, [availableCards, companionIds]);

  const toggleCompanionId = (id: string) => {
    setCompanionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const trimmedSearch = companionSearch.trim();
  const normalizedSearch = normalizeName(trimmedSearch);
  const alreadySelectedByName = useMemo(() => {
    if (!normalizedSearch) return false;
    return (
      selectedCompanionCards.some(
        (c) => normalizeName(c.name) === normalizedSearch
      ) ||
      companionFallbackNames.some(
        (fname) => normalizeName(fname) === normalizedSearch
      )
    );
  }, [normalizedSearch, selectedCompanionCards, companionFallbackNames]);

  const addFallbackCompanionByName = (rawName: string) => {
    const val = rawName.trim();
    if (!val) return;
    const norm = normalizeName(val);
    if (
      !companionFallbackNames.some((n) => normalizeName(n) === norm) &&
      !selectedCompanionCards.some((c) => normalizeName(c.name) === norm)
    ) {
      setCompanionFallbackNames((prev) => [...prev, val]);
    }
    setCompanionSearch("");
    setCompanionDropdownOpen(false);
  };

  const applyPositionHpDelta = (target: "main" | "deputy", delta: number) => {
    const baseMain = parseFloat(hp) || 2;
    const baseDeputy = parseFloat(hpMax) || baseMain;
    setHpMode("position");
    if (target === "deputy") {
      const next = Math.max(0.5, Math.round((baseMain + delta) * 2) / 2);
      setHpMax(String(next));
    } else {
      const next = Math.max(0.5, Math.round((baseDeputy + delta) * 2) / 2);
      setHp(String(next));
      if (!hpMax.trim()) setHpMax(String(baseDeputy));
    }
  };

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
        3. Thông tin Tướng
      </h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Tên tướng (Tiếng Việt) *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="vd: Tào Tháo"
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm font-medium focus:border-[var(--accent-gold)] focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Các lá bài cùng tên tướng sẽ tự động liên kết biến thể để chuyển nhanh &amp; so sánh.
          </p>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Tên gốc tiếng Trung (tùy chọn)
          </label>
          <input
            type="text"
            value={nameZh}
            onChange={(e) => setNameZh(e.target.value)}
            placeholder="vd: 曹操"
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Xưng hào (Tiếng Việt)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="vd: Ngụy Vũ Đế"
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Xưng hào gốc tiếng Trung (tùy chọn)
          </label>
          <input
            type="text"
            value={titleZh}
            onChange={(e) => setTitleZh(e.target.value)}
            placeholder="vd: 魏武帝"
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>
      </div>

      {/* HP (2 Modes) + Gender */}
      <div className="rounded-xl border gold-border bg-[var(--bg-canvas)]/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--accent-gold)]">
            Sinh lực (Máu) — Chọn kiểu máu
          </span>
          <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-surface)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setHpMode("standard")}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                hpMode === "standard"
                  ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Máu chuẩn / Giới hạn
            </button>
            <button
              type="button"
              onClick={() => {
                setHpMode("position");
                if (!hpMax.trim() && hp.trim()) setHpMax(hp);
              }}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                hpMode === "position"
                  ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Theo vị trí (Chủ / Phó)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              {hpMode === "position"
                ? "Máu Chủ tướng (hỗ trợ 1.5, 2.5...)"
                : "Máu (hỗ trợ 1.5, 2.5...)"}
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="20"
              value={hp}
              onChange={(e) => setHp(e.target.value)}
              className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              {hpMode === "position"
                ? "Máu Phó tướng (tăng/giảm theo vị trí)"
                : "Giới hạn sinh lực (Máu, nếu khác)"}
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="20"
              value={hpMax}
              onChange={(e) => setHpMax(e.target.value)}
              placeholder={
                hpMode === "position"
                  ? "vd: 1.5 hoặc 2.5"
                  : "Bỏ trống = bằng máu"
              }
              className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Giới tính
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as CardGender)}
              className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            >
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="unknown">Không rõ</option>
            </select>
          </div>
        </div>

        {hpMode === "position" && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="text-[var(--text-secondary)] mr-1">
              Chỉnh nhanh chênh lệch vị trí:
            </span>
            {[
              { label: "Phó -0.5", target: "deputy" as const, delta: -0.5 },
              { label: "Phó +0.5", target: "deputy" as const, delta: 0.5 },
              { label: "Chủ -0.5", target: "main" as const, delta: -0.5 },
              { label: "Chủ +0.5", target: "main" as const, delta: 0.5 },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => applyPositionHpDelta(btn.target, btn.delta)}
                className="rounded-full border gold-border bg-[var(--bg-surface)] px-3 py-1 font-semibold hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Prominent Highlighted Multi-select Companion Picker (Châu Liên — 2-way link) */}
      <div
        ref={companionPickerRef}
        className="rounded-2xl border-2 border-[var(--accent-secondary)]/55 bg-[var(--accent-secondary-soft)]/50 p-5 ring-1 ring-[var(--accent-secondary)]/20 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg diy-solid shadow-sm">
              <Link2 className="h-4 w-4" />
            </span>
            <div>
              <span className="block text-base font-bold text-[var(--accent-secondary)]">
                Châu Liên (Quốc Chiến)
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                Chọn tướng đã có hoặc gõ tên bất kỳ — tự động liên kết 2 chiều khi có thẻ cùng tên (ưu tiên cùng chế độ)
              </span>
            </div>
          </div>
          <span className="rounded-full diy-soft border px-3 py-1 text-xs font-bold">
            Đã chọn:{" "}
            {selectedCompanionCards.length + companionFallbackNames.length}
          </span>
        </div>

        {(selectedCompanionCards.length > 0 ||
          companionFallbackNames.length > 0) && (
          <div className="flex flex-wrap gap-2.5">
            {selectedCompanionCards.map((c) => {
              const thumb = getPrimaryImage(c.images);
              return (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-secondary)]/60 bg-[var(--bg-surface)] pl-2 pr-3 py-1.5 text-sm font-bold shadow-sm"
                >
                  {thumb ? (
                    <img
                      src={thumb.url}
                      alt={c.name}
                      className="h-7 w-5 rounded object-cover"
                    />
                  ) : (
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: c.faction?.color_hex }}
                    />
                  )}
                  <span className="text-[var(--accent-secondary)]">{c.name}</span>
                  <span className="text-xs font-normal text-[var(--text-secondary)]">
                    ({c.pack?.name})
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleCompanionId(c.id)}
                    className="ml-0.5 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                    title="Bỏ chọn"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </span>
              );
            })}

            {companionFallbackNames.map((fname) => (
              <span
                key={fname}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[var(--accent-secondary)]/60 bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-semibold"
                title="Tự động liên kết 2 chiều ngay khi có thẻ cùng tên trong kho (ưu tiên cùng chế độ)"
              >
                <span>{fname}</span>
                <button
                  type="button"
                  onClick={() =>
                    setCompanionFallbackNames((prev) =>
                      prev.filter((n) => n !== fname)
                    )
                  }
                  className="text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--accent-secondary)]" />
          <input
            type="text"
            value={companionSearch}
            onFocus={() => setCompanionDropdownOpen(true)}
            onChange={(e) => {
              setCompanionSearch(e.target.value);
              setCompanionDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && trimmedSearch) {
                e.preventDefault();
                const exactMatch = companionCandidates.find(
                  (c) => normalizeName(c.name) === normalizedSearch
                );
                if (exactMatch) {
                  if (!companionIds.includes(exactMatch.id)) {
                    toggleCompanionId(exactMatch.id);
                  }
                  setCompanionSearch("");
                  setCompanionDropdownOpen(false);
                } else if (!alreadySelectedByName) {
                  addFallbackCompanionByName(trimmedSearch);
                }
              }
            }}
            placeholder="Tìm tướng đã có hoặc gõ tên tướng mới rồi nhấn Enter (tự liên kết khi có thẻ)..."
            className="w-full rounded-xl border border-[var(--accent-secondary)]/45 bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-sm focus:border-[var(--accent-secondary)] focus:outline-none"
          />

          {companionDropdownOpen && (
            <div className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[var(--accent-secondary)]/45 bg-[var(--bg-surface)] shadow-2xl divide-y divide-[var(--border-subtle)]">
              {companionCandidates.length === 0 ? (
                !trimmedSearch && (
                  <div className="p-4 text-center text-sm text-[var(--text-secondary)]">
                    Chưa có tướng nào trong kho — gõ tên tướng để tự liên kết sau.
                  </div>
                )
              ) : (
                companionCandidates.slice(0, 40).map((c) => {
                  const picked = companionIds.includes(c.id);
                  const thumb = getPrimaryImage(c.images);
                  const sameFac =
                    c.faction_id === factionId ||
                    c.secondary_faction_id === factionId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCompanionId(c.id)}
                      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        picked
                          ? "bg-[var(--accent-secondary-soft)]"
                          : "hover:bg-[var(--bg-elevated)]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-8 shrink-0 overflow-hidden rounded border gold-border bg-[var(--bg-canvas)] flex items-center justify-center">
                          {thumb ? (
                            <img
                              src={thumb.url}
                              alt={c.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span
                              className="font-serif-title text-xs font-bold"
                              style={{ color: c.faction?.color_hex }}
                            >
                              {c.faction?.name_zh || c.name[0]}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold truncate">
                              {c.name}
                            </span>
                            {c.title && (
                              <span className="text-xs text-[var(--text-secondary)] truncate">
                                • {c.title}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: c.faction?.color_hex }}
                            />
                            <span>{c.faction?.name}</span>
                            <span>• {c.pack?.name}</span>
                            {sameFac && (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                                Cùng thế lực
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                          picked
                            ? "border-[var(--accent-secondary)] diy-solid"
                            : "gold-border"
                        }`}
                      >
                        {picked && <Check className="h-4 w-4" />}
                      </span>
                    </button>
                  );
                })
              )}

              {trimmedSearch && !alreadySelectedByName && (
                <button
                  type="button"
                  onClick={() => addFallbackCompanionByName(trimmedSearch)}
                  className="flex w-full items-center justify-between gap-2 bg-[var(--accent-secondary-soft)]/50 px-3.5 py-2.5 text-left text-sm font-semibold text-[var(--accent-secondary)] hover:bg-[var(--accent-secondary-soft)] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Plus className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      Thêm &ldquo;{trimmedSearch}&rdquo; (tự động liên kết khi có thẻ)
                    </span>
                  </span>
                  <span className="shrink-0 rounded border border-[var(--accent-secondary)]/40 px-1.5 py-0.5 text-[10px] font-mono">
                    Enter
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
