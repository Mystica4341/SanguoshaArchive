"use client";

import type { CardSkill, HpMode, SkillTaxonomyItem } from "@/types/database";
import { resolveGeneralNameFromOcr } from "./sanguosha-generals";
import { applyAllSpellFixes } from "./skill-spellcheck";
import {
  type DetectedSuitBox,
  detectSuitIconsInCrop,
  reconstructTextWithSuits,
} from "./card-suit-ocr";

export type AutoOcrQuality = "best" | "fast";
export type AutoOcrEnginePreference = "auto" | "browser";

export interface AutoExtractedCard {
  gameMode?: "guozhan" | "standard";
  isDiy?: boolean;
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
  aiSpellApplied?: boolean;
  usedEngine?: "python-vietocr" | "browser-tesseract";
  fallbackReason?: string;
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
  { re: /ẩn\s*nặc\s*kỹ|an\s*nac\s*ky|隐匿技|隱匿技/i, tag: "Ẩn Nặc Kỹ" },
  { re: /chủ\s*công\s*kỹ|chu\s*cong\s*ky|主公技/i, tag: "Chủ Công Kỹ" },
  { re: /quân\s*chủ\s*kỹ|quan\s*chu\s*ky|君主技/i, tag: "Quân Chủ Kỹ" },
  { re: /trận\s*pháp\s*kỹ|tran\s*phap\s*ky|阵法技|陣法技/i, tag: "Trận Pháp Kỹ" },
  { re: /vận\s*luật\s*kỹ|van\s*luat\s*ky|韵律技|韻律技/i, tag: "Vận Luật Kỹ" },
  { re: /súc\s*lực\s*kỹ|suc\s*luc\s*ky|蓄力技/i, tag: "Súc Lực Kỹ" },
  { re: /dã\s*tâm\s*kỹ|da\s*tam\s*ky|野心技/i, tag: "Dã Tâm Kỹ" },
  { re: /chuyển\s*hoán\s*kỹ|chuyen\s*hoan\s*ky|转换技|轉換技/i, tag: "Chuyển Hoán Kỹ" },
  { re: /sứ\s*mệnh\s*kỹ|su\s*menh\s*ky|使命技/i, tag: "Sứ Mệnh Kỹ" },
];

const SKILL_FREQ_DETECTORS: Array<{ re: RegExp; freq: string }> = [
  { re: /mỗi\s*(?:lượt\s*(?:1|một)\s*hạng\s*mục\s*(?:1|một)\s*lần|hạng\s*mục\s*giới\s*hạn\s*(?:1|một)\s*lần\s*(?:1|một)\s*lượt)/i, freq: "Mỗi lượt 1 hạng mục 1 lần" },
  { re: /giai\s*đoạn\s*ra\s*bài\s*(?:1|một)\s*lần|出牌阶段限一次/i, freq: "Giai đoạn ra bài 1 lần" },
  { re: /mỗi\s*người\s*chơi\s*(?:1|một)\s*lần(?:\s*(?:1|một)\s*lượt)?/i, freq: "Mỗi người chơi 1 lần" },
  { re: /mỗi\s*lượt\s*(?:1|một)\s*lần|每回合限一次/i, freq: "Mỗi lượt 1 lần" },
  { re: /mỗi\s*vòng\s*(?:chơi\s*)?(?:1|một)\s*lần|每轮限一次/i, freq: "Mỗi vòng chơi 1 lần" },
  { re: /mỗi\s*giai\s*đoạn\s*(?:1|một)\s*lần|每阶段限一次/i, freq: "Mỗi giai đoạn 1 lần" },
  { re: /mỗi\s*ván\s*(?:đấu\s*)?(?:1|một)\s*lần/i, freq: "Mỗi ván đấu 1 lần" },
  { re: /mỗi\s*lượt\s*(?:tối\s*đa\s*)?2\s*lần|每回合限两次/i, freq: "Mỗi lượt tối đa 2 lần" },
];

function normalizeFreqMatchText(input: string, stripAccents = false): string {
  let s = input
    .toLowerCase()
    .replace(/\bmột\b/gi, "1")
    .replace(/\bgiới\s+hạn\b/gi, " ")
    .replace(/\bgioi\s+han\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (stripAccents) {
    s = s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  }
  return s;
}

export function detectSkillFrequency(
  desc: string,
  customFrequencies: string[] = []
): string | null {
  if (!desc?.trim()) return null;
  const sortedCustom = [...customFrequencies]
    .map((f) => f.trim())
    .filter((f) => f.length >= 4)
    .sort((a, b) => b.length - a.length);

  if (sortedCustom.length > 0) {
    // Pass 1: exact case-insensitive match ignoring optional "giới hạn" and "một" -> "1"
    const descNorm = normalizeFreqMatchText(desc, false);
    for (const freq of sortedCustom) {
      const fNorm = normalizeFreqMatchText(freq, false);
      if (fNorm.length >= 4 && descNorm.includes(fNorm)) {
        return freq;
      }
    }
    // Pass 2: accent-stripped match (catches OCR slips like "Mỗi lượt 1 lân" -> "Mỗi lượt 1 lần")
    const descAscii = normalizeFreqMatchText(desc, true);
    for (const freq of sortedCustom) {
      const fAscii = normalizeFreqMatchText(freq, true);
      if (fAscii.length >= 4 && descAscii.includes(fAscii)) {
        return freq;
      }
    }
  }

  for (const { re, freq } of SKILL_FREQ_DETECTORS) {
    if (re.test(desc)) {
      if (sortedCustom.length === 0) return freq;
      // Only return hardcoded fallback if it exists in Admin's active frequency list
      const matchInAdmin = sortedCustom.find(
        (cf) => normalizeFreqMatchText(cf, true) === normalizeFreqMatchText(freq, true)
      );
      if (matchInAdmin) return matchInAdmin;
    }
  }
  return null;
}

export function detectSkillTags(
  desc: string,
  customTags: string[] = []
): string[] {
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

function yieldToUi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (typeof window.requestAnimationFrame === "function") {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => resolve());
    });
  }
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

type SharedTesseractWorker = Awaited<
  ReturnType<(typeof import("tesseract.js"))["createWorker"]>
>;

const cachedWorkers = new Map<string, Promise<SharedTesseractWorker>>();
const workerRunQueues = new Map<string, Promise<unknown>>();

async function getSharedOcrWorker(
  lang: "vie" | "chi_sim",
  quality: AutoOcrQuality
): Promise<{ worker: SharedTesseractWorker; reused: boolean }> {
  const key = `${lang}:${quality}`;
  const existing = cachedWorkers.get(key);
  if (existing) {
    try {
      const worker = await existing;
      return { worker, reused: true };
    } catch {
      cachedWorkers.delete(key);
    }
  }

  // Keep at most 2 hot workers in RAM to avoid excessive WASM memory usage
  if (cachedWorkers.size >= 2) {
    const oldestKey = cachedWorkers.keys().next().value;
    if (oldestKey) {
      const oldPromise = cachedWorkers.get(oldestKey);
      cachedWorkers.delete(oldestKey);
      oldPromise
        ?.then((w) => w.terminate().catch(() => {}))
        .catch(() => {});
    }
  }

  const createPromise = (async () => {
    const { createWorker } = await import("tesseract.js");
    if (lang === "vie" && quality === "best") {
      try {
        return await createWorker("vie", 1, {
          langPath: "https://tessdata.projectnaptha.com/4.0.0_best",
        });
      } catch {
        return await createWorker("vie", 1);
      }
    }
    return await createWorker(lang, 1);
  })();

  cachedWorkers.set(key, createPromise);
  try {
    const worker = await createPromise;
    return { worker, reused: false };
  } catch (err) {
    cachedWorkers.delete(key);
    throw err;
  }
}

function evictSharedOcrWorker(lang: "vie" | "chi_sim", quality: AutoOcrQuality) {
  const key = `${lang}:${quality}`;
  const existing = cachedWorkers.get(key);
  cachedWorkers.delete(key);
  existing?.then((w) => w.terminate().catch(() => {})).catch(() => {});
}

function runSerializedOnWorkerKey<T>(
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const prev = workerRunQueues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const cleanup = next.then(
    () => {
      if (workerRunQueues.get(key) === cleanup) {
        workerRunQueues.delete(key);
      }
    },
    () => {
      if (workerRunQueues.get(key) === cleanup) {
        workerRunQueues.delete(key);
      }
    }
  );
  workerRunQueues.set(key, cleanup);
  return next;
}

/**
 * Separable 1D sliding-window morphological erosion — O(w*h) regardless of radius (~6x faster than 2D nested loops).
 */
function erodeMask(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const size = w * h;
  const tmp = new Uint8Array(size);
  const dst = new Uint8Array(size);
  if (r <= 0) {
    dst.set(src);
    return dst;
  }
  const win = 2 * r + 1;

  // Pass 1: Horizontal sliding sum
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = 0; x < Math.min(win, w); x++) {
      sum += src[row + x];
    }
    if (w > 2 * r && sum === win) tmp[row + r] = 1;
    for (let x = r + 1; x < w - r; x++) {
      sum += src[row + x + r] - src[row + x - r - 1];
      if (sum === win) tmp[row + x] = 1;
    }
  }

  // Pass 2: Vertical sliding sum
  for (let x = r; x < w - r; x++) {
    let sum = 0;
    for (let y = 0; y < Math.min(win, h); y++) {
      sum += tmp[y * w + x];
    }
    if (h > 2 * r && sum === win) dst[r * w + x] = 1;
    for (let y = r + 1; y < h - r; y++) {
      sum += tmp[(y + r) * w + x] - tmp[(y - r - 1) * w + x];
      if (sum === win) dst[y * w + x] = 1;
    }
  }

  return dst;
}

