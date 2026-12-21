"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  RotateCcw,
  Shield,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  getCardImageLqipUrl,
  getFullResCardImageUrl,
  withCardImageWidth,
} from "@/lib/image-client";

export interface LightboxImageItem {
  id: string;
  url: string;
  label?: string | null;
}

interface ImageZoomLightboxProps {
  open: boolean;
  images: LightboxImageItem[];
  initialIndex?: number;
  title: string;
  subtitle?: string | null;
  cardId?: string;
  isAdmin?: boolean;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

export function ImageZoomLightbox({
  open,
  images,
  initialIndex = 0,
  title,
  subtitle,
  cardId,
  isAdmin = false,
  onClose,
}: ImageZoomLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const fullImgRef = useRef<HTMLImageElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null
  );
  const didDragRef = useRef(false);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  // Sync index & reset transform whenever opened or initialIndex changes
  useEffect(() => {
    if (open) {
      const safeIdx = Math.max(0, Math.min(initialIndex, Math.max(0, images.length - 1)));
      setIndex(safeIdx);
      setScale(1);
      setOffset({ x: 0, y: 0 });
      setImgLoaded(false);
      setImgError(false);
      setRetryCount(0);
    }
  }, [open, initialIndex, images.length]);

  const resetView = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const clampScale = (next: number) =>
    Math.round(Math.max(MIN_SCALE, Math.min(MAX_SCALE, next)) * 100) / 100;

