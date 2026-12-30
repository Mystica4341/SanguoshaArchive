export type PortraitVariant = "card" | "gz";
export type DualSplitLayout = "top_bottom" | "left_right";
export type DualDividerStyle = "diagonal" | "straight";

export interface PortraitCropBox {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  updatedAt?: number;
}

export interface DualCropConfig {
  layout: DualSplitLayout;
  divider: DualDividerStyle;
  box1: PortraitCropBox;
  box2: PortraitCropBox;
  updatedAt?: number;
}

export interface StoredCropEntry {
  leftPct?: number;
  topPct?: number;
  widthPct?: number;
  heightPct?: number;
  updatedAt?: number;
  cardDual?: DualCropConfig | null;
  gz?: PortraitCropBox | null;
  gzDual?: DualCropConfig | null;
}

export const PORTRAIT_DIMS: Record<PortraitVariant, { w: number; h: number }> = {
  card: { w: 450, h: 600 }, // 3:4
  gz: { w: 260, h: 650 }, // 2:5
};

export interface DualPanelGeometry {
  canvasW: number;
  canvasH: number;
  panel1: {
    x: number;
    y: number;
    w: number;
    h: number;
    aspect: number;
    /** Polygon points in panel1-local pixel coordinates */
    localPoly: Array<[number, number]>;
    /** CSS clip-path polygon(...) in panel1-local percentages */
    cssClipPath: string;
  };
  panel2: {
    x: number;
    y: number;
    w: number;
    h: number;
    aspect: number;
    /** Polygon points in panel2-local pixel coordinates */
    localPoly: Array<[number, number]>;
    /** CSS clip-path polygon(...) in panel2-local percentages */
    cssClipPath: string;
  };
  seamLine: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  };
}

function toCssPolygon(
  points: Array<[number, number]>,
  w: number,
  h: number
): string {
  return (
    "polygon(" +
    points
      .map(
        ([px, py]) =>
          `${((px / Math.max(1, w)) * 100).toFixed(2)}% ${((py / Math.max(1, h)) * 100).toFixed(2)}%`
      )
      .join(", ") +
    ")"
  );
}

/**
 * Computes exact pixel + percentage geometry for Dual-General (Song Tướng)
 * split composites so client CSS preview and server Sharp rendering match 1:1.
 */
export function getDualPanelGeometry(
  variant: PortraitVariant,
  layout: DualSplitLayout,
  divider: DualDividerStyle
): DualPanelGeometry {
  const { w: canvasW, h: canvasH } = PORTRAIT_DIMS[variant];

  if (layout === "top_bottom") {
    const midY = Math.round(canvasH / 2);
    const slant = divider === "diagonal" ? Math.round(canvasH * 0.044) : 0;

    const p1x = 0;
    const p1y = 0;
    const p1w = canvasW;
    const p1h = midY + slant;
    const p1Poly: Array<[number, number]> = [
      [0, 0],
      [p1w, 0],
      [p1w, midY - slant],
      [0, midY + slant],
    ];

    const p2x = 0;
    const p2y = midY - slant;
    const p2w = canvasW;
    const p2h = canvasH - p2y;
    const p2Poly: Array<[number, number]> = [
      [0, 2 * slant],
      [p2w, 0],
      [p2w, p2h],
      [0, p2h],
    ];

    return {
      canvasW,
      canvasH,
      panel1: {
        x: p1x,
        y: p1y,
        w: p1w,
        h: p1h,
        aspect: p1w / p1h,
        localPoly: p1Poly,
        cssClipPath: toCssPolygon(p1Poly, p1w, p1h),
      },
      panel2: {
        x: p2x,
        y: p2y,
        w: p2w,
        h: p2h,
        aspect: p2w / p2h,
        localPoly: p2Poly,
        cssClipPath: toCssPolygon(p2Poly, p2w, p2h),
      },
      seamLine: {
        x1: 0,
        y1: midY + slant,
        x2: canvasW,
        y2: midY - slant,
      },
    };
  }

  // left_right
  const midX = Math.round(canvasW / 2);
  const slant = divider === "diagonal" ? Math.round(canvasW * 0.062) : 0;

  const p1x = 0;
  const p1y = 0;
  const p1w = midX + slant;
  const p1h = canvasH;
  const p1Poly: Array<[number, number]> = [
    [0, 0],
    [p1w, 0],
    [midX - slant, p1h],
    [0, p1h],
  ];

  const p2x = midX - slant;
  const p2y = 0;
  const p2w = canvasW - p2x;
  const p2h = canvasH;
  const p2Poly: Array<[number, number]> = [
    [2 * slant, 0],
    [p2w, 0],
    [p2w, p2h],
    [0, p2h],
  ];

  return {
    canvasW,
    canvasH,
    panel1: {
      x: p1x,
      y: p1y,
      w: p1w,
      h: p1h,
      aspect: p1w / p1h,
      localPoly: p1Poly,
      cssClipPath: toCssPolygon(p1Poly, p1w, p1h),
    },
    panel2: {
      x: p2x,
      y: p2y,
      w: p2w,
      h: p2h,
      aspect: p2w / p2h,
      localPoly: p2Poly,
      cssClipPath: toCssPolygon(p2Poly, p2w, p2h),
    },
    seamLine: {
      x1: midX + slant,
      y1: 0,
      x2: midX - slant,
      y2: canvasH,
    },
  };
}

export function isValidCropBox(box: unknown): box is PortraitCropBox {
  if (!box || typeof box !== "object") return false;
  const b = box as Record<string, unknown>;
  return (
    typeof b.leftPct === "number" &&
    Number.isFinite(b.leftPct) &&
    typeof b.topPct === "number" &&
    Number.isFinite(b.topPct) &&
    typeof b.widthPct === "number" &&
    Number.isFinite(b.widthPct) &&
    typeof b.heightPct === "number" &&
    Number.isFinite(b.heightPct) &&
    b.widthPct > 0.02 &&
    b.heightPct > 0.02
  );
}

export function isLikelyDualGeneralName(name: string): boolean {
  return (
    name.includes("&") ||
    /nhị\s+kiều|song\s+tướng/i.test(name)
  );
}
