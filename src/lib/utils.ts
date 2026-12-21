import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CardImage, HpMode, Profile } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Strip Vietnamese diacritics & normalize whitespace for variant matching.
 * Example: "Tào Tháo" -> "tao thao"
 */
export function normalizeName(input: string): string {
  return input
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .trim();
}

export function slugify(input: string): string {
  return normalizeName(input)
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Natural alphanumeric comparator for manually entered pack numbers & card codes.
 * Ensures "2" comes before "10", "TRẬN-2" before "TRẬN-10".
 */
export function naturalCompare(a?: string | null, b?: string | null): number {
  const strA = (a ?? "").trim();
  const strB = (b ?? "").trim();
  if (!strA && !strB) return 0;
  if (!strA) return 1;
  if (!strB) return -1;

  return strA.localeCompare(strB, "vi", {
    numeric: true,
    sensitivity: "base",
  });
}

export function formatHp(
  hp?: number | null,
  hpMax?: number | null,
  hpMode: HpMode = "standard",
  compact = false
): string {
  if (hp === null || hp === undefined) return "—";
  const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : `${n}`);

  if (hpMode === "position") {
    const deputy = hpMax !== null && hpMax !== undefined ? hpMax : hp;
    if (deputy !== hp) {
      return compact
        ? `${fmt(hp)} | ${fmt(deputy)}`
        : `Chủ ${fmt(hp)} / Phó ${fmt(deputy)}`;
    }
    return compact ? fmt(hp) : `Chủ / Phó ${fmt(hp)}`;
  }

  if (hpMax !== null && hpMax !== undefined && hpMax !== hp) {
    return `${fmt(hp)}/${fmt(hpMax)}`;
  }
  return fmt(hp);
}

export function formatDateVi(iso: string): string {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatRelativeTimeVi(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffSec = Math.max(0, Math.floor(diffMs / 1000));
  if (diffSec < 60) return "Vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  return formatDateVi(iso);
}

export function getPrimaryImage(images?: CardImage[] | null): CardImage | null {
  if (!images || images.length === 0) return null;
  return images.find((img) => img.is_primary) ?? images[0];
}

export function isProfileBanned(profile?: Profile | null): boolean {
  if (!profile?.is_banned) return false;
  if (!profile.banned_until) return true;
  return new Date(profile.banned_until).getTime() > Date.now();
}

export const SKILL_TAG_OPTIONS = [
  "Chủ Động",
  "Bị Động",
  "Tỏa Định Kỹ",
  "Hạn Định Kỹ",
  "Giác Tỉnh Kỹ",
  "Ẩn Nặc Kỹ",
  "Chủ Công Kỹ",
  "Quân Chủ Kỹ",
  "Chuyển Hoán Kỹ",
  "Sứ Mệnh Kỹ",
  "Trận Pháp Kỹ",
  "Vận Luật Kỹ",
  "Súc Lực Kỹ",
  "Dã Tâm Kỹ",
  "Chủ Tướng Kỹ",
  "Phó Tướng Kỹ",
  "Hoành Trí",
  "Diễn Sinh Kỹ",
  "Quốc Chiến",
  "DIY",
] as const;

/**
 * Dark-mode-readable equivalents matching the official Sanguosha VN card-making color guide.
 */
export const SKILL_TAG_DEFAULT_COLORS: Record<string, string | null> = {
  "Chủ Động": null,
  "Bị Động": null,
  "Tỏa Định Kỹ": "#5b8def", // Deep Navy (#0B285D)
  "Hạn Định Kỹ": "#3b9eff", // Royal Blue (#1554C4)
  "Giác Tỉnh Kỹ": "#a855f7", // Purple (#632294)
  "Ẩn Nặc Kỹ": "#c084fc", // Violet (#7030A0)
  "Chủ Công Kỹ": "#f59e0b", // Warm Gold-Orange (#E69521)
  "Quân Chủ Kỹ": "#f59e0b", // Warm Gold-Orange (#E69521)
  "Chuyển Hoán Kỹ": "#84cc16", // Olive Forest Green (#1A4E00)
  "Sứ Mệnh Kỹ": "#5b8def", // Deep Navy (#0B285D)
  "Trận Pháp Kỹ": "#a855f7", // Purple (#632294)
  "Vận Luật Kỹ": "#38bdf8", // Cyan Teal (#4BACC6)
  "Súc Lực Kỹ": "#22c55e", // Vivid Green (#00B050)
  "Dã Tâm Kỹ": "#c084fc", // Violet (#7030A0)
  "Chủ Tướng Kỹ": "#60a5fa", // Steel Ocean Blue (#1F497D)
  "Phó Tướng Kỹ": "#3b9eff", // Royal Blue (#1554C4)
  "Hoành Trí": "#6c9bd2", // Steel Blue (#365F91)
  "Diễn Sinh Kỹ": "#171717", // Jet Black pill + #f1e74f yellow text
  "Quốc Chiến": null,
  DIY: "#d97706",
};

export const SKILL_FREQUENCY_OPTIONS = [
  "Giai đoạn ra bài 1 lần",
  "Mỗi lượt 1 lần",
  "Mỗi lượt 1 hạng mục 1 lần",
  "Mỗi vòng chơi 1 lần",
  "Mỗi người chơi 1 lần",
  "Mỗi giai đoạn 1 lần",
  "Mỗi ván đấu 1 lần",
  "Mỗi lượt tối đa 2 lần",
] as const;

export const GAME_MODE_LABELS: Record<string, string> = {
  guozhan: "Quốc Chiến",
  standard: "Vương Triều",
  mixed: "Vương Triều & Quốc Chiến",
  diy: "Vương Triều",
};

export function getEffectiveGameMode(
  gameMode?: string | null
): "guozhan" | "standard" {
  return gameMode === "guozhan" ? "guozhan" : "standard";
}

export function getInitials(name?: string | null): string {
  const cleaned = (name ?? "").trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const GENDER_LABELS: Record<string, string> = {
  male: "Nam",
  female: "Nữ",
  unknown: "Không rõ",
};
