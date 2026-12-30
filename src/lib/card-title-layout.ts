"use client";

import { useEffect, useState } from "react";
import rawConfig from "@/data/card-title-layout.json";
import type { CardKind } from "@/game-engine";

export interface CardTitleLayoutSpec {
  lines: string[];
  topPct: number;
  leftPct: number;
  widthPct: number;
  fontSizeCqw: number;
  lineHeight: number;
  align: "left" | "center" | "right";
}

export interface CardTitleLayoutConfig {
  enabled: boolean;
  cards: Partial<Record<CardKind, CardTitleLayoutSpec>>;
}

const STORAGE_KEY = "tqs_card_title_layout_override_v1";

const DEFAULT_CONFIG: CardTitleLayoutConfig =
  rawConfig as CardTitleLayoutConfig;

let liveConfig: CardTitleLayoutConfig = cloneConfig(DEFAULT_CONFIG);
let hydrated = false;
const listeners = new Set<(cfg: CardTitleLayoutConfig) => void>();

function cloneConfig(cfg: CardTitleLayoutConfig): CardTitleLayoutConfig {
  return JSON.parse(JSON.stringify(cfg)) as CardTitleLayoutConfig;
}

function hydrateOnce(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    const parsed = JSON.parse(saved) as Partial<CardTitleLayoutConfig>;
    liveConfig = {
      enabled:
        typeof parsed.enabled === "boolean"
          ? parsed.enabled
          : DEFAULT_CONFIG.enabled,
      cards: {
        ...DEFAULT_CONFIG.cards,
        ...(parsed.cards ?? {}),
      },
    };
  } catch {
    // Ignore malformed storage data
  }
}

function notifyAll(): void {
  const snapshot = cloneConfig(liveConfig);
  for (const fn of listeners) fn(snapshot);
}

export function getCardTitleLayoutConfig(): CardTitleLayoutConfig {
  hydrateOnce();
  return liveConfig;
}

export function updateCardTitleLayoutSpec(
  kind: CardKind,
  patch: Partial<CardTitleLayoutSpec>
): void {
  hydrateOnce();
  const prev = liveConfig.cards[kind];
  if (!prev) return;
  liveConfig = {
    ...liveConfig,
    cards: {
      ...liveConfig.cards,
      [kind]: {
        ...prev,
        ...patch,
      },
    },
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(liveConfig));
  } catch {
    // ignore storage errors
  }
  notifyAll();
}

export function setCardTitleOverlayEnabled(enabled: boolean): void {
  hydrateOnce();
  liveConfig = { ...liveConfig, enabled };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(liveConfig));
  } catch {
    // ignore
  }
  notifyAll();
}

export function resetCardTitleLayout(kind?: CardKind): void {
  hydrateOnce();
  if (kind && DEFAULT_CONFIG.cards[kind]) {
    liveConfig = {
      ...liveConfig,
      cards: {
        ...liveConfig.cards,
        [kind]: { ...DEFAULT_CONFIG.cards[kind]! },
      },
    };
  } else {
    liveConfig = cloneConfig(DEFAULT_CONFIG);
  }
  try {
    if (!kind) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(liveConfig));
    }
  } catch {
    // ignore
  }
  notifyAll();
}

export async function saveCardTitleLayoutToFile(): Promise<{
  ok: boolean;
  message: string;
}> {
  hydrateOnce();
  try {
    const res = await fetch("/api/game/card-title-layout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(liveConfig),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        message: data.error ?? "Không thể lưu vào file trên môi trường này.",
      };
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    return {
      ok: true,
      message: data.message ?? "Đã lưu thẳng vào src/data/card-title-layout.json!",
    };
  } catch {
    return {
      ok: false,
      message: "Lỗi kết nối khi lưu file — bạn có thể dùng nút Copy JSON.",
    };
  }
}

export function useCardTitleLayouts(): CardTitleLayoutConfig {
  const [config, setConfig] = useState<CardTitleLayoutConfig>(() =>
    getCardTitleLayoutConfig()
  );

  useEffect(() => {
    hydrateOnce();
    setConfig(cloneConfig(liveConfig));
    listeners.add(setConfig);
    return () => {
      listeners.delete(setConfig);
    };
  }, []);

  return config;
}