  const clampOffset = useCallback(
    (x: number, y: number, currentScale: number) => {
      if (currentScale <= 1) return { x: 0, y: 0 };
      const stage = stageRef.current;
      const maxX = stage ? (stage.clientWidth * (currentScale - 0.7)) / 2 : 600;
      const maxY = stage ? (stage.clientHeight * (currentScale - 0.7)) / 2 : 600;
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    []
  );

  const applyZoom = useCallback(
    (nextScale: number) => {
      const clamped = clampScale(nextScale);
      setScale(clamped);
      setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
    },
    [clampOffset]
  );

  const goPrev = useCallback(() => {
    if (images.length <= 1) return;
    setIndex((prev) => (prev - 1 + images.length) % images.length);
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setImgLoaded(false);
    setImgError(false);
    setRetryCount(0);
  }, [images.length]);

  const goNext = useCallback(() => {
    if (images.length <= 1) return;
    setIndex((prev) => (prev + 1) % images.length);
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setImgLoaded(false);
    setImgError(false);
    setRetryCount(0);
  }, [images.length]);

  // Lock body scroll & attach keyboard shortcuts while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        applyZoom(scale + 0.5);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        applyZoom(scale - 0.5);
      } else if (e.key === "0") {
        e.preventDefault();
        resetView();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, goPrev, goNext, applyZoom, scale, resetView]);

  // Non-passive wheel listener for smooth zoom without scrolling background
  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.3 : -0.3;
      setScale((prev) => {
        const next = clampScale(prev + delta);
        setOffset((cur) => clampOffset(cur.x, cur.y, next));
        return next;
      });
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [open, clampOffset]);

  // Immediately reveal if full-resolution image is already cached in browser
  useEffect(() => {
    if (!open) return;
    const img = fullImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImgLoaded(true);
      setImgError(false);
    }
  }, [open, index, retryCount]);

  if (!open || images.length === 0) return null;

  const current = images[index] ?? images[0];
  const baseFullUrl = getFullResCardImageUrl(current.url);
  const fullUrl =
    retryCount > 0 && !baseFullUrl.startsWith("blob:")
      ? `${baseFullUrl}${baseFullUrl.includes("?") ? "&" : "?"}_r=${retryCount}`
      : baseFullUrl;
  const previewUrl =
    withCardImageWidth(current.url, 480) ||
    getCardImageLqipUrl(current.url) ||
    baseFullUrl;

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || scale <= 1) return;
    e.preventDefault();
    didDragRef.current = false;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      didDragRef.current = true;
    }
    setOffset(
      clampOffset(
        dragStartRef.current.ox + dx,
        dragStartRef.current.oy + dy,
        scale
      )
    );
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (scale > 1.05) {
      resetView();
    } else {
      applyZoom(2.5);
    }
  };

  // Touch handlers: pinch-to-zoom (2 fingers), pan (1 finger when zoomed), double-tap
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = {
        dist: Math.hypot(dx, dy),
        scale,
      };
      dragStartRef.current = null;
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        if (scale > 1.05) {
          resetView();
        } else {
          applyZoom(2.5);
        }
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;

      if (scale > 1) {
        didDragRef.current = false;
        setIsDragging(true);
        dragStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          ox: offset.x,
          oy: offset.y,
        };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchStartRef.current.dist > 0) {
        const nextScale = clampScale(
          pinchStartRef.current.scale * (dist / pinchStartRef.current.dist)
        );
        setScale(nextScale);
        setOffset((cur) => clampOffset(cur.x, cur.y, nextScale));
      }
      return;
    }

    if (e.touches.length === 1 && dragStartRef.current && scale > 1) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        didDragRef.current = true;
      }
      setOffset(
        clampOffset(
          dragStartRef.current.ox + dx,
          dragStartRef.current.oy + dy,
          scale
        )
      );
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
    dragStartRef.current = null;
    setIsDragging(false);
  };

  const canDownloadProxy = Boolean(cardId && current.id);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-md select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem phóng to ${title}`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/70 px-4 py-2.5 text-white z-20">
        <div className="min-w-0 flex items-center gap-2.5">
          <Maximize2 className="h-4 w-4 text-[#bb86fc] shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold">
              {title}
              {current.label && (
                <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-[#03dac6]">
                  {current.label}
                </span>
              )}
            </div>
            {subtitle && (
              <div className="truncate text-[11px] text-neutral-400">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {/* Zoom & Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => applyZoom(scale - 0.5)}
              disabled={scale <= MIN_SCALE}
              title="Thu nhỏ (-)"
              className="rounded-md p-1.5 hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Đặt lại 100% (phím 0)"
              className="min-w-[52px] rounded-md px-2 py-1 text-center font-mono text-xs font-semibold hover:bg-white/10 cursor-pointer"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => applyZoom(scale + 0.5)}
              disabled={scale >= MAX_SCALE}
              title="Phóng to (+)"
              className="rounded-md p-1.5 hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            {scale > 1 && (
              <button
                type="button"
                onClick={resetView}
                title="Vừa khung hình"
                className="rounded-md p-1.5 text-[#bb86fc] hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {canDownloadProxy && cardId && (
            <>
              <a
                href={`/api/card-image/${cardId}/${encodeURIComponent(
                  current.id
                )}?download=1`}
                download
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/15"
                title="Tải ảnh độ phân giải cao (Có Watermark)"
              >
                <Download className="h-3.5 w-3.5 text-[#03dac6]" />
                <span className="hidden sm:inline">Tải ảnh</span>
              </a>
              {isAdmin && (
                <a
                  href={`/api/card-image/${cardId}/${encodeURIComponent(
                    current.id
                  )}?original=1&download=1`}
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/50 bg-purple-500/20 px-2.5 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/35"
                  title="Tải ảnh gốc không Watermark (Admin)"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Ảnh gốc</span>
                </a>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Đóng (ESC)"
            className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 p-1.5 hover:bg-red-500/30 hover:border-red-400/50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive Zoom & Pan Viewport */}
      <div
        ref={stageRef}
        onClick={(e) => {
          if (e.target === stageRef.current && !didDragRef.current) {
            onClose();
          }
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative flex-1 flex items-center justify-center overflow-hidden touch-none ${
          scale > 1
            ? isDragging
              ? "cursor-grabbing"
              : "cursor-grab"
            : "cursor-zoom-in"
        }`}
      >
        {/* Blur-Up instant preview while Full-Res decodes */}
        {!imgLoaded && !imgError && previewUrl && (
          <img
            src={previewUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            style={{
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            }}
            className="pointer-events-none absolute max-h-[82vh] max-w-[92vw] rounded-xl object-contain blur-md opacity-85 shadow-2xl"
          />
        )}

        {!imgLoaded && !imgError && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-20">
            <div className="flex items-center gap-2 rounded-full bg-black/75 px-3.5 py-1.5 text-xs text-[#bb86fc] border border-white/15 backdrop-blur-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Đang tải bản sắc nét...
            </div>
          </div>
        )}

        {imgError ? (
          <div className="z-20 flex flex-col items-center gap-3 rounded-2xl border border-white/15 bg-black/80 px-6 py-5 text-center text-white">
            <p className="text-sm text-neutral-300">
              Không thể tải ảnh độ phân giải cao.
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setImgError(false);
                setImgLoaded(false);
                setRetryCount((c) => c + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#bb86fc] px-3.5 py-1.5 text-xs font-semibold text-neutral-950 hover:opacity-90 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Thử tải lại
            </button>
          </div>
        ) : (
          <img
            ref={fullImgRef}
            key={fullUrl}
            src={fullUrl}
            alt={title}
            draggable={false}
            onLoad={() => {
              setImgLoaded(true);
              setImgError(false);
            }}
            onError={() => {
              setImgError(true);
            }}
            onDoubleClick={handleDoubleClick}
            onClick={(e) => {
              e.stopPropagation();
              if (scale === 1 && !didDragRef.current) {
                // Single click at 1x zooms smoothly to 2x for quick inspection
                applyZoom(2);
              }
            }}
            style={{
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
              transition: isDragging
                ? "none"
                : "transform 160ms ease-out, opacity 300ms ease-out",
            }}
            className={`relative z-10 max-h-[82vh] max-w-[92vw] rounded-xl object-contain shadow-2xl will-change-transform ${
              imgLoaded ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {/* Prev / Next Gallery Arrows */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              title="Ảnh trước (←)"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white hover:bg-black/90 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              title="Ảnh tiếp theo (→)"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white hover:bg-black/90 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Bottom Hint & Gallery Strip */}
      <div className="border-t border-white/10 bg-black/70 px-4 py-2 text-center text-[11px] text-neutral-400 z-20 flex flex-wrap items-center justify-between gap-2">
        <span>
          Bấm ảnh / Double-click / Cuộn chuột để phóng to (tới 400%) • Kéo thả để soi chữ • Nhấn{" "}
          <kbd className="rounded border border-white/20 px-1 py-0.5 font-mono text-[10px] text-white">
            ESC
          </kbd>{" "}
          để đóng
        </span>

        {images.length > 1 && (
          <div className="flex items-center gap-1.5">
            {images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => {
                  setIndex(i);
                  resetView();
                  setImgLoaded(false);
                }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  i === index
                    ? "bg-[#bb86fc] text-neutral-950"
                    : "bg-white/10 text-neutral-300 hover:bg-white/20"
                }`}
              >
                {img.label || `#${i + 1}`}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
