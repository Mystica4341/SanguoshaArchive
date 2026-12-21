"use client";

import type { CardSkill, HpMode } from "@/types/database";

export interface AutoExtractedCard {
  gameMode?: "guozhan" | "standard";
  factionSlug?: string;
  secondaryFactionSlug?: string;
  cardCode?: string;
  packNumber?: string;
  packHint?: string;
  name?: string;
  nameZh?: string;
  title?: string;
  hp?: number;
  hpMax?: number;
  hpMode?: HpMode;
  companionNames?: string[];
  skills: CardSkill[];
  detectedPositionHpNote?: string;
}

type ProgressCallback = (step: string, percent: number) => void;

const FACTION_CODE_TO_SLUG: Record<string, string> = {
  WEI: "wei",
  SHU: "shu",
  WU: "wu",
  QUN: "qun",
  JIN: "jin",
};

const SKILL_TAG_DETECTORS: Array<{ re: RegExp; tag: string }> = [
  { re: /chủ\s*tướng\s*kỹ|chu\s*tuong\s*ky|主将技|主將技/i, tag: "Chủ Tướng Kỹ" },
  { re: /phó\s*tướng\s*kỹ|pho\s*tuong\s*ky|副将技|副將技/i, tag: "Phó Tướng Kỹ" },
  { re: /tỏa\s*định\s*kỹ|toa\s*dinh\s*ky|锁定技|鎖定技/i, tag: "Tỏa Định Kỹ" },
  { re: /hạn\s*định\s*kỹ|han\s*dinh\s*ky|限定技/i, tag: "Hạn Định Kỹ" },
  { re: /giác\s*tỉnh\s*kỹ|giac\s*tinh\s*ky|觉醒技|覺醒技/i, tag: "Giác Tỉnh Kỹ" },
  { re: /chủ\s*công\s*kỹ|chu\s*cong\s*ky|主公技/i, tag: "Chủ Công Kỹ" },
  { re: /trận\s*pháp\s*kỹ|tran\s*phap\s*ky|阵法技|陣法技/i, tag: "Trận Pháp Kỹ" },
  { re: /chuyển\s*hoán\s*kỹ|chuyen\s*hoan\s*ky|转换技|轉換技/i, tag: "Chuyển Hoán Kỹ" },
  { re: /sứ\s*mệnh\s*kỹ|su\s*menh\s*ky|使命技/i, tag: "Sứ Mệnh Kỹ" },
];

const SKILL_FREQ_DETECTORS: Array<{ re: RegExp; freq: string }> = [
  { re: /mỗi\s*lượt\s*(?:1|một)\s*hạng\s*mục\s*(?:1|một)\s*lần/i, freq: "Mỗi lượt 1 hạng mục 1 lần" },
  { re: /giai\s*đoạn\s*ra\s*bài\s*(?:1|một)\s*lần|出牌阶段限一次/i, freq: "Giai đoạn ra bài 1 lần" },
  { re: /mỗi\s*lượt\s*(?:1|một)\s*lần|每回合限一次/i, freq: "Mỗi lượt 1 lần" },
  { re: /mỗi\s*vòng\s*(?:chơi\s*)?(?:1|một)\s*lần|每轮限一次/i, freq: "Mỗi vòng chơi 1 lần" },
  { re: /mỗi\s*người\s*chơi\s*(?:1|một)\s*lần/i, freq: "Mỗi người chơi 1 lần" },
  { re: /mỗi\s*giai\s*đoạn\s*(?:1|một)\s*lần|每阶段限一次/i, freq: "Mỗi giai đoạn 1 lần" },
  { re: /mỗi\s*ván\s*(?:đấu\s*)?(?:1|một)\s*lần/i, freq: "Mỗi ván đấu 1 lần" },
  { re: /mỗi\s*lượt\s*(?:tối\s*đa\s*)?2\s*lần|每回合限两次/i, freq: "Mỗi lượt tối đa 2 lần" },
];

function detectSkillFrequency(
  desc: string,
  customFrequencies: string[] = []
): string | null {
  // First check longest Admin-configured custom frequencies (exact case-insensitive match)
  const sortedCustom = [...customFrequencies].sort((a, b) => b.length - a.length);
  const descLower = desc.toLowerCase().replace(/\s+/g, " ");
  for (const freq of sortedCustom) {
    const fLower = freq.trim().toLowerCase().replace(/\s+/g, " ");
    if (fLower.length >= 4 && descLower.includes(fLower)) {
      return freq;
    }
  }
  for (const { re, freq } of SKILL_FREQ_DETECTORS) {
    if (re.test(desc)) return freq;
  }
  return null;
}

