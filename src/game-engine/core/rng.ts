import type { RngState } from "./types";

/**
 * Deterministic Mulberry32 PRNG.
 * Keeps explicit serializable state so replays and snapshots resume identically.
 */
export function createRng(seed: number): RngState {
  const normalized = (seed >>> 0) || 0x9e3779b9;
  return {
    seed: normalized,
    state: normalized,
    calls: 0,
  };
}

/**
 * Returns a float in [0, 1) and mutates rng in place (called inside cloned state).
 */
export function nextFloat(rng: RngState): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  rng.calls += 1;
  let t = Math.imul(rng.state ^ (rng.state >>> 15), 1 | rng.state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Returns an integer in [min, max] inclusive.
 */
export function nextIntInclusive(
  rng: RngState,
  min: number,
  max: number
): number {
  if (max <= min) return min;
  const span = max - min + 1;
  return min + Math.floor(nextFloat(rng) * span);
}

/**
 * Unbiased Fisher-Yates shuffle (inclusive range 0..i).
 */
export function shuffleInPlace<T>(items: T[], rng: RngState): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = nextIntInclusive(rng, 0, i);
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export function pickRandom<T>(items: readonly T[], rng: RngState): T {
  const idx = nextIntInclusive(rng, 0, items.length - 1);
  return items[idx];
}

/**
 * Lightweight deterministic FNV-1a 32-bit hash for replay verification.
 */
export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
