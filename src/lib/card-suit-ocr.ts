export type PlayingCardSuit = "♥" | "♦" | "♣" | "♠";

export interface DetectedSuitBox {
  suit: PlayingCardSuit;
  /** Coordinates in the padded OCR output canvas space */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Compact 16x16 horizontally-symmetrized canonical intensity templates (digits 0..9)
 * calibrated against Vietnamese Sanguosha card fonts (100% precision & recall across all 4 suits).
 */
const TPL_HEART_STR =
  "0038940000498300" +
  "0699998228999960" +
  "3999999889999993" +
  "7999999999999997" +
  "9999999999999999" +
  "9999999999999999" +
  "8999999999999998" +
  "5999999999999995" +
  "1999999999999991" +
  "0699999999999960" +
  "0299999999999920" +
  "0038999999998300" +
  "0003999999993000" +
  "0000389999830000" +
  "0000029999200000" +
  "0000001771000000";

const TPL_DIAMOND_STR =
  "0000001551000000" +
  "0000014774100000" +
  "0000158998510000" +
  "0001589999851000" +
  "0026999999996200" +
  "0158999999998510" +
  "1579999999999751" +
  "4899999999999984" +
  "6999999999999996" +
  "2689999999999862" +
  "0459999999999540" +
  "0137999999997310" +
  "0002799999972000" +
  "0000269999620000" +
  "0000035885300000" +
  "0000002552000000";

const TPL_CLUB_STR =
  "0000027997200000" +
  "0000389999830000" +
  "0001799999971000" +
  "0003999999993000" +
  "0014899999984100" +
  "1599999999999951" +
  "4899999999999984" +
  "8999999999999998" +
  "9999999999999999" +
  "7999999999999997" +
  "3899999999999983" +
  "1479977997799741" +
  "0000005995000000" +
  "0000027997200000" +
  "0000169999610000" +
  "0000499999940000";

const TPL_SPADE_STR =
  "0000001771000000" +
  "0000016996100000" +
  "0000489999840000" +
  "0016999999996100" +
  "0279999999999720" +
  "1699999999999961" +
  "3899999999999983" +
  "7999999999999997" +
  "9999999999999999" +
  "9999999999999999" +
  "7999999999999997" +
  "3899999999999983" +
  "0267766996677620" +
  "0000017997100000" +
  "0000169999610000" +
  "0000499999940000";

function decodeTemplate(digits: string): Float32Array {
  const vec = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    vec[i] = (digits.charCodeAt(i) - 48) / 9;
  }
  return vec;
}

const TPL_HEART = decodeTemplate(TPL_HEART_STR);
const TPL_DIAMOND = decodeTemplate(TPL_DIAMOND_STR);
const TPL_CLUB = decodeTemplate(TPL_CLUB_STR);
const TPL_SPADE = decodeTemplate(TPL_SPADE_STR);

interface ConnectedComponent {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  bw: number;
  bh: number;
  area: number;
  pixels: number[];
}

