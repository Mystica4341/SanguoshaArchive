"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import type { CardSkill, SkillTaxonomyItem } from "@/types/database";
import { SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS } from "@/lib/utils";
import { SkillTagTooltip } from "../SkillTagBadge";
import {
  applyAllSpellFixes,
  applySingleSpellFix,
  checkSkillText,
  type SpellIssue,
} from "@/lib/skill-spellcheck";
import {
  detectSkillFrequency,
  detectSkillTags,
} from "@/lib/card-auto-ocr";

interface CardSkillsSectionProps {
  skills: CardSkill[];
  setSkills: React.Dispatch<React.SetStateAction<CardSkill[]>>;
  dynamicTags: SkillTaxonomyItem[];
  dynamicFrequencies: SkillTaxonomyItem[];
  externalUpdateNonce: number;
}

export function CardSkillsSection({
  skills,
  setSkills,
  dynamicTags,
  dynamicFrequencies,
  externalUpdateNonce,
}: CardSkillsSectionProps) {
  const skillTextareaRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const skipNextDebounceRef = useRef(false);
  const [debouncedDescriptions, setDebouncedDescriptions] = useState<string[]>(
    () => skills.map((s) => s.description)
  );
  const [aiFixingIds, setAiFixingIds] = useState<Record<string, boolean>>({});
  const [aiUndoMap, setAiUndoMap] = useState<Record<string, string>>({});
  const [aiStatusMap, setAiStatusMap] = useState<
    Record<string, { text: string; isError?: boolean }>
  >({});

  // Sync immediately whenever OCR or external parent replaces skills
  useEffect(() => {
    if (externalUpdateNonce > 0) {
      skipNextDebounceRef.current = true;
    }
  }, [externalUpdateNonce]);

  const skillsDescSignature = skills.map((s) => s.description).join("\u0000");

  useEffect(() => {
    const nextDescs = skills.map((s) => s.description);
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      setDebouncedDescriptions(nextDescs);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedDescriptions(nextDescs);
    }, 320);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skillsDescSignature]);

  const skillSpellResults = useMemo(
    () =>
      debouncedDescriptions.map((desc) =>
        desc.trim().length >= 3
          ? checkSkillText(desc, "description")
          : { issues: [], fixableCount: 0, warningCount: 0 }
      ),
    [debouncedDescriptions]
  );

  const totalFixableSkillIssues = useMemo(
    () => skillSpellResults.reduce((acc, r) => acc + r.fixableCount, 0),
    [skillSpellResults]
  );

  const addSkill = () => {
    skipNextDebounceRef.current = true;
    setSkills((prev) => [
      ...prev,
      {
        id: `sk-${Date.now()}-${prev.length}`,
        name: "",
        name_zh: "",
        tags: [],
        description: "",
      },
    ]);
  };

  const updateSkill = (idx: number, patch: Partial<CardSkill>) => {
    setSkills((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, ...patch } : s))
    );
  };

  const toggleSkillTag = (idx: number, tag: string) => {
    setSkills((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        const exists = s.tags.includes(tag);
        return {
          ...s,
          tags: exists ? s.tags.filter((t) => t !== tag) : [...s.tags, tag],
        };
      })
    );
  };

  const removeSkill = (idx: number) => {
    skipNextDebounceRef.current = true;
    setSkills((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleApplySingleSkillFix = (idx: number, issue: SpellIssue) => {
    skipNextDebounceRef.current = true;
    setSkills((prev) =>
      prev.map((s, i) =>
        i === idx
          ? { ...s, description: applySingleSpellFix(s.description, issue) }
          : s
      )
    );
  };

  const handleApplyAllFixesForSkill = (idx: number) => {
    skipNextDebounceRef.current = true;
    setSkills((prev) =>
      prev.map((s, i) =>
        i === idx
          ? {
              ...s,
              description: applyAllSpellFixes(s.description, 0, "description")
                .text,
            }
          : s
      )
    );
  };

  const handleApplyAllFixesAllSkills = () => {
    skipNextDebounceRef.current = true;
    setSkills((prev) =>
      prev.map((s) => ({
        ...s,
        description: applyAllSpellFixes(s.description, 0, "description").text,
      }))
    );
  };

  const handleFocusIssueInTextarea = (skillId: string, issue: SpellIssue) => {
    const el = skillTextareaRefs.current.get(skillId);
    if (!el) return;
    el.focus();
    try {
      el.setSelectionRange(issue.start, issue.end);
    } catch {
      // Ignore if range out of bounds
    }
  };

  const handleAiSpellFix = async (idx: number) => {
    const targetSkill = skills[idx];
    if (!targetSkill) return;
    const rawDesc = targetSkill.description.trim();
    if (rawDesc.length < 3) return;

    const skillId = targetSkill.id;
    setAiFixingIds((prev) => ({ ...prev, [skillId]: true }));
    setAiStatusMap((prev) => {
      const next = { ...prev };
      delete next[skillId];
      return next;
    });

    try {
      const res = await fetch("/api/ocr/spell-correct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: targetSkill.description }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || typeof data.text !== "string") {
        throw new Error(
          data?.error || "Không thể gọi AI sửa chính tả lúc này."
        );
      }

      const sec =
        typeof data.durationMs === "number" && data.durationMs > 0
          ? ` (${(data.durationMs / 1000).toFixed(1)}s)`
          : "";

      // Re-detect any skill tags (e.g. Tỏa Định Kỹ) & trigger frequency from the corrected description
      const nextDesc = data.text as string;
      const detectedTags = detectSkillTags(
        nextDesc,
        dynamicTags.map((t) => t.name)
      );
      const detectedFreq = detectSkillFrequency(
        nextDesc,
        dynamicFrequencies.map((f) => f.name)
      );

      if (data.changed && nextDesc !== targetSkill.description) {
        setAiUndoMap((prev) => ({ ...prev, [skillId]: targetSkill.description }));
        skipNextDebounceRef.current = true;
        setSkills((prev) =>
          prev.map((s) => {
            if (s.id !== skillId) return s;
            const mergedTags = Array.from(
              new Set([...s.tags, ...detectedTags])
            );
            return {
              ...s,
              description: nextDesc,
              tags: mergedTags,
              frequency: s.frequency || detectedFreq || null,
            };
          })
        );
        setAiStatusMap((prev) => ({
          ...prev,
          [skillId]: { text: `Đã sửa chính tả AI${sec}` },
        }));
      } else {
        // Still sync any missing detected tags/frequency even when text was already accurate
        const missingTags = detectedTags.filter(
          (t) => !targetSkill.tags.includes(t)
        );
        if (missingTags.length > 0 || (!targetSkill.frequency && detectedFreq)) {
          setSkills((prev) =>
            prev.map((s) => {
              if (s.id !== skillId) return s;
              return {
                ...s,
                tags: Array.from(new Set([...s.tags, ...detectedTags])),
                frequency: s.frequency || detectedFreq || null,
              };
            })
          );
        }
        setAiStatusMap((prev) => ({
          ...prev,
          [skillId]: { text: `AI xác nhận đã chuẩn${sec}` },
        }));
      }
    } catch (err) {
      setAiStatusMap((prev) => ({
        ...prev,
        [skillId]: {
          text:
            err instanceof Error ? err.message : "Sửa chính tả AI thất bại.",
          isError: true,
        },
      }));
    } finally {
      setAiFixingIds((prev) => ({ ...prev, [skillId]: false }));
    }
  };

  const handleUndoAiSpellFix = (skillId: string) => {
    const previousDesc = aiUndoMap[skillId];
    if (previousDesc === undefined) return;
    skipNextDebounceRef.current = true;
    setSkills((prev) =>
      prev.map((s) =>
        s.id === skillId ? { ...s, description: previousDesc } : s
      )
    );
    setAiUndoMap((prev) => {
      const next = { ...prev };
      delete next[skillId];
      return next;
    });
    setAiStatusMap((prev) => ({
      ...prev,
      [skillId]: { text: "Đã hoàn tác văn bản trước khi sửa AI" },
    }));
  };

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
            4. Danh sách Kỹ năng
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Tự động dò lỗi chính tả tiếng Việt &amp; đối chiếu mẫu câu chuẩn Tam Quốc Sát khi nhập hoặc quét OCR.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {totalFixableSkillIssues > 0 && (
            <button
              type="button"
              onClick={handleApplyAllFixesAllSkills}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              title="Áp dụng tất cả gợi ý sửa chính tả & mẫu câu chuẩn cho mọi kỹ năng"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Sửa nhanh tất cả ({totalFixableSkillIssues})
            </button>
          )}
          <button
            type="button"
            onClick={addSkill}
            className="inline-flex items-center gap-1 rounded-lg border gold-border px-3 py-1.5 text-xs font-semibold hover:bg-[var(--accent-gold-soft)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Thêm kỹ năng
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {skills.map((skill, idx) => {
          const spell = skillSpellResults[idx] ?? {
            issues: [],
            fixableCount: 0,
            warningCount: 0,
          };
          const isMissingFreq =
            Boolean(skill.frequency) &&
            !dynamicFrequencies.some((f) => f.name === skill.frequency);
          const missingTags = skill.tags.filter(
            (t) => !dynamicTags.some((dt) => dt.name === t)
          );
          return (
            <div
              key={skill.id}
              className="rounded-xl border gold-border bg-[var(--bg-canvas)] p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--accent-gold)]">
                  Kỹ năng #{idx + 1}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {aiStatusMap[skill.id] && (
                    <span
                      className={`text-xs font-medium ${
                        aiStatusMap[skill.id].isError
                          ? "text-rose-400"
                          : "text-violet-300"
                      }`}
                    >
                      {aiStatusMap[skill.id].text}
                    </span>
                  )}
                  {aiUndoMap[skill.id] !== undefined && (
                    <button
                      type="button"
                      onClick={() => handleUndoAiSpellFix(skill.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                      title="Khôi phục lại đoạn mô tả trước khi bấm Sửa AI"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Hoàn tác
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      Boolean(aiFixingIds[skill.id]) ||
                      skill.description.trim().length < 3
                    }
                    onClick={() => handleAiSpellFix(idx)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-300 hover:bg-violet-500/25 disabled:opacity-40 cursor-pointer"
                    title="Dùng AI ngữ cảnh tiếng Việt (bmd1905/vietnamese-correction-v2) sửa lỗi chính tả & dấu thanh, tự bảo vệ [Tên bài], »Kỹ năng«, ♥♦♣♠"
                  >
                    {aiFixingIds[skill.id] ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {aiFixingIds[skill.id] ? "Đang sửa AI..." : "Sửa AI"}
                  </button>
                  {skills.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSkill(idx)}
                      className="text-sm text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                      Xóa
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  lang="vi"
                  spellCheck
                  value={skill.name}
                  onChange={(e) => updateSkill(idx, { name: e.target.value })}
                  placeholder="Tên kỹ năng (vd: Gian Hùng)"
                  className="rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold focus:border-[var(--accent-gold)] focus:outline-none"
                />
                <input
                  type="text"
                  value={skill.name_zh ?? ""}
                  onChange={(e) =>
                    updateSkill(idx, { name_zh: e.target.value })
                  }
                  placeholder="Tên gốc tiếng Trung (tùy chọn)"
                  className="rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                />
                <select
                  value={skill.frequency ?? ""}
                  onChange={(e) =>
                    updateSkill(idx, {
                      frequency: e.target.value || null,
                    })
                  }
                  className={`rounded-lg border bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium focus:outline-none ${
                    isMissingFreq
                      ? "border-rose-500 text-rose-300 focus:border-rose-400"
                      : "border-emerald-500/30 focus:border-emerald-400"
                  }`}
                  title={
                    isMissingFreq
                      ? `Tần suất "${skill.frequency}" đã bị xóa khỏi Admin — hãy chọn lại tần suất mới!`
                      : "Tần suất / Giới hạn phát động"
                  }
                >
                  <option value="">Tần suất: Không giới hạn / Không chọn</option>
                  {isMissingFreq && skill.frequency && (
                    <option value={skill.frequency}>
                      ⚠ MISSING: {skill.frequency}
                    </option>
                  )}
                  {dynamicFrequencies.map((freq) => (
                    <option key={freq.id} value={freq.name}>
                      {freq.name}
                    </option>
                  ))}
                </select>
              </div>

              {(isMissingFreq || missingTags.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span className="font-semibold">
                    Phát hiện mục đã bị xóa khỏi Admin (MISSING):
                  </span>
                  {isMissingFreq && (
                    <span className="rounded bg-rose-500/25 px-2 py-0.5 font-bold">
                      Tần suất: {skill.frequency}
                    </span>
                  )}
                  {missingTags.map((mt) => (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => toggleSkillTag(idx, mt)}
                      title="Bấm để gỡ tag đã bị xóa này"
                      className="inline-flex items-center gap-1 rounded bg-rose-500/25 px-2 py-0.5 font-bold hover:bg-rose-500/40 cursor-pointer"
                    >
                      Tag: {mt} ×
                    </button>
                  ))}
                </div>
              )}

              {/* Tags */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] mr-1">
                  Nhãn:
                </span>
                {dynamicTags.map((tagItem) => {
                  const tag = tagItem.name;
                  const selected = skill.tags.includes(tag);
                  const isDeriv = tag === "Diễn Sinh Kỹ";
                  const customColor =
                    !isDeriv && tagItem.color_hex ? tagItem.color_hex : null;
                  const tooltipDesc =
                    tagItem.description !== undefined
                      ? tagItem.description
                      : SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[tag] ?? null;
                  return (
                    <SkillTagTooltip
                      key={tagItem.id}
                      title={tag}
                      description={tooltipDesc}
                      kind="tag"
                      accentColor={customColor}
                      allowTapToggle={false}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSkillTag(idx, tag)}
                        style={
                          selected && customColor
                            ? {
                                backgroundColor: customColor,
                                borderColor: customColor,
                                color: "#ffffff",
                              }
                            : !selected && customColor
                            ? { borderColor: `${customColor}66` }
                            : undefined
                        }
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? isDeriv
                              ? "border border-amber-400 bg-neutral-950 text-amber-300 font-bold"
                              : customColor
                              ? "border font-semibold"
                              : "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold"
                            : isDeriv
                            ? "border border-amber-500/40 bg-neutral-950/60 text-amber-300/80 hover:text-amber-300"
                            : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {tag}
                      </button>
                    </SkillTagTooltip>
                  );
                })}
              </div>

              <textarea
                ref={(el) => {
                  if (el) skillTextareaRefs.current.set(skill.id, el);
                  else skillTextareaRefs.current.delete(skill.id);
                }}
                rows={4}
                lang="vi"
                spellCheck
                value={skill.description}
                onChange={(e) =>
                  updateSkill(idx, { description: e.target.value })
                }
                placeholder="Mô tả chi tiết hiệu ứng kỹ năng..."
                className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] p-3 text-sm leading-relaxed focus:border-[var(--accent-gold)] focus:outline-none"
              />

              {/* Live Spell-Check & Standard Phrase Bar */}
              {skill.description.trim().length >= 3 && (
                <div className="rounded-lg border gold-border bg-[var(--bg-surface)]/70 px-3.5 py-2.5 text-xs space-y-2">
                  {spell.issues.length === 0 ? (
                    <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                      <Check className="h-4 w-4 shrink-0" />
                      <span>Chuẩn chính tả &amp; mẫu câu Tam Quốc Sát</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          Phát hiện{" "}
                          {spell.fixableCount > 0 && (
                            <span>{spell.fixableCount} gợi ý sửa</span>
                          )}
                          {spell.fixableCount > 0 &&
                            spell.warningCount > 0 &&
                            " • "}
                          {spell.warningCount > 0 && (
                            <span className="text-rose-300">
                              {spell.warningCount} từ/ngoặc cần xem lại
                            </span>
                          )}
                        </span>
                        {spell.fixableCount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleApplyAllFixesForSkill(idx)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            Sửa nhanh ({spell.fixableCount})
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {spell.issues.map((issue) =>
                          issue.suggestion !== null ? (
                            <button
                              key={issue.id}
                              type="button"
                              onClick={() =>
                                handleApplySingleSkillFix(idx, issue)
                              }
                              title={`${issue.reason} — Bấm để sửa ngay`}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-colors cursor-pointer"
                            >
                              <span className="line-through text-rose-300/90">
                                {issue.original === " " ? "␣" : issue.original}
                              </span>
                              <span className="text-[var(--text-secondary)]">
                                →
                              </span>
                              <span className="font-semibold text-emerald-300">
                                {issue.suggestion}
                              </span>
                            </button>
                          ) : (
                            <button
                              key={issue.id}
                              type="button"
                              onClick={() =>
                                handleFocusIssueInTextarea(skill.id, issue)
                              }
                              title={`${issue.reason} — Bấm để bôi đen vị trí trong ô nhập`}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                            >
                              <span>⚠ &ldquo;{issue.original}&rdquo;</span>
                              <span className="text-[11px] opacity-80">
                                ({issue.kind === "format" ? issue.reason : "xem lại"})
                              </span>
                            </button>
                          )
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
