"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Crop,
  ImagePlus,
  Loader2,
  RotateCcw,
  Rows2,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wrench,
} from "lucide-react";
import type { FactionCode } from "@/game-engine";
import { FACTION_COLORS, FACTION_LABELS } from "@/game-engine";
import type {
  CropperGeneralItem,
  DualCropConfig,
  PortraitCropBox,
} from "@/app/api/game/portrait-cropper/list/route";
import {
  getDualPanelGeometry,
  isLikelyDualGeneralName,
  type DualDividerStyle,
  type DualSplitLayout,
  type PortraitVariant,
} from "@/lib/portrait-crop-layout";

type CropMode = PortraitVariant; // "card" | "gz"
type DualSlot = 1 | 2;

const CARD_ASPECT = 3 / 4; // 450 x 600 (Thẻ Chọn / Kho Tướng / Toàn khung)
const GZ_ASPECT = 260 / 650; // 2:5 = 0.40 (Nửa khung Quốc Chiến Chủ / Phó)

interface DualState {
  enabled: boolean;
  layout: DualSplitLayout;
  divider: DualDividerStyle;
  box1: PortraitCropBox;
  box2: PortraitCropBox;
}

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function clampCropBox(
  box: PortraitCropBox,
  imgW: number,
  imgH: number,
  aspect: number
): PortraitCropBox {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const maxWidthPct = Math.min(1, (safeH * aspect) / safeW);
  const minWidthPct = Math.min(maxWidthPct, aspect < 0.5 ? 0.08 : 0.14);
  const widthPct = Math.max(minWidthPct, Math.min(maxWidthPct, box.widthPct));
  const heightPct = Math.min(1, (widthPct * safeW) / (aspect * safeH));
  const leftPct = Math.max(0, Math.min(1 - widthPct, box.leftPct));
  const topPct = Math.max(0, Math.min(1 - heightPct, box.topPct));
  return { leftPct, topPct, widthPct, heightPct };
}

function buildDefaultCardBox(imgW: number, imgH: number): PortraitCropBox {
  const imgAspect = imgW / Math.max(1, imgH);
  if (imgAspect < 0.85) {
    const heightPct = 0.44;
    const widthPct = Math.min(0.78, (heightPct * imgH * CARD_ASPECT) / imgW);
    const leftPct = Math.min(
      1 - widthPct,
      Math.max(0.18, 0.56 - widthPct / 2)
    );
    return clampCropBox(
      { leftPct, topPct: 0.08, widthPct, heightPct },
      imgW,
      imgH,
      CARD_ASPECT
    );
  }
  const heightPct = 0.82;
  const widthPct = Math.min(0.9, (heightPct * imgH * CARD_ASPECT) / imgW);
  const actualHeightPct = (widthPct * imgW) / (CARD_ASPECT * imgH);
  return clampCropBox(
    {
      leftPct: Math.max(0, (1 - widthPct) / 2),
      topPct: Math.max(0, (1 - actualHeightPct) / 2),
      widthPct,
      heightPct: actualHeightPct,
    },
    imgW,
    imgH,
    CARD_ASPECT
  );
}

/**
 * Computes a centered 2:5 GuoZhan crop inside the current 3:4 cardBox.
 */
function deriveCenteredGzBox(
  cardBox: PortraitCropBox,
  imgW: number,
  imgH: number
): PortraitCropBox {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const widthPct = (cardBox.heightPct * safeH * GZ_ASPECT) / safeW;
  const leftPct = cardBox.leftPct + (cardBox.widthPct - widthPct) / 2;
  return clampCropBox(
    {
      leftPct,
      topPct: cardBox.topPct,
      widthPct,
      heightPct: cardBox.heightPct,
    },
    safeW,
    safeH,
    GZ_ASPECT
  );
}

/**
 * Builds clean default 2-person boxes for Dual-General mode (e.g., Trương Chiêu & Trương Hoành, Tưởng Uyển & Phí Y).
 */
function buildDefaultDualBoxes(
  variant: PortraitVariant,
  layout: DualSplitLayout,
  divider: DualDividerStyle,
  imgW1: number,
  imgH1: number,
  imgW2: number = imgW1,
  imgH2: number = imgH1
): { box1: PortraitCropBox; box2: PortraitCropBox } {
  const geom = getDualPanelGeometry(variant, layout, divider);
  const a1 = geom.panel1.aspect;
  const a2 = geom.panel2.aspect;

  if (layout === "top_bottom") {
    const h1 = 0.28;
    const w1 = Math.min(0.68, (h1 * imgH1 * a1) / Math.max(1, imgW1));
    const h2 = 0.28;
    const w2 = Math.min(0.68, (h2 * imgH2 * a2) / Math.max(1, imgW2));
    return {
      box1: clampCropBox(
        {
          leftPct: Math.max(0.08, 0.45 - w1 / 2),
          topPct: 0.08,
          widthPct: w1,
          heightPct: h1,
        },
        imgW1,
        imgH1,
        a1
      ),
      box2: clampCropBox(
        {
          leftPct: Math.max(0.08, 0.56 - w2 / 2),
          topPct: 0.34,
          widthPct: w2,
          heightPct: h2,
        },
        imgW2,
        imgH2,
        a2
      ),
    };
  }

  // left_right
  const h1 = 0.46;
  const w1 = Math.min(0.42, (h1 * imgH1 * a1) / Math.max(1, imgW1));
  const h2 = 0.46;
  const w2 = Math.min(0.42, (h2 * imgH2 * a2) / Math.max(1, imgW2));
  return {
    box1: clampCropBox(
      {
        leftPct: 0.14,
        topPct: 0.1,
        widthPct: w1,
        heightPct: h1,
      },
      imgW1,
      imgH1,
      a1
    ),
    box2: clampCropBox(
      {
        leftPct: Math.max(0.5, 0.86 - w2),
        topPct: 0.12,
        widthPct: w2,
        heightPct: h2,
      },
      imgW2,
      imgH2,
      a2
    ),
  };
}

function recenterBoxToAspect(
  box: PortraitCropBox,
  imgW: number,
  imgH: number,
  nextAspect: number
): PortraitCropBox {
  const cx = box.leftPct + box.widthPct / 2;
  const cy = box.topPct + box.heightPct / 2;
  const curH = box.heightPct;
  const nextW = (curH * imgH * nextAspect) / Math.max(1, imgW);
  return clampCropBox(
    {
      leftPct: cx - nextW / 2,
      topPct: cy - curH / 2,
      widthPct: nextW,
      heightPct: curH,
    },
    imgW,
    imgH,
    nextAspect
  );
}

function makePreviewImgStyle(
  imgDims: { w: number; h: number } | null,
  box: PortraitCropBox
): React.CSSProperties {
  if (!imgDims || box.widthPct <= 0 || box.heightPct <= 0) {
    return { width: "100%", height: "100%", objectFit: "cover" };
  }
  const sx = 1 / box.widthPct;
  const sy = 1 / box.heightPct;
  const tx = -box.leftPct * 100;
  const ty = -box.topPct * 100;
  return {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    maxWidth: "none",
    transformOrigin: "0 0",
    transform: `scale(${sx}, ${sy}) translate3d(${tx}%, ${ty}%, 0)`,
    willChange: "transform",
  };
}

/**
 * Downscales giant local PNGs (>1400px) on a client canvas before upload/preview
 * so dragging stays 60fps and saving takes <200ms instead of uploading 15MB base64!
 */
async function prepareFastLocalImageDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(bitmap, 0, 0, w, h);
    return canvas.toDataURL("image/webp", 0.92);
  } finally {
    bitmap.close();
  }
}

/**
 * Renders either a single portrait preview OR an exact Dual-General split composite preview (60fps GPU).
 */
