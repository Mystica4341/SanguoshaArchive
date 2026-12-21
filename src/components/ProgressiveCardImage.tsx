"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  getCardImageLqipUrl,
  withCardImageWidth,
} from "@/lib/image-client";

interface ProgressiveCardImageProps {
  src: string;
  alt: string;
  /** Target proxy width (e.g. 480 for grids/thumbnails, 1000 for detail view) */
  targetWidth?: number;
  /** Use IntersectionObserver to defer fetching until card approaches viewport */
  lazy?: boolean;
  /** Optional faction color for subtle base tint before the ~1KB LQIP finishes */
  accentColor?: string;
  /** Outer wrapper className */
  className?: string;
  /** Crisp target <img> className (e.g. hover scale) */
  imgClassName?: string;
  /** Match object-fit between blur placeholder and crisp image */
  objectFit?: "cover" | "contain";
  /** Compact retry button for small thumbnails (e.g. Compare portrait) */
  compactError?: boolean;
}

export function ProgressiveCardImage({
  src,
  alt,
  targetWidth,
  lazy = true,
  accentColor,
  className = "relative h-full w-full overflow-hidden",
  imgClassName = "",
  objectFit = "cover",
  compactError = false,
}: ProgressiveCardImageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const crispImgRef = useRef<HTMLImageElement>(null);

  const isLocalBlob = src.startsWith("blob:") || src.startsWith("data:");
  const [inView, setInView] = useState(!lazy || isLocalBlob);
  const [lqipLoaded, setLqipLoaded] = useState(false);
  const [loaded, setLoaded] = useState(isLocalBlob);
  const [failed, setFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const lqipUrl = useMemo(() => getCardImageLqipUrl(src), [src]);

  const crispUrl = useMemo(() => {
    const base = targetWidth ? withCardImageWidth(src, targetWidth) : src;
    if (retryCount === 0 || isLocalBlob) return base;
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}_r=${retryCount}`;
  }, [src, targetWidth, retryCount, isLocalBlob]);

  // Reset loading state whenever source URL changes (e.g. switching gallery thumbnail)
  useEffect(() => {
    if (isLocalBlob) {
      setInView(true);
      setLoaded(true);
      setFailed(false);
      return;
    }
    setLoaded(false);
    setFailed(false);
    setLqipLoaded(false);
    setRetryCount(0);
    if (!lazy) {
      setInView(true);
    }
  }, [src, targetWidth, isLocalBlob, lazy]);

  // IntersectionObserver for smooth scroll-based lazy loading
  useEffect(() => {
    if (!lazy || inView || isLocalBlob) return;
    const node = containerRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        rootMargin: "260px 0px",
        threshold: 0.01,
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, inView, isLocalBlob]);

  // Instant reveal if crisp image is already decoded in browser cache
  useEffect(() => {
    if (!inView) return;
    const img = crispImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      setFailed(false);
    }
  }, [inView, crispUrl]);

  const fitClass = objectFit === "contain" ? "object-contain" : "object-cover";

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden bg-[var(--bg-elevated)] ${className}`}
    >
      {/* Layer 1: Subtle faction-tinted shimmer placeholder (shown before ~1KB LQIP arrives) */}
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
            lqipLoaded ? "opacity-0" : "opacity-100"
          }`}
          style={{
            background: accentColor
              ? `radial-gradient(circle at 50% 35%, ${accentColor}26, transparent 72%)`
              : undefined,
          }}
        >
          <div className="h-full w-full animate-pulse bg-gradient-to-br from-white/[0.03] via-white/[0.08] to-white/[0.02]" />
        </div>
      )}

      {/* Layer 2: Ultra-tiny (~1KB) blurred LQIP placeholder (Blur-Up effect) */}
      {lqipUrl && !isLocalBlob && !failed && (
        <img
          src={lqipUrl}
          alt=""
          aria-hidden="true"
          decoding="async"
          fetchPriority="low"
          onLoad={() => setLqipLoaded(true)}
          className={`pointer-events-none absolute inset-0 h-full w-full ${fitClass} scale-108 blur-xl transition-opacity duration-500 ${
            loaded ? "opacity-0" : lqipLoaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {/* Layer 3: Crisp target image (fetched once in viewport, cross-fades cleanly over blur) */}
      {inView && !failed && (
        <img
          ref={crispImgRef}
          src={crispUrl}
          alt={alt}
          decoding="async"
          onLoad={() => {
            setLoaded(true);
            setFailed(false);
          }}
          onError={() => {
            setFailed(true);
          }}
          className={`relative h-full w-full ${fitClass} transition-[opacity,transform] duration-500 ease-out ${
            loaded ? "opacity-100" : "opacity-0"
          } ${imgClassName}`}
        />
      )}

      {/* Error State with 1-click Retry (prevents Link navigation) */}
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--bg-elevated)]/95 p-2 text-center">
          {!compactError && (
            <span className="text-[11px] text-[var(--text-secondary)]">
              Lỗi tải ảnh
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setFailed(false);
              setLoaded(false);
              setRetryCount((c) => c + 1);
            }}
            title="Thử tải lại ảnh"
            className="inline-flex items-center gap-1 rounded-lg border gold-border bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            {!compactError && "Thử lại"}
          </button>
        </div>
      )}
    </div>
  );
}