function detectSkillTags(desc: string, customTags: string[] = []): string[] {
  const tags: string[] = [];
  for (const { re, tag } of SKILL_TAG_DETECTORS) {
    if (re.test(desc) && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  const descLower = desc.toLowerCase().replace(/\s+/g, " ");
  for (const tag of customTags) {
    const tLower = tag.trim().toLowerCase().replace(/\s+/g, " ");
    if (tLower.length >= 4 && descLower.includes(tLower) && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  return tags;
}

function loadImageElement(source: File | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const isFile = typeof source !== "string";
    const srcUrl = isFile ? URL.createObjectURL(source) : source;

    img.onload = () => {
      if (isFile) URL.revokeObjectURL(srcUrl);
      resolve(img);
    };
    img.onerror = () => {
      if (isFile) URL.revokeObjectURL(srcUrl);
      reject(new Error("Không thể tải ảnh vào bộ phân tích OCR."));
    };
    img.src = srcUrl;
  });
}

/**
 * Crop a normalized rectangle (0..1) onto a padded white Canvas with tailored preprocessing.
 * Padding prevents Tesseract LSTM from dropping letters close to crop edges.
 */
function cropToCanvas(
  img: HTMLImageElement,
  rect: { x: number; y: number; w: number; h: number },
  options: {
    scale?: number;
    padding?: number;
    mode?:
      | "dark_on_light"
      | "light_on_dark"
      | "yellow_text"
      | "white_stroke_text"
      | "raw";
    contrast?: number;
    threshold?: number;
  } = {}
): HTMLCanvasElement {
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const sx = Math.max(0, Math.round(rect.x * srcW));
  const sy = Math.max(0, Math.round(rect.y * srcH));
  const sw = Math.max(8, Math.min(srcW - sx, Math.round(rect.w * srcW)));
  const sh = Math.max(8, Math.min(srcH - sy, Math.round(rect.h * srcH)));

  const scale = options.scale ?? 2;
  const pad = options.padding ?? 18;
  const innerW = Math.round(sw * scale);
  const innerH = Math.round(sh * scale);

  const canvas = document.createElement("canvas");
  canvas.width = innerW + pad * 2;
  canvas.height = innerH + pad * 2;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, sx, sy, sw, sh, pad, pad, innerW, innerH);

  const mode = options.mode ?? "dark_on_light";
  if (mode === "raw") return canvas;

  const imgData = ctx.getImageData(pad, pad, innerW, innerH);
  const d = imgData.data;

  if (mode === "white_stroke_text") {
    // 2-pass outline-verified white-text isolation:
    // Keeps ONLY bright white letters that have a thick pitch-black calligraphy outline nearby,
    // completely erasing bright clouds / sky / sunlight in the background artwork!
    const totalPx = innerW * innerH;
    const isDark = new Uint8Array(totalPx);
    const isWhite = new Uint8Array(totalPx);

    for (let idx = 0; idx < totalPx; idx++) {
      const i = idx * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum < 65) isDark[idx] = 1;
      else if (lum > 188 && sat < 55) isWhite[idx] = 1;
    }

    const radius = Math.max(8, Math.round(14 * (scale / 2)));
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ];

    for (let y = 0; y < innerH; y++) {
      for (let x = 0; x < innerW; x++) {
        const idx = y * innerW + x;
        let keep = false;
        if (isWhite[idx]) {
          // Verify pitch-black outline exists in at least 2 directions within radius
          let hitDirs = 0;
          for (const [dx, dy] of dirs) {
            for (let step = 2; step <= radius; step += 2) {
              const nx = x + dx * step;
              const ny = y + dy * step;
              if (nx < 0 || nx >= innerW || ny < 0 || ny >= innerH) break;
              if (isDark[ny * innerW + nx]) {
                hitDirs++;
                break;
              }
            }
            if (hitDirs >= 2) {
              keep = true;
              break;
            }
          }
        }
        const i = idx * 4;
        const v = keep ? 0 : 255;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }

    ctx.putImageData(imgData, pad, pad);
    return canvas;
  }

  const contrastFactor = (options.contrast ?? 155) / 100;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    if (mode === "yellow_text") {
      // Bold yellow/gold title text (high R & G, lower B) -> crisp black on white
      const isYellow = r > 155 && g > 125 && b < 135 && r - b > 45;
      const v = isYellow ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
    } else if (mode === "light_on_dark") {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const inverted = 255 - lum;
      const adjusted = Math.min(
        255,
        Math.max(0, (inverted - 128) * contrastFactor + 128)
      );
      const v = options.threshold
        ? adjusted >= options.threshold
          ? 255
          : 0
        : adjusted;
      d[i] = d[i + 1] = d[i + 2] = v;
    } else {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const adjusted = Math.min(
        255,
        Math.max(0, (lum - 128) * contrastFactor + 128)
      );
      const v = options.threshold
        ? adjusted >= options.threshold
          ? 255
          : 0
        : adjusted;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }

  ctx.putImageData(imgData, pad, pad);
  return canvas;
}

