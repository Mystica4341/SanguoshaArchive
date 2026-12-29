"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type { FactionCode } from "@/game-engine";
import { FACTION_COLORS, FACTION_LABELS } from "@/game-engine";
import type {
  CropperGeneralItem,
  PortraitCropBox,
} from "@/app/api/game/portrait-cropper/list/route";

const TARGET_ASPECT = 3 / 4; // 450 x 600

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/**
 * Computes a sensible initial 3:4 portrait box on a loaded image.
 * For standard Sanguosha card scans (aspect ~0.71), aims right above the skill box & right of the faction rail.
 */
function buildDefaultCropBox(imgW: number, imgH: number): PortraitCropBox {
  const imgAspect = imgW / Math.max(1, imgH);
  // Target box heightPct / widthPct such that (widthPct * imgW) / (heightPct * imgH) = 3/4
  if (imgAspect < 0.85) {
    // Full Sanguosha general card scan
    const heightPct = 0.44;
    const widthPct = Math.min(0.78, (heightPct * imgH * TARGET_ASPECT) / imgW);
    const leftPct = Math.min(1 - widthPct, Math.max(0.18, 0.56 - widthPct / 2));
    return {
      leftPct,
      topPct: 0.08,
      widthPct,
      heightPct,
    };
  }
  // Wide / square pure artwork
  const heightPct = 0.82;
  const widthPct = Math.min(0.9, (heightPct * imgH * TARGET_ASPECT) / imgW);
  const actualHeightPct = (widthPct * imgW) / (TARGET_ASPECT * imgH);
  return {
    leftPct: Math.max(0, (1 - widthPct) / 2),
    topPct: Math.max(0, (1 - actualHeightPct) / 2),
    widthPct,
    heightPct: actualHeightPct,
  };
}

function clampCropBox(
  box: PortraitCropBox,
  imgW: number,
  imgH: number
): PortraitCropBox {
  // Enforce exact 3:4 aspect ratio in pixel space
  const maxWidthPct = Math.min(1, (imgH * TARGET_ASPECT) / Math.max(1, imgW));
  const minWidthPct = Math.min(maxWidthPct, 0.14);
  const widthPct = Math.max(minWidthPct, Math.min(maxWidthPct, box.widthPct));
  const heightPct = Math.min(
    1,
    (widthPct * imgW) / (TARGET_ASPECT * Math.max(1, imgH))
  );
  const leftPct = Math.max(0, Math.min(1 - widthPct, box.leftPct));
  const topPct = Math.max(0, Math.min(1 - heightPct, box.topPct));
  return { leftPct, topPct, widthPct, heightPct };
}