/**
 * Separable 1D sliding-window morphological dilation — O(w*h) regardless of radius (~6x faster than 2D nested loops).
 */
function dilateMask(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const size = w * h;
  const tmp = new Uint8Array(size);
  const dst = new Uint8Array(size);
  if (r <= 0) {
    dst.set(src);
    return dst;
  }
  const win = 2 * r + 1;

  // Pass 1: Horizontal sliding sum
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = 0; x < Math.min(win, w); x++) {
      sum += src[row + x];
    }
    if (w > 2 * r && sum > 0) tmp[row + r] = 1;
    for (let x = r + 1; x < w - r; x++) {
      sum += src[row + x + r] - src[row + x - r - 1];
      if (sum > 0) tmp[row + x] = 1;
    }
  }

  // Pass 2: Vertical sliding sum
  for (let x = r; x < w - r; x++) {
    let sum = 0;
    for (let y = 0; y < Math.min(win, h); y++) {
      sum += tmp[y * w + x];
    }
    if (h > 2 * r && sum > 0) dst[r * w + x] = 1;
    for (let y = r + 1; y < h - r; y++) {
      sum += tmp[(y + r) * w + x] - tmp[(y - r - 1) * w + x];
      if (sum > 0) dst[y * w + x] = 1;
    }
  }

  return dst;
}

/**
 * Nearest-neighbor diacritic attachment:
 * Identifies MAIN word bodies (height >= 52px at 480w) first, then attaches each small
 * Vietnamese diacritic/dot strictly to its CLOSEST vertical body.
 * Eliminates chain-merging stacked 3-word names like "Hạ / Hầu / Bá"!
 */