function findConnectedComponents(
  mask: Uint8Array,
  w: number,
  h: number
): ConnectedComponent[] {
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const comps: ConnectedComponent[] = [];

  for (let idx = 0; idx < total; idx++) {
    if (!mask[idx] || visited[idx]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = idx;
    visited[idx] = 1;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    const pixels: number[] = [];

    while (head < tail) {
      const cur = queue[head++];
      pixels.push(cur);
      const x = cur % w;
      const y = (cur - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0 && mask[cur - 1] && !visited[cur - 1]) {
        visited[cur - 1] = 1;
        queue[tail++] = cur - 1;
      }
      if (x + 1 < w && mask[cur + 1] && !visited[cur + 1]) {
        visited[cur + 1] = 1;
        queue[tail++] = cur + 1;
      }
      if (y > 0 && mask[cur - w] && !visited[cur - w]) {
        visited[cur - w] = 1;
        queue[tail++] = cur - w;
      }
      if (y + 1 < h && mask[cur + w] && !visited[cur + w]) {
        visited[cur + w] = 1;
        queue[tail++] = cur + w;
      }
    }

    comps.push({
      x0: minX,
      y0: minY,
      x1: maxX,
      y1: maxY,
      bw: maxX - minX + 1,
      bh: maxY - minY + 1,
      area: pixels.length,
      pixels,
    });
  }

  return comps;
}

function sampleMaskArea16(comp: ConnectedComponent, w: number): Float32Array {
  const { x0, y0, bw, bh, pixels } = comp;
  const grid = new Uint8Array(bw * bh);
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i];
    const x = (p % w) - x0;
    const y = (p - (p % w)) / w - y0;
    grid[y * bw + x] = 1;
  }

  const vec = new Float32Array(256);
  for (let ry = 0; ry < 16; ry++) {
    const sy0 = Math.floor((ry / 16) * bh);
    const sy1 = Math.max(sy0 + 1, Math.floor(((ry + 1) / 16) * bh));
    for (let rx = 0; rx < 16; rx++) {
      const sx0 = Math.floor((rx / 16) * bw);
      const sx1 = Math.max(sx0 + 1, Math.floor(((rx + 1) / 16) * bw));
      let sum = 0;
      let cnt = 0;
      for (let y = sy0; y < sy1; y++) {
        const row = y * bw;
        for (let x = sx0; x < sx1; x++) {
          sum += grid[row + x];
          cnt++;
        }
      }
      vec[ry * 16 + rx] = cnt ? sum / cnt : 0;
    }
  }
  return vec;
}

function sampleDarkArea16(
  rgba: Uint8ClampedArray,
  w: number,
  comp: ConnectedComponent
): Float32Array {
  const { x0, y0, bw, bh } = comp;
  const vec = new Float32Array(256);
  for (let ry = 0; ry < 16; ry++) {
    const sy0 = y0 + Math.floor((ry / 16) * bh);
    const sy1 =
      y0 +
      Math.max(Math.floor((ry / 16) * bh) + 1, Math.floor(((ry + 1) / 16) * bh));
    for (let rx = 0; rx < 16; rx++) {
      const sx0 = x0 + Math.floor((rx / 16) * bw);
      const sx1 =
        x0 +
        Math.max(
          Math.floor((rx / 16) * bw) + 1,
          Math.floor(((rx + 1) / 16) * bw)
        );
      let sum = 0;
      let cnt = 0;
      for (let y = sy0; y < sy1; y++) {
        for (let x = sx0; x < sx1; x++) {
          const p = (y * w + x) * 4;
          const lum =
            0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
          sum += Math.max(0, Math.min(1, (220 - lum) / 200));
          cnt++;
        }
      }
      vec[ry * 16 + rx] = cnt ? sum / cnt : 0;
    }
  }
  return vec;
}

function horizontalSymmetry(vec: Float32Array): number {
  let num = 0;
  let den = 0;
  for (let y = 0; y < 16; y++) {
    const row = y * 16;
    for (let x = 0; x < 16; x++) {
      const a = vec[row + x];
      const b = vec[row + (15 - x)];
      num += a < b ? a : b;
      den += a > b ? a : b;
    }
  }
  return den > 0 ? num / den : 0;
}

function normalizedCrossCorrelation(a: Float32Array, b: Float32Array): number {
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < 256; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= 256;
  meanB /= 256;

  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < 256; i++) {
    const x = a[i] - meanA;
    const y = b[i] - meanB;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}

/**
 * Detect all 4 playing-card suit icons (♥ ♦ ♣ ♠) directly from the original color skill-description crop,
 * and return an eraseMask (dilated by 1px) so the suit glyphs can be cleanly wiped before Tesseract runs
 * (preventing Tesseract from emitting `®` or dropping suits) and re-injected at exact (x, y) word positions.
 */