/**
 * Converts a vertically-stacked column of words (e.g. "Tào \n Hồng" or "Ngụy \n Chi \n Phúc \n Tướng")
 * into a single crisp horizontal line ("Tào   Hồng") on a padded white Canvas so Tesseract's
 * horizontal Vietnamese LSTM reads every word and diacritic with dramatically higher accuracy.
 */
function reflowStackedWordsHorizontally(
  srcCanvas: HTMLCanvasElement,
  options: { maxAccentGapPx?: number; wordSpacingRatio?: number } = {}
): HTMLCanvasElement {
  const ctx = srcCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return srcCanvas;

  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;

  // 1. Project black pixels onto Y axis
  const rowHasInk = new Uint8Array(h);
  for (let y = 0; y < h; y++) {
    let ink = 0;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4] < 128) ink++;
    }
    if (ink >= 3) rowHasInk[y] = 1;
  }

  // 2. Find raw vertical ink segments
  const rawSegs: Array<{ y0: number; y1: number }> = [];
  let inSeg = false;
  let segStart = 0;
  for (let y = 0; y < h; y++) {
    if (rowHasInk[y] && !inSeg) {
      inSeg = true;
      segStart = y;
    } else if (!rowHasInk[y] && inSeg) {
      inSeg = false;
      rawSegs.push({ y0: segStart, y1: y - 1 });
    }
  }
  if (inSeg) rawSegs.push({ y0: segStart, y1: h - 1 });

  if (rawSegs.length <= 1) return srcCanvas;

  // 3. Merge small Vietnamese diacritic/accent dots (short segments close to a taller letter body)
  const accentGap = options.maxAccentGapPx ?? Math.max(8, Math.round(h * 0.024));
  const merged: Array<{ y0: number; y1: number }> = [];
  for (const seg of rawSegs) {
    const prev = merged[merged.length - 1];
    const segH = seg.y1 - seg.y0 + 1;
    if (prev) {
      const prevH = prev.y1 - prev.y0 + 1;
      const gap = seg.y0 - prev.y1;
      // Merge if gap is very small OR one of the two pieces is a thin diacritic mark (accent/dot)
      const isDiacriticAttach =
        gap <= accentGap &&
        (prevH <= accentGap * 1.5 || segH <= accentGap * 1.2 || gap <= Math.round(accentGap * 0.45));
      if (isDiacriticAttach) {
        prev.y1 = seg.y1;
        continue;
      }
    }
    merged.push({ ...seg });
  }

  // 4. Trim horizontal bounds for each word band & discard tiny noise specks
  const words: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  for (const band of merged) {
    const bh = band.y1 - band.y0 + 1;
    if (bh < 12) continue;

    let minX = w;
    let maxX = -1;
    for (let y = band.y0; y <= band.y1; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4] < 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    if (maxX - minX >= 10) {
      words.push({ x0: minX, y0: band.y0, x1: maxX, y1: band.y1 });
    }
  }

  if (words.length <= 1) return srcCanvas;

  // 5. Render all word bands left-to-right onto one clean horizontal canvas
  const maxH = Math.max(...words.map((b) => b.y1 - b.y0 + 1));
  const wordGap = Math.max(24, Math.round(maxH * (options.wordSpacingRatio ?? 0.42)));
  const pad = 28;
  const totalW =
    words.reduce((acc, b) => acc + (b.x1 - b.x0 + 1), 0) +
    wordGap * (words.length - 1) +
    pad * 2;
  const outH = maxH + pad * 2;

  const out = document.createElement("canvas");
  out.width = totalW;
  out.height = outH;
  const outCtx = out.getContext("2d");
  if (!outCtx) return srcCanvas;

  outCtx.fillStyle = "#ffffff";
  outCtx.fillRect(0, 0, totalW, outH);

  let cursorX = pad;
  for (const b of words) {
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    // Align near bottom baseline (leaves room for tall accents above shorter words)
    const destY = pad + (maxH - bh);
    outCtx.drawImage(srcCanvas, b.x0, b.y0, bw, bh, cursorX, destY, bw, bh);
    cursorX += bw + wordGap;
  }

  return out;
}

