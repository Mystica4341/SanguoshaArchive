"use client";

import { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

interface SkillTagTooltipProps {
  title: string;
  description?: string | null;
  kind?: "tag" | "frequency";
  accentColor?: string | null;
  children: React.ReactNode;
  /** Allow click/tap to toggle tooltip (great for detail/compare badges; set false on toggle buttons in forms) */
  allowTapToggle?: boolean;
}

/**
 * Viewport-aware Material Dark/Light floating tooltip for Skill Tags & Frequencies.
 * Opens on hover/focus (PC) and optionally toggles on tap (Mobile).
 */
export function SkillTagTooltip({
  title,
  description,
  kind = "tag",
  accentColor,
  children,
  allowTapToggle = true,
}: SkillTagTooltipProps) {
  const [open, setOpen] = useState(false);
  const [align, setAlign] = useState<"center" | "left" | "right">("center");
  const [placement, setPlacement] = useState<"top" | "bottom">("top");
  const wrapRef = useRef<HTMLSpanElement>(null);

  const cleanDesc = description?.trim();

  const computePosition = () => {
    const el = wrapRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const tooltipHalfW = 148;

    if (rect.left + rect.width / 2 < tooltipHalfW + 12) {
      setAlign("left");
    } else if (vw - (rect.left + rect.width / 2) < tooltipHalfW + 12) {
      setAlign("right");
    } else {
      setAlign("center");
    }

    setPlacement(rect.top < 140 ? "bottom" : "top");
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!cleanDesc) {
    return <>{children}</>;
  }

  const alignClass =
    align === "left"
      ? "left-0"
      : align === "right"
      ? "right-0"
      : "left-1/2 -translate-x-1/2";

  const placeClass =
    placement === "top" ? "bottom-full mb-2" : "top-full mt-2";

  const isDeriv = title === "Diễn Sinh Kỹ";
  const headerColor = isDeriv
    ? "#fcd34d"
    : accentColor || (kind === "frequency" ? "#10b981" : "var(--accent-gold)");

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex"
      onMouseEnter={() => {
        computePosition();
        setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => {
        computePosition();
        setOpen(true);
      }}
      onBlur={() => setOpen(false)}
      onClick={(e) => {
        if (!allowTapToggle) return;
        e.stopPropagation();
        computePosition();
        setOpen((v) => !v);
      }}
    >
      {children}

      {open && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-50 w-64 sm:w-72 rounded-xl border bg-[var(--bg-surface)] p-3 text-left shadow-2xl backdrop-blur-md ${alignClass} ${placeClass}`}
          style={{
            borderColor: isDeriv
              ? "rgba(251, 191, 36, 0.55)"
              : accentColor
              ? `${accentColor}77`
              : "var(--border-subtle)",
          }}
        >
          <span className="flex items-center justify-between gap-2 mb-1">
            <span
              className="text-xs font-bold leading-tight"
              style={{ color: headerColor }}
            >
              {title}
            </span>
            <span className="shrink-0 rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              {kind === "frequency" ? "Tần suất" : "Khái niệm"}
            </span>
          </span>
          <span className="block text-[11px] font-normal leading-relaxed text-[var(--text-primary)] whitespace-pre-line">
            {cleanDesc}
          </span>
        </span>
      )}
    </span>
  );
}

interface SkillTagBadgeProps {
  name: string;
  kind?: "tag" | "frequency";
  colorHex?: string | null;
  description?: string | null;
  size?: "xs" | "sm";
}

export function SkillTagBadge({
  name,
  kind = "tag",
  colorHex,
  description,
  size = "sm",
}: SkillTagBadgeProps) {
  const isDeriv = kind === "tag" && name === "Diễn Sinh Kỹ";
  const hasDesc = Boolean(description?.trim());
  const effectiveColor = !isDeriv
    ? colorHex || (kind === "frequency" ? "#10b981" : null)
    : null;

  const sizeClass =
    size === "xs"
      ? "rounded px-1.5 py-0.5 text-[10px]"
      : "rounded-full px-2 py-0.5 text-[11px]";

  return (
    <SkillTagTooltip
      title={name}
      description={description}
      kind={kind}
      accentColor={effectiveColor}
      allowTapToggle
    >
      <span
        tabIndex={hasDesc ? 0 : undefined}
        style={
          effectiveColor
            ? {
                backgroundColor: `${effectiveColor}22`,
                borderColor: `${effectiveColor}66`,
                color: effectiveColor,
              }
            : undefined
        }
        className={`inline-flex items-center gap-1 border font-semibold transition-opacity ${sizeClass} ${
          hasDesc ? "cursor-help hover:opacity-90" : ""
        } ${
          isDeriv
            ? "border-amber-400/60 bg-neutral-950 font-bold text-amber-300"
            : effectiveColor
            ? ""
            : "bg-[var(--accent-gold-soft)] border-[var(--accent-gold)]/30 text-[var(--accent-gold)]"
        }`}
      >
        <span>{name}</span>
        {hasDesc && (
          <HelpCircle className="h-2.5 w-2.5 opacity-65 shrink-0" />
        )}
      </span>
    </SkillTagTooltip>
  );
}