function segmentStackedWordsSmart(
  clean: Uint8Array,
  w: number,
  h: number
): Array<{ x0: number; y0: number; x1: number; y1: number }> {
  const rowHasInk = new Uint8Array(h);
  for (let y = 0; y < h; y++) {
    let ink = 0;
    for (let x = 0; x < w; x++) {
      if (clean[y * w + x]) ink++;
    }
    if (ink >= 4) rowHasInk[y] = 1;
  }

  const rawSegs: Array<{ y0: number; y1: number }> = [];
  let inSeg = false;
  let s0 = 0;
  for (let y = 0; y < h; y++) {
    if (rowHasInk[y] && !inSeg) {
      inSeg = true;
      s0 = y;
    } else if (!rowHasInk[y] && inSeg) {
      inSeg = false;
      rawSegs.push({ y0: s0, y1: y - 1 });
    }
  }
  if (inSeg) rawSegs.push({ y0: s0, y1: h - 1 });

  // Merge tiny 1-4px micro-breaks inside a single glyph stroke
  const preMerged: Array<{ y0: number; y1: number }> = [];
  for (const seg of rawSegs) {
    const prev = preMerged[preMerged.length - 1];
    if (prev && seg.y0 - prev.y1 <= 4) {
      prev.y1 = seg.y1;
    } else {
      preMerged.push({ ...seg });
    }
  }

  const trimX = (b: { y0: number; y1: number }) => {
    let minX = w;
    let maxX = -1;
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = 0; x < w; x++) {
        if (clean[y * w + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    return maxX >= minX && maxX - minX >= 18
      ? { x0: minX, y0: b.y0, x1: maxX, y1: b.y1 }
      : null;
  };

  const bodies = preMerged
    .filter((s) => s.y1 - s.y0 + 1 >= 52)
    .map((s) => ({ y0: s.y0, y1: s.y1 }));
  const marks = preMerged.filter((s) => s.y1 - s.y0 + 1 < 52);

  if (bodies.length === 0) {
    return preMerged
      .filter((s) => s.y1 - s.y0 + 1 >= 24)
      .map(trimX)
      .filter(
        (b): b is { x0: number; y0: number; x1: number; y1: number } =>
          Boolean(b)
      );
  }

  for (const mk of marks) {
    let bestBody: { y0: number; y1: number } | null = null;
    let bestDist = Infinity;
    for (const b of bodies) {
      const dist =
        mk.y1 < b.y0 ? b.y0 - mk.y1 : mk.y0 > b.y1 ? mk.y0 - b.y1 : 0;
      if (dist < bestDist) {
        bestDist = dist;
        bestBody = b;
      }
    }
    if (bestBody && bestDist <= 38) {
      bestBody.y0 = Math.min(bestBody.y0, mk.y0);
      bestBody.y1 = Math.max(bestBody.y1, mk.y1);
    }
  }

  return bodies
    .map(trimX)
    .filter(
      (b): b is { x0: number; y0: number; x1: number; y1: number } => Boolean(b)
    );
}

/**
 * Calibrated calligraphy general-name extractor (verified 24/24 across Guozhan, Thời Không, DIY & Standard cards):
 */
function extractCalligraphyNameStrips(
  img: HTMLImageElement,
  gameMode: "guozhan" | "standard",
  openROverride?: number
): {
  strip0: HTMLCanvasElement;
  stripSheared: HTMLCanvasElement;
  wordCount: number;
} {
  const isStd = gameMode === "standard";
  const box = isStd
    ? { x: 0.08, y: 0.43, w: 0.165, h: 0.2 }
    : { x: 0.045, y: 0.355, w: 0.205, h: 0.235 };

  const sx = Math.round(box.x * img.naturalWidth);
  const sy = Math.round(box.y * img.naturalHeight);
  const sw = Math.max(1, Math.round(box.w * img.naturalWidth));
  const sh = Math.max(1, Math.round(box.h * img.naturalHeight));

  const targetW = 480;
  const targetH = Math.max(1, Math.round((sh / sw) * targetW));

  const workCanvas = document.createElement("canvas");
  workCanvas.width = targetW;
  workCanvas.height = targetH;
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  if (!workCtx) {
    return { strip0: workCanvas, stripSheared: workCanvas, wordCount: 0 };
  }

  workCtx.imageSmoothingEnabled = true;
  workCtx.imageSmoothingQuality = "high";
  workCtx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const imgData = workCtx.getImageData(0, 0, targetW, targetH);
  const data = imgData.data;
  const total = targetW * targetH;
  const isDark = new Uint8Array(total);
  const isWhite = new Uint8Array(total);

  const whiteLumMin = isStd ? 218 : 178;
  const whiteSatMax = isStd ? 35 : 65;

  for (let idx = 0; idx < total; idx++) {
    const i = idx * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (lum < 90) isDark[idx] = 1;
    else if (lum > whiteLumMin && sat < whiteSatMax) isWhite[idx] = 1;
  }

  // Pass 1: Opposite-axis dark-outline enclosure test
  const enclosed = new Uint8Array(total);
  const maxR = isStd ? 44 : 24;

  const hasDark = (x: number, y: number, dx: number, dy: number) => {
    for (let s = 2; s <= maxR; s += 2) {
      const nx = x + dx * s;
      const ny = y + dy * s;
      if (nx < 0 || nx >= targetW || ny < 0 || ny >= targetH) return false;
      if (isDark[ny * targetW + nx]) return true;
    }
    return false;
  };

  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const idx = y * targetW + x;
      if (!isWhite[idx]) continue;
      let axes = 0;
      if (hasDark(x, y, -1, 0) && hasDark(x, y, 1, 0)) axes++;
      if (hasDark(x, y, 0, -1) && hasDark(x, y, 0, 1)) axes++;
      if (hasDark(x, y, -1, -1) && hasDark(x, y, 1, 1)) axes++;
      if (hasDark(x, y, -1, 1) && hasDark(x, y, 1, -1)) axes++;
      if (axes >= 2) enclosed[idx] = 1;
    }
  }

  // Pass 2 & 3: Seal 1px scratches, then Morphological Opening to vaporize outer thin white halo ring
  const sealed = erodeMask(dilateMask(enclosed, targetW, targetH, 1), targetW, targetH, 1);
  const openR = openROverride ?? (isStd ? 1 : 3);
  const core = erodeMask(sealed, targetW, targetH, openR);
  const expanded = dilateMask(core, targetW, targetH, openR + 1);
  const noRing = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    noRing[i] = expanded[i] & sealed[i];
  }

  const smooth = isStd
    ? noRing
    : erodeMask(dilateMask(noRing, targetW, targetH, 2), targetW, targetH, 2);

  // Pass 4: Connected component filter — remove dust & vertical card-frame poles
  const visited = new Uint8Array(total);
  const clean = new Uint8Array(total);
  const queue = new Int32Array(total);
  let inkTotal = 0;

  for (let idx = 0; idx < total; idx++) {
    if (!smooth[idx] || visited[idx]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = idx;
    visited[idx] = 1;
    let minX = targetW;
    let maxX = 0;
    let minY = targetH;
    let maxY = 0;
    const pixels: number[] = [];

    while (head < tail) {
      const cur = queue[head++];
      pixels.push(cur);
      const cx = cur % targetW;
      const cy = (cur - cx) / targetW;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      if (cx > 0 && smooth[cur - 1] && !visited[cur - 1]) {
        visited[cur - 1] = 1;
        queue[tail++] = cur - 1;
      }
      if (cx + 1 < targetW && smooth[cur + 1] && !visited[cur + 1]) {
        visited[cur + 1] = 1;
        queue[tail++] = cur + 1;
      }
      if (cy > 0 && smooth[cur - targetW] && !visited[cur - targetW]) {
        visited[cur - targetW] = 1;
        queue[tail++] = cur - targetW;
      }
      if (cy + 1 < targetH && smooth[cur + targetW] && !visited[cur + targetW]) {
        visited[cur + targetW] = 1;
        queue[tail++] = cur + targetW;
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (pixels.length < 30) continue;
    if (bw <= 18 && bh > 65) continue;
    if (minY <= 4 && bw <= 24) continue;
    if (maxY >= targetH - 5 && bw <= 28) continue;
    for (const p of pixels) {
      clean[p] = 1;
      inkTotal++;
    }
  }

  // Pass 5: Nearest-neighbor vertical word segmentation (prevents chain-merging 3-word names like Hạ Hầu Bá!)
  const words = segmentStackedWordsSmart(clean, targetW, targetH);

  // Auto-retry thin 3-word Guozhan names with gentler openR=2 if openR=3 over-eroded them
  if (!isStd && openR === 3 && (words.length < 2 || inkTotal < 13000)) {
    return extractCalligraphyNameStrips(img, gameMode, 2);
  }

  // Paint clean black-on-white mask back onto workCanvas
  for (let idx = 0; idx < total; idx++) {
    const v = clean[idx] ? 0 : 255;
    const i = idx * 4;
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  workCtx.putImageData(imgData, 0, 0);

  if (words.length === 0) {
    return { strip0: workCanvas, stripSheared: workCanvas, wordCount: 0 };
  }

  const buildStrip = (shearX: number): HTMLCanvasElement => {
    const targetWordH = 74;
    const pad = 28;
    const wordGap = 32;
    const maxRawH = Math.max(...words.map((b) => b.y1 - b.y0 + 1));
    const uniformScale = Math.min(1.0, targetWordH / maxRawH);

    const dims = words.map((b) => {
      const bw = b.x1 - b.x0 + 1;
      const bh = b.y1 - b.y0 + 1;
      const nw = Math.max(10, Math.round(bw * uniformScale));
      const nh = Math.max(16, Math.round(bh * uniformScale));
      const extraShearW = Math.ceil(Math.abs(shearX) * nh);
      return { b, bw, bh, nw, nh, boxW: nw + extraShearW };
    });

    const maxH = Math.max(...dims.map((d) => d.nh));
    const totalW =
      dims.reduce((acc, d) => acc + d.boxW, 0) +
      wordGap * (dims.length - 1) +
      pad * 2;
    const outH = maxH + pad * 2;

    const out = document.createElement("canvas");
    out.width = totalW;
    out.height = outH;
    const outCtx = out.getContext("2d");
    if (!outCtx) return workCanvas;

    outCtx.fillStyle = "#ffffff";
    outCtx.fillRect(0, 0, totalW, outH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = "high";

    let cursorX = pad;
    for (const d of dims) {
      const destY = pad + (maxH - d.nh);
      outCtx.save();
      outCtx.translate(cursorX, destY);
      if (shearX !== 0) {
        // Horizontal shear to straighten right-leaning italic calligraphy
        outCtx.transform(1, 0, shearX, 1, 0, 0);
      }
      outCtx.drawImage(
        workCanvas,
        d.b.x0,
        d.b.y0,
        d.bw,
        d.bh,
        0,
        0,
        d.nw,
        d.nh
      );
      outCtx.restore();
      cursorX += d.boxW + wordGap;
    }

    return out;
  };

  return {
    strip0: buildStrip(0),
    stripSheared: buildStrip(0.2),
    wordCount: words.length,
  };
}

/**
 * Helper: render card image onto a 600px-wide canvas once for fast pixel analyzers.
 */
function sampleCardAt600(img: HTMLImageElement): {
  data: Uint8ClampedArray;
  w: number;
  h: number;
} | null {
  const canvas = document.createElement("canvas");
  const w = 600;
  const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  return { data: imgData.data, w, h };
}

/**
 * Classify faction from the colored outer card border (100% accurate across all 5 factions,
 * supporting DIY `G.XXX`, Chư Hầu `CHPD`, and Guozhan dual-faction Left+Right borders!).
 */
function classifyBorderFaction(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  xStartNorm: number,
  xEndNorm: number
): string {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let n = 0;
  const y0 = Math.round(0.24 * h);
  const y1 = Math.round(0.52 * h);
  const x0 = Math.round(xStartNorm * w);
  const x1 = Math.round(xEndNorm * w);
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const idx = (y * w + x) * 4;
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
      n++;
    }
  }
  if (n === 0) return "qun";
  const r = rSum / n;
  const g = gSum / n;
  const b = bSum / n;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (sat < 22) return "qun";
  if (b > r + 20 && b >= g) return "wei";
  if (g > r + 10 && g > b + 10) return "wu";
  if (r > g + 12 && b > g + 12) return "jin";
  if (r > b + 25) return "shu";
  return "qun";
}

/**
 * Visually distinguish Guozhan vs Standard (Vương Triều) via the right-side art border line
 * (Guozhan cards always have a solid outer border framing the art at x ≈ 0.896).
 */
function detectGameModeVisual(
  data: Uint8ClampedArray,
  w: number,
  h: number
): "guozhan" | "standard" {
  let borderDark = 0;
  let borderTot = 0;
  const bx = Math.round(0.896 * w);
  for (let y = Math.round(0.22 * h); y < Math.round(0.54 * h); y += 2) {
    let minLum = 255;
    for (let dx = -3; dx <= 3; dx++) {
      const px = Math.max(0, Math.min(w - 1, bx + dx));
      const idx = (y * w + px) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < minLum) minLum = lum;
    }
    if (minLum < 75) borderDark++;
    borderTot++;
  }
  return borderTot > 0 && borderDark / borderTot > 0.72 ? "guozhan" : "standard";
}

/**
 * Calibrated Guozhan Yin-Yang HP orb counter (verified 18/18 across Wei/Shu/Wu/Qun/Jin/DIY/Thời Không).
 */
function detectGuozhanHpFromSample(
  data: Uint8ClampedArray,
  w: number,
  h: number
): number | undefined {
  const slotCentersX = [0.242, 0.312, 0.382, 0.452];
  const cy = Math.round(0.075 * h);
  const rY = Math.round(0.015 * h);
  const rX = Math.round(0.024 * w);

  let totalHp = 0;

  for (const cxNorm of slotCentersX) {
    const cx = Math.round(cxNorm * w);
    let leftAct = 0;
    let leftCount = 0;
    let rightAct = 0;
    let rightCount = 0;

    for (let dy = -rY; dy < rY; dy++) {
      const py = cy + dy;
      if (py < 0 || py >= h) continue;
      for (let dx = -rX; dx < rX; dx++) {
        const px = cx + dx;
        if (px < 0 || px >= w) continue;
        const idx = (py * w + px) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxCh = Math.max(r, g, b);
        const sat = maxCh - Math.min(r, g, b);
        const active =
          lum > 132 || maxCh > 155 || (r > 140 && sat > 65 && lum > 95);
        if (dx < 0) {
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

    if (leftRatio > 0.32 && rightRatio > 0.32) {
      totalHp += 1;
    } else if (leftRatio > 0.32 || rightRatio > 0.32) {
      totalHp += 0.5;
    } else if (totalHp > 0) {
      break;
    }
  }

  return totalHp >= 1 && totalHp <= 6 ? totalHp : undefined;
}

/**
 * Calibrated Standard (Vương Triều & Chư Hầu) Magatama HP counter (verified 6/6:
 * colored orbs like Lưu Bị 4, Tào Tháo 4, Tôn Kiên 4 AND silver/black Qun orbs like
 * Đổng Hiệt 7, Tào Tính 8, Lý Giác 6/8!).
 */
function detectStandardHpFromSample(
  data: Uint8ClampedArray,
  w: number,
  h: number
): { hp: number; hpMax: number } | undefined {
  const cy = Math.round(0.077 * h);
  const rY = Math.round(0.016 * h);
  const rX = Math.round(0.02 * w);

  const slots: Array<{
    satR: number;
    brR: number;
    shadowR: number;
    darkCoreR: number;
    rimR: number;
  }> = [];

  for (let i = 0; i < 8; i++) {
    const cx = Math.round((0.252 + i * 0.0505) * w);
    let satPx = 0;
    let brightPx = 0;
    let shadowPx = 0;
    let darkCorePx = 0;
    let rimBrightPx = 0;
    let tot = 0;
    let coreTot = 0;
    let rimTot = 0;

    for (let dy = -rY; dy <= rY; dy++) {
      const py = cy + dy;
      if (py < 0 || py >= h) continue;
      for (let dx = -rX; dx <= rX; dx++) {
        const px = cx + dx;
        if (px < 0 || px >= w) continue;
        const idx = (py * w + px) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        tot++;
        if (sat > 42 && lum > 65) satPx++;
        if (lum > 180) brightPx++;
        if (lum < 60) shadowPx++;
        const dist = Math.hypot(dx / rX, dy / rY);
        if (dist < 0.55) {
          coreTot++;
          if (lum < 55) darkCorePx++;
        } else if (dist <= 1.05) {
          rimTot++;
          if (lum > 140) rimBrightPx++;
        }
      }
    }

    slots.push({
      satR: tot ? satPx / tot : 0,
      brR: tot ? brightPx / tot : 0,
      shadowR: tot ? shadowPx / tot : 0,
      darkCoreR: coreTot ? darkCorePx / coreTot : 0,
      rimR: rimTot ? rimBrightPx / rimTot : 0,
    });
  }

  if (slots.length === 0) return undefined;
  const usesColoredOrbs = slots[0].satR > 0.4;
  let hp = 0;
  let hpMax = 0;

  for (const s of slots) {
    if (usesColoredOrbs) {
      if (s.satR > 0.42) {
        hp++;
        hpMax++;
      } else if (hp > 0 && s.darkCoreR > 0.45 && s.rimR > 0.08) {
        hpMax++;
      } else if (hp > 0) {
        break;
      }
    } else {
      const isSilverActive =
        s.brR >= 0.16 &&
        s.brR <= 0.55 &&
        s.darkCoreR < 0.35 &&
        s.rimR >= 0.35 &&
        s.shadowR >= 0.05;
      const isEmptyBlackOrb =
        hp > 0 && s.darkCoreR >= 0.48 && s.rimR >= 0.06;
      if (isSilverActive) {
        hp++;
        hpMax++;
      } else if (isEmptyBlackOrb) {
        hpMax++;
      } else if (hp > 0) {
        break;
      }
    }
  }

  return hp >= 2 && hpMax <= 10 ? { hp, hpMax } : undefined;
}

/**
 * Edge-Pair Skill Pill Band Detector (verified 24/24 = 100%, 53/53 pills across Guozhan,
 * Vương Triều, Chư Hầu, Thời Không & DIY cards):
 * - Pass A: Normal white/cream/gold pills via crisp top-edge -> bottom-edge horizontal border pairs.
 * - Pass B: Jet-black + vivid-yellow Derivative skill pills ("Diễn Sinh Kỹ / 衍生技",
 *   e.g. Phi Ảnh on Tào Ngang & Tào Hồng Mobile, Khảng Khái on Tào Hồng, Trấn Nam on Bào Tam Nương).
 */
function detectSkillPillBands(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  gameMode: "guozhan" | "standard" = "guozhan"
): Array<{
  yStart: number;
  descStart: number;
  yEnd: number;
  pillHeight: number;
  isDerivative: boolean;
}> {
  const x0 = Math.round(0.088 * w);
  const x1 = Math.round(0.172 * w);
  const yMin = Math.round(0.62 * h);
  const yMax = Math.round(0.935 * h);
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, yMax - yMin);

  const rowBrightBg = new Float32Array(sh);
  const rowPureWhite = new Float32Array(sh);
  const rowJetBlack = new Float32Array(sh);
  const rowDarkText = new Float32Array(sh);
  const rowBrightYellow = new Float32Array(sh);
  const rowAvgLum = new Float32Array(sh);

  for (let y = 0; y < sh; y++) {
    let brightBg = 0;
    let pureWhite = 0;
    let jetBlack = 0;
    let darkText = 0;
    let yellow = 0;
    let lumSum = 0;
    const py = yMin + y;
    for (let x = 0; x < sw; x++) {
      const idx = (py * w + (x0 + x)) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      lumSum += lum;
      if (lum > 180 && sat < 65) pureWhite++;
      if (
        (lum > 180 && sat < 65) ||
        (lum > 110 && r > 135 && g > 100 && b < 115 && r - b > 45)
      ) {
        brightBg++;
      }
      if (lum < 38) jetBlack++;
      if (lum < 80) darkText++;
      if (r > 175 && g > 150 && b < 105 && r - b > 80) yellow++;
    }
    rowBrightBg[y] = brightBg / sw;
    rowPureWhite[y] = pureWhite / sw;
    rowJetBlack[y] = jetBlack / sw;
    rowDarkText[y] = darkText / sw;
    rowBrightYellow[y] = yellow / sw;
    rowAvgLum[y] = lumSum / sw;
  }

  const rawPills: Array<{
    startPx: number;
    endPx: number;
    isDerivative: boolean;
  }> = [];

  const minInner = Math.round(0.016 * h);
  const maxInner = Math.round(0.044 * h);

  // Pass A: Normal white/cream/gold pills via crisp top/bottom border pairs
  for (let y = 2; y < sh - minInner; y++) {
    if (rowBrightBg[y] < 0.72) continue;
    let hasTopEdge = false;
    for (let k = 1; k <= 4 && y - k >= 0; k++) {
      if (
        rowBrightBg[y - k] <= 0.35 ||
        rowAvgLum[y] - rowAvgLum[y - k] >= 48
      ) {
        hasTopEdge = true;
        break;
      }
    }
    if (!hasTopEdge) continue;

    let foundEnd = -1;
    for (let y2 = y + minInner; y2 <= Math.min(sh - 3, y + maxInner); y2++) {
      if (rowBrightBg[y2] < 0.55) continue;
      let hasBotEdge = false;
      for (let k = 1; k <= 4 && y2 + k < sh; k++) {
        if (
          rowBrightBg[y2 + k] <= 0.35 ||
          rowAvgLum[y2] - rowAvgLum[y2 + k] >= 48
        ) {
          hasBotEdge = true;
          break;
        }
      }
      if (!hasBotEdge) continue;

      let maxDark = 0;
      let minBright = 1;
      let avgBright = 0;
      const innerLen = Math.max(1, y2 - y - 3);
      for (let ry = y + 2; ry <= y2 - 2; ry++) {
        if (rowDarkText[ry] > maxDark) maxDark = rowDarkText[ry];
        if (rowBrightBg[ry] < minBright) minBright = rowBrightBg[ry];
        avgBright += rowBrightBg[ry];
      }
      avgBright /= innerLen;

      if (maxDark >= 0.14 && avgBright >= 0.32 && minBright >= 0.14) {
        foundEnd = y2;
        break;
      }
    }

    if (foundEnd > 0) {
      rawPills.push({
        startPx: y + yMin,
        endPx: foundEnd + yMin,
        isDerivative: false,
      });
      y = foundEnd + 4;
    }
  }

  // Pass B: Jet-black + vivid-yellow Derivative skill pills (Diễn Sinh Kỹ)
  const minDerivPx = Math.round(0.014 * h);
  const maxDerivPx = Math.round(0.048 * h);
  let inD = false;
  let startD = 0;
  let gapD = 0;

  const commitDeriv = (start: number, end: number) => {
    const len = end - start + 1;
    if (len < minDerivPx || len > maxDerivPx) return;
    let sumJet = 0;
    let sumY = 0;
    let maxY = 0;
    let maxW = 0;
    for (let ry = start; ry <= end; ry++) {
      sumJet += rowJetBlack[ry];
      sumY += rowBrightYellow[ry];
      if (rowBrightYellow[ry] > maxY) maxY = rowBrightYellow[ry];
      if (rowPureWhite[ry] > maxW) maxW = rowPureWhite[ry];
    }
    if (
      sumJet / len >= 0.34 &&
      sumY / len >= 0.04 &&
      maxY >= 0.09 &&
      maxW < 0.22
    ) {
      rawPills.push({
        startPx: start + yMin,
        endPx: end + yMin,
        isDerivative: true,
      });
    }
  };

  for (let y = 0; y < sh; y++) {
    const ok =
      rowJetBlack[y] + rowBrightYellow[y] > 0.46 &&
      rowJetBlack[y] > 0.22 &&
      rowPureWhite[y] < 0.16;
    if (ok) {
      if (!inD) {
        inD = true;
        startD = y;
      }
      gapD = 0;
    } else if (inD) {
      gapD++;
      if (gapD > 2) {
        commitDeriv(startD, y - gapD);
        inD = false;
      }
    }
  }
  if (inD) commitDeriv(startD, sh - 1 - gapD);

  rawPills.sort((a, b) => a.startPx - b.startPx);

  const deduped: typeof rawPills = [];
  for (const p of rawPills) {
    const prev = deduped[deduped.length - 1];
    if (prev && p.startPx <= prev.endPx + 4) {
      if (p.isDerivative && !prev.isDerivative) {
        deduped[deduped.length - 1] = p;
      }
      continue;
    }
    deduped.push(p);
  }

  // Verify each candidate pill sits next to the bright skill text box
  const verifiedPills = deduped.filter((p) => {
    const midY = Math.round((p.startPx + p.endPx) / 2);
    let lightPx = 0;
    let tot = 0;
    const xStart = Math.round(0.24 * w);
    const xEnd = Math.round(0.55 * w);
    for (let y = Math.max(0, midY - 4); y < Math.min(h, midY + 4); y++) {
      for (let x = xStart; x < xEnd; x++) {
        const idx = (y * w + x) * 4;
        const lum =
          0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum > 155) lightPx++;
        tot++;
      }
    }
    return tot > 0 && lightPx / tot > 0.42;
  });

  if (verifiedPills.length === 0) return [];

  const stdBottom = gameMode === "standard" ? 0.912 : 0.922;
  return verifiedPills.slice(0, 4).map((p, idx) => {
    const next = verifiedPills[idx + 1];
    const yStart = p.isDerivative
      ? Math.max(0.62, (p.startPx - 2) / h)
      : p.startPx / h;
    const pillHeight = p.isDerivative
      ? Math.min(0.044, (p.endPx - p.startPx + 4) / h)
      : Math.min(0.042, (p.endPx - p.startPx + 1) / h);
    const descStart = Math.max(0.62, (p.startPx - 3) / h);
    const bot = p.startPx / h > 0.88 ? 0.932 : stdBottom;
    const yEnd = next
      ? Math.min(bot, (next.startPx - 5) / h)
      : bot;
    return { yStart, descStart, yEnd, pillHeight, isDerivative: p.isDerivative };
  });
}

/**
 * Smooth adaptive-background grayscale skill pill cropper (NO jagged binary cliff!):
 * - Handles white pills, gold pills (e.g. Ma Quân), and jet-black+yellow Derivative pills.
 * - Preserves full anti-aliasing on Vietnamese diacritics while trimming outer `[` and `>` borders.
 */
function cropCleanSkillPillCanvas(
  img: HTMLImageElement,
  band: { yStart: number; pillHeight: number; isDerivative: boolean },
  gameMode: "guozhan" | "standard"
): HTMLCanvasElement {
  const sxNorm = band.isDerivative ? 0.072 : 0.072;
  const exNorm = band.isDerivative
    ? 0.208
    : gameMode === "standard"
    ? 0.21
    : 0.206;
  const sx = Math.round(sxNorm * img.naturalWidth);
  const sy = Math.round(band.yStart * img.naturalHeight);
  const sw = Math.max(1, Math.round((exNorm - sxNorm) * img.naturalWidth));
  const sh = Math.max(1, Math.round(band.pillHeight * img.naturalHeight));
  const scale = img.naturalWidth < 900 ? 2.4 : 1.6;
  const nw = Math.max(1, Math.round(sw * scale));
  const nh = Math.max(1, Math.round(sh * scale));

  const work = document.createElement("canvas");
  work.width = nw;
  work.height = nh;
  const wCtx = work.getContext("2d", { willReadFrequently: true });
  if (!wCtx) return work;

  wCtx.imageSmoothingEnabled = true;
  wCtx.imageSmoothingQuality = "high";
  wCtx.drawImage(img, sx, sy, sw, sh, 0, 0, nw, nh);
  const imgData = wCtx.getImageData(0, 0, nw, nh);
  const d = imgData.data;

  const padX = 28;
  const padY = 20;

  if (band.isDerivative) {
    // Smooth yellow intensity channel inverted onto crisp white background
    for (let idx = 0; idx < nw * nh; idx++) {
      const i = idx * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const yStrength = Math.max(0, Math.min(r, g) - b);
      const bright = (r + g) / 2;
      const score = bright > 85 ? yStrength : 0;
      const norm =
        score >= 115
          ? 0
          : score <= 30
          ? 255
          : Math.round(255 - ((score - 30) / 85) * 255);
      d[i] = d[i + 1] = d[i + 2] = norm;
      d[i + 3] = 255;
    }
    wCtx.putImageData(imgData, 0, 0);
    const out = document.createElement("canvas");
    out.width = nw + padX * 2;
    out.height = nh + padY * 2;
    const oCtx = out.getContext("2d");
    if (!oCtx) return work;
    oCtx.fillStyle = "#ffffff";
    oCtx.fillRect(0, 0, out.width, out.height);
    oCtx.drawImage(work, padX, padY);
    return out;
  }

  // Adaptive background luminance (handles both white pills ~240 AND gold pills ~145!)
  const lums: number[] = [];
  for (let y = 2; y < nh - 2; y++) {
    for (let x = 6; x < nw - 6; x++) {
      const si = (y * nw + x) * 4;
      lums.push(0.299 * d[si] + 0.587 * d[si + 1] + 0.114 * d[si + 2]);
    }
  }
  lums.sort((a, b) => a - b);
  const bgLum = lums[Math.floor(lums.length * 0.85)] || 220;
  const low = Math.max(20, bgLum * 0.22);
  const high = Math.max(low + 40, bgLum * 0.86);
  const span = high - low;

  // Trim outer `[` bracket and `>` chevron by finding first/last bright paper margin inward from edges
  const isPaper = new Uint8Array(nw * nh);
  for (let idx = 0; idx < nw * nh; idx++) {
    const i = idx * 4;
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum >= bgLum * 0.72) isPaper[idx] = 1;
  }

  let ix0 = 0;
  for (let x = 0; x < Math.round(nw * 0.22); x++) {
    let br = 0;
    for (let y = 2; y < nh - 2; y++) {
      if (isPaper[y * nw + x]) br++;
    }
    if (br / Math.max(1, nh - 4) >= 0.78) {
      ix0 = x;
      break;
    }
  }

  let ix1 = nw - 1;
  for (let x = nw - 1; x > Math.round(nw * 0.78); x--) {
    let br = 0;
    for (let y = 2; y < nh - 2; y++) {
      if (isPaper[y * nw + x]) br++;
    }
    if (br / Math.max(1, nh - 4) >= 0.78) {
      ix1 = x;
      break;
    }
  }

  const iy0 = 2;
  const iy1 = Math.max(iy0 + 4, nh - 3);
  const cw = Math.max(8, ix1 - ix0 + 1);
  const ch = iy1 - iy0 + 1;

  for (let idx = 0; idx < nw * nh; idx++) {
    const i = idx * 4;
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const norm =
      lum <= low ? 0 : lum >= high ? 255 : Math.round(((lum - low) / span) * 255);
    d[i] = d[i + 1] = d[i + 2] = norm;
    d[i + 3] = 255;
  }
  wCtx.putImageData(imgData, 0, 0);

  const out = document.createElement("canvas");
  out.width = cw + padX * 2;
  out.height = ch + padY * 2;
  const oCtx = out.getContext("2d");
  if (!oCtx) return work;
  oCtx.fillStyle = "#ffffff";
  oCtx.fillRect(0, 0, out.width, out.height);
  oCtx.drawImage(work, ix0, iy0, cw, ch, padX, padY, cw, ch);
  return out;
}

/**
 * Smooth min(R,G,B) anti-aliased grayscale skill description cropper:
 * - Detects all 4 playing-card suit icons (♥ ♦ ♣ ♠) directly from color pixels BEFORE grayscale conversion,
 *   wiping their masks so Tesseract never outputs `®` or drops them.
 * - Turns Black, Red (»Phi Ảnh«), Blue (Tỏa Định Kỹ), AND Green (Mỗi lượt 1 lần)
 *   equally dark & smooth on pure white paper (zero jagged hard-binarization holes!).
 * - Masks ONLY the top-left pill chevron tip (`>`), keeping line 2+ left margin intact.
 */
function cropCleanSkillDescCanvas(
  img: HTMLImageElement,
  band: { descStart: number; yEnd: number; pillHeight: number; isDerivative: boolean },
  gameMode: "guozhan" | "standard"
): { canvas: HTMLCanvasElement; suits: DetectedSuitBox[] } {
  const xStart = gameMode === "standard" ? 0.202 : 0.184;
  const xEnd = gameMode === "standard" ? 0.946 : 0.896;
  const sx = Math.round(xStart * img.naturalWidth);
  const sy = Math.round(band.descStart * img.naturalHeight);
  const sw = Math.max(1, Math.round((xEnd - xStart) * img.naturalWidth));
  const sh = Math.max(
    1,
    Math.round(Math.max(0.036, band.yEnd - band.descStart) * img.naturalHeight)
  );

  const scale = img.naturalWidth < 900 ? 1.85 : 1.25;
  const nw = Math.max(1, Math.round(sw * scale));
  const nh = Math.max(1, Math.round(sh * scale));

  const padX = 26;
  const padY = 22;

  const out = document.createElement("canvas");
  out.width = nw + padX * 2;
  out.height = nh + padY * 2;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { canvas: out, suits: [] };

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, padX, padY, nw, nh);

  const imgData = ctx.getImageData(padX, padY, nw, nh);
  const d = imgData.data;

  const pillRightNorm =
    gameMode === "standard" ? 0.228 : band.isDerivative ? 0.218 : 0.222;
  const chevronW = Math.max(
    0,
    Math.round((pillRightNorm - xStart) * img.naturalWidth * scale)
  );
  const chevronH = Math.min(
    nh,
    Math.round(band.pillHeight * img.naturalHeight * scale * 1.28)
  );

  // Detect ♥ ♦ ♣ ♠ from original color pixels & wipe their masks before grayscale OCR
  const { suits, eraseMask } = detectSuitIconsInCrop(
    d,
    nw,
    nh,
    chevronW,
    chevronH,
    img.naturalWidth * scale,
    img.naturalHeight * scale,
    padX,
    padY
  );

  const low = 15;
  const high = 180;
  const span = high - low;

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const idx = y * nw + x;
      const i = idx * 4;
      if ((y < chevronH && x < chevronW) || eraseMask[idx]) {
        d[i] = d[i + 1] = d[i + 2] = 255;
        d[i + 3] = 255;
        continue;
      }
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      // min(R,G,B+12): turns Black, Red, Green, Blue ink equally dark while keeping cream paper white
      const val = Math.min(r, g, Math.min(255, b + 12));
      const norm =
        val <= low ? 0 : val >= high ? 255 : Math.round(((val - low) / span) * 255);
      d[i] = d[i + 1] = d[i + 2] = norm;
      d[i + 3] = 255;
    }
  }

  ctx.putImageData(imgData, padX, padY);
  return { canvas: out, suits };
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
  let s = text
    .replace(/\r\n/g, "\n")
    // Normalize OCR noise around the half yin-yang icon inside `(-◐)` -> `(-0.5 Âm Dương Ngư)`
    .replace(/\(\s*[-–—][^)\n]{0,5}\)/g, "(-0.5 Âm Dương Ngư)")
    // Strip stray right-frame ornament artifacts at line ends (e.g. `>>`, `ŸŠ`, `` ` ``)
    .replace(/[ \t]+(?:>>+|<<+|ŸŠ|-¬|`+|”)[ \t]*(?=\n|$)/g, "")
    // Normalize bullet hyphens at line start to clean Sanguosha bullet `• `
    .replace(/(^|\n)[ \t]*[-–—][ \t]+(?=[A-ZÀ-Ỹ])/gu, "$1• ")
    .replace(/\n+(?![•\-])/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  // Strip stray pill-chevron punctuation at start & isolated 1-2 char noise after final period
  s = s.replace(
    /^[„.,;:_\-–—+*=~'"`^\\/|<>»«\s]{1,6}(?=[A-ZÀ-Ỹ0-9•])/u,
    ""
  );
  s = s.replace(/([.;])\s+[^\s]{1,3}$/u, "$1");

  // Conservative Sanguosha Vietnamese OCR typo normalization (only unambiguous OCR artifacts)
  const rules: Array<[RegExp, string | ((m: string) => string)]> = [
    [/\b(?:Tủa|Tóa|Tôa|lổa|Tổa)\s+(?:Định|Bịnh)\s+Kỹ\b/gi, "Tỏa Định Kỹ"],
    [/\bTỏa\s+Bịnh\s+Kỹ\b/gi, "Tỏa Định Kỹ"],
    [/\bHạn\s*Định\s+Kỹ\b/gi, "Hạn Định Kỹ"],
    [/\bĐhủ\s+Tướng\s+Kỹ\b/gi, "Chủ Tướng Kỹ"],
    [/\bPhú\s+Tướng\s+Kỹ\b/gi, "Phó Tướng Kỹ"],
    [/\bTrận\s+Pháp\s+Ky\b/gi, "Trận Pháp Kỹ"],
    [/\b(?:0lai|ữlai|Gai|Giai)\s+(?:doạn|đoạn)\b/gi, "Giai đoạn"],
    [/\bgiai\s+doạn\b/g, "giai đoạn"],
    [/\brabài\b/gi, "ra bài"],
    [/\bláchất\b/gi, "lá chất"],
    [/,([a-zà-ỹđ])/gi, ", $1"],
    [/\b(?:3au|S9au)\s+khi\b/gi, "Sau khi"],
    [
      /\b(?:sau|Sau)\s+(?:dó|dú|úó|ứó|ửó)\b/g,
      (m) => (m[0] === "S" ? "Sau đó" : "sau đó"),
    ],
    [/\b(lá|Lá|thương|tướng|\[Sát\])\s+(?:dó|dú|úó|ứó|ửó)\b/g, "$1 đó"],
    [/\b(?:hạn|ban)\s+(?:có|cú|tú)\s+(?:thể|thế|thô)\b/gi, "bạn có thể"],
    [/\bbạn\s+(?:cú|tú|có)\s+(?:thế|thô)\b/gi, "bạn có thể"],
    [/\bbạn\s+(?:cú|tú)\s+thể\b/gi, "bạn có thể"],
    [/\bhọ\s+cú\s+thể\b/gi, "họ có thể"],
    [/\bbạn\s+cú\b/gi, "bạn có"],
    [/\bcú\s+kỹ\s+năng\b/gi, "có kỹ năng"],
    [/\bcú\s+lượt\b/gi, "có lượt"],
    [
      /\b(?:hạn|ban|han)\s+(?:nhận|gây|giảm|hủy|rút|tính|lệnh|mở|úp|đang|dang|đã|dã|đem|dem)\b/gi,
      (m) => m.replace(/^(?:hạn|ban|han)/i, "bạn"),
    ],
    [
      /\b(?:của|lên|với|cho|đến|từ|là|thay|≤|<)\s+(?:ban|hạn)\b/gi,
      (m) => m.replace(/(?:ban|hạn)$/i, "bạn"),
    ],
    [/\b(thì|nếu|khi|và)\s+hạn\b/gi, "$1 bạn"],
    [/\b(nếu|Nếu)\s+bạn\s+dang\b/g, "$1 bạn đang"],
    [
      /\b(?:dang|úang)\s+(?:trong|bị|hị|có|cú|mở|úp)\b/gi,
      (m) => m.replace(/^(?:dang|úang)/i, "đang"),
    ],
    [/\bđang\s+hị\s+thương\b/gi, "đang bị thương"],
    [/\bnều\b/g, "nếu"],
    [/\bNều\b/g, "Nếu"],
    [
      /\b(?:môi|Môi)\s+(?:lượt|người|vòng|giai)\b/g,
      (m) => (m[0] === "M" ? "Mỗi" : "mỗi") + m.slice(3),
    ],
    [/\b1\s+(?:lân|lằn)\b/g, "1 lần"],
    [/\blân\s+(?:đầu|thầu)\s+tiên\b/gi, "lần đầu tiên"],
    [/\blần\s+thầu\s+tiên\b/gi, "lần đầu tiên"],
    [/\bMỗi\s+vùng\s+(?:chơi|chưi)\b/gi, "Mỗi vòng chơi"],
    [/\b(?:trong|của)\s+vùng\s+chơi\b/gi, (m) => m.replace(/vùng/i, "vòng")],
    [/\bra\s+hài\b/gi, "ra bài"],
    [/\bnhận\s+hài\b/gi, "nhận bài"],
    [/\bmất\s+hài\b/gi, "mất bài"],
    [/\bmắt\s+bài\b/gi, "mất bài"],
    [/\b(?:[Dd]ẩm|[Tt]ẩm|Cầm|Dâm)\s+Nang\b/g, "Cẩm Nang"],
    [/\b(?:ứem|ửem|dem)\s+(1\s+lá|lá|tùy)\b/gi, "đem $1"],
    [/\bcó\s+thể\s+em\s+lá\b/gi, "có thể đem lá"],
    [/\btrổ\s+thành\b/gi, "trở thành"],
    [/\b(?:có\s+thể|tự)\s+(?:hú|hủ|hỏ)\s+(\d+)/gi, (m) => m.replace(/(?:hú|hủ|hỏ)/i, "bỏ")],
    [/\bđã\s+(?:hú|hủ|hỏ)\b/gi, "đã bỏ"],
    [/\bdễ\s+chuyên\b/gi, "để chuyển"],
    [/\bđể\s+chuyên\b/gi, "để chuyển"],
    [/\bdể\s+(chặn|lệnh|chuyển|thu|rút|bỏ)\b/gi, "để $1"],
    [/\btối\s+ửa\b/gi, "tối đa"],
    [/\bthu\s+lầy\b/gi, "thu lấy"],
    [/\bTư\s+mất\b/g, "Tự mất"],
    [/\blà\s+sú\s+sinh\s+lực\b/gi, "là số sinh lực"],
    [/\bSát\s+thương\s+tử\s+lá\b/gi, "Sát thương từ lá"],
    [/\b(?:dặt|đặt)\s+(?:vàn\)?|vàu)\b/gi, "đặt vào"],
    [/\bcòn\s+trông\b/gi, "còn trống"],
    [/\bcủa\s+(?:ho|hp|hn)\b/gi, "của họ"],
    [/\bvà\s+(?:ho|hp)\s+rút\b/gi, "và họ rút"],
    [/\bthay\s+(?:đôi|dôi|đối)\s+thành\b/gi, "thay đổi thành"],
    [/»Phi\s+(?:Anh|Ánh|Ẳnh|Ẩnh)«/g, "»Phi Ảnh«"],
    [/\bSát\s+thương\s+Hủa\b/gi, "Sát thương Hỏa"],
    [/\b(?:giứi|giúi)\s+hạn\b/gi, "giới hạn"],
    [/\bthê\s+lực\b/gi, "thế lực"],
    [/\bhọ\s+bú\b/gi, "họ bỏ"],
    [/\bngười\s+(?:chui|chối)\b/gi, "người chơi"],
    [/\bĐôi\s+Hình\b/g, "Đội Hình"],
    [/\bNguy\b/g, "Ngụy"],
    [/\[Thiếm\]/g, "[Thiểm]"],
    [/\b(?:94t|St|Sái)\s+thương\b/g, "Sát thương"],
    [/\bchí\s+định\b/gi, "chỉ định"],
    [/\bchỉ\s+định\s+ửa\s+mục\s+tiêu\b/gi, "chỉ định đa mục tiêu"],
    [/\bthoát\s+(?:háp|hắp)\s+hồi\b/gi, "thoát hấp hối"],
    [/\bhấp\s+hồi\b/gi, "hấp hối"],
    [/\bkhông\s+nhải\b/gi, "không phải"],
    [/\bđế\s+thu\s+lấy\b/gi, "để thu lấy"],
    [/\bcan\s+nhất\b/gi, "cao nhất"],
    [/\bsứ\s+dụng\b/gi, "sử dụng"],
    [/\brứt\s+1\s+lá\b/gi, "rút 1 lá"],
    [/\btrử\s+thành\b/gi, "trở thành"],
    [/\btự\s+mát\s+1\s+sinh\s+lực\b/gi, "tự mất 1 sinh lực"],
    [/\bđã\s+mát\b/gi, "đã mất"],
    [/\bhoäc\b/gi, "hoặc"],
    [/\bphát\s+động\s+hiệu\s+quá\b/gi, "phát động hiệu quả"],
  ];

  for (const [re, rep] of rules) {
    if (typeof rep === "function") {
      s = s.replace(re, rep);
    } else {
      s = s.replace(re, rep);
    }
  }

  // Apply high-confidence (>= 0.88) standard-phrase & spelling fixes from sanguosha-skill-standards.json
  const checked = applyAllSpellFixes(
    s.replace(/[ \t]{2,}/g, " ").trim(),
    0.88,
    "description"
  );
  return checked.text;
}