/**
 * Calibrated Guozhan Yin-Yang HP orb counter (verified across 8 real Guozhan cards).
 * Uses both luminance (>135) and vivid channel (>155) so blue/red/green Yang halves count cleanly.
 */
function detectGuozhanHpFromImage(img: HTMLImageElement): number | undefined {
  const canvas = document.createElement("canvas");
  const w = 600;
  const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.drawImage(img, 0, 0, w, h);

  const slotCentersX = [0.242, 0.312, 0.382, 0.452];
  const cy = Math.round(0.075 * h);
  const rY = Math.round(0.015 * h);
  const rX = Math.round(0.024 * w);

  let totalHp = 0;

  for (const cxNorm of slotCentersX) {
    const cx = Math.round(cxNorm * w);
    const patch = ctx.getImageData(
      Math.max(0, cx - rX),
      Math.max(0, cy - rY),
      rX * 2,
      rY * 2
    );
    const pd = patch.data;
    const pw = patch.width;
    const ph = patch.height;

    let leftAct = 0;
    let leftCount = 0;
    let rightAct = 0;
    let rightCount = 0;

    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const idx = (y * pw + x) * 4;
        const r = pd[idx];
        const g = pd[idx + 1];
        const b = pd[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const active = lum > 135 || maxC > 155;
        if (x < pw / 2) {
          leftCount++;
          if (active) leftAct++;
        } else {
          rightCount++;
          if (active) rightAct++;
        }
      }
    }

    const leftRatio = leftCount ? leftAct / leftCount : 0;
    const rightRatio = rightCount ? rightAct / rightCount : 0;

    if (leftRatio >= 0.35 && rightRatio >= 0.35) {
      totalHp += 1;
    } else if (leftRatio >= 0.35 && rightRatio < 0.35) {
      totalHp += 0.5;
    } else if (totalHp > 0) {
      break;
    }
  }

  return totalHp >= 1 && totalHp <= 6 ? totalHp : undefined;
}

/**
 * Count Standard (Vương Triều) Magatama HP teardrops in top bar (x: 21%..55%, y: 5%..10.5%).
 */
function detectStandardHpFromImage(img: HTMLImageElement): number | undefined {
  const canvas = document.createElement("canvas");
  const w = 600;
  const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.drawImage(img, 0, 0, w, h);

  const slotCentersX = [0.248, 0.3, 0.352, 0.404, 0.456, 0.508];
  const cy = Math.round(0.078 * h);
  const rY = Math.round(0.015 * h);
  const rX = Math.round(0.015 * w);

  let count = 0;
  for (const cxNorm of slotCentersX) {
    const cx = Math.round(cxNorm * w);
    const patch = ctx.getImageData(
      Math.max(0, cx - rX),
      Math.max(0, cy - rY),
      rX * 2,
      rY * 2
    );
    const pd = patch.data;
    let satPixels = 0;
    const total = patch.width * patch.height;

    for (let i = 0; i < pd.length; i += 4) {
      const sat = Math.max(pd[i], pd[i + 1], pd[i + 2]) - Math.min(pd[i], pd[i + 1], pd[i + 2]);
      if (sat > 55) satPixels++;
    }

    if (satPixels / total > 0.25) {
      count++;
    } else if (count > 0) {
      break;
    }
  }

  return count >= 2 && count <= 8 ? count : undefined;
}

/**
 * Calibrated Skill Pill Band Detector (verified across 1-skill, 2-skill, 3-skill, and Derivative cards).
 * Detects BOTH:
 *  - Normal white skill pills (lum > 190)
 *  - Black + Yellow derivative skill pills ("Diễn Sinh Kỹ / 衍生技", e.g. Khảng Khái on Tào Hồng)
 */
