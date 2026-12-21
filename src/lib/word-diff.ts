export interface DiffSegment {
  type: "equal" | "del" | "add";
  value: string;
}

export interface LineDiffRow {
  kind: "unchanged" | "modified" | "added" | "removed";
  oldLine: string;
  newLine: string;
  segments: DiffSegment[];
}

/**
 * Split text into word / punctuation / whitespace tokens so Vietnamese words
 * and punctuation diffs highlight the exact changed word(s) cleanly.
 */
function tokenizeForDiff(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/(\s+|[^\s.,;:!?()[\]»«/–—-]+|[.,;:!?()[\]»«/–—-]+)/gu);
  return matches ?? [text];
}

function mergeSegments(raw: DiffSegment[]): DiffSegment[] {
  const out: DiffSegment[] = [];
  for (const seg of raw) {
    if (!seg.value) continue;
    const prev = out[out.length - 1];
    if (prev && prev.type === seg.type) {
      prev.value += seg.value;
    } else {
      out.push({ ...seg });
    }
  }
  return out;
}

/**
 * Exact token-level LCS diff between two strings.
 * Fast-paths very long strings cleanly and trims shared prefix/suffix first for speed.
 */
export function computeWordDiff(oldText: string, newText: string): DiffSegment[] {
  if (oldText === newText) {
    return oldText ? [{ type: "equal", value: oldText }] : [];
  }
  if (!oldText || oldText === "(Trống)" || oldText === "(Chưa có)") {
    return [
      ...(oldText ? [{ type: "del" as const, value: oldText }] : []),
      ...(newText ? [{ type: "add" as const, value: newText }] : []),
    ];
  }
  if (!newText || newText === "(Trống)") {
    return [
      { type: "del", value: oldText },
      ...(newText ? [{ type: "add" as const, value: newText }] : []),
    ];
  }

  const a = tokenizeForDiff(oldText);
  const b = tokenizeForDiff(newText);

  // Trim identical prefix and suffix to shrink DP table dramatically
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const prefix = start > 0 ? a.slice(0, start).join("") : "";
  const suffix = endA + 1 < a.length ? a.slice(endA + 1).join("") : "";
  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  const m = midA.length;
  const n = midB.length;

  const result: DiffSegment[] = [];
  if (prefix) result.push({ type: "equal", value: prefix });

  if (m === 0) {
    if (n > 0) result.push({ type: "add", value: midB.join("") });
  } else if (n === 0) {
    result.push({ type: "del", value: midA.join("") });
  } else if (m * n > 90000) {
    // Safety cap for huge strings
    result.push({ type: "del", value: midA.join("") });
    result.push({ type: "add", value: midB.join("") });
  } else {
    // Flat Int32Array LCS table
    const cols = n + 1;
    const dp = new Int32Array((m + 1) * cols);
    for (let i = m - 1; i >= 0; i--) {
      const row = i * cols;
      const nextRow = (i + 1) * cols;
      const tokA = midA[i];
      for (let j = n - 1; j >= 0; j--) {
        if (tokA === midB[j]) {
          dp[row + j] = dp[nextRow + j + 1] + 1;
        } else {
          const down = dp[nextRow + j];
          const right = dp[row + j + 1];
          dp[row + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        result.push({ type: "equal", value: midA[i] });
        i++;
        j++;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        result.push({ type: "del", value: midA[i] });
        i++;
      } else {
        result.push({ type: "add", value: midB[j] });
        j++;
      }
    }
    while (i < m) result.push({ type: "del", value: midA[i++] });
    while (j < n) result.push({ type: "add", value: midB[j++] });
  }

  if (suffix) result.push({ type: "equal", value: suffix });
  return mergeSegments(result);
}

/**
 * Compute similarity (0..1) between two lines (used to pair modified skills accurately
 * even if a skill was renamed slightly like "Kỳ Tân" -> "Kỳ Tập").
 */
function lineSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const setA = new Set(
    a
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
  const setB = new Set(
    b
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
  if (setA.size === 0 && setB.size === 0) return 0;
  let common = 0;
  for (const w of setA) {
    if (setB.has(w)) common++;
  }
  return (2 * common) / (setA.size + setB.size);
}

/**
 * Split multi-line values (such as Skills `• Skill 1: ...\n• Skill 2: ...`) into
 * per-line / per-skill diff rows so unchanged skills can be collapsed automatically!
 */
export function computeLineAwareDiff(
  oldValue: string,
  newValue: string
): LineDiffRow[] {
  const isMultiline = oldValue.includes("\n") || newValue.includes("\n");
  if (!isMultiline) {
    if (oldValue === newValue) {
      return [
        {
          kind: "unchanged",
          oldLine: oldValue,
          newLine: newValue,
          segments: [{ type: "equal", value: newValue }],
        },
      ];
    }
    return [
      {
        kind: "modified",
        oldLine: oldValue,
        newLine: newValue,
        segments: computeWordDiff(oldValue, newValue),
      },
    ];
  }

  const oldLines = oldValue
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const newLines = newValue
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const usedOld = new Set<number>();
  const usedNew = new Set<number>();
  const pairs: Array<{ oi: number | null; ni: number | null; order: number }> =
    [];

  // 1. Pair exact identical lines first
  for (let ni = 0; ni < newLines.length; ni++) {
    for (let oi = 0; oi < oldLines.length; oi++) {
      if (usedOld.has(oi)) continue;
      if (oldLines[oi] === newLines[ni]) {
        usedOld.add(oi);
        usedNew.add(ni);
        pairs.push({ oi, ni, order: ni });
        break;
      }
    }
  }

  // 2. Greedily pair remaining lines with highest word overlap (>= 0.35)
  const candidates: Array<{ oi: number; ni: number; sim: number }> = [];
  for (let oi = 0; oi < oldLines.length; oi++) {
    if (usedOld.has(oi)) continue;
    for (let ni = 0; ni < newLines.length; ni++) {
      if (usedNew.has(ni)) continue;
      const sim = lineSimilarity(oldLines[oi], newLines[ni]);
      if (sim >= 0.35) {
        candidates.push({ oi, ni, sim });
      }
    }
  }
  candidates.sort((a, b) => b.sim - a.sim);
  for (const c of candidates) {
    if (usedOld.has(c.oi) || usedNew.has(c.ni)) continue;
    usedOld.add(c.oi);
    usedNew.add(c.ni);
    pairs.push({ oi: c.oi, ni: c.ni, order: c.ni });
  }

  // 3. Remaining unpaired old lines -> removed; unpaired new lines -> added
  for (let oi = 0; oi < oldLines.length; oi++) {
    if (!usedOld.has(oi)) {
      pairs.push({ oi, ni: null, order: oi + 0.1 });
    }
  }
  for (let ni = 0; ni < newLines.length; ni++) {
    if (!usedNew.has(ni)) {
      pairs.push({ oi: null, ni, order: ni + 0.2 });
    }
  }

  pairs.sort((a, b) => a.order - b.order);

  return pairs.map(({ oi, ni }) => {
    if (oi !== null && ni !== null) {
      const o = oldLines[oi];
      const n = newLines[ni];
      if (o === n) {
        return {
          kind: "unchanged",
          oldLine: o,
          newLine: n,
          segments: [{ type: "equal", value: n }],
        };
      }
      return {
        kind: "modified",
        oldLine: o,
        newLine: n,
        segments: computeWordDiff(o, n),
      };
    }
    if (oi !== null) {
      return {
        kind: "removed",
        oldLine: oldLines[oi],
        newLine: "",
        segments: [{ type: "del", value: oldLines[oi] }],
      };
    }
    const added = newLines[ni as number];
    return {
      kind: "added",
      oldLine: "",
      newLine: added,
      segments: [{ type: "add", value: added }],
    };
  });
}
