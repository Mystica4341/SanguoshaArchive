"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Sparkles } from "lucide-react";
import {
  normalizeSkillRefKey,
  SKILL_REF_REGEX,
  type ResolvedSkillRef,
} from "@/lib/skill-link-types";

interface SkillDescriptionRendererProps {
  description: string;
  skillRefsMap: Record<string, ResolvedSkillRef>;
  onJumpToSelfSkill?: (normalizedSkillKey: string) => void;
}

function SkillRefChip({
  refName,
  resolved,
  onJumpToSelfSkill,
}: {
  refName: string;
  resolved?: ResolvedSkillRef;
  onJumpToSelfSkill?: (normalizedSkillKey: string) => void;
}) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    placement: "top" | "bottom";
  } | null>(null);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const tooltipW = Math.min(340, window.innerWidth - 24);
    const centerX = rect.left + rect.width / 2;
    const clampedLeft = Math.max(
      tooltipW / 2 + 12,
      Math.min(window.innerWidth - tooltipW / 2 - 12, centerX)
    );
    const showAbove = rect.top > 210;
    setCoords({
      left: clampedLeft,
      top: showAbove ? rect.top - 10 : rect.bottom + 10,
      placement: showAbove ? "top" : "bottom",
    });
  };

  const openNow = () => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    updatePosition();
    setOpen(true);
  };

  const closeDelayed = () => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setOpen(false), 120);
  };

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (!resolved) {
    return (
      <span
        className="inline font-semibold text-rose-400/90 underline decoration-dotted decoration-rose-400/50 underline-offset-2"
        title={`Chưa tìm thấy kỹ năng "${refName}" trong kho bài`}
      >
        »{refName}«
      </span>
    );
  }

  const targetHref = `/cards/${resolved.targetCardSlug}?skill=${encodeURIComponent(
    resolved.skillName
  )}`;

  const tooltipNode =
    open && coords && typeof document !== "undefined"
      ? createPortal(
          <div
            onMouseEnter={openNow}
            onMouseLeave={closeDelayed}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform:
                coords.placement === "top"
                  ? "translate(-50%, -100%)"
                  : "translate(-50%, 0)",
              zIndex: 9999,
            }}
            className="w-[min(340px,calc(100vw-24px))] rounded-xl border border-rose-500/55 bg-neutral-950/95 p-3.5 text-left text-xs text-neutral-100 shadow-2xl backdrop-blur-md"
          >
            {/* Header: Skill Name + Owner */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-serif-title text-sm font-bold text-rose-400">
                  【{resolved.skillName}】
                </span>
                {resolved.skillFrequency && (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {resolved.skillFrequency}
                  </span>
                )}
              </div>
              {resolved.targetIsDiy && (
                <span className="inline-flex items-center gap-0.5 rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-300">
                  <Sparkles className="h-2.5 w-2.5" />
                  DIY
                </span>
              )}
            </div>

            {/* Owner General Pill */}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-400">
              {resolved.isSelf ? (
                <span className="font-medium text-amber-300">
                  Kỹ năng trên chính lá bài này
                </span>
              ) : (
                <>
                  {resolved.targetFactionColor && (
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: resolved.targetFactionColor }}
                    />
                  )}
                  <span>
                    Tướng:{" "}
                    <strong className="text-neutral-100">
                      {resolved.targetCardName}
                    </strong>
                  </span>
                  {resolved.targetPackName && (
                    <span className="text-neutral-500">
                      • {resolved.targetPackName}
                    </span>
                  )}
                </>
              )}
            </div>

            {/* Tags if any */}
            {resolved.skillTags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {resolved.skillTags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-neutral-300"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}

            {/* Skill Description */}
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-neutral-200 max-h-44 overflow-y-auto">
              {resolved.skillDescription || "Chưa có mô tả kỹ năng."}
            </p>

            {/* Footer Action Hint */}
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 text-[11px] font-semibold text-rose-300">
              {resolved.isSelf ? (
                <span className="inline-flex items-center gap-1">
                  <ArrowDown className="h-3 w-3" />
                  Bấm để cuộn tới kỹ năng
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <ArrowUpRight className="h-3 w-3" />
                  Bấm để mở trang {resolved.targetCardName}
                </span>
              )}
              {resolved.isPinned && (
                <span className="text-[10px] font-normal text-neutral-400">
                  Đã ghim
                </span>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <span
      ref={triggerRef}
      onMouseEnter={openNow}
      onMouseLeave={closeDelayed}
      onFocus={openNow}
      onBlur={closeDelayed}
      className="inline"
    >
      {resolved.isSelf ? (
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onJumpToSelfSkill?.(resolved.normalizedKey);
          }}
          className="inline font-bold text-rose-400 hover:text-rose-300 underline decoration-rose-400/50 hover:decoration-rose-300 underline-offset-2 cursor-pointer transition-colors"
        >
          »{refName}«
        </button>
      ) : (
        <Link
          href={targetHref}
          onClick={() => setOpen(false)}
          className="inline font-bold text-rose-400 hover:text-rose-300 underline decoration-rose-400/50 hover:decoration-rose-300 underline-offset-2 transition-colors"
        >
          »{refName}«
        </Link>
      )}
      {tooltipNode}
    </span>
  );
}

/**
 * Renders a skill description with interactive »Skill Name« links + hover preview tooltips.
 */
export function SkillDescriptionRenderer({
  description,
  skillRefsMap,
  onJumpToSelfSkill,
}: SkillDescriptionRendererProps) {
  const parts: Array<{ type: "text"; value: string } | { type: "ref"; name: string }> =
    [];
  const re = new RegExp(SKILL_REF_REGEX.source, "g");
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(description)) !== null) {
    if (m.index > lastIdx) {
      parts.push({ type: "text", value: description.slice(lastIdx, m.index) });
    }
    parts.push({ type: "ref", name: m[1].trim() });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < description.length) {
    parts.push({ type: "text", value: description.slice(lastIdx) });
  }

  if (parts.length === 0) {
    return <>{description}</>;
  }

  return (
    <>
      {parts.map((part, idx) =>
        part.type === "text" ? (
          <Fragment key={idx}>{part.value}</Fragment>
        ) : (
          <SkillRefChip
            key={`${idx}-${part.name}`}
            refName={part.name}
            resolved={skillRefsMap[normalizeSkillRefKey(part.name)]}
            onJumpToSelfSkill={onJumpToSelfSkill}
          />
        )
      )}
    </>
  );
}