function detectSkillPillBands(
  img: HTMLImageElement
): Array<{
  yStart: number;
  yEnd: number;
  pillHeight: number;
  isDerivative: boolean;
}> {
  const canvas = document.createElement("canvas");
  const w = 600;
  const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, w, h);

  const x0 = Math.round(0.075 * w);
  const x1 = Math.round(0.155 * w);
  const yMin = Math.round(0.648 * h);
  const yMax = Math.round(0.92 * h);

  const strip = ctx.getImageData(x0, yMin, x1 - x0, yMax - yMin);
  const sw = strip.width;
  const sh = strip.height;
  const sd = strip.data;

  const rowBright: number[] = new Array(sh).fill(0);
  const rowDeriv: boolean[] = new Array(sh).fill(false);

  for (let y = 0; y < sh; y++) {
    let bright = 0;
    let dark = 0;
    let yellow = 0;
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const r = sd[idx];
      const g = sd[idx + 1];
      const b = sd[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 190) bright++;
      if (lum < 55) dark++;
      if (r > 165 && g > 140 && b < 110 && r - b > 65) yellow++;
    }
    rowBright[y] = bright / sw;
    rowDeriv[y] = dark / sw > 0.22 && yellow / sw > 0.1;
  }

  const rawPills: Array<{
    startPx: number;
    endPx: number;
    isDerivative: boolean;
  }> = [];

  const minPillPx = Math.round(0.014 * h);
  const minDerivPx = Math.round(0.012 * h);
  const maxPillPx = Math.round(0.055 * h);

  // Pass A: Normal white skill pills
  let inPill = false;
  let start = 0;
  for (let y = 0; y < sh; y++) {
    const isBright = rowBright[y] > 0.3;
    if (isBright && !inPill) {
      inPill = true;
      start = y;
    } else if (!isBright && inPill) {
      inPill = false;
      const len = y - start;
      if (len >= minPillPx && len <= maxPillPx) {
        rawPills.push({
          startPx: start + yMin,
          endPx: y + yMin,
          isDerivative: false,
        });
      }
    }
  }
  if (inPill) {
    const len = sh - start;
    if (len >= minPillPx && len <= maxPillPx) {
      rawPills.push({
        startPx: start + yMin,
        endPx: sh + yMin,
        isDerivative: false,
      });
    }
  }

  // Pass B: Black + Yellow Derivative skill pills (Diễn Sinh Kỹ)
  let inD = false;
  let startD = 0;
  for (let y = 0; y < sh; y++) {
    if (rowDeriv[y] && !inD) {
      inD = true;
      startD = y;
    } else if (!rowDeriv[y] && inD) {
      inD = false;
      const len = y - startD;
      if (len >= minDerivPx && len <= maxPillPx) {
        rawPills.push({
          startPx: startD + yMin,
          endPx: y + yMin,
          isDerivative: true,
        });
      }
    }
  }
  if (inD) {
    const len = sh - startD;
    if (len >= minDerivPx && len <= maxPillPx) {
      rawPills.push({
        startPx: startD + yMin,
        endPx: sh + yMin,
        isDerivative: true,
      });
    }
  }

  // Sort all detected pills top-to-bottom
  rawPills.sort((a, b) => a.startPx - b.startPx);

  // Verify each candidate pill sits next to the bright skill box (rejects decorative corner ornaments)
  const verifiedPills = rawPills.filter((p) => {
    const midY = Math.round((p.startPx + p.endPx) / 2);
    const checkPatch = ctx.getImageData(
      Math.round(0.24 * w),
      Math.max(0, midY - 4),
      Math.round(0.26 * w),
      8
    );
    const cd = checkPatch.data;
    let lightPx = 0;
    const tot = checkPatch.width * checkPatch.height;
    for (let i = 0; i < cd.length; i += 4) {
      const lum = 0.299 * cd[i] + 0.587 * cd[i + 1] + 0.114 * cd[i + 2];
      if (lum > 160) lightPx++;
    }
    return lightPx / tot > 0.45;
  });

  if (verifiedPills.length === 0) return [];

  const bottomLimit = 0.922;
  return verifiedPills.slice(0, 4).map((p, idx) => {
    const next = verifiedPills[idx + 1];
    const padTop = p.isDerivative ? 10 : 5;
    const yStart = Math.max(0.648, (p.startPx - padTop) / h);
    const yEnd = next
      ? Math.min(bottomLimit, (next.startPx - 4) / h)
      : bottomLimit;
    const pillHeight = Math.min(0.052, (p.endPx - p.startPx + padTop * 2) / h);
    return { yStart, yEnd, pillHeight, isDerivative: p.isDerivative };
  });
}

function hasCompanionBanner(img: HTMLImageElement): boolean {
  const canvas = document.createElement("canvas");
  const w = 400;
  const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0, w, h);

  const patch = ctx.getImageData(
    Math.round(0.65 * w),
    Math.round(0.63 * h),
    Math.round(0.19 * w),
    Math.round(0.032 * h)
  );
  const d = patch.data;
  let darkPixels = 0;
  let brightWhitePixels = 0;
  const total = patch.width * patch.height;

  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum < 75) darkPixels++;
    else if (lum > 190) brightWhitePixels++;
  }

  return darkPixels / total > 0.45 && brightWhitePixels / total > 0.05;
}

