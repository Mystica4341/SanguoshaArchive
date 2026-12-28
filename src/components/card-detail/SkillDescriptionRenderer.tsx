"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, HelpCircle, Sparkles } from "lucide-react";
import type { SkillTaxonomyItem } from "@/types/database";
import {
  buildSpecialKeywordLookup,
  normalizeSkillRefKey,
  type ResolvedSkillRef,
  type SpecialKeywordTooltip,
} from "@/lib/skill-link-types";

interface SkillDescriptionRendererProps {
  description: string;
  skillRefsMap: Record<string, ResolvedSkillRef>;
  skillTaxonomy?: SkillTaxonomyItem[];
  onJumpToSelfSkill?: (normalizedSkillKey: string) => void;
}

function useFloatingPopover() {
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

  return { triggerRef, open, setOpen, coords, openNow, closeDelayed };
}

function SpecialKeywordChip({
  displayText,
  keyword,
}: {
  displayText: string;
  keyword: SpecialKeywordTooltip;
}) {
  const { triggerRef, open, setOpen, coords, openNow, closeDelayed } =
    useFloatingPopover();

  const accent = keyword.colorHex || "#f59e0b";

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
              borderColor: `${accent}88`,
            }}
            className="w-[min(340px,calc(100vw-24px))] rounded-xl border bg-neutral-950/95 p-3.5 text-left text-xs text-neutral-100 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <span
                className="font-serif-title text-sm font-bold"
                style={{ color: accent }}
              >
                {keyword.name}
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: `${accent}22`,
                  color: accent,
                  border: `1px solid ${accent}55`,
                }}
              >
                Thuật ngữ cơ chế
              </span>
            </div>
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-neutral-200">
              {keyword.description || "Chưa có mô tả cho thuật ngữ này."}
            </p>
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
      onClick={(e) => {
        e.stopPropagation();
        if (open) setOpen(false);
        else openNow();
      }}
      tabIndex={0}
      role="button"
      style={{
        color: accent,
        textDecorationColor: `${accent}88`,
      }}
      className="inline-flex items-baseline gap-0.5 font-bold underline decoration-dotted underline-offset-2 cursor-help transition-opacity hover:opacity-85 focus:outline-none"
    >
      <span>{displayText}</span>
      <HelpCircle className="inline h-3 w-3 shrink-0 self-center opacity-75" />
      {tooltipNode}
    </span>
  );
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
  const { triggerRef, open, setOpen, coords, openNow, closeDelayed } =
    useFloatingPopover();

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

// Combined scanner matching: »Skill/Keyword«, >>Keyword<<, and [Card/Keyword]
const INLINE_TOKEN_RE = /»([^«\n]{1,32})«|>>([^<\n]{1,32})<<|\[([^\]\n]{1,40})\]/g;

/**
 * Renders a skill description with:
 * - Special mechanic keyword tooltips (`Trọng Chú`, `»Tung Hoành«`, `»Bối Thủy«`, `»Thừa Thế«`, + custom Admin keywords)
 * - Interactive `»Skill Name«` cross-card links + hover preview tooltips
 */
export function SkillDescriptionRenderer({
  description,
  skillRefsMap,
  skillTaxonomy = [],
  onJumpToSelfSkill,
}: SkillDescriptionRendererProps) {
  const { squareMap, guillemetMap, plainList } = useMemo(
    () => buildSpecialKeywordLookup(skillTaxonomy),
    [skillTaxonomy]
  );

  const plainRegex = useMemo(() => {
    if (plainList.length === 0) return null;
    const alt = plainList
      .map((kw) =>
        kw.innerText
          .trim()
          .split(/\s+/)
          .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join("\\s+")
      )
      .join("|");
    return new RegExp(`(?<![\\p{L}\\p{N}])(${alt})(?![\\p{L}\\p{N}])`, "giu");
  }, [plainList]);

  type Part =
    | { type: "text"; value: string }
    | { type: "keyword"; display: string; keyword: SpecialKeywordTooltip }
    | { type: "skillRef"; name: string };

  const pushTextWithPlainKeywords = (raw: string, out: Part[]) => {
    if (!raw) return;
    if (!plainRegex) {
      out.push({ type: "text", value: raw });
      return;
    }
    const pr = new RegExp(plainRegex.source, "giu");
    let pLast = 0;
    let pm: RegExpExecArray | null;
    while ((pm = pr.exec(raw)) !== null) {
      if (pm.index > pLast) {
        out.push({ type: "text", value: raw.slice(pLast, pm.index) });
      }
      const matched = pm[0];
      const norm = normalizeSkillRefKey(matched);
      const kw = plainList.find((k) => k.innerKey === norm);
      if (kw) {
        out.push({ type: "keyword", display: matched, keyword: kw });
      } else {
        out.push({ type: "text", value: matched });
      }
      pLast = pm.index + matched.length;
    }
    if (pLast < raw.length) {
      out.push({ type: "text", value: raw.slice(pLast) });
    }
  };

  const parts: Part[] = [];
  const re = new RegExp(INLINE_TOKEN_RE.source, "g");
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(description)) !== null) {
    if (m.index > lastIdx) {
      pushTextWithPlainKeywords(description.slice(lastIdx, m.index), parts);
    }

    const full = m[0];
    if (m[1] !== undefined || m[2] !== undefined) {
      const inner = (m[1] ?? m[2]).trim();
      const normKey = normalizeSkillRefKey(inner);
      const kw = guillemetMap.get(normKey);
      if (kw) {
        parts.push({ type: "keyword", display: `»${inner}«`, keyword: kw });
      } else if (m[1] !== undefined) {
        parts.push({ type: "skillRef", name: inner });
      } else {
        // Non-keyword ASCII >>...<< left as plain text
        parts.push({ type: "text", value: full });
      }
    } else if (m[3] !== undefined) {
      const inner = m[3].trim();
      const normKey = normalizeSkillRefKey(inner);
      const kw = squareMap.get(normKey);
      if (kw) {
        parts.push({ type: "keyword", display: full, keyword: kw });
      } else {
        parts.push({ type: "text", value: full });
      }
    }

    lastIdx = m.index + full.length;
  }

  if (lastIdx < description.length) {
    pushTextWithPlainKeywords(description.slice(lastIdx), parts);
  }

  if (parts.length === 0) {
    return <>{description}</>;
  }

  return (
    <>
      {parts.map((part, idx) => {
        if (part.type === "text") {
          return <Fragment key={idx}>{part.value}</Fragment>;
        }
        if (part.type === "keyword") {
          return (
            <SpecialKeywordChip
              key={`kw-${idx}-${part.keyword.innerKey}`}
              displayText={part.display}
              keyword={part.keyword}
            />
          );
        }
        return (
          <SkillRefChip
            key={`ref-${idx}-${part.name}`}
            refName={part.name}
            resolved={skillRefsMap[normalizeSkillRefKey(part.name)]}
            onJumpToSelfSkill={onJumpToSelfSkill}
          />
        );
      })}
    </>
  );
}