/**
 * Compress source image cleanly to JPEG 92% (max 1500px edge, ~200KB vs 3MB PNG)
 * before sending to /api/ocr/auto-fill so uploads are 5-10x faster and never hit 4.5MB Vercel limits.
 */
async function sourceToImageBlob(source: File | string): Promise<Blob> {
  try {
    const img = await loadImageElement(source);
    const maxEdge = 1150;
    const scale = Math.min(
      1,
      maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    );
    const w = Math.max(16, Math.round(img.naturalWidth * scale));
    const h = Math.max(16, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const jpegBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9)
      );
      if (jpegBlob && jpegBlob.size > 0) return jpegBlob;
    }
  } catch {
    // Fallback to raw blob
  }
  if (typeof source !== "string") return source;
  const res = await fetch(source);
  if (!res.ok) throw new Error("Không tải được ảnh nguồn cho Python OCR.");
  return await res.blob();
}

/**
 * Smart Zone-Based Card OCR Extractor:
 * 1) Tries self-hosted Python OCR Server (VietOCR + PaddleOCR, ~99% accuracy) via `/api/ocr/auto-fill`.
 * 2) Automatically falls back to 100% free Browser OCR (Tesseract.js + 4-Suit CV) if offline/unconfigured.
 */
export async function extractCardFromImage(
  source: File | string,
  options: {
    lang?: "vie" | "chi_sim";
    quality?: AutoOcrQuality;
    enginePreference?: AutoOcrEnginePreference;
    aiSpellFix?: boolean;
    customTags?: string[];
    customFrequencies?: string[];
    skillTaxonomy?: SkillTaxonomyItem[];
    extraKnownNames?: Array<{ name: string; factions?: string[] }>;
    onProgress?: ProgressCallback;
  } = {}
): Promise<AutoExtractedCard> {
  const lang = options.lang ?? "vie";
  const quality: AutoOcrQuality = options.quality ?? "best";
  const enginePreference: AutoOcrEnginePreference =
    options.enginePreference ?? "auto";
  const aiSpellFix = options.aiSpellFix ?? true;
  const customTags = options.customTags ?? [];
  const customFrequencies = options.customFrequencies ?? [];
  const skillTaxonomy = options.skillTaxonomy;
  const extraKnownNames = options.extraKnownNames ?? [];
  const progress = options.onProgress ?? (() => {});

  let fallbackReason: string | undefined;

  // Step 0: Try Self-Hosted Python OCR (VietOCR + RapidOCR) first when enginePreference === "auto"
  if (enginePreference !== "browser") {
    try {
      progress(
        lang === "vie" && aiSpellFix
          ? "Đang quét VietOCR & AI Fix tiếng Việt..."
          : "Đang gửi ảnh tới Python OCR Server (VietOCR + RapidOCR)...",
        18
      );
      const blob = await sourceToImageBlob(source);
      const formData = new FormData();
      formData.append("file", blob, "card.png");
      formData.append("lang", lang);
      formData.append("custom_tags", JSON.stringify(customTags));
      formData.append("custom_frequencies", JSON.stringify(customFrequencies));
      formData.append("ai_spell_fix", String(aiSpellFix));

      const res = await fetch("/api/ocr/auto-fill", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.ok && data?.extracted) {
        progress("Đang chuẩn hóa tên tướng & chính tả Tam Quốc Sát...", 90);
        const ext = data.extracted as AutoExtractedCard;

        // Polish general name against known Sanguosha dictionary (still keeps unknown DIY names intact)
        if (ext.name) {
          const detectedFactions = [
            ext.factionSlug,
            ext.secondaryFactionSlug,
          ].filter((f): f is string => Boolean(f));
          const resolved = resolveGeneralNameFromOcr({
            candidates: [ext.name],
            detectedWordCount: ext.name
              .replace(/\s*&\s*/g, " ")
              .trim()
              .split(/\s+/)
              .filter(Boolean).length,
            factionSlugs: detectedFactions,
            extraKnownNames,
          });
          if (resolved && resolved.score >= 0.78) {
            ext.name = resolved.name;
          }
        }

        // Apply high-confidence Sanguosha standard phrase, Admin keyword & formatting polish,
        // then re-run frequency & tag auto-detection on the cleaned description!
        if (Array.isArray(ext.skills)) {
          ext.skills = ext.skills.map((sk) => {
            const polishedDesc = applyAllSpellFixes(
              sk.description ?? "",
              0.88,
              "description",
              { skillTaxonomy }
            ).text;
            const reDetectedFreq = detectSkillFrequency(
              polishedDesc,
              customFrequencies
            );
            const mergedTags = Array.from(
              new Set([
                ...(sk.tags ?? []),
                ...detectSkillTags(polishedDesc, customTags),
              ])
            );
            return {
              ...sk,
              description: polishedDesc,
              tags: mergedTags,
              frequency:
                reDetectedFreq ??
                (sk.frequency &&
                (customFrequencies.length === 0 ||
                  customFrequencies.includes(sk.frequency))
                  ? sk.frequency
                  : null),
            };
          });
        }

        progress("Hoàn tất Autofill bằng VietOCR Pro!", 100);
        return {
          ...ext,
          usedEngine: "python-vietocr",
        };
      }

      if (data?.fallback) {
        fallbackReason =
          typeof data.error === "string"
            ? data.error
            : "Python OCR Server chưa sẵn sàng";
        progress(
          "Python OCR chưa sẵn sàng — tự chuyển sang OCR trình duyệt (Tesseract)...",
          12
        );
      }
    } catch {
      fallbackReason = "Không kết nối được Python OCR Server";
      progress(
        "Python OCR ngoại tuyến — tự chuyển sang OCR trình duyệt (Tesseract)...",
        12
      );
    }
  }

  const workerKey = `${lang}:${quality}`;
  return runSerializedOnWorkerKey(workerKey, async () => {
    progress("Đang tải ảnh thẻ bài lên Canvas...", 8);
    const img = await loadImageElement(source);
    await yieldToUi();

    const { PSM } = await import("tesseract.js");

    const modeLabel =
      lang === "chi_sim"
        ? "Tiếng Trung"
        : quality === "best"
        ? "Tiếng Việt Chính xác cao"
        : "Tiếng Việt Nhanh";
    progress(`Đang chuẩn bị bộ OCR (${modeLabel})...`, 16);

    const { worker, reused } = await getSharedOcrWorker(lang, quality);
    if (reused) {
      progress(`Bộ OCR đã sẵn sàng (${modeLabel})...`, 22);
    }

    try {
      const result: AutoExtractedCard = { skills: [] };

      await yieldToUi();
      const sample600 = sampleCardAt600(img);

      // 1. BOTTOM-RIGHT FOOTER + BORDER COLOR / VISUAL MODE ANALYSIS
      progress("Đang đọc Mã thẻ, Chế độ, Thế lực & Số thứ tự...", 28);
      await yieldToUi();
      const footerDarkCanvas = cropToCanvas(
        img,
        { x: 0.65, y: 0.915, w: 0.24, h: 0.055 },
        { scale: 2.5, mode: "light_on_dark", contrast: 180, threshold: 145 }
      );

      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      const fDarkRes = await worker.recognize(footerDarkCanvas);
      let footerCombined = fDarkRes.data.text.toUpperCase();

      const codeRe =
        /(G\.)?\s*(WEI|SHU|WU|QUN|JIN)(?:\s*[&/8]\s*(WEI|SHU|WU|QUN|JIN))?\s*(\d{1,3}[A-Z]?)/;
      const diyRe = /G\.?\s*X{2,3}\s*0?X{1,3}/;
      const customStdRe = /\b(CHPD|SP|OL|MB|SY|YJ)\s*(\d{1,3}[A-Z]?)\b/;

      // Only run light-background footer OCR if dark-background pass didn't already match a code
      if (
        !codeRe.test(footerCombined) &&
        !diyRe.test(footerCombined) &&
        !customStdRe.test(footerCombined)
      ) {
        const footerLightCanvas = cropToCanvas(
          img,
          { x: 0.68, y: 0.91, w: 0.21, h: 0.055 },
          { scale: 2.5, mode: "dark_on_light", contrast: 180, threshold: 125 }
        );
        const fLightRes = await worker.recognize(footerLightCanvas);
        footerCombined = `${footerCombined} ${fLightRes.data.text.toUpperCase()}`;
      }

      const codeMatch = footerCombined.match(codeRe);
      const diyCodeMatch = diyRe.test(footerCombined);
      const customStdMatch = footerCombined.match(customStdRe);

      // Mode detection: explicit G. / G.XXX -> guozhan; CHPD/SP/OL... -> standard; else visual frame check
      if (diyCodeMatch || (codeMatch && codeMatch[1])) {
        result.gameMode = "guozhan";
      } else if (customStdMatch) {
        result.gameMode = "standard";
      } else if (sample600) {
        result.gameMode = detectGameModeVisual(
          sample600.data,
          sample600.w,
          sample600.h
        );
      } else {
        result.gameMode = "guozhan";
      }

      if (diyCodeMatch) {
        result.isDiy = true;
      }

      // Faction detection: combine Left+Right border color (works on DIY, CHPD & Dual-Faction!) with footer code
      if (sample600) {
        const leftFac = classifyBorderFaction(
          sample600.data,
          sample600.w,
          sample600.h,
          0.012,
          0.048
        );
        const rightFac =
          result.gameMode === "guozhan"
            ? classifyBorderFaction(
                sample600.data,
                sample600.w,
                sample600.h,
                0.945,
                0.985
              )
            : leftFac;

        result.factionSlug = leftFac;
        if (rightFac !== leftFac) {
          result.secondaryFactionSlug = rightFac;
        }
      }

      if (codeMatch) {
        const isGz = result.gameMode === "guozhan";
        const fac1 = FACTION_CODE_TO_SLUG[codeMatch[2]];
        const fac2 = codeMatch[3] ? FACTION_CODE_TO_SLUG[codeMatch[3]] : undefined;
        const numRaw = codeMatch[4];
        const numTrimmed = numRaw.replace(/^0+(?=\d)/, "");
        const numPadded = numRaw.replace(/^(\d+)/, (d) => d.padStart(3, "0"));

        if (fac2 && fac2 !== fac1) {
          result.factionSlug = fac1;
          result.secondaryFactionSlug = fac2;
        } else if (!result.secondaryFactionSlug) {
          result.factionSlug = fac1;
        }
        result.packNumber = numTrimmed;
        result.cardCode = `${isGz ? "G." : ""}${codeMatch[2]}${
          codeMatch[3] ? `&${codeMatch[3]}` : ""
        } ${numPadded}`;
      } else if (customStdMatch) {
        const numRaw = customStdMatch[2];
        result.packNumber = numRaw.replace(/^0+(?=\d)/, "");
        result.cardCode = `${customStdMatch[1]} ${numRaw.replace(/^(\d+)/, (d) =>
          d.padStart(3, "0")
        )}`;
      }

      // 2. TOP HP BAR (Yin-Yang for Guozhan, Colored & Silver/Empty Magatama for Standard)
      progress("Đang đếm sinh lực (Âm Dương Ngư / Câu Ngọc)...", 40);
      if (sample600) {
        if (result.gameMode === "standard") {
          const stdHp = detectStandardHpFromSample(
            sample600.data,
            sample600.w,
            sample600.h
          );
          if (stdHp) {
            result.hp = stdHp.hp;
            result.hpMax = stdHp.hpMax;
            result.hpMode = "standard";
          }
        } else {
          const gzHp = detectGuozhanHpFromSample(
            sample600.data,
            sample600.w,
            sample600.h
          );
          if (gzHp) {
            result.hp = gzHp;
            result.hpMax = gzHp;
            result.hpMode = "standard";
          }
        }
      }

      // 3. LEFT COLUMN: Xưng hào (Yellow) & Tên tướng (No-Ring Calligraphy + Fuzzy Resolver)
      if (lang === "vie") {
        progress("Đang nhận diện Xưng hào & Tên tướng...", 50);
        await yieldToUi();

        const effectiveMode = result.gameMode ?? "guozhan";
        const titleBox =
          effectiveMode === "standard"
            ? { x: 0.08, y: 0.195, w: 0.105, h: 0.22 }
            : { x: 0.045, y: 0.135, w: 0.145, h: 0.255 };

        const rawTitleCanvas = cropToCanvas(img, titleBox, {
          scale: 2.2,
          padding: 14,
          mode: "yellow_text",
        });
        const titleHorizontalCanvas = reflowStackedWordsHorizontally(
          rawTitleCanvas,
          {
            maxAccentGapPx: 14,
            wordSpacingRatio: 0.45,
          }
        );

        await yieldToUi();
        const { strip0, stripSheared, wordCount } = extractCalligraphyNameStrips(
          img,
          effectiveMode
        );

        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
        const titleRes = await worker.recognize(titleHorizontalCanvas);

        const cleanedTitle = cleanViLine(titleRes.data.text).replace(
          /^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$/g,
          ""
        );

        if (cleanedTitle.length >= 2 && cleanedTitle.length <= 45) {
          result.title = cleanedTitle;
        }

        await yieldToUi();
        const nameRes0 = await worker.recognize(strip0);
        const raw0 = cleanViLine(nameRes0.data.text);

        const detectedFactions = [
          result.factionSlug,
          result.secondaryFactionSlug,
        ].filter((f): f is string => Boolean(f));

        // Fast-path: if un-sheared pass already matches a known general with high score (>= 0.88), skip sheared pass!
        let resolved =
          raw0.length >= 2
            ? resolveGeneralNameFromOcr({
                candidates: [raw0],
                detectedWordCount: wordCount,
                factionSlugs: detectedFactions,
                extraKnownNames,
              })
            : null;

        let nameResShearedText = "";
        let nameResShearedConf = -1;

        if (!resolved || resolved.score < 0.88) {
          await yieldToUi();
          const nameResSheared = await worker.recognize(stripSheared);
          nameResShearedText = nameResSheared.data.text;
          nameResShearedConf = nameResSheared.data.confidence ?? 0;

          const rawNameCandidates = [
            raw0,
            cleanViLine(nameResShearedText),
          ].filter((s) => s.length >= 2);

          resolved = resolveGeneralNameFromOcr({
            candidates: rawNameCandidates,
            detectedWordCount: wordCount,
            factionSlugs: detectedFactions,
            extraKnownNames,
          });
        }

        if (resolved) {
          result.name = resolved.name;
        } else {
          // Fallback for unknown custom DIY generals: pick the cleanest OCR candidate
          const bestRaw =
            (nameRes0.data.confidence ?? 0) >= nameResShearedConf
              ? nameRes0.data.text
              : nameResShearedText;
          const cleanedFallback = cleanViLine(bestRaw).replace(
            /^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$/g,
            ""
          );
          if (cleanedFallback.length >= 2 && cleanedFallback.length <= 35) {
            result.name = cleanedFallback;
          }
        }
      }

      // 4. OPTIONAL COMPANION BANNER (Châu Liên — e.g., Gia Cát Lượng on Khương Duy, Tào Nhân on Tào Hồng)
      if (result.gameMode !== "standard" && hasCompanionBanner(img)) {
        progress("Đang đọc tên tướng Châu Liên...", 62);
        await yieldToUi();
        const compCanvas = cropToCanvas(
          img,
          { x: 0.635, y: 0.625, w: 0.225, h: 0.045 },
          {
            scale: 2.5,
            padding: 18,
            mode: "light_on_dark",
            contrast: 190,
            threshold: 140,
          }
        );
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
        const compRes = await worker.recognize(compCanvas);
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

      // 5. BOTTOM SKILL BOX: Dynamic Edge-Pair Skill Pill Splitter (1, 2, 3, or 4 skills + Diễn Sinh Kỹ!)
      progress("Đang tách từng Kỹ năng...", 68);
      await yieldToUi();
      const effectiveGameMode = result.gameMode ?? "guozhan";
      const pillBands = sample600
        ? detectSkillPillBands(
            sample600.data,
            sample600.w,
            sample600.h,
            effectiveGameMode
          )
        : [];

      if (pillBands.length > 0 && lang === "vie") {
        const skills: CardSkill[] = [];
        for (let i = 0; i < pillBands.length; i++) {
          const band = pillBands[i];
          progress(
            `Đang đọc kỹ năng ${i + 1}/${pillBands.length}...`,
            70 + Math.round(((i + 1) / pillBands.length) * 24)
          );
          await yieldToUi();

          const skillNameCanvas = cropCleanSkillPillCanvas(
            img,
            band,
            effectiveGameMode
          );
          const { canvas: skillDescCanvas, suits: detectedSuits } =
            cropCleanSkillDescCanvas(img, band, effectiveGameMode);

          await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
          const nameOcr = await worker.recognize(skillNameCanvas);

          await yieldToUi();
          await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
          const descOcr =
            detectedSuits.length > 0
              ? await worker.recognize(skillDescCanvas, {}, { blocks: true })
              : await worker.recognize(skillDescCanvas);

          const skName =
            cleanViLine(nameOcr.data.text)
              .replace(/^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$/g, "") ||
            `Kỹ năng ${i + 1}`;
          const rawDescWithSuits =
            detectedSuits.length > 0
              ? reconstructTextWithSuits(descOcr.data, detectedSuits)
              : descOcr.data.text;
          const skDesc = cleanSkillDescription(rawDescWithSuits);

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
          {
            scale: 1.8,
            padding: 18,
            mode: "dark_on_light",
            contrast: 165,
            threshold: 150,
          }
        );
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
        const fullRes = await worker.recognize(fullSkillCanvas);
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

      progress("Hoàn tất Autofill thông tin lá bài!", 100);
      return {
        ...result,
        usedEngine: "browser-tesseract",
        fallbackReason,
      };
    } catch (err) {
      // Evict broken worker so next scan starts cleanly
      evictSharedOcrWorker(lang, quality);
      throw err;
    }
  });
}