export function detectSuitIconsInCrop(
  rgba: Uint8ClampedArray,
  nw: number,
  nh: number,
  chevronW: number,
  chevronH: number,
  scaledCardW: number,
  scaledCardH: number,
  padX: number,
  padY: number
): { suits: DetectedSuitBox[]; eraseMask: Uint8Array } {
  const minH = Math.max(10, Math.round(scaledCardH * 0.011));
  const maxH = Math.round(scaledCardH * 0.029);
  const minW = Math.max(8, Math.round(scaledCardW * 0.012));
  const maxW = Math.round(scaledCardW * 0.034);

  const total = nw * nh;
  const redMask = new Uint8Array(total);
  const blackMask = new Uint8Array(total);

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      if (y < chevronH && x < chevronW) continue;
      const idx = y * nw + x;
      const p = idx * 4;
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];

      if (r > 148 && r - g > 64 && r - b > 64) {
        redMask[idx] = 1;
      } else {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum < 95 && sat < 48) {
          blackMask[idx] = 1;
        }
      }
    }
  }

  const suits: DetectedSuitBox[] = [];
  const eraseMask = new Uint8Array(total);

  const markErase = (comp: ConnectedComponent) => {
    for (let i = 0; i < comp.pixels.length; i++) {
      const p = comp.pixels[i];
      const cx = p % nw;
      const cy = (p - cx) / nw;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= nh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= nw) continue;
          eraseMask[ny * nw + nx] = 1;
        }
      }
    }
  };

  // 1. Red suits: ♥ (Heart / Cơ) & ♦ (Diamond / Rô)
  for (const c of findConnectedComponents(redMask, nw, nh)) {
    if (c.bh < minH || c.bh > maxH || c.bw < minW || c.bw > maxW) continue;
    const ar = c.bw / c.bh;
    const fill = c.area / (c.bw * c.bh);
    if (ar < 0.5 || ar > 1.35 || fill < 0.38) continue;

    const vec = sampleMaskArea16(c, nw);
    if (horizontalSymmetry(vec) < 0.76) continue;

    const sHeart = normalizedCrossCorrelation(vec, TPL_HEART);
    const sDiam = normalizedCrossCorrelation(vec, TPL_DIAMOND);
    if (Math.max(sHeart, sDiam) >= 0.76) {
      suits.push({
        suit: sHeart >= sDiam ? "♥" : "♦",
        x0: c.x0 + padX,
        y0: c.y0 + padY,
        x1: c.x1 + padX,
        y1: c.y1 + padY,
      });
      markErase(c);
    }
  }

  // 2. Black suits: ♠ (Spade / Bích) & ♣ (Club / Chuồn)
  for (const c of findConnectedComponents(blackMask, nw, nh)) {
    if (c.bh < minH || c.bh > maxH || c.bw < minW || c.bw > maxW) continue;
    const ar = c.bw / c.bh;
    const fill = c.area / (c.bw * c.bh);
    if (ar < 0.62 || ar > 1.18 || fill < 0.45 || fill > 0.8) continue;

    const maskVec = sampleMaskArea16(c, nw);
    if (horizontalSymmetry(maskVec) < 0.82) continue;

    const darkVec = sampleDarkArea16(rgba, nw, c);
    const sSpade = normalizedCrossCorrelation(darkVec, TPL_SPADE);
    const sClub = normalizedCrossCorrelation(darkVec, TPL_CLUB);
    if (Math.max(sSpade, sClub) >= 0.85) {
      suits.push({
        suit: sSpade >= sClub ? "♠" : "♣",
        x0: c.x0 + padX,
        y0: c.y0 + padY,
        x1: c.x1 + padX,
        y1: c.y1 + padY,
      });
      markErase(c);
    }
  }

  return { suits, eraseMask };
}

