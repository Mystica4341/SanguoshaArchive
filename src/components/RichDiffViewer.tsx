"use client";

import { useMemo, useState } from "react";
import { Columns2, Eye, EyeOff, Rows3 } from "lucide-react";
import type { ChangeLogDiffItem } from "@/types/database";
import {
  computeLineAwareDiff,
  type DiffSegment,
  type LineDiffRow,
} from "@/lib/word-diff";

interface RichDiffViewerProps {
  diffs: ChangeLogDiffItem[];
  idPrefix: string;
}

function renderInlineSegments(segments: DiffSegment[]) {
  return segments.map((seg, idx) => {
    if (seg.type === "del") {
      return (
        <del
          key={idx}
          className="rounded bg-rose-500/25 px-0.5 text-rose-300 line-through decoration-rose-400 font-semibold"
        >
          {seg.value}
        </del>
      );
    }
    if (seg.type === "add") {
      return (
        <ins
          key={idx}
          className="rounded bg-emerald-500/25 px-0.5 text-emerald-200 no-underline font-semibold"
        >
          {seg.value}
        </ins>
      );
    }
    return (
      <span key={idx} className="text-[var(--text-secondary)]">
        {seg.value}
      </span>
    );
  });
}

function renderSideSegments(segments: DiffSegment[], side: "old" | "new") {
  return segments.map((seg, idx) => {
    if (side === "old") {
      if (seg.type === "add") return null;
      if (seg.type === "del") {
        return (
          <mark
            key={idx}
            className="rounded bg-rose-500/35 px-0.5 text-rose-100 line-through decoration-rose-300 font-semibold"
          >
            {seg.value}
          </mark>
        );
      }
      return (
        <span key={idx} className="text-[var(--text-secondary)]">
          {seg.value}
        </span>
      );
    }
    if (seg.type === "del") return null;
    if (seg.type === "add") {
      return (
        <mark
          key={idx}
          className="rounded bg-emerald-500/30 px-0.5 text-emerald-100 font-semibold"
        >
          {seg.value}
        </mark>
      );
    }
    return (
      <span key={idx} className="text-[var(--text-secondary)]">
        {seg.value}
      </span>
    );
  });
}

function DiffFieldBlock({
  diff,
  layout,
}: {
  diff: ChangeLogDiffItem;
  layout: "inline" | "split";
}) {
  const [showUnchanged, setShowUnchanged] = useState(false);

  const rows: LineDiffRow[] = useMemo(
    () => computeLineAwareDiff(diff.oldValue, diff.newValue),
    [diff.oldValue, diff.newValue]
  );

  const unchangedCount = rows.filter((r) => r.kind === "unchanged").length;
  const visibleRows = showUnchanged
    ? rows
    : rows.filter((r) => r.kind !== "unchanged");
  const displayRows = visibleRows.length > 0 ? visibleRows : rows;

  return (
    <div className="rounded-lg border gold-border bg-[var(--bg-surface)] p-3.5 text-xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[var(--accent-gold)]">
          {diff.label}
        </span>

        {unchangedCount > 0 && (
          <button
            type="button"
            onClick={() => setShowUnchanged((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border gold-border px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {showUnchanged ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Ẩn {unchangedCount} dòng không đổi
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Đã ẩn {unchangedCount} dòng không đổi (Xem)
              </>
            )}
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {displayRows.map((row, rIdx) => {
          if (row.kind === "unchanged") {
            return (
              <div
                key={rIdx}
                className="rounded border gold-border/60 bg-[var(--bg-canvas)]/60 px-2.5 py-1.5 text-[var(--text-secondary)] opacity-75 leading-relaxed"
              >
                {row.newLine}
              </div>
            );
          }

          if (layout === "inline") {
            return (
              <div
                key={rIdx}
                className={`rounded border px-2.5 py-1.5 leading-relaxed whitespace-pre-wrap ${
                  row.kind === "added"
                    ? "border-emerald-500/35 bg-emerald-500/[0.08]"
                    : row.kind === "removed"
                    ? "border-rose-500/35 bg-rose-500/[0.08]"
                    : "gold-border bg-[var(--bg-canvas)]"
                }`}
              >
                {rows.length > 1 && (
                  <span
                    className={`mr-1.5 inline-block rounded px-2 py-0.5 text-xs font-bold uppercase ${
                      row.kind === "added"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : row.kind === "removed"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                    }`}
                  >
                    {row.kind === "added"
                      ? "+ Thêm"
                      : row.kind === "removed"
                      ? "− Xóa"
                      : "~ Sửa"}
                  </span>
                )}
                {renderInlineSegments(row.segments)}
              </div>
            );
          }

          // Split 2-column mode with exact word-level highlights
          return (
            <div key={rIdx} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <div className="rounded bg-rose-500/[0.08] border border-rose-500/25 px-2.5 py-1.5 leading-relaxed whitespace-pre-wrap">
                <span className="font-bold text-rose-400 mr-1">−</span>
                {row.kind === "added" ? (
                  <span className="italic text-[var(--text-secondary)]">
                    (Không có)
                  </span>
                ) : (
                  renderSideSegments(row.segments, "old")
                )}
              </div>
              <div className="rounded bg-emerald-500/[0.08] border border-emerald-500/25 px-2.5 py-1.5 leading-relaxed whitespace-pre-wrap">
                <span className="font-bold text-emerald-400 mr-1">+</span>
                {row.kind === "removed" ? (
                  <span className="italic text-[var(--text-secondary)]">
                    (Đã xóa)
                  </span>
                ) : (
                  renderSideSegments(row.segments, "new")
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RichDiffViewer({ diffs, idPrefix }: RichDiffViewerProps) {
  const [layout, setLayout] = useState<"inline" | "split">("inline");

  if (!diffs || diffs.length === 0) return null;

  return (
    <div className="space-y-2.5 pt-1">
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-2">
          <span>Chi tiết thay đổi:</span>
          <span className="hidden sm:inline-flex items-center gap-1.5">
            <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-xs text-rose-300 line-through">
              đã bỏ
            </span>
            <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-xs text-emerald-200">
              mới thêm
            </span>
          </span>
        </span>

        <div className="inline-flex rounded-md border gold-border bg-[var(--bg-surface)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setLayout("inline")}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-semibold cursor-pointer ${
              layout === "inline"
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
            title="Xem gộp 1 khung (tô nổi bật đúng từ thay đổi)"
          >
            <Rows3 className="h-3.5 w-3.5" />
            Gộp
          </button>
          <button
            type="button"
            onClick={() => setLayout("split")}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-semibold cursor-pointer ${
              layout === "split"
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
            title="Xem song song 2 cột Cũ / Mới"
          >
            <Columns2 className="h-3.5 w-3.5" />
            2 cột
          </button>
        </div>
      </div>

      {diffs.map((d, i) => (
        <DiffFieldBlock
          key={`${idPrefix}-${d.field}-${i}`}
          diff={d}
          layout={layout}
        />
      ))}
    </div>
  );
}
