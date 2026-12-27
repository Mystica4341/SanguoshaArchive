"use client";

import { AlertCircle, Check, Wand2 } from "lucide-react";
import type { SpellCheckResult, SpellIssue } from "@/lib/skill-spellcheck";

interface SpellCheckSuggestionsBarProps {
  spell: SpellCheckResult;
  onApplySingleFix: (issue: SpellIssue) => void;
  onApplyAllFixes: () => void;
  onFocusIssue: (issue: SpellIssue) => void;
}

export function SpellCheckSuggestionsBar({
  spell,
  onApplySingleFix,
  onApplyAllFixes,
  onFocusIssue,
}: SpellCheckSuggestionsBarProps) {
  return (
    <div className="rounded-lg border gold-border bg-[var(--bg-surface)]/70 px-3.5 py-2.5 text-xs space-y-2">
      {spell.issues.length === 0 ? (
        <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
          <Check className="h-4 w-4 shrink-0" />
          <span>Chuẩn chính tả &amp; mẫu câu Tam Quốc Sát</span>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Phát hiện{" "}
              {spell.fixableCount > 0 && (
                <span>{spell.fixableCount} gợi ý sửa</span>
              )}
              {spell.fixableCount > 0 && spell.warningCount > 0 && " • "}
              {spell.warningCount > 0 && (
                <span className="text-rose-600 dark:text-rose-300">
                  {spell.warningCount} từ/ngoặc cần xem lại
                </span>
              )}
            </span>
            {spell.fixableCount > 0 && (
              <button
                type="button"
                onClick={onApplyAllFixes}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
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
                  onClick={() => onApplySingleFix(issue)}
                  title={`${issue.reason} — Bấm để sửa ngay`}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-colors cursor-pointer"
                >
                  <span className="line-through text-rose-600/90 dark:text-rose-300/90">
                    {issue.original === " " ? "␣" : issue.original}
                  </span>
                  <span className="text-[var(--text-secondary)]">→</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {issue.suggestion}
                  </span>
                </button>
              ) : (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => onFocusIssue(issue)}
                  title={`${issue.reason} — Bấm để bôi đen vị trí trong ô nhập`}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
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
  );
}