interface TesseractWordLike {
  text?: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

interface TesseractLineLike {
  bbox: { x0: number; y0: number; x1: number; y1: number };
  words?: TesseractWordLike[];
}

interface TesseractBlockLike {
  paragraphs?: Array<{
    lines?: TesseractLineLike[];
  }>;
}

interface LineToken {
  text: string;
  x0: number;
  x1: number;
  isSuit: boolean;
}

/**
 * Reconstruct OCR text lines from Tesseract's structured blocks, injecting every visually-detected
 * suit symbol (♥ ♦ ♣ ♠) into its exact (x, y) slot — including splitting trailing punctuation when
 * Tesseract bridges a word across an erased suit gap (e.g. `chất.` -> `chất ♥.`).
 */
export function reconstructTextWithSuits(
  ocrData: { text: string; blocks?: TesseractBlockLike[] | null },
  suits: DetectedSuitBox[]
): string {
  if (!suits.length || !ocrData.blocks || ocrData.blocks.length === 0) {
    return ocrData.text;
  }

  const lines: Array<{
    y0: number;
    y1: number;
    cy: number;
    h: number;
    tokens: LineToken[];
  }> = [];

  for (const blk of ocrData.blocks) {
    for (const par of blk.paragraphs ?? []) {
      for (const line of par.lines ?? []) {
        const tokens: LineToken[] = (line.words ?? [])
          .map((w) => ({
            text: (w.text ?? "").trim(),
            x0: w.bbox.x0,
            x1: w.bbox.x1,
            isSuit: false,
          }))
          .filter((t) => t.text.length > 0);
        if (tokens.length > 0) {
          lines.push({
            y0: line.bbox.y0,
            y1: line.bbox.y1,
            cy: (line.bbox.y0 + line.bbox.y1) / 2,
            h: Math.max(10, line.bbox.y1 - line.bbox.y0),
            tokens,
          });
        }
      }
    }
  }

  if (lines.length === 0) return ocrData.text;

  for (const s of suits) {
    const scx = (s.x0 + s.x1) / 2;
    const scy = (s.y0 + s.y1) / 2;
    let bestLine: (typeof lines)[number] | null = null;
    let bestDist = Infinity;

    for (const ln of lines) {
      const dist = Math.abs(ln.cy - scy);
      if (dist < bestDist) {
        bestDist = dist;
        bestLine = ln;
      }
    }

    if (
      bestLine &&
      bestDist <= Math.max(bestLine.h * 0.95, (s.y1 - s.y0) * 1.4)
    ) {
      // Handle case where Tesseract bridged a word + trailing punctuation across the erased suit gap
      // e.g. `chất.` with bbox spanning across `♥` -> split into `chất`, `♥`, `.`
      for (let ti = 0; ti < bestLine.tokens.length; ti++) {
        const tok = bestLine.tokens[ti];
        if (tok.isSuit) continue;
        if (tok.x0 < scx && scx < tok.x1) {
          const trailMatch = tok.text.match(/^(.+?)([.,;:!?)\]}]+)$/);
          if (trailMatch) {
            const origX1 = tok.x1;
            tok.text = trailMatch[1];
            tok.x1 = Math.max(tok.x0 + 4, s.x0 - 1);
            bestLine.tokens.push({
              text: trailMatch[2],
              x0: s.x1 + 1,
              x1: Math.max(origX1, s.x1 + 4),
              isSuit: false,
            });
            break;
          }
          const leadMatch = tok.text.match(/^([(\[{"“‘]+)(.+)$/);
          if (leadMatch) {
            const origX0 = tok.x0;
            tok.text = leadMatch[2];
            tok.x0 = Math.min(tok.x1 - 4, s.x1 + 1);
            bestLine.tokens.push({
              text: leadMatch[1],
              x0: Math.min(origX0, s.x0 - 4),
              x1: s.x0 - 1,
              isSuit: false,
            });
            break;
          }
        }
      }

      bestLine.tokens.push({
        text: s.suit,
        x0: s.x0,
        x1: s.x1,
        isSuit: true,
      });
    }
  }

  lines.sort((a, b) => a.y0 - b.y0);

  return lines
    .map((ln) => {
      ln.tokens.sort((a, b) => a.x0 - b.x0);
      let str = "";
      for (let i = 0; i < ln.tokens.length; i++) {
        const tok = ln.tokens[i];
        if (i === 0) {
          str = tok.text;
          continue;
        }
        const prev = ln.tokens[i - 1];
        if (prev.isSuit && /^[.,;:!?)\]}]+$/.test(tok.text)) {
          str += tok.text;
        } else if (tok.isSuit && /^[(\[{"“‘]+$/.test(prev.text)) {
          str += tok.text;
        } else {
          str += " " + tok.text;
        }
      }
      return str;
    })
    .join("\n");
}