function detectPositionHpModifier(
  skills: CardSkill[]
): { target: "main" | "deputy"; delta: number; note: string } | null {
  for (const sk of skills) {
    const text = sk.description;
    const isMainSkill = /chủ\s*tướng\s*kỹ|chu\s*tuong\s*ky/i.test(text);
    const isDeputySkill = /phó\s*tướng\s*kỹ|pho\s*tuong\s*ky/i.test(text);

    const minusMatch = text.match(
      /(?:chủ|phó|chu|pho)\s*tướng\s*kỹ[^\n]{0,16}\(\s*[-–—]/i
    );
    const plusMatch = text.match(
      /(?:chủ|phó|chu|pho)\s*tướng\s*kỹ[^\n]{0,16}\(\s*\+/i
    );

    if (minusMatch) {
      if (isMainSkill) {
        return {
          target: "main",
          delta: -0.5,
          note: `Phát hiện "${sk.name}" có Chủ Tướng Kỹ (-½ Âm Dương Ngư) → tự bật 2 chế độ máu (Chủ tướng -0.5).`,
        };
      }
      if (isDeputySkill) {
        return {
          target: "deputy",
          delta: -0.5,
          note: `Phát hiện "${sk.name}" có Phó Tướng Kỹ (-½ Âm Dương Ngư) → tự bật 2 chế độ máu (Phó tướng -0.5).`,
        };
      }
    }

    if (plusMatch) {
      if (isMainSkill) {
        return {
          target: "main",
          delta: 0.5,
          note: `Phát hiện "${sk.name}" có Chủ Tướng Kỹ (+½ Âm Dương Ngư) → tự bật 2 chế độ máu (Chủ tướng +0.5).`,
        };
      }
      if (isDeputySkill) {
        return {
          target: "deputy",
          delta: 0.5,
          note: `Phát hiện "${sk.name}" có Phó Tướng Kỹ (+½ Âm Dương Ngư) → tự bật 2 chế độ máu (Phó tướng +0.5).`,
        };
      }
    }
  }
  return null;
}

function cleanViLine(text: string): string {
  return text
    .replace(/[|¦_=~^<>`«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanSkillDescription(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    // Normalize OCR noise around the half yin-yang icon inside `(-◐)` -> `(-0.5 Âm Dương Ngư)`
    .replace(/\(\s*[-–—][^)\n]{0,5}\)/g, "(-0.5 Âm Dương Ngư)")
    .replace(/\n+(?![•\-])/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Smart Zone-Based Browser OCR Extractor for Sanguosha Cards (100% Free, 0 Quota).
 */
export async function extractCardFromImage(
  source: File | string,
  options: {
    lang?: "vie" | "chi_sim";
    customTags?: string[];
    customFrequencies?: string[];
    onProgress?: ProgressCallback;
  } = {}
): Promise<AutoExtractedCard> {
  const lang = options.lang ?? "vie";
  const customTags = options.customTags ?? [];
  const customFrequencies = options.customFrequencies ?? [];
  const progress = options.onProgress ?? (() => {});

  progress("Đang tải ảnh thẻ bài lên Canvas...", 8);
  const img = await loadImageElement(source);

  const { createWorker, PSM } = await import("tesseract.js");

  progress(
    `Đang khởi tạo OCR (${lang === "vie" ? "Tiếng Việt" : "Tiếng Trung"})...`,
    18
  );
  const worker = await createWorker(lang, 1);

  try {
    const result: AutoExtractedCard = { skills: [] };

    // 1. BOTTOM-RIGHT FOOTER: Card Code (G.WEI 017 / G.WEI&WU 002 / SHU 001)
    progress("Đang đọc Mã thẻ, Thế lực & Số thứ tự...", 28);
    const footerDarkCanvas = cropToCanvas(
      img,
      { x: 0.65, y: 0.915, w: 0.24, h: 0.055 },
      { scale: 3, mode: "light_on_dark", contrast: 180, threshold: 140 }
    );
    const footerLightCanvas = cropToCanvas(
      img,
      { x: 0.68, y: 0.91, w: 0.21, h: 0.055 },
      { scale: 3, mode: "dark_on_light", contrast: 180, threshold: 145 }
    );

    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    const [fDarkRes, fLightRes] = await Promise.all([
      worker.recognize(footerDarkCanvas.toDataURL("image/png")),
      worker.recognize(footerLightCanvas.toDataURL("image/png")),
    ]);

    const footerCombined = `${fDarkRes.data.text} ${fLightRes.data.text}`.toUpperCase();
    const codeMatch = footerCombined.match(
      /(G\.)?\s*(WEI|SHU|WU|QUN|JIN)(?:\s*[&/]\s*(WEI|SHU|WU|QUN|JIN))?\s*(\d{1,3}[A-Z]?)/
    );

    if (codeMatch) {
      const isGz = Boolean(codeMatch[1]);
      const fac1 = FACTION_CODE_TO_SLUG[codeMatch[2]];
      const fac2 = codeMatch[3] ? FACTION_CODE_TO_SLUG[codeMatch[3]] : undefined;
      const numRaw = codeMatch[4];
      const numTrimmed = numRaw.replace(/^0+(?=\d)/, "");
      const numPadded = numRaw.replace(/^(\d+)/, (d) => d.padStart(3, "0"));

      result.gameMode = isGz ? "guozhan" : "standard";
      result.factionSlug = fac1;
      if (fac2 && fac2 !== fac1) {
        result.secondaryFactionSlug = fac2;
      }
      result.packNumber = numTrimmed;
      result.cardCode = `${isGz ? "G." : ""}${codeMatch[2]}${
        codeMatch[3] ? `&${codeMatch[3]}` : ""
      } ${numPadded}`;
    }

    // 2. TOP HP BAR
    progress("Đang đếm thể lực (Âm Dương Ngư / Câu Ngọc)...", 40);
    const detectedBaseHp =
      result.gameMode === "standard"
        ? detectStandardHpFromImage(img)
        : detectGuozhanHpFromImage(img);

    if (detectedBaseHp) {
      result.hp = detectedBaseHp;
      result.hpMax = detectedBaseHp;
      result.hpMode = "standard";
    }

    // 3. LEFT COLUMN: Xưng hào (Yellow) & Tên tướng (Outline-verified White)
    // Reflow vertically stacked words into horizontal strips so Tesseract LSTM reads all words cleanly!
    if (lang === "vie") {
      progress("Đang nhận diện Xưng hào & Tên tướng...", 52);

      const rawTitleCanvas = cropToCanvas(
        img,
        { x: 0.045, y: 0.135, w: 0.145, h: 0.255 },
        { scale: 2.5, padding: 14, mode: "yellow_text" }
      );
      const titleHorizontalCanvas = reflowStackedWordsHorizontally(rawTitleCanvas, {
        maxAccentGapPx: 14,
        wordSpacingRatio: 0.45,
      });

      const rawNameCanvas = cropToCanvas(
        img,
        { x: 0.045, y: 0.355, w: 0.21, h: 0.245 },
        { scale: 2, padding: 14, mode: "white_stroke_text" }
      );
      const nameHorizontalCanvas = reflowStackedWordsHorizontally(rawNameCanvas, {
        maxAccentGapPx: 18,
        wordSpacingRatio: 0.42,
      });

      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      const [titleRes, nameRes] = await Promise.all([
        worker.recognize(titleHorizontalCanvas.toDataURL("image/png")),
        worker.recognize(nameHorizontalCanvas.toDataURL("image/png")),
      ]);

      const cleanedTitle = cleanViLine(titleRes.data.text).replace(
        /^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$/g,
        ""
      );
      const cleanedName = cleanViLine(nameRes.data.text).replace(
        /^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$/g,
        ""
      );

      if (cleanedTitle.length >= 2 && cleanedTitle.length <= 45) {
        result.title = cleanedTitle;
      }
      if (cleanedName.length >= 2 && cleanedName.length <= 35) {
        result.name = cleanedName;
      }
    }

    // 4. OPTIONAL COMPANION BANNER (Châu Liên — e.g., Gia Cát Lượng on Khương Duy, Tào Nhân on Tào Hồng)
    if (result.gameMode !== "standard" && hasCompanionBanner(img)) {
      progress("Đang đọc tên tướng Châu Liên...", 62);
      const compCanvas = cropToCanvas(
        img,
        { x: 0.635, y: 0.625, w: 0.225, h: 0.045 },
        { scale: 3, padding: 20, mode: "light_on_dark", contrast: 190, threshold: 140 }
      );
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      const compRes = await worker.recognize(compCanvas.toDataURL("image/png"));
      const compText = cleanViLine(compRes.data.text);
      if (compText.length >= 2 && compText.length <= 40) {
        result.companionNames = compText
          .split(/[,/·•;]/)
          .map((s) =>
            s
              .replace(/^[^A-Za-zÀ-Ỹà-ỹ0-9]+|[^A-Za-zÀ-Ỹà-ỹ0-9]+$/g, "")
              .trim()
          )
          .filter((s) => s.length >= 2);
      }
    }

    // 5. BOTTOM SKILL BOX: Dynamic Skill Pill Splitter (1, 2, 3, or 4 skills!)
    progress("Đang tách từng Kỹ năng...", 70);
    const pillBands = detectSkillPillBands(img);

    if (pillBands.length > 0 && lang === "vie") {
      const skills: CardSkill[] = [];
      for (let i = 0; i < pillBands.length; i++) {
        const band = pillBands[i];
        progress(
          `Đang đọc kỹ năng ${i + 1}/${pillBands.length}...`,
          70 + Math.round(((i + 1) / pillBands.length) * 24)
        );

        const skillNameCanvas = cropToCanvas(
          img,
          {
            x: 0.068,
            y: band.yStart,
            w: band.isDerivative ? 0.15 : 0.14,
            h: band.pillHeight,
          },
          band.isDerivative
            ? {
                scale: 3,
                padding: 20,
                mode: "yellow_text",
              }
            : {
                scale: 3,
                padding: 20,
                mode: "dark_on_light",
                contrast: 175,
                threshold: 155,
              }
        );

        const skillDescCanvas = cropToCanvas(
          img,
          {
            x: band.isDerivative ? 0.215 : 0.195,
            y: band.yStart,
            w: band.isDerivative ? 0.705 : 0.725,
            h: Math.max(0.05, band.yEnd - band.yStart),
          },
          {
            scale: 2.5,
            padding: 20,
            mode: "dark_on_light",
            contrast: 165,
            threshold: 155,
          }
        );

        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
        const nameOcr = await worker.recognize(
          skillNameCanvas.toDataURL("image/png")
        );

        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
        const descOcr = await worker.recognize(
          skillDescCanvas.toDataURL("image/png")
        );

        const skName =
          cleanViLine(nameOcr.data.text)
            .replace(/^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$/g, "") ||
          `Kỹ năng ${i + 1}`;
        const skDesc = cleanSkillDescription(descOcr.data.text);

        if (skDesc.length > 3 || skName.length > 1) {
          const tags = detectSkillTags(skDesc, customTags);
          if (band.isDerivative && !tags.includes("Diễn Sinh Kỹ")) {
            tags.unshift("Diễn Sinh Kỹ");
          }
          skills.push({
            id: `auto-sk-${Date.now()}-${i}`,
            name: skName,
            name_zh: null,
            tags,
            frequency: detectSkillFrequency(skDesc, customFrequencies),
            description: skDesc,
          });
        }
      }
      result.skills = skills;
    } else {
      const fullSkillCanvas = cropToCanvas(
        img,
        { x: 0.06, y: 0.67, w: 0.87, h: 0.25 },
        { scale: 2, padding: 18, mode: "dark_on_light", contrast: 165, threshold: 150 }
      );
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      const fullRes = await worker.recognize(
        fullSkillCanvas.toDataURL("image/png")
      );
      let txt = fullRes.data.text.trim();
      if (lang === "chi_sim") {
        const cjk =
          "[\\u4e00-\\u9fff\\u3000-\\u303f\\uff00-\\uffef【】《》（），。、：；！？]";
        const re = new RegExp(`(${cjk})[ \\t]+(?=${cjk})`, "g");
        txt = txt.replace(re, "$1").replace(re, "$1");
      }
      if (txt) {
        result.skills = [
          {
            id: `auto-sk-${Date.now()}-0`,
            name: "Kỹ năng 1",
            name_zh: null,
            tags: detectSkillTags(txt),
            description: txt,
          },
        ];
      }
    }

    // 6. AUTO-ENABLE 2-MODE POSITION HP IF `(-½)` FOUND ON CHỦ/PHÓ TƯỚNG KỸ!
    // Note: On Guozhan cards with `(-½)` (like Đặng Ngải or Khương Duy), the top orb bar
    // draws the conditional half-orb slightly faded; so when delta < 0, the un-penalized
    // full HP is Math.ceil(base) (e.g. 2.0) and the penalized position is fullHp - 0.5 (1.5).
    const posMod = detectPositionHpModifier(result.skills);
    if (posMod) {
      const detected = result.hp ?? 2;
      const fullHp = posMod.delta < 0 ? Math.ceil(detected) : detected;
      const adjustedHp = Math.max(
        0.5,
        Math.round((fullHp + posMod.delta) * 2) / 2
      );
      result.hpMode = "position";
      if (posMod.target === "main") {
        result.hp = adjustedHp;
        result.hpMax = fullHp;
      } else {
        result.hp = fullHp;
        result.hpMax = adjustedHp;
      }
      result.detectedPositionHpNote = posMod.note;
    }

    progress("Hoàn tất tự động điền thông tin lá bài!", 100);
    return result;
  } finally {
    await worker.terminate();
  }
}
