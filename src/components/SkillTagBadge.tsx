"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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

interface TooltipCoords {
  left: number;
  top: number;
  placement: "top" | "bottom";
}

/**
 * Portal-based fixed-position Material Dark/Light tooltip for Skill Tags & Frequencies.
 * Never gets clipped by `overflow-y-auto` / `overflow-hidden` containers (Admin lists, cards, tables).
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
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);

  const cleanDesc = description?.trim();

  const computeCoords = () => {
    const el = wrapRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const tooltipW = Math.min(288, vw - 24);

    // Horizontally center over trigger, clamped strictly within [12, vw - tooltipW - 12]
    const idealLeft = rect.left + rect.width / 2 - tooltipW / 2;
    const clampedLeft = Math.max(12, Math.min(vw - tooltipW - 12, idealLeft));

    // Place above trigger if there is room (>= 140px), otherwise below
    const placement: "top" | "bottom" = rect.top >= 140 ? "top" : "bottom";
    const top = placement === "top" ? rect.top - 8 : rect.bottom + 8;

    setCoords({ left: clampedLeft, top, placement });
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
    const onScrollOrResize = () => setOpen(false);

    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside, { passive: true });
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open]);

  if (!cleanDesc) {
    return <>{children}</>;
  }

  const isDeriv = title === "Diễn Sinh Kỹ";
  const headerColor = isDeriv
    ? "#fcd34d"
    : accentColor || (kind === "frequency" ? "#10b981" : "var(--accent-gold)");

  const tooltipNode =
    open && coords && typeof document !== "undefined"
      ? createPortal(
          <span
            role="tooltip"
            className="pointer-events-none fixed z-[100] w-64 sm:w-72 rounded-xl border bg-[var(--bg-surface)] p-3 text-left shadow-2xl backdrop-blur-md"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform:
                coords.placement === "top" ? "translateY(-100%)" : "none",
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
          </span>,
          document.body
        )
      : null;

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex"
      onMouseEnter={() => {
        computeCoords();
        setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => {
        computeCoords();
        setOpen(true);
      }}
      onBlur={() => setOpen(false)}
      onClick={(e) => {
        if (!allowTapToggle) return;
        e.stopPropagation();
        computeCoords();
        setOpen((v) => !v);
      }}
    >
      {children}
      {tooltipNode}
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