export function PortraitCropperStudio() {
  const [items, setItems] = useState<CropperGeneralItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAllArchive, setShowAllArchive] = useState(false);
  const [factionFilter, setFactionFilter] = useState<"all" | FactionCode>("all");
  const [search, setSearch] = useState("");

  // Active image & crop box state
  const [customDataUrl, setCustomDataUrl] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [cropBox, setCropBox] = useState<PortraitCropBox>({
    leftPct: 0.22,
    topPct: 0.08,
    widthPct: 0.46,
    heightPct: 0.44,
  });

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    mode: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    startBox: PortraitCropBox;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/game/portrait-cropper/list", {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        items?: CropperGeneralItem[];
        error?: string;
      };
      if (!res.ok || !data.items) {
        setError(data.error ?? "Không tải được danh sách tướng.");
        return;
      }
      setItems(data.items);
      setSelectedId((prev) => prev ?? data.items![0]?.id ?? null);
    } catch {
      setError("Lỗi kết nối khi tải danh sách tướng.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const filteredItems = useMemo(() => {
    const q = normalizeText(search);
    return items.filter((item) => {
      if (!showAllArchive && !item.inGame) return false;
      if (factionFilter !== "all" && item.faction !== factionFilter)
        return false;
      if (q && !normalizeText(`${item.name} ${item.title ?? ""}`).includes(q))
        return false;
      return true;
    });
  }, [items, showAllArchive, factionFilter, search]);

  const activeItem = useMemo(
    () =>
      items.find((i) => i.id === selectedId) ??
      filteredItems[0] ??
      items[0] ??
      null,
    [items, selectedId, filteredItems]
  );

  // Reset custom upload when switching general
  useEffect(() => {
    setCustomDataUrl(null);
    setImgDims(null);
  }, [activeItem?.id]);

  const activeImageSrc = customDataUrl ?? activeItem?.sourceUrl ?? null;

  const handleImageLoaded = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const natW = e.currentTarget.naturalWidth || 1000;
    const natH = e.currentTarget.naturalHeight || 1400;
    setImgDims({ w: natW, h: natH });

    if (!customDataUrl && activeItem?.savedCrop) {
      setCropBox(clampCropBox(activeItem.savedCrop, natW, natH));
    } else {
      setCropBox(clampCropBox(buildDefaultCropBox(natW, natH), natW, natH));
    }
  };

  // Pointer drag / resize inside image stage
  const startDrag = (
    e: React.PointerEvent,
    mode: "move" | "nw" | "ne" | "sw" | "se"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...cropBox },
    };
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      const stage = stageRef.current;
      if (!drag || !stage || !imgDims) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - drag.startX) / rect.width;
      const dy = (e.clientY - drag.startY) / rect.height;
      const b = drag.startBox;

      if (drag.mode === "move") {
        setCropBox(
          clampCropBox(
            {
              ...b,
              leftPct: b.leftPct + dx,
              topPct: b.topPct + dy,
            },
            imgDims.w,
            imgDims.h
          )
        );
        return;
      }

      // Corner resize keeping 3:4 locked aspect ratio
      const deltaW =
        drag.mode === "ne" || drag.mode === "se" ? dx : -dx;
      const nextWidth = Math.max(0.14, b.widthPct + deltaW);
      const clamped = clampCropBox(
        {
          leftPct:
            drag.mode === "nw" || drag.mode === "sw"
              ? b.leftPct + (b.widthPct - nextWidth)
              : b.leftPct,
          topPct:
            drag.mode === "nw" || drag.mode === "ne"
              ? b.topPct +
                (b.heightPct -
                  (nextWidth * imgDims.w) / (TARGET_ASPECT * imgDims.h))
              : b.topPct,
          widthPct: nextWidth,
          heightPct: (nextWidth * imgDims.w) / (TARGET_ASPECT * imgDims.h),
        },
        imgDims.w,
        imgDims.h
      );
      setCropBox(clamped);
    };

    const onUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [imgDims]);

  const handleScaleChange = (nextWidthPct: number) => {
    if (!imgDims) return;
    const cx = cropBox.leftPct + cropBox.widthPct / 2;
    const cy = cropBox.topPct + cropBox.heightPct / 2;
    const nextHeight =
      (nextWidthPct * imgDims.w) / (TARGET_ASPECT * imgDims.h);
    setCropBox(
      clampCropBox(
        {
          leftPct: cx - nextWidthPct / 2,
          topPct: cy - nextHeight / 2,
          widthPct: nextWidthPct,
          heightPct: nextHeight,
        },
        imgDims.w,
        imgDims.h
      )
    );
  };

  const handleWheelZoom = (e: React.WheelEvent) => {
    if (!imgDims) return;
    e.preventDefault();
    const step = e.deltaY > 0 ? 0.03 : -0.03;
    handleScaleChange(cropBox.widthPct + step);
  };

  const handleLocalFile = (file: File | null | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCustomDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const goRelative = useCallback(
    (delta: number) => {
      if (!activeItem || filteredItems.length === 0) return;
      const idx = filteredItems.findIndex((i) => i.id === activeItem.id);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + filteredItems.length) % filteredItems.length;
      setSelectedId(filteredItems[nextIdx].id);
    },
    [activeItem, filteredItems]
  );

  const handleSave = useCallback(
    async (advanceNext: boolean) => {
      if (!activeItem || !activeImageSrc || saving) return;
      setSaving(true);
      setToast(null);
      try {
        const res = await fetch("/api/game/portrait-cropper/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            generalId: activeItem.id,
            archiveCardId: customDataUrl ? null : activeItem.archiveCardId,
            archiveImageId: customDataUrl ? null : activeItem.archiveImageId,
            customImageDataUrl: customDataUrl,
            crop: cropBox,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          sizeKb?: number;
          croppedUrl?: string;
          savedCrop?: PortraitCropBox;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setToast(`Lỗi: ${data.error ?? "Lưu thất bại"}`);
          return;
        }
        setItems((prev) =>
          prev.map((it) =>
            it.id === activeItem.id
              ? {
                  ...it,
                  hasCropped: true,
                  croppedUrl: data.croppedUrl ?? it.croppedUrl,
                  savedCrop: data.savedCrop ?? cropBox,
                }
              : it
          )
        );
        setToast(
          `Đã lưu ${activeItem.name} (${data.sizeKb ?? "?"} KB WebP)!`
        );
        if (advanceNext) {
          goRelative(1);
        }
      } catch {
        setToast("Lỗi kết nối khi lưu ảnh cắt.");
      } finally {
        setSaving(false);
      }
    },
    [activeItem, activeImageSrc, saving, customDataUrl, cropBox, goRelative]
  );

  const handleDeleteCropped = async () => {
    if (!activeItem || !activeItem.hasCropped || saving) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/game/portrait-cropper/save?id=${encodeURIComponent(activeItem.id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setItems((prev) =>
          prev.map((it) =>
            it.id === activeItem.id
              ? { ...it, hasCropped: false, croppedUrl: null, savedCrop: null }
              : it
          )
        );
        setToast(`Đã xóa ảnh cắt tay của ${activeItem.name} (quay về mặc định).`);
      }
    } finally {
      setSaving(false);
    }
  };

  // Keyboard shortcuts: Enter = Save & Next, Left/Right = switch general
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goRelative(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goRelative(1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        void handleSave(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goRelative, handleSave]);

  const inGameTotal = items.filter((i) => i.inGame).length;
  const inGameCropped = items.filter((i) => i.inGame && i.hasCropped).length;

  // CSS transform math for live 60fps preview boxes showing the EXACT cropped region!
  const previewImgStyle = useMemo<React.CSSProperties>(() => {
    if (!imgDims || cropBox.widthPct <= 0 || cropBox.heightPct <= 0) {
      return { width: "100%", height: "100%", objectFit: "cover" };
    }
    return {
      position: "absolute",
      maxWidth: "none",
      width: `${100 / cropBox.widthPct}%`,
      height: `${100 / cropBox.heightPct}%`,
      left: `${-(cropBox.leftPct / cropBox.widthPct) * 100}%`,
      top: `${-(cropBox.topPct / cropBox.heightPct) * 100}%`,
    };
  }, [imgDims, cropBox]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#110e0c] text-stone-100">
      {/* Top Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 bg-[#18130e] px-5 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/play"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-600/80 bg-stone-900 px-3 py-1.5 text-xs font-bold text-stone-200 hover:border-amber-400 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Về Sảnh Game
          </Link>
          <div className="flex items-center gap-2">
            <Crop className="h-5 w-5 text-amber-400" />
            <h1 className="font-serif-title text-base sm:text-lg font-black tracking-wide text-amber-200">
              STUDIO CẮT ẢNH CHÂN DUNG TƯỚNG (ADMIN)
            </h1>
          </div>
          <span className="rounded-full border border-emerald-400/45 bg-emerald-950/60 px-3 py-0.5 text-xs font-bold text-emerald-200">
            Trong game: {inGameCropped}/{inGameTotal} đã cắt
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-stone-400">
          <span className="hidden md:inline">
            Phím tắt: <kbd className="rounded bg-stone-800 px-1.5 py-0.5 text-amber-200">←/→</kbd> đổi tướng ·{" "}
            <kbd className="rounded bg-stone-800 px-1.5 py-0.5 text-amber-200">Enter</kbd> lưu &amp; sang tiếp · Cuộn chuột zoom khung
          </span>
        </div>
      </header>

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-amber-200">
          <Loader2 className="h-5 w-5 animate-spin" />
          Đang tải danh sách tướng từ Archive...
        </div>
      ) : error ? (
        <div className="flex flex-1 items-center justify-center text-sm text-red-300">
          {error}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[290px_1fr_320px]">
          {/* LEFT SIDEBAR: Generals List */}
          <aside className="flex min-h-0 flex-col border-b border-amber-500/20 bg-[#15110d] lg:border-b-0 lg:border-r">
            <div className="space-y-2.5 border-b border-amber-500/15 p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên tướng..."
                  className="w-full rounded-lg border border-amber-500/30 bg-[#0f0c09] py-1.5 pl-8 pr-2.5 text-xs text-amber-50 placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(["all", "wei", "shu", "wu", "qun"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFactionFilter(f)}
                    className={`rounded px-2 py-1 text-[11px] font-bold transition-colors ${
                      factionFilter === f
                        ? "bg-amber-500/25 text-amber-200 border border-amber-400/60"
                        : "bg-stone-900 text-stone-400 border border-stone-800 hover:text-stone-200"
                    }`}
                  >
                    {f === "all" ? "Tất cả" : FACTION_LABELS[f]}
                  </button>
                ))}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-stone-300">
                <input
                  type="checkbox"
                  checked={showAllArchive}
                  onChange={(e) => setShowAllArchive(e.target.checked)}
                  className="accent-amber-400"
                />
                Mở toàn bộ tướng Archive ({items.length})
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1">
              {filteredItems.map((item) => {
                const isSel = activeItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      isSel
                        ? "border-amber-400 bg-amber-500/20 text-amber-100"
                        : "border-transparent bg-black/25 text-stone-300 hover:bg-black/45"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: FACTION_COLORS[item.faction] }}
                      />
                      <span className="truncate font-bold">{item.name}</span>
                      {!item.inGame && (
                        <span className="rounded bg-stone-800 px-1 text-[9px] text-stone-400">
                          DB
                        </span>
                      )}
                    </div>
                    {item.hasCropped ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        <Check className="h-3 w-3" />
                        Đã cắt
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] text-stone-500">
                        Chưa cắt
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* CENTER: Interactive Crop Stage */}
          <main className="flex min-h-0 flex-col bg-[#0d0a08] p-4">
            {activeItem && (
              <>
                {/* General Toolbar */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => goRelative(-1)}
                      className="rounded-lg border border-stone-700 bg-stone-900 p-1.5 text-stone-200 hover:border-amber-400"
                      title="Tướng trước (←)"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div>
                      <h2 className="text-sm font-black text-amber-200">
                        {activeItem.name}{" "}
                        <span className="font-mono text-[11px] font-normal text-stone-400">
                          ({activeItem.id}.webp)
                        </span>
                      </h2>
                      <p className="text-[11px] text-stone-400">
                        {FACTION_LABELS[activeItem.faction]} · {activeItem.hp}♥ ·{" "}
                        {customDataUrl
                          ? "Đang dùng ảnh tải từ máy"
                          : activeItem.sourceUrl
                            ? "Ảnh gốc không watermark từ Archive DB"
                            : "Chưa có ảnh trong DB — hãy tải ảnh từ máy"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => goRelative(1)}
                      className="rounded-lg border border-stone-700 bg-stone-900 p-1.5 text-stone-200 hover:border-amber-400"
                      title="Tướng tiếp theo (→)"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleLocalFile(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Chọn ảnh từ máy
                    </button>
                    {customDataUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomDataUrl(null)}
                        className="rounded-lg border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs font-bold text-stone-300 hover:text-white"
                      >
                        Dùng lại ảnh DB
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (imgDims) {
                          setCropBox(
                            clampCropBox(
                              buildDefaultCropBox(imgDims.w, imgDims.h),
                              imgDims.w,
                              imgDims.h
                            )
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs font-bold text-stone-300 hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Đặt lại khung
                    </button>
                  </div>
                </div>

                {/* Interactive Drag/Drop & Crop Canvas */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleLocalFile(e.dataTransfer.files?.[0]);
                  }}
                  onWheel={handleWheelZoom}
                  className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-amber-500/25 bg-[radial-gradient(circle,#1e1813_0%,#0b0907_100%)] p-3 select-none"
                >
                  {activeImageSrc ? (
                    <div
                      ref={stageRef}
                      className="relative inline-block max-h-full max-w-full shadow-2xl"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeImageSrc}
                        alt={activeItem.name}
                        draggable={false}
                        onLoad={handleImageLoaded}
                        className="block max-h-[calc(100vh-230px)] max-w-full object-contain"
                      />

                      {/* Dark outside mask & draggable 3:4 Crop Rectangle */}
                      {imgDims && (
                        <>
                          {/* Top mask */}
                          <div
                            className="pointer-events-none absolute inset-x-0 top-0 bg-black/60"
                            style={{ height: `${cropBox.topPct * 100}%` }}
                          />
                          {/* Bottom mask */}
                          <div
                            className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/60"
                            style={{
                              height: `${Math.max(0, (1 - cropBox.topPct - cropBox.heightPct) * 100)}%`,
                            }}
                          />
                          {/* Left mask */}
                          <div
                            className="pointer-events-none absolute left-0 bg-black/60"
                            style={{
                              top: `${cropBox.topPct * 100}%`,
                              height: `${cropBox.heightPct * 100}%`,
                              width: `${cropBox.leftPct * 100}%`,
                            }}
                          />
                          {/* Right mask */}
                          <div
                            className="pointer-events-none absolute right-0 bg-black/60"
                            style={{
                              top: `${cropBox.topPct * 100}%`,
                              height: `${cropBox.heightPct * 100}%`,
                              width: `${Math.max(0, (1 - cropBox.leftPct - cropBox.widthPct) * 100)}%`,
                            }}
                          />

                          {/* Draggable 3:4 Crop Box */}
                          <div
                            onPointerDown={(e) => startDrag(e, "move")}
                            style={{
                              left: `${cropBox.leftPct * 100}%`,
                              top: `${cropBox.topPct * 100}%`,
                              width: `${cropBox.widthPct * 100}%`,
                              height: `${cropBox.heightPct * 100}%`,
                            }}
                            className="absolute cursor-move border-2 border-amber-300 shadow-[0_0_0_1px_rgba(0,0,0,0.9)]"
                          >
                            {/* Center Safe-Zone Guide for Narrow GuoZhan Half-Portrait (78/150 = 52% width) */}
                            <div
                              className="pointer-events-none absolute inset-y-0 left-[24%] right-[24%] border-x border-dashed border-cyan-300/80"
                              title="Vùng hiển thị chính giữa của nửa khung Quốc Chiến"
                            />
                            {/* Rule-of-thirds eye line */}
                            <div className="pointer-events-none absolute inset-x-0 top-[30%] border-t border-dashed border-amber-200/40" />

                            {/* 4 Corner Resize Handles */}
                            {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                              <div
                                key={corner}
                                onPointerDown={(e) => startDrag(e, corner)}
                                className={`absolute h-3.5 w-3.5 rounded-sm border border-black bg-amber-300 shadow ${
                                  corner === "nw"
                                    ? "-left-1.5 -top-1.5 cursor-nwse-resize"
                                    : corner === "ne"
                                      ? "-right-1.5 -top-1.5 cursor-nesw-resize"
                                      : corner === "sw"
                                        ? "-left-1.5 -bottom-1.5 cursor-nesw-resize"
                                        : "-right-1.5 -bottom-1.5 cursor-nwse-resize"
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="text-center space-y-2 text-xs text-stone-400">
                      <p>Tướng này chưa có ảnh trong Archive DB.</p>
                      <p>
                        Kéo thả ảnh PNG/JPG vào đây hoặc bấm{" "}
                        <strong className="text-sky-300">Chọn ảnh từ máy</strong>.
                      </p>
                    </div>
                  )}
                </div>

                {/* Bottom Zoom Slider */}
                {imgDims && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/20 bg-[#15110d] px-4 py-2.5 text-xs">
                    <label className="flex flex-1 items-center gap-3">
                      <span className="shrink-0 font-bold text-stone-300">
                        Kích thước khung (3:4):
                      </span>
                      <input
                        type="range"
                        min={0.16}
                        max={Math.min(
                          1,
                          (imgDims.h * TARGET_ASPECT) / Math.max(1, imgDims.w)
                        )}
                        step={0.005}
                        value={cropBox.widthPct}
                        onChange={(e) =>
                          handleScaleChange(Number(e.target.value))
                        }
                        className="flex-1 accent-amber-400"
                      />
                      <span className="w-12 text-right font-mono text-amber-300">
                        {Math.round(cropBox.widthPct * 100)}%
                      </span>
                    </label>
                    <span className="text-[11px] text-cyan-300">
                      Nét đứt xanh = vùng hiển thị nửa khung Quốc Chiến
                    </span>
                  </div>
                )}
              </>
            )}
          </main>

          {/* RIGHT SIDEBAR: Live 3-Frame Previews & Save Controls */}
          <aside className="flex min-h-0 flex-col justify-between overflow-y-auto border-t border-amber-500/20 bg-[#15110d] p-4 lg:border-t-0 lg:border-l">
            {activeItem && (
              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-widest text-amber-300">
                  XEM TRƯỚC TRỰC TIẾP (KHÔNG ÉP TỈ LỆ)
                </h3>

                {/* 1. GuoZhan Narrow Half-Frame Preview (78x200 clipping a true 3:4 150x200 image, 0% distortion!) */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-stone-300">
                    1. Nửa khung Quốc Chiến (Chủ / Phó)
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="relative h-[200px] w-[78px] shrink-0 overflow-hidden rounded-lg border-2 border-amber-400/70 bg-black shadow-lg">
                      {activeImageSrc && (
                        <div className="absolute inset-y-0 left-1/2 w-[150px] -translate-x-1/2 overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeImageSrc}
                            alt="Preview GZ"
                            style={previewImgStyle}
                          />
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent px-1 pb-1 pt-4">
                        <p className="truncate text-[11px] font-bold text-amber-50">
                          {activeItem.name}
                        </p>
                      </div>
                    </div>

                    {/* 2. Draft / Compendium Card Preview (3:4) */}
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-stone-300">
                        2. Thẻ Chọn / Kho Tướng (3:4)
                      </p>
                      <div className="relative h-[180px] w-[135px] overflow-hidden rounded-xl border-2 border-amber-300/65 bg-black shadow-lg">
                        {activeImageSrc && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={activeImageSrc}
                            alt="Preview 3:4"
                            style={previewImgStyle}
                          />
                        )}
                        <span
                          className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                          style={{
                            backgroundColor: FACTION_COLORS[activeItem.faction],
                          }}
                        >
                          {FACTION_LABELS[activeItem.faction]}
                        </span>
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent px-2 pb-1.5 pt-4 flex items-end justify-between">
                          <span className="truncate text-xs font-bold text-amber-50">
                            {activeItem.name}
                          </span>
                          <span className="text-[10px] font-bold text-emerald-300">
                            {activeItem.hp}♥
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Currently Saved File Preview (if already cropped) */}
                {activeItem.croppedUrl && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-emerald-300">
                        Ảnh WebP đã lưu hiện tại
                      </span>
                      <button
                        type="button"
                        onClick={handleDeleteCropped}
                        disabled={saving}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-red-300 hover:text-red-200"
                      >
                        <Trash2 className="h-3 w-3" />
                        Xóa
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeItem.croppedUrl}
                        alt="Saved portrait"
                        className="h-24 w-18 rounded-lg border border-emerald-400/50 object-cover"
                      />
                      <p className="text-[11px] leading-relaxed text-stone-300">
                        Đang được game ưu tiên dùng tại{" "}
                        <code className="text-emerald-200">
                          portraits/{activeItem.id}.webp
                        </code>
                      </p>
                    </div>
                  </div>
                )}

                {toast && (
                  <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100">
                    {toast}
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-4 space-y-2 border-t border-amber-500/20 pt-4">
              <button
                type="button"
                disabled={saving || !activeImageSrc}
                onClick={() => void handleSave(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 px-4 py-2.5 text-xs font-black text-stone-950 shadow-lg hover:from-emerald-300 hover:to-emerald-500 disabled:opacity-40"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Lưu &amp; Sang tướng tiếp (Enter)
              </button>
              <button
                type="button"
                disabled={saving || !activeImageSrc}
                onClick={() => void handleSave(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
              >
                Chỉ lưu tướng này
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