function PortraitLivePreviewContent({
  variant,
  src1,
  src2,
  dims1,
  dims2,
  singleBox,
  dual,
}: {
  variant: PortraitVariant;
  src1: string | null;
  src2: string | null;
  dims1: { w: number; h: number } | null;
  dims2: { w: number; h: number } | null;
  singleBox: PortraitCropBox;
  dual: DualState;
}) {
  if (!src1) return null;

  if (!dual.enabled) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src1}
        alt={`Preview ${variant}`}
        decoding="async"
        style={makePreviewImgStyle(dims1, singleBox)}
      />
    );
  }

  const geom = getDualPanelGeometry(variant, dual.layout, dual.divider);
  const effSrc2 = src2 ?? src1;
  const effDims2 = src2 ? dims2 : dims1;

  return (
    <>
      {/* Half 1 */}
      <div
        style={{
          position: "absolute",
          left: `${(geom.panel1.x / geom.canvasW) * 100}%`,
          top: `${(geom.panel1.y / geom.canvasH) * 100}%`,
          width: `${(geom.panel1.w / geom.canvasW) * 100}%`,
          height: `${(geom.panel1.h / geom.canvasH) * 100}%`,
          overflow: "hidden",
          clipPath: geom.panel1.cssClipPath,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src1}
          alt="Song Tướng 1"
          decoding="async"
          style={makePreviewImgStyle(dims1, dual.box1)}
        />
      </div>

      {/* Half 2 */}
      <div
        style={{
          position: "absolute",
          left: `${(geom.panel2.x / geom.canvasW) * 100}%`,
          top: `${(geom.panel2.y / geom.canvasH) * 100}%`,
          width: `${(geom.panel2.w / geom.canvasW) * 100}%`,
          height: `${(geom.panel2.h / geom.canvasH) * 100}%`,
          overflow: "hidden",
          clipPath: geom.panel2.cssClipPath,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={effSrc2}
          alt="Song Tướng 2"
          decoding="async"
          style={makePreviewImgStyle(effDims2, dual.box2)}
        />
      </div>

      {/* Crisp Sanguosha Divider Seam */}
      <svg
        viewBox={`0 0 ${geom.canvasW} ${geom.canvasH}`}
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <line
          x1={geom.seamLine.x1}
          y1={geom.seamLine.y1}
          x2={geom.seamLine.x2}
          y2={geom.seamLine.y2}
          stroke="rgba(12,9,6,0.85)"
          strokeWidth={5}
        />
        <line
          x1={geom.seamLine.x1}
          y1={geom.seamLine.y1}
          x2={geom.seamLine.x2}
          y2={geom.seamLine.y2}
          stroke="rgba(251,191,36,0.8)"
          strokeWidth={1.8}
        />
      </svg>
    </>
  );
}

/**
 * Memoized Left Generals Sidebar — isolated from 60fps cropBox drag state!
 */
const GeneralsSidebar = React.memo(function GeneralsSidebar({
  items,
  totalCount,
  selectedId,
  search,
  factionFilter,
  showAllArchive,
  onSearchChange,
  onFactionChange,
  onToggleShowAll,
  onSelect,
}: {
  items: CropperGeneralItem[];
  totalCount: number;
  selectedId: string | null;
  search: string;
  factionFilter: "all" | FactionCode;
  showAllArchive: boolean;
  onSearchChange: (v: string) => void;
  onFactionChange: (v: "all" | FactionCode) => void;
  onToggleShowAll: (v: boolean) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <aside className="flex min-h-0 flex-col border-b border-amber-500/20 bg-[#15110d] lg:border-b-0 lg:border-r">
      <div className="space-y-2.5 border-b border-amber-500/15 p-3.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm tên tướng..."
            className="w-full rounded-lg border border-amber-500/30 bg-[#0f0c09] py-1.5 pl-8 pr-2.5 text-xs text-amber-50 placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {(["all", "wei", "shu", "wu", "qun"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onFactionChange(f)}
              className={`rounded px-2 py-1 text-[11px] font-bold transition-colors ${
                factionFilter === f
                  ? "border border-amber-400/60 bg-amber-500/25 text-amber-200"
                  : "border border-stone-800 bg-stone-900 text-stone-400 hover:text-stone-200"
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
            onChange={(e) => onToggleShowAll(e.target.checked)}
            className="accent-amber-400"
          />
          Mở toàn bộ tướng Archive ({totalCount})
        </label>
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {items.map((item) => {
          const isSel = selectedId === item.id;
          const isDual = isLikelyDualGeneralName(item.name);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                isSel
                  ? "border-amber-400 bg-amber-500/20 text-amber-100"
                  : "border-transparent bg-black/25 text-stone-300 hover:bg-black/45"
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: FACTION_COLORS[item.faction] }}
                />
                <span className="truncate font-bold">{item.name}</span>
                {isDual && (
                  <span
                    className="shrink-0 rounded bg-fuchsia-500/20 px-1 text-[9px] font-bold text-fuchsia-300"
                    title="Song Tướng (2 người)"
                  >
                    2P
                  </span>
                )}
                {!item.inGame && (
                  <span className="shrink-0 rounded bg-stone-800 px-1 text-[9px] text-stone-400">
                    DB
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {item.hasGzCropped && (
                  <span
                    className="rounded bg-cyan-500/20 px-1 py-0.5 text-[9px] font-bold text-cyan-300"
                    title="Đã lưu khung dọc Quốc Chiến (2:5)"
                  >
                    2:5
                  </span>
                )}
                {item.hasCropped ? (
                  <span
                    className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                    title="Đã lưu khung Thẻ 3:4"
                  >
                    <Check className="h-2.5 w-2.5" />
                    3:4
                  </span>
                ) : !item.hasGzCropped ? (
                  <span className="text-[10px] text-stone-500">Chưa cắt</span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
});

const INITIAL_BOX: PortraitCropBox = {
  leftPct: 0.22,
  topPct: 0.08,
  widthPct: 0.46,
  heightPct: 0.44,
};

export function PortraitCropperStudio() {
  const [items, setItems] = useState<CropperGeneralItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAllArchive, setShowAllArchive] = useState(false);
  const [factionFilter, setFactionFilter] = useState<"all" | FactionCode>("all");
  const [search, setSearch] = useState("");

  // Primary source image (DB selected image or uploaded local image)
  const [selectedArchiveImgId, setSelectedArchiveImgId] = useState<string | null>(null);
  const [customDataUrl, setCustomDataUrl] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);

  // Optional separate 2nd source image for Person 2 in Dual-General mode!
  const [secondCustomDataUrl, setSecondCustomDataUrl] = useState<string | null>(null);
  const [secondImgDims, setSecondImgDims] = useState<{ w: number; h: number } | null>(null);

  const [cropMode, setCropMode] = useState<CropMode>("card");
  const [cardBox, setCardBox] = useState<PortraitCropBox>(INITIAL_BOX);
  const [gzBox, setGzBox] = useState<PortraitCropBox>({
    leftPct: 0.32,
    topPct: 0.08,
    widthPct: 0.25,
    heightPct: 0.44,
  });
  const [gzCustom, setGzCustom] = useState(false);
  const gzCustomRef = useRef(false);

  // Independent Dual-General (Song Tướng) state for 3:4 card and 2:5 gz
  const [cardDual, setCardDual] = useState<DualState>({
    enabled: false,
    layout: "left_right",
    divider: "diagonal",
    box1: INITIAL_BOX,
    box2: INITIAL_BOX,
  });
  const [gzDual, setGzDual] = useState<DualState>({
    enabled: false,
    layout: "top_bottom",
    divider: "diagonal",
    box1: INITIAL_BOX,
    box2: INITIAL_BOX,
  });
  const [activeDualSlot, setActiveDualSlot] = useState<DualSlot>(1);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const lastSyncedPrimaryKeyRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingDragUpdateRef = useRef<{
    target: CropMode;
    dualSlot?: DualSlot;
    box: PortraitCropBox;
  } | null>(null);
  const dragStateRef = useRef<{
    target: CropMode;
    dualSlot?: DualSlot;
    aspect: number;
    dims: { w: number; h: number };
    mode: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    startBox: PortraitCropBox;
    stageW: number;
    stageH: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const secondFileInputRef = useRef<HTMLInputElement | null>(null);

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

  // Preload next & previous general's CDN preview image for 0ms instant switching!
  useEffect(() => {
    if (!activeItem || filteredItems.length <= 1) return;
    const idx = filteredItems.findIndex((i) => i.id === activeItem.id);
    if (idx === -1) return;
    const neighbors = [
      filteredItems[(idx + 1) % filteredItems.length],
      filteredItems[(idx + 2) % filteredItems.length],
      filteredItems[(idx - 1 + filteredItems.length) % filteredItems.length],
    ];
    for (const n of neighbors) {
      if (n?.sourceUrl) {
        const pre = new Image();
        pre.decoding = "async";
        pre.src = n.sourceUrl;
      }
    }
  }, [activeItem, filteredItems]);

  const selectedArchiveImage = useMemo(() => {
    if (!activeItem) return null;
    if (selectedArchiveImgId && activeItem.sourceImages?.length) {
      const hit = activeItem.sourceImages.find(
        (img) => img.id === selectedArchiveImgId
      );
      if (hit) return hit;
    }
    return null;
  }, [activeItem, selectedArchiveImgId]);

  const primaryImageSrc =
    customDataUrl ?? selectedArchiveImage?.url ?? activeItem?.sourceUrl ?? null;

  const activeDual = cropMode === "card" ? cardDual : gzDual;
  const showingSecondImageOnStage =
    activeDual.enabled &&
    activeDualSlot === 2 &&
    Boolean(secondCustomDataUrl);

  const stageImageSrc = showingSecondImageOnStage
    ? secondCustomDataUrl
    : primaryImageSrc;
  const stageDims = showingSecondImageOnStage ? secondImgDims : imgDims;

  const syncPrimaryDims = useCallback(
    (
      img: HTMLImageElement,
      item: CropperGeneralItem | null,
      isCustom: boolean
    ) => {
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      if (!natW || !natH) return;
      setImgDims({ w: natW, h: natH });

      const nextCard =
        !isCustom && item?.savedCrop
          ? clampCropBox(item.savedCrop, natW, natH, CARD_ASPECT)
          : buildDefaultCardBox(natW, natH);
      setCardBox(nextCard);

      if (!isCustom && item?.savedGzCrop) {
        setGzBox(clampCropBox(item.savedGzCrop, natW, natH, GZ_ASPECT));
        gzCustomRef.current = true;
        setGzCustom(true);
      } else {
        setGzBox(deriveCenteredGzBox(nextCard, natW, natH));
        gzCustomRef.current = false;
        setGzCustom(false);
      }

      // Restore or initialize Dual-General states for card (3:4) and gz (2:5)
      if (!isCustom && item?.savedCardDual) {
        const g = getDualPanelGeometry(
          "card",
          item.savedCardDual.layout,
          item.savedCardDual.divider
        );
        setCardDual({
          enabled: true,
          layout: item.savedCardDual.layout,
          divider: item.savedCardDual.divider,
          box1: clampCropBox(item.savedCardDual.box1, natW, natH, g.panel1.aspect),
          box2: clampCropBox(item.savedCardDual.box2, natW, natH, g.panel2.aspect),
        });
      } else {
        const defCardDual = buildDefaultDualBoxes(
          "card",
          "left_right",
          "diagonal",
          natW,
          natH
        );
        setCardDual((prev) => ({
          enabled: isCustom ? prev.enabled : false,
          layout: isCustom ? prev.layout : "left_right",
          divider: isCustom ? prev.divider : "diagonal",
          box1: defCardDual.box1,
          box2: defCardDual.box2,
        }));
      }

      if (!isCustom && item?.savedGzDual) {
        const g = getDualPanelGeometry(
          "gz",
          item.savedGzDual.layout,
          item.savedGzDual.divider
        );
        setGzDual({
          enabled: true,
          layout: item.savedGzDual.layout,
          divider: item.savedGzDual.divider,
          box1: clampCropBox(item.savedGzDual.box1, natW, natH, g.panel1.aspect),
          box2: clampCropBox(item.savedGzDual.box2, natW, natH, g.panel2.aspect),
        });
      } else {
        const defGzDual = buildDefaultDualBoxes(
          "gz",
          "top_bottom",
          "diagonal",
          natW,
          natH
        );
        setGzDual((prev) => ({
          enabled: isCustom ? prev.enabled : false,
          layout: isCustom ? prev.layout : "top_bottom",
          divider: isCustom ? prev.divider : "diagonal",
          box1: defGzDual.box1,
          box2: defGzDual.box2,
        }));
      }
    },
    []
  );

  // Sync image dimensions immediately if browser already cached/preloaded the image!
  useEffect(() => {
    const img = imgRef.current;
    if (showingSecondImageOnStage) {
      if (img && img.complete && img.naturalWidth > 0) {
        setSecondImgDims({ w: img.naturalWidth, h: img.naturalHeight });
      }
      return;
    }
    const syncKey = `${activeItem?.id ?? ""}:${primaryImageSrc ?? ""}`;
    if (lastSyncedPrimaryKeyRef.current === syncKey && imgDims) {
      return;
    }
    if (img && img.complete && img.naturalWidth > 0) {
      lastSyncedPrimaryKeyRef.current = syncKey;
      syncPrimaryDims(
        img,
        activeItem,
        Boolean(customDataUrl || selectedArchiveImgId)
      );
    } else {
      setImgDims(null);
    }
  }, [
    stageImageSrc,
    primaryImageSrc,
    showingSecondImageOnStage,
    activeItem,
    customDataUrl,
    selectedArchiveImgId,
    imgDims,
    syncPrimaryDims,
  ]);

  const resetSelectionImages = useCallback(() => {
    lastSyncedPrimaryKeyRef.current = null;
    setCustomDataUrl(null);
    setSelectedArchiveImgId(null);
    setSecondCustomDataUrl(null);
    setSecondImgDims(null);
    setActiveDualSlot(1);
  }, []);

  const handleSelectGeneral = useCallback(
    (id: string) => {
      resetSelectionImages();
      setSelectedId(id);
    },
    [resetSelectionImages]
  );

  const handleImageLoaded = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (showingSecondImageOnStage) {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) return;
      setSecondImgDims((prev) => {
        if (prev && prev.w === w && prev.h === h) return prev;
        const geomCard = getDualPanelGeometry("card", cardDual.layout, cardDual.divider);
        const geomGz = getDualPanelGeometry("gz", gzDual.layout, gzDual.divider);
        setCardDual((p) => ({
          ...p,
          box2: clampCropBox(
            { leftPct: 0.2, topPct: 0.1, widthPct: 0.5, heightPct: 0.5 },
            w,
            h,
            geomCard.panel2.aspect
          ),
        }));
        setGzDual((p) => ({
          ...p,
          box2: clampCropBox(
            { leftPct: 0.2, topPct: 0.1, widthPct: 0.5, heightPct: 0.5 },
            w,
            h,
            geomGz.panel2.aspect
          ),
        }));
        return { w, h };
      });
      return;
    }
    const syncKey = `${activeItem?.id ?? ""}:${primaryImageSrc ?? ""}`;
    if (lastSyncedPrimaryKeyRef.current === syncKey && imgDims) {
      return;
    }
    lastSyncedPrimaryKeyRef.current = syncKey;
    syncPrimaryDims(
      img,
      activeItem,
      Boolean(customDataUrl || selectedArchiveImgId)
    );
  };

  // Compute current active box & aspect ratio (supports both single and Dual-General mode!)
  const activeDualGeom = useMemo(
    () =>
      activeDual.enabled
        ? getDualPanelGeometry(cropMode, activeDual.layout, activeDual.divider)
        : null,
    [cropMode, activeDual.enabled, activeDual.layout, activeDual.divider]
  );

  const activeBox = activeDual.enabled
    ? activeDualSlot === 1
      ? activeDual.box1
      : activeDual.box2
    : cropMode === "card"
      ? cardBox
      : gzBox;

  const activeAspect = activeDualGeom
    ? activeDualSlot === 1
      ? activeDualGeom.panel1.aspect
      : activeDualGeom.panel2.aspect
    : cropMode === "card"
      ? CARD_ASPECT
      : GZ_ASPECT;

  const updateActiveDual = useCallback(
    (updater: (prev: DualState) => DualState) => {
      if (cropMode === "card") {
        setCardDual(updater);
      } else {
        setGzDual(updater);
      }
    },
    [cropMode]
  );

  // 60fps rAF-throttled pointer drag / resize
  const startDrag = (
    e: React.PointerEvent,
    mode: "move" | "nw" | "ne" | "sw" | "se",
    target: CropMode,
    dualSlot?: DualSlot
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const targetDual = target === "card" ? cardDual : gzDual;
    const dims =
      dualSlot === 2 && secondCustomDataUrl ? secondImgDims : imgDims;
    if (!dims) return;

    let startBox: PortraitCropBox;
    let aspect: number;
    if (dualSlot) {
      setActiveDualSlot(dualSlot);
      const geom = getDualPanelGeometry(
        target,
        targetDual.layout,
        targetDual.divider
      );
      startBox = dualSlot === 1 ? targetDual.box1 : targetDual.box2;
      aspect = dualSlot === 1 ? geom.panel1.aspect : geom.panel2.aspect;
    } else {
      startBox = target === "card" ? cardBox : gzBox;
      aspect = target === "card" ? CARD_ASPECT : GZ_ASPECT;
    }

    dragStateRef.current = {
      target,
      dualSlot,
      aspect,
      dims,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...startBox },
      stageW: rect.width,
      stageH: rect.height,
    };
  };

  useEffect(() => {
    const flushFrame = () => {
      rafRef.current = null;
      const pending = pendingDragUpdateRef.current;
      if (!pending) return;
      pendingDragUpdateRef.current = null;

      if (pending.dualSlot) {
        const setter = pending.target === "card" ? setCardDual : setGzDual;
        const slot = pending.dualSlot;
        setter((prev) =>
          slot === 1
            ? { ...prev, box1: pending.box }
            : { ...prev, box2: pending.box }
        );
        return;
      }

      if (!imgDims) return;
      if (pending.target === "card") {
        setCardBox(pending.box);
        if (!gzCustomRef.current) {
          setGzBox(deriveCenteredGzBox(pending.box, imgDims.w, imgDims.h));
        }
      } else {
        if (!gzCustomRef.current) {
          gzCustomRef.current = true;
          setGzCustom(true);
        }
        setGzBox(pending.box);
      }
    };

    const onMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      const { aspect, dims } = drag;
      const minW = aspect < 0.5 ? 0.08 : 0.14;
      const dx = (e.clientX - drag.startX) / drag.stageW;
      const dy = (e.clientY - drag.startY) / drag.stageH;
      const b = drag.startBox;

      let next: PortraitCropBox;
      if (drag.mode === "move") {
        next = clampCropBox(
          {
            ...b,
            leftPct: b.leftPct + dx,
            topPct: b.topPct + dy,
          },
          dims.w,
          dims.h,
          aspect
        );
      } else {
        const deltaW = drag.mode === "ne" || drag.mode === "se" ? dx : -dx;
        const nextWidth = Math.max(minW, b.widthPct + deltaW);
        const nextHeight = (nextWidth * dims.w) / (aspect * dims.h);
        next = clampCropBox(
          {
            leftPct:
              drag.mode === "nw" || drag.mode === "sw"
                ? b.leftPct + (b.widthPct - nextWidth)
                : b.leftPct,
            topPct:
              drag.mode === "nw" || drag.mode === "ne"
                ? b.topPct + (b.heightPct - nextHeight)
                : b.topPct,
            widthPct: nextWidth,
            heightPct: nextHeight,
          },
          dims.w,
          dims.h,
          aspect
        );
      }

      pendingDragUpdateRef.current = {
        target: drag.target,
        dualSlot: drag.dualSlot,
        box: next,
      };
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushFrame);
      }
    };

    const onUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [imgDims]);

  const handleScaleChange = (nextWidthPct: number) => {
    if (!stageDims) return;
    const cx = activeBox.leftPct + activeBox.widthPct / 2;
    const cy = activeBox.topPct + activeBox.heightPct / 2;
    const nextHeight = (nextWidthPct * stageDims.w) / (activeAspect * stageDims.h);
    const clamped = clampCropBox(
      {
        leftPct: cx - nextWidthPct / 2,
        topPct: cy - nextHeight / 2,
        widthPct: nextWidthPct,
        heightPct: nextHeight,
      },
      stageDims.w,
      stageDims.h,
      activeAspect
    );

    if (activeDual.enabled) {
      updateActiveDual((prev) =>
        activeDualSlot === 1
          ? { ...prev, box1: clamped }
          : { ...prev, box2: clamped }
      );
      return;
    }

    if (cropMode === "card") {
      setCardBox(clamped);
      if (!gzCustomRef.current && imgDims) {
        setGzBox(deriveCenteredGzBox(clamped, imgDims.w, imgDims.h));
      }
    } else {
      gzCustomRef.current = true;
      setGzCustom(true);
      setGzBox(clamped);
    }
  };

  const handleWheelZoom = (e: React.WheelEvent) => {
    if (!stageDims) return;
    e.preventDefault();
    const step =
      (e.deltaY > 0 ? 1 : -1) * (activeAspect < 0.5 ? 0.02 : 0.03);
    handleScaleChange(activeBox.widthPct + step);
  };

  const handleToggleDualMode = () => {
    if (!imgDims) return;
    updateActiveDual((prev) => {
      if (prev.enabled) {
        return { ...prev, enabled: false };
      }
      const defLayout: DualSplitLayout =
        cropMode === "gz" ? "top_bottom" : "left_right";
      const d2 = secondCustomDataUrl && secondImgDims ? secondImgDims : imgDims;
      const defs = buildDefaultDualBoxes(
        cropMode,
        defLayout,
        prev.divider,
        imgDims.w,
        imgDims.h,
        d2.w,
        d2.h
      );
      return {
        ...prev,
        enabled: true,
        layout: defLayout,
        box1: defs.box1,
        box2: defs.box2,
      };
    });
    setActiveDualSlot(1);
  };

  const handleChangeDualLayout = (layout: DualSplitLayout) => {
    if (!imgDims) return;
    updateActiveDual((prev) => {
      const geom = getDualPanelGeometry(cropMode, layout, prev.divider);
      const d2 = secondCustomDataUrl && secondImgDims ? secondImgDims : imgDims;
      return {
        ...prev,
        layout,
        box1: recenterBoxToAspect(prev.box1, imgDims.w, imgDims.h, geom.panel1.aspect),
        box2: recenterBoxToAspect(prev.box2, d2.w, d2.h, geom.panel2.aspect),
      };
    });
  };

  const handleChangeDualDivider = (divider: DualDividerStyle) => {
    if (!imgDims) return;
    updateActiveDual((prev) => {
      const geom = getDualPanelGeometry(cropMode, prev.layout, divider);
      const d2 = secondCustomDataUrl && secondImgDims ? secondImgDims : imgDims;
      return {
        ...prev,
        divider,
        box1: recenterBoxToAspect(prev.box1, imgDims.w, imgDims.h, geom.panel1.aspect),
        box2: recenterBoxToAspect(prev.box2, d2.w, d2.h, geom.panel2.aspect),
      };
    });
  };

  const handleResetActiveBox = () => {
    if (!imgDims) return;
    if (activeDual.enabled) {
      const d2 = secondCustomDataUrl && secondImgDims ? secondImgDims : imgDims;
      const defs = buildDefaultDualBoxes(
        cropMode,
        activeDual.layout,
        activeDual.divider,
        imgDims.w,
        imgDims.h,
        d2.w,
        d2.h
      );
      updateActiveDual((prev) => ({
        ...prev,
        box1: defs.box1,
        box2: defs.box2,
      }));
      return;
    }

    if (cropMode === "card") {
      const def = buildDefaultCardBox(imgDims.w, imgDims.h);
      setCardBox(def);
      if (!gzCustomRef.current) {
        setGzBox(deriveCenteredGzBox(def, imgDims.w, imgDims.h));
      }
    } else {
      setGzBox(deriveCenteredGzBox(cardBox, imgDims.w, imgDims.h));
      gzCustomRef.current = false;
      setGzCustom(false);
    }
  };

  const handleLocalFile = async (
    file: File | null | undefined,
    forSecondSlot = false
  ) => {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const fastDataUrl = await prepareFastLocalImageDataUrl(file);
      if (forSecondSlot) {
        setSecondCustomDataUrl(fastDataUrl);
        setActiveDualSlot(2);
      } else {
        setCustomDataUrl(fastDataUrl);
        setSelectedArchiveImgId(null);
      }
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          if (forSecondSlot) {
            setSecondCustomDataUrl(reader.result);
            setActiveDualSlot(2);
          } else {
            setCustomDataUrl(reader.result);
            setSelectedArchiveImgId(null);
          }
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const goRelative = useCallback(
    (delta: number) => {
      if (!activeItem || filteredItems.length === 0) return;
      const idx = filteredItems.findIndex((i) => i.id === activeItem.id);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + filteredItems.length) % filteredItems.length;
      resetSelectionImages();
      setSelectedId(filteredItems[nextIdx].id);
    },
    [activeItem, filteredItems, resetSelectionImages]
  );

  const handleSave = useCallback(
    async (saveTarget: "card" | "gz" | "both", advanceNext: boolean) => {
      if (!activeItem || !primaryImageSrc || saving) return;
      setSaving(true);
      setToast(null);
      try {
        const effectiveArchiveImgId = customDataUrl
          ? null
          : (selectedArchiveImgId ?? activeItem.archiveImageId);

        const cardDualPayload: DualCropConfig | null = cardDual.enabled
          ? {
              layout: cardDual.layout,
              divider: cardDual.divider,
              box1: cardDual.box1,
              box2: cardDual.box2,
            }
          : null;

        const gzDualPayload: DualCropConfig | null = gzDual.enabled
          ? {
              layout: gzDual.layout,
              divider: gzDual.divider,
              box1: gzDual.box1,
              box2: gzDual.box2,
            }
          : null;

        const res = await fetch("/api/game/portrait-cropper/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            generalId: activeItem.id,
            saveTarget,
            archiveCardId: customDataUrl ? null : activeItem.archiveCardId,
            archiveImageId: effectiveArchiveImgId,
            customImageDataUrl: customDataUrl,
            secondCustomImageDataUrl: secondCustomDataUrl,
            crop:
              saveTarget === "card" || saveTarget === "both" ? cardBox : null,
            cardDual:
              saveTarget === "card" || saveTarget === "both"
                ? cardDualPayload
                : null,
            gzCrop:
              saveTarget === "gz" || saveTarget === "both" ? gzBox : null,
            gzDual:
              saveTarget === "gz" || saveTarget === "both"
                ? gzDualPayload
                : null,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          sizeKb?: number;
          gzSizeKb?: number;
          croppedUrl?: string;
          gzCroppedUrl?: string;
          savedCrop?: PortraitCropBox | null;
          savedCardDual?: DualCropConfig | null;
          savedGzCrop?: PortraitCropBox | null;
          savedGzDual?: DualCropConfig | null;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setToast(`Lỗi: ${data.error ?? "Lưu thất bại"}`);
          return;
        }
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== activeItem.id) return it;
            const updatedCard = saveTarget === "card" || saveTarget === "both";
            const updatedGz = saveTarget === "gz" || saveTarget === "both";
            return {
              ...it,
              hasCropped: updatedCard ? true : it.hasCropped,
              croppedUrl: updatedCard
                ? (data.croppedUrl ?? it.croppedUrl)
                : it.croppedUrl,
              savedCrop: updatedCard
                ? (data.savedCrop ?? it.savedCrop)
                : it.savedCrop,
              savedCardDual: updatedCard
                ? (data.savedCardDual ?? null)
                : it.savedCardDual,
              hasGzCropped: updatedGz ? true : it.hasGzCropped,
              gzCroppedUrl: updatedGz
                ? (data.gzCroppedUrl ?? it.gzCroppedUrl)
                : it.gzCroppedUrl,
              savedGzCrop: updatedGz
                ? (data.savedGzCrop ?? null)
                : it.savedGzCrop,
              savedGzDual: updatedGz
                ? (data.savedGzDual ?? null)
                : it.savedGzDual,
            };
          })
        );

        if (saveTarget === "card") {
          setToast(
            `Đã lưu riêng Thẻ 3:4 cho ${activeItem.name} (${data.sizeKb ?? "?"} KB${cardDual.enabled ? " · Song Tướng" : ""}) — giữ nguyên Dọc 2:5!`
          );
        } else if (saveTarget === "gz") {
          setToast(
            `Đã lưu riêng Dọc 2:5 cho ${activeItem.name} (${data.gzSizeKb ?? "?"} KB${gzDual.enabled ? " · Song Tướng" : ""}) — giữ nguyên Thẻ 3:4!`
          );
        } else {
          setToast(
            `Đã lưu cả 2 khung cho ${activeItem.name} (Thẻ ${data.sizeKb ?? "?"} KB + Dọc ${data.gzSizeKb ?? "?"} KB)!`
          );
        }

        if (advanceNext) {
          goRelative(1);
        }
      } catch {
        setToast("Lỗi kết nối khi lưu ảnh cắt.");
      } finally {
        setSaving(false);
      }
    },
    [
      activeItem,
      primaryImageSrc,
      saving,
      customDataUrl,
      selectedArchiveImgId,
      secondCustomDataUrl,
      cardBox,
      cardDual,
      gzBox,
      gzDual,
      goRelative,
    ]
  );

  const handleDeleteCropped = async (target: "card" | "gz" | "both") => {
    if (!activeItem || saving) return;
    if (target === "card" && !activeItem.hasCropped) return;
    if (target === "gz" && !activeItem.hasGzCropped) return;
    if (target === "both" && !activeItem.hasCropped && !activeItem.hasGzCropped)
      return;

    setSaving(true);
    try {
      const res = await fetch(
        `/api/game/portrait-cropper/save?id=${encodeURIComponent(activeItem.id)}&target=${target}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== activeItem.id) return it;
            const rmCard = target === "card" || target === "both";
            const rmGz = target === "gz" || target === "both";
            return {
              ...it,
              hasCropped: rmCard ? false : it.hasCropped,
              croppedUrl: rmCard ? null : it.croppedUrl,
              savedCrop: rmCard ? null : it.savedCrop,
              savedCardDual: rmCard ? null : it.savedCardDual,
              hasGzCropped: rmGz ? false : it.hasGzCropped,
              gzCroppedUrl: rmGz ? null : it.gzCroppedUrl,
              savedGzCrop: rmGz ? null : it.savedGzCrop,
              savedGzDual: rmGz ? null : it.savedGzDual,
            };
          })
        );
        const label =
          target === "card"
            ? "ảnh Thẻ 3:4"
            : target === "gz"
              ? "ảnh Dọc 2:5"
              : "cả 2 ảnh cắt";
        setToast(`Đã xóa ${label} của ${activeItem.name}.`);
      }
    } finally {
      setSaving(false);
    }
  };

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
      } else if (e.key === "Tab") {
        e.preventDefault();
        setCropMode((prev) => (prev === "card" ? "gz" : "card"));
      } else if (e.key === "1" && activeDual.enabled) {
        e.preventDefault();
        setActiveDualSlot(1);
      } else if (e.key === "2" && activeDual.enabled) {
        e.preventDefault();
        setActiveDualSlot(2);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) {
          void handleSave(cropMode, false);
        } else {
          void handleSave("both", true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goRelative, handleSave, cropMode, activeDual.enabled]);

  const inGameTotal = useMemo(
    () => items.filter((i) => i.inGame).length,
    [items]
  );
  const inGameCropped = useMemo(
    () =>
      items.filter((i) => i.inGame && (i.hasCropped || i.hasGzCropped)).length,
    [items]
  );

  const otherBox = cropMode === "card" ? gzBox : cardBox;
  const isDualGeneralHint = activeItem
    ? isLikelyDualGeneralName(activeItem.name)
    : false;

  const renderDraggableBox = (
    box: PortraitCropBox,
    opts: {
      target: CropMode;
      dualSlot?: DualSlot;
      active: boolean;
      colorClass: string;
      handleBg: string;
      guideClass: string;
      badgeLabel: string;
      badgeClass: string;
      withMask: boolean;
    }
  ) => (
    <div
      key={`${opts.target}-${opts.dualSlot ?? "single"}`}
      onPointerDown={(e) => startDrag(e, "move", opts.target, opts.dualSlot)}
      style={{
        left: `${box.leftPct * 100}%`,
        top: `${box.topPct * 100}%`,
        width: `${box.widthPct * 100}%`,
        height: `${box.heightPct * 100}%`,
        boxShadow: opts.withMask
          ? "0 0 0 9999px rgba(0, 0, 0, 0.56)"
          : undefined,
        willChange: "left, top, width, height",
        zIndex: opts.active ? 20 : 12,
      }}
      className={`absolute cursor-move border-2 ${opts.colorClass} ${
        opts.active ? "" : "opacity-80 hover:opacity-100"
      }`}
    >
      <span
        className={`pointer-events-none absolute left-1 top-1 rounded px-1.5 py-0.5 text-[9px] font-black shadow ${opts.badgeClass}`}
      >
        {opts.badgeLabel}
      </span>

      {/* Eye-line guide */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-[28%] border-t border-dashed ${opts.guideClass}`}
      />
      {/* Center vertical line */}
      <div
        className={`pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed ${opts.guideClass}`}
      />

      {/* 4 Corner Resize Handles */}
      {(["nw", "ne", "sw", "se"] as const).map((corner) => (
        <div
          key={corner}
          onPointerDown={(e) =>
            startDrag(e, corner, opts.target, opts.dualSlot)
          }
          className={`absolute h-3.5 w-3.5 rounded-sm border border-black shadow ${opts.handleBg} ${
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
  );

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
          <Link
            href="/play/studio"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            <Wrench className="h-3.5 w-3.5" />
            Game Studio
          </Link>
          <div className="flex items-center gap-2">
            <Crop className="h-5 w-5 text-amber-400" />
            <h1 className="font-serif-title text-base font-black tracking-wide text-amber-200 sm:text-lg">
              STUDIO CẮT ẢNH CHÂN DUNG TƯỚNG (ADMIN)
            </h1>
          </div>
          <span className="rounded-full border border-emerald-400/45 bg-emerald-950/60 px-3 py-0.5 text-xs font-bold text-emerald-200">
            Trong game: {inGameCropped}/{inGameTotal} đã cắt
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-stone-400">
          <span className="hidden xl:inline">
            Phím tắt:{" "}
            <kbd className="rounded bg-stone-800 px-1.5 py-0.5 text-amber-200">
              Tab
            </kbd>{" "}
            đổi 3:4 / 2:5 ·{" "}
            <kbd className="rounded bg-stone-800 px-1.5 py-0.5 text-amber-200">
              Shift+Enter
            </kbd>{" "}
            lưu riêng khung đang chọn ·{" "}
            <kbd className="rounded bg-stone-800 px-1.5 py-0.5 text-amber-200">
              Enter
            </kbd>{" "}
            lưu cả 2 &amp; sang tiếp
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
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[280px_1fr_345px]">
          {/* LEFT SIDEBAR (Memoized!) */}
          <GeneralsSidebar
            items={filteredItems}
            totalCount={items.length}
            selectedId={activeItem?.id ?? null}
            search={search}
            factionFilter={factionFilter}
            showAllArchive={showAllArchive}
            onSearchChange={setSearch}
            onFactionChange={setFactionFilter}
            onToggleShowAll={setShowAllArchive}
            onSelect={handleSelectGeneral}
          />

          {/* CENTER: Interactive Dual-Mode + Song Tướng Crop Stage */}
          <main className="flex min-h-0 flex-col bg-[#0d0a08] p-4">
            {activeItem && (
              <>
                {/* General Toolbar */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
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
                      <h2 className="flex flex-wrap items-center gap-1.5 text-sm font-black text-amber-200">
                        <span>{activeItem.name}</span>
                        <span className="font-mono text-[11px] font-normal text-stone-400">
                          ({activeItem.id}.webp / {activeItem.id}-gz.webp)
                        </span>
                      </h2>
                      <p className="text-[11px] text-stone-400">
                        {FACTION_LABELS[activeItem.faction]} · {activeItem.hp}♥ ·{" "}
                        {customDataUrl
                          ? "Đang dùng ảnh tải từ máy (lưu riêng từng khung sẽ không đè khung kia)"
                          : activeItem.sourceUrl
                            ? "Ảnh CDN tốc độ cao từ Archive DB"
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

                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = "";
                        void handleLocalFile(file, false);
                      }}
                    />
                    <input
                      ref={secondFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = "";
                        void handleLocalFile(file, true);
                      }}
                    />
                    {activeItem.sourceImages &&
                      activeItem.sourceImages.length > 1 && (
                        <div className="flex items-center gap-1">
                          {activeItem.sourceImages.map((img, idx) => {
                            const isPicked =
                              !customDataUrl &&
                              (selectedArchiveImgId
                                ? selectedArchiveImgId === img.id
                                : idx === 0);
                            return (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() => {
                                  setCustomDataUrl(null);
                                  setSelectedArchiveImgId(img.id);
                                }}
                                className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                                  isPicked
                                    ? "border-amber-400 bg-amber-500/20 text-amber-200"
                                    : "border-stone-700 bg-stone-900 text-stone-400 hover:text-stone-200"
                                }`}
                              >
                                {img.label ?? `Ảnh ${idx + 1}`}
                              </button>
                            );
                          })}
                        </div>
                      )}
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
                      onClick={handleResetActiveBox}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-600 bg-stone-900 px-2.5 py-1.5 text-xs font-bold text-stone-300 hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Đặt lại khung
                    </button>
                  </div>
                </div>

                {/* Frame Mode + Dual-General (Song Tướng) Bar */}
                <div className="mb-2 space-y-2 rounded-xl border border-amber-500/20 bg-[#15110d] px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                        Khung:
                      </span>
                      <button
                        type="button"
                        onClick={() => setCropMode("card")}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-black transition-all ${
                          cropMode === "card"
                            ? "border-amber-300 bg-amber-500/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.25)]"
                            : "border-stone-700 bg-stone-900/80 text-stone-400 hover:border-amber-400/50 hover:text-amber-200"
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full bg-amber-300" />
                        Thẻ 3:4
                        {cardDual.enabled && (
                          <span className="rounded bg-fuchsia-500/30 px-1 text-[9px] text-fuchsia-200">
                            Song Tướng
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropMode("gz")}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-black transition-all ${
                          cropMode === "gz"
                            ? "border-cyan-300 bg-cyan-500/25 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.25)]"
                            : "border-stone-700 bg-stone-900/80 text-stone-400 hover:border-cyan-400/50 hover:text-cyan-200"
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full bg-cyan-300" />
                        Dọc Quốc Chiến 2:5
                        {gzDual.enabled ? (
                          <span className="rounded bg-fuchsia-500/30 px-1 text-[9px] text-fuchsia-200">
                            Song Tướng
                          </span>
                        ) : gzCustom ? (
                          <span className="rounded bg-cyan-400/25 px-1 text-[9px] text-cyan-200">
                            Chỉnh riêng
                          </span>
                        ) : null}
                      </button>
                    </div>

                    {/* Dual-General Toggle Button */}
                    <button
                      type="button"
                      onClick={handleToggleDualMode}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-black transition-all ${
                        activeDual.enabled
                          ? "border-fuchsia-300 bg-fuchsia-500/25 text-fuchsia-100 shadow-[0_0_12px_rgba(232,121,249,0.25)]"
                          : isDualGeneralHint
                            ? "border-fuchsia-400/70 bg-fuchsia-500/15 text-fuchsia-200 hover:bg-fuchsia-500/25"
                            : "border-stone-700 bg-stone-900/80 text-stone-300 hover:border-fuchsia-400/50 hover:text-fuchsia-200"
                      }`}
                      title="Cắt 2 khung riêng ghép thành 1 ảnh (Trương Chiêu & Trương Hoành, Tưởng Uyển & Phí Y, Nhan Lương & Văn Xú...)"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Song Tướng (2 người)
                      {activeDual.enabled ? (
                        <span className="rounded bg-fuchsia-400/30 px-1 text-[9px] text-fuchsia-100">
                          ĐANG BẬT
                        </span>
                      ) : isDualGeneralHint ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/25 px-1 text-[9px] text-amber-200">
                          <Sparkles className="h-2.5 w-2.5" />
                          Gợi ý
                        </span>
                      ) : null}
                    </button>
                  </div>

                  {/* Song Tướng Sub-Controls */}
                  {activeDual.enabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-fuchsia-500/20 pt-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Active person selector */}
                        <div className="inline-flex overflow-hidden rounded-lg border border-stone-700 bg-stone-950">
                          <button
                            type="button"
                            onClick={() => setActiveDualSlot(1)}
                            className={`px-2.5 py-1 font-bold transition-colors ${
                              activeDualSlot === 1
                                ? "bg-amber-500/30 text-amber-100"
                                : "text-stone-400 hover:text-stone-200"
                            }`}
                          >
                            1. Tướng trên/trái
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveDualSlot(2)}
                            className={`border-l border-stone-700 px-2.5 py-1 font-bold transition-colors ${
                              activeDualSlot === 2
                                ? "bg-fuchsia-500/30 text-fuchsia-100"
                                : "text-stone-400 hover:text-stone-200"
                            }`}
                          >
                            2. Tướng dưới/phải
                          </button>
                        </div>

                        {/* Layout direction */}
                        <div className="inline-flex overflow-hidden rounded-lg border border-stone-700 bg-stone-950">
                          <button
                            type="button"
                            onClick={() => handleChangeDualLayout("top_bottom")}
                            className={`inline-flex items-center gap-1 px-2 py-1 font-bold ${
                              activeDual.layout === "top_bottom"
                                ? "bg-cyan-500/25 text-cyan-200"
                                : "text-stone-400 hover:text-stone-200"
                            }`}
                          >
                            <Rows2 className="h-3 w-3" />
                            Trên / Dưới
                          </button>
                          <button
                            type="button"
                            onClick={() => handleChangeDualLayout("left_right")}
                            className={`inline-flex items-center gap-1 border-l border-stone-700 px-2 py-1 font-bold ${
                              activeDual.layout === "left_right"
                                ? "bg-cyan-500/25 text-cyan-200"
                                : "text-stone-400 hover:text-stone-200"
                            }`}
                          >
                            <Columns2 className="h-3 w-3" />
                            Trái / Phải
                          </button>
                        </div>

                        {/* Divider style */}
                        <div className="inline-flex overflow-hidden rounded-lg border border-stone-700 bg-stone-950">
                          <button
                            type="button"
                            onClick={() => handleChangeDualDivider("diagonal")}
                            className={`px-2 py-1 font-bold ${
                              activeDual.divider === "diagonal"
                                ? "bg-amber-500/25 text-amber-200"
                                : "text-stone-400 hover:text-stone-200"
                            }`}
                          >
                            Cắt chéo
                          </button>
                          <button
                            type="button"
                            onClick={() => handleChangeDualDivider("straight")}
                            className={`border-l border-stone-700 px-2 py-1 font-bold ${
                              activeDual.divider === "straight"
                                ? "bg-amber-500/25 text-amber-200"
                                : "text-stone-400 hover:text-stone-200"
                            }`}
                          >
                            Cắt thẳng
                          </button>
                        </div>
                      </div>

                      {/* Optional separate local image for Person 2 */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => secondFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-md border border-fuchsia-400/50 bg-fuchsia-500/15 px-2 py-1 font-bold text-fuchsia-200 hover:bg-fuchsia-500/25"
                          title="Nếu 2 tướng nằm ở 2 file ảnh khác nhau, tải ảnh riêng cho Tướng 2"
                        >
                          <ImagePlus className="h-3 w-3" />
                          {secondCustomDataUrl
                            ? "Đổi ảnh Tướng 2"
                            : "Ảnh riêng Tướng 2"}
                        </button>
                        {secondCustomDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setSecondCustomDataUrl(null);
                              setSecondImgDims(null);
                            }}
                            className="rounded-md border border-stone-700 bg-stone-900 px-2 py-1 font-bold text-stone-300 hover:text-white"
                          >
                            Dùng chung ảnh 1
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Interactive Drag/Drop & Crop Canvas */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleLocalFile(
                      e.dataTransfer.files?.[0],
                      showingSecondImageOnStage
                    );
                  }}
                  onWheel={handleWheelZoom}
                  className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-amber-500/25 bg-[radial-gradient(circle,#1e1813_0%,#0b0907_100%)] p-3 select-none"
                >
                  {stageImageSrc ? (
                    <div
                      ref={stageRef}
                      className="relative inline-block max-h-full max-w-full overflow-hidden shadow-2xl"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        key={`${activeItem.id}:${showingSecondImageOnStage ? "img2" : "img1"}:${stageImageSrc}`}
                        ref={imgRef}
                        src={stageImageSrc}
                        alt={activeItem.name}
                        draggable={false}
                        decoding="async"
                        onLoad={handleImageLoaded}
                        className="block max-h-[calc(100vh-305px)] max-w-full object-contain"
                      />

                      {/* Single-mode reference outline for the OTHER frame */}
                      {!activeDual.enabled && imgDims && (
                        <div
                          style={{
                            left: `${otherBox.leftPct * 100}%`,
                            top: `${otherBox.topPct * 100}%`,
                            width: `${otherBox.widthPct * 100}%`,
                            height: `${otherBox.heightPct * 100}%`,
                          }}
                          className={`pointer-events-none absolute border border-dashed ${
                            cropMode === "card"
                              ? "border-cyan-300/75"
                              : "border-amber-300/55"
                          }`}
                        >
                          <span
                            className={`absolute left-1 top-1 rounded px-1 py-0.5 text-[9px] font-bold shadow ${
                              cropMode === "card"
                                ? "bg-cyan-950/85 text-cyan-200"
                                : "bg-amber-950/85 text-amber-200"
                            }`}
                          >
                            {cropMode === "card" ? "Dọc 2:5" : "Thẻ 3:4"}
                          </span>
                        </div>
                      )}

                      {/* Active Crop Boxes (1 box in Single mode, 2 independent boxes in Song Tướng mode!) */}
                      {!activeDual.enabled &&
                        imgDims &&
                        renderDraggableBox(activeBox, {
                          target: cropMode,
                          active: true,
                          colorClass:
                            cropMode === "card"
                              ? "border-amber-300"
                              : "border-cyan-300",
                          handleBg:
                            cropMode === "card" ? "bg-amber-300" : "bg-cyan-300",
                          guideClass:
                            cropMode === "card"
                              ? "border-amber-200/45"
                              : "border-cyan-200/55",
                          badgeLabel:
                            cropMode === "card" ? "Thẻ 3:4" : "Dọc 2:5",
                          badgeClass:
                            cropMode === "card"
                              ? "bg-amber-950/90 text-amber-200"
                              : "bg-cyan-950/90 text-cyan-200",
                          withMask: true,
                        })}

                      {activeDual.enabled &&
                        stageDims &&
                        (!secondCustomDataUrl ? (
                          <>
                            {renderDraggableBox(activeDual.box1, {
                              target: cropMode,
                              dualSlot: 1,
                              active: activeDualSlot === 1,
                              colorClass:
                                activeDualSlot === 1
                                  ? "border-amber-300 ring-1 ring-amber-300/60"
                                  : "border-amber-400/70",
                              handleBg: "bg-amber-300",
                              guideClass: "border-amber-200/45",
                              badgeLabel:
                                activeDual.layout === "top_bottom"
                                  ? "1 · Trên"
                                  : "1 · Trái",
                              badgeClass: "bg-amber-950/95 text-amber-200",
                              withMask: false,
                            })}
                            {renderDraggableBox(activeDual.box2, {
                              target: cropMode,
                              dualSlot: 2,
                              active: activeDualSlot === 2,
                              colorClass:
                                activeDualSlot === 2
                                  ? "border-fuchsia-300 ring-1 ring-fuchsia-300/60"
                                  : "border-fuchsia-400/70",
                              handleBg: "bg-fuchsia-300",
                              guideClass: "border-fuchsia-200/50",
                              badgeLabel:
                                activeDual.layout === "top_bottom"
                                  ? "2 · Dưới"
                                  : "2 · Phải",
                              badgeClass: "bg-fuchsia-950/95 text-fuchsia-200",
                              withMask: false,
                            })}
                          </>
                        ) : (
                          renderDraggableBox(activeBox, {
                            target: cropMode,
                            dualSlot: activeDualSlot,
                            active: true,
                            colorClass:
                              activeDualSlot === 1
                                ? "border-amber-300"
                                : "border-fuchsia-300",
                            handleBg:
                              activeDualSlot === 1
                                ? "bg-amber-300"
                                : "bg-fuchsia-300",
                            guideClass:
                              activeDualSlot === 1
                                ? "border-amber-200/50"
                                : "border-fuchsia-200/50",
                            badgeLabel:
                              activeDualSlot === 1
                                ? "Tướng 1 (Ảnh 1)"
                                : "Tướng 2 (Ảnh riêng)",
                            badgeClass:
                              activeDualSlot === 1
                                ? "bg-amber-950/95 text-amber-200"
                                : "bg-fuchsia-950/95 text-fuchsia-200",
                            withMask: true,
                          })
                        ))}
                    </div>
                  ) : (
                    <div className="space-y-2 text-center text-xs text-stone-400">
                      <p>Tướng này chưa có ảnh trong Archive DB.</p>
                      <p>
                        Kéo thả ảnh PNG/JPG vào đây hoặc bấm{" "}
                        <strong className="text-sky-300">Chọn ảnh từ máy</strong>.
                      </p>
                    </div>
                  )}
                </div>

                {/* Bottom Zoom Slider for Active Box */}
                {stageDims && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/20 bg-[#15110d] px-4 py-2 text-xs">
                    <label className="flex flex-1 items-center gap-3">
                      <span
                        className={`shrink-0 font-bold ${
                          activeDual.enabled
                            ? activeDualSlot === 1
                              ? "text-amber-200"
                              : "text-fuchsia-200"
                            : cropMode === "card"
                              ? "text-amber-200"
                              : "text-cyan-200"
                        }`}
                      >
                        {activeDual.enabled
                          ? `Zoom Tướng ${activeDualSlot} (${cropMode === "card" ? "Thẻ 3:4" : "Dọc 2:5"}):`
                          : cropMode === "card"
                            ? "Kích thước khung Thẻ (3:4):"
                            : "Kích thước khung Dọc (2:5):"}
                      </span>
                      <input
                        type="range"
                        min={activeAspect < 0.5 ? 0.08 : 0.14}
                        max={Math.min(
                          1,
                          (stageDims.h * activeAspect) / Math.max(1, stageDims.w)
                        )}
                        step={0.004}
                        value={activeBox.widthPct}
                        onChange={(e) =>
                          handleScaleChange(Number(e.target.value))
                        }
                        className={`flex-1 ${
                          activeDual.enabled && activeDualSlot === 2
                            ? "accent-fuchsia-400"
                            : cropMode === "card"
                              ? "accent-amber-400"
                              : "accent-cyan-400"
                        }`}
                      />
                      <span className="w-12 text-right font-mono text-amber-300">
                        {Math.round(activeBox.widthPct * 100)}%
                      </span>
                    </label>
                    <span className="text-[11px] text-stone-400">
                      {activeDual.enabled
                        ? "Kéo trực tiếp từng khung 1 & 2 hoặc cuộn chuột để zoom — không bị bóp tỷ lệ"
                        : cropMode === "card"
                          ? "Bấm 'Lưu riêng 3:4' bên phải nếu không muốn đè ảnh Dọc 2:5"
                          : "Bấm 'Lưu riêng Dọc 2:5' bên phải nếu không muốn đè ảnh Thẻ 3:4"}
                    </span>
                  </div>
                )}
              </>
            )}
          </main>

          {/* RIGHT SIDEBAR: Live Previews & Separate 3:4 / 2:5 Save Controls */}
          <aside className="flex min-h-0 flex-col justify-between overflow-y-auto border-t border-amber-500/20 bg-[#15110d] p-4 lg:border-t-0 lg:border-l">
            {activeItem && (
              <div className="space-y-3.5">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-widest text-amber-300">
                    XEM TRƯỚC &amp; LƯU RIÊNG TỪNG KHUNG
                  </h3>
                  <p className="mt-0.5 text-[11px] text-stone-400">
                    Có thể chọn ảnh nguồn khác nhau cho 3:4 và 2:5, rồi bấm lưu
                    riêng từng khung bên dưới.
                  </p>
                </div>

                <div className="flex items-start gap-3">
                  {/* 1. GuoZhan Half-Frame Preview (78 x 195 = exact 2:5) */}
                  <button
                    type="button"
                    onClick={() => setCropMode("gz")}
                    className="group flex flex-col items-start gap-1.5 text-left"
                  >
                    <span
                      className={`text-[11px] font-bold transition-colors ${
                        cropMode === "gz"
                          ? "text-cyan-300"
                          : "text-stone-400 group-hover:text-cyan-200"
                      }`}
                    >
                      1. Dọc QC (2:5)
                    </span>
                    <div
                      className={`relative h-[195px] w-[78px] shrink-0 overflow-hidden rounded-lg border-2 bg-black shadow-lg transition-all ${
                        cropMode === "gz"
                          ? "border-cyan-300 ring-2 ring-cyan-400/50"
                          : "border-stone-700 opacity-85 group-hover:border-cyan-400/60 group-hover:opacity-100"
                      }`}
                    >
                      <PortraitLivePreviewContent
                        variant="gz"
                        src1={primaryImageSrc}
                        src2={secondCustomDataUrl}
                        dims1={imgDims}
                        dims2={secondImgDims}
                        singleBox={gzBox}
                        dual={gzDual}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent px-1 pb-1 pt-4">
                        <p className="truncate text-[10px] font-bold text-amber-50">
                          {activeItem.name}
                        </p>
                      </div>
                    </div>
                  </button>

                  {/* 2. Card / Archive 3:4 Preview (135 x 180 = exact 3:4) */}
                  <button
                    type="button"
                    onClick={() => setCropMode("card")}
                    className="group flex flex-col items-start gap-1.5 text-left"
                  >
                    <span
                      className={`text-[11px] font-bold transition-colors ${
                        cropMode === "card"
                          ? "text-amber-300"
                          : "text-stone-400 group-hover:text-amber-200"
                      }`}
                    >
                      2. Thẻ Chọn / Kho Tướng (3:4)
                    </span>
                    <div
                      className={`relative h-[180px] w-[135px] overflow-hidden rounded-xl border-2 bg-black shadow-lg transition-all ${
                        cropMode === "card"
                          ? "border-amber-300 ring-2 ring-amber-400/50"
                          : "border-stone-700 opacity-85 group-hover:border-amber-400/60 group-hover:opacity-100"
                      }`}
                    >
                      <PortraitLivePreviewContent
                        variant="card"
                        src1={primaryImageSrc}
                        src2={secondCustomDataUrl}
                        dims1={imgDims}
                        dims2={secondImgDims}
                        singleBox={cardBox}
                        dual={cardDual}
                      />
                      <span
                        className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                        style={{
                          backgroundColor: FACTION_COLORS[activeItem.faction],
                        }}
                      >
                        {FACTION_LABELS[activeItem.faction]}
                      </span>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/95 via-black/65 to-transparent px-2 pb-1.5 pt-4">
                        <span className="truncate text-xs font-bold text-amber-50">
                          {activeItem.name}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-300">
                          {activeItem.hp}♥
                        </span>
                      </div>
                    </div>
                  </button>
                </div>

                {(activeItem.croppedUrl || activeItem.gzCroppedUrl) && (
                  <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-emerald-300">
                        Ảnh WebP đã lưu hiện tại
                      </span>
                      <div className="flex items-center gap-2">
                        {activeItem.hasCropped && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCropped("card")}
                            disabled={saving}
                            className="text-[10px] font-bold text-amber-300/90 hover:text-amber-200"
                          >
                            Xóa 3:4
                          </button>
                        )}
                        {activeItem.hasGzCropped && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCropped("gz")}
                            disabled={saving}
                            className="text-[10px] font-bold text-cyan-300/90 hover:text-cyan-200"
                          >
                            Xóa 2:5
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteCropped("both")}
                          disabled={saving}
                          className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-300 hover:text-red-200"
                        >
                          <Trash2 className="h-3 w-3" />
                          Xóa hết
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      {activeItem.gzCroppedUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activeItem.gzCroppedUrl}
                          alt="Saved GZ portrait"
                          className="h-24 w-10 rounded-md border border-cyan-400/60 object-cover"
                          title={`portraits/${activeItem.id}-gz.webp`}
                        />
                      )}
                      {activeItem.croppedUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activeItem.croppedUrl}
                          alt="Saved card portrait"
                          className="h-24 w-18 rounded-lg border border-emerald-400/50 object-cover"
                          title={`portraits/${activeItem.id}.webp`}
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1 text-[10px] leading-relaxed text-stone-300">
                        <p className="truncate">
                          3:4:{" "}
                          <code className="text-emerald-200">
                            {activeItem.hasCropped
                              ? `${activeItem.id}.webp`
                              : "(chưa lưu)"}
                          </code>
                        </p>
                        <p className="truncate">
                          2:5:{" "}
                          <code className="text-cyan-200">
                            {activeItem.hasGzCropped
                              ? `${activeItem.id}-gz.webp`
                              : "(chưa lưu)"}
                          </code>
                        </p>
                      </div>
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

            {/* Separate 3:4 / 2:5 Save Buttons + Combined Quick-Next Button */}
            <div className="mt-4 space-y-2 border-t border-amber-500/20 pt-3.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={saving || !primaryImageSrc}
                  onClick={() => void handleSave("card", false)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-black transition-all disabled:opacity-40 ${
                    cropMode === "card"
                      ? "border-amber-300 bg-gradient-to-b from-amber-400 to-amber-500 text-stone-950 shadow-lg hover:from-amber-300 hover:to-amber-400"
                      : "border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30"
                  }`}
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Lưu riêng 3:4
                </button>
                <button
                  type="button"
                  disabled={saving || !primaryImageSrc}
                  onClick={() => void handleSave("gz", false)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-black transition-all disabled:opacity-40 ${
                    cropMode === "gz"
                      ? "border-cyan-300 bg-gradient-to-b from-cyan-400 to-cyan-500 text-stone-950 shadow-lg hover:from-cyan-300 hover:to-cyan-400"
                      : "border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/30"
                  }`}
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Lưu riêng 2:5
                </button>
              </div>

              <button
                type="button"
                disabled={saving || !primaryImageSrc}
                onClick={() => void handleSave("both", true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 px-4 py-2 text-xs font-black text-stone-950 shadow hover:from-emerald-300 hover:to-emerald-500 disabled:opacity-40"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Lưu cả 2 khung &amp; Sang tiếp (Enter)
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
