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

/**
 * Default Vietnamese Sanguosha rule explanations shown in Tag/Frequency hover tooltips
 * (overridden live whenever Admin edits descriptions in /admin).
 */
export const SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS: Record<string, string> = {
  "Chủ Động":
    "Kỹ năng người chơi có thể chủ động lựa chọn phát động khi thỏa điều kiện.",
  "Bị Động":
    "Kỹ năng kích hoạt theo sự kiện xảy ra trong ván đấu mà không cần chủ động bấm trong giai đoạn ra bài.",
  "Tỏa Định Kỹ":
    "Kỹ năng bắt buộc phát động mỗi khi thỏa mãn điều kiện, người chơi không thể từ chối và hiệu quả luôn có hiệu lực.",
  "Hạn Định Kỹ":
    "Kỹ năng đặc biệt chỉ được phát động tối đa 1 lần trong suốt cả ván đấu.",
  "Giác Tỉnh Kỹ":
    "Tỏa Định Kỹ đặc biệt chỉ kích hoạt 1 lần duy nhất trong ván đấu khi thỏa điều kiện, thường giúp nhận thêm kỹ năng mới hoặc đổi giới hạn sinh lực.",
  "Ẩn Nặc Kỹ":
    "Kỹ năng liên quan đến trạng thái ẩn bài tướng hoặc hiệu ứng kích hoạt khi lần đầu lộ diện bài tướng.",
  "Chủ Công Kỹ":
    "Kỹ năng chỉ có hiệu lực khi người chơi đóng vai trò Chủ Công (chế độ Vương Triều / Thân Phận).",
  "Quân Chủ Kỹ":
    "Kỹ năng đặc thù của Quân Chủ (Quốc Chiến), thay thế tướng thường cùng thế lực và hỗ trợ toàn bộ đồng đội cùng thế lực.",
  "Chuyển Hoán Kỹ":
    "Kỹ năng có 2 trạng thái Âm / Dương; mỗi khi phát động xong sẽ tự động chuyển sang trạng thái còn lại.",
  "Sứ Mệnh Kỹ":
    "Kỹ năng đặt ra mục tiêu hoàn thành (Thành Công) hoặc thất bại (Thất Bại) trong ván đấu để nhận thưởng hoặc chịu hiệu ứng tương ứng.",
  "Trận Pháp Kỹ":
    "Kỹ năng Quốc Chiến chỉ có hiệu lực khi số người chơi còn sống từ 4 trở lên, tương tác theo Đội Hình hoặc Vây Công.",
  "Vận Luật Kỹ":
    "Kỹ năng chuyển đổi qua lại giữa hai nhịp điệu Bình / Trắc theo quy luật riêng để tạo hiệu ứng khác nhau.",
  "Súc Lực Kỹ":
    "Kỹ năng tích lũy điểm/dấu hiệu qua các hành động rồi giải phóng để kích hoạt hiệu quả mạnh hơn.",
  "Dã Tâm Kỹ":
    "Kỹ năng đặc thù dành cho thế lực Dã Tâm Gia trong Quốc Chiến.",
  "Chủ Tướng Kỹ":
    "Kỹ năng Quốc Chiến chỉ có hiệu lực khi lá tướng này được đặt ở vị trí Chủ Tướng.",
  "Phó Tướng Kỹ":
    "Kỹ năng Quốc Chiến chỉ có hiệu lực khi lá tướng này được đặt ở vị trí Phó Tướng.",
  "Hoành Trí":
    "Hiệu ứng đặc biệt cho phép rút bài hoặc xử lý bài theo cơ chế Hoành Trí trên lá tướng.",
  "Diễn Sinh Kỹ":
    "Kỹ năng thêm (衍生技 — nền đen chữ vàng), được sinh ra hoặc cấp thêm thông qua hiệu ứng của kỹ năng khác.",
  "Quốc Chiến":
    "Kỹ năng hoặc phiên bản hiệu ứng thiết kế riêng cho thể thức Quốc Chiến (2 tướng).",
  DIY: "Kỹ năng do cộng đồng tự sáng tạo (Custom / DIY).",
  "Giai đoạn ra bài 1 lần":
    "Chỉ được phát động tối đa 1 lần trong mỗi giai đoạn ra bài của lượt đó.",
  "Mỗi lượt 1 lần":
    "Chỉ được phát động tối đa 1 lần trong suốt 1 lượt của một người chơi.",
  "Mỗi lượt 1 hạng mục 1 lần":
    "Trong mỗi lượt, từng hạng mục lựa chọn của kỹ năng chỉ được chọn phát động tối đa 1 lần.",
  "Mỗi vòng chơi 1 lần":
    "Chỉ được phát động tối đa 1 lần trong cả 1 vòng chơi (từ lượt đầu vòng đến hết lượt cuối vòng).",
  "Mỗi người chơi 1 lần":
    "Mỗi người chơi chỉ có thể là đối tượng hoặc hưởng hiệu ứng tối đa 1 lần trong khung thời gian quy định.",
  "Mỗi giai đoạn 1 lần":
    "Chỉ được phát động tối đa 1 lần trong mỗi giai đoạn (Chuẩn bị, Phán xét, Rút bài, Ra bài, Bỏ bài, Kết thúc).",
  "Mỗi ván đấu 1 lần":
    "Chỉ được phát động duy nhất 1 lần trong toàn bộ ván đấu.",
  "Mỗi lượt tối đa 2 lần":
    "Được phép phát động tối đa 2 lần trong cùng 1 lượt.",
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

/**
 * Default special inline mechanic keywords shown with dedicated color + hover tooltip
 * inside skill descriptions (merged with any `kind === "keyword"` entries in Admin DB).
 */
export const SPECIAL_KEYWORD_DEFAULTS: Array<{
  name: string;
  color_hex: string;
  description: string;
}> = [
  {
    name: "[Trọng Chú]",
    color_hex: "#22d3ee",
    description:
      "Đặt lá bài này vào chồng bài bỏ (không tính là sử dụng hay bỏ bài), sau đó bạn rút 1 lá.",
  },
  {
    name: "»Tung Hoành«",
    color_hex: "#f59e0b",
    description:
      "Cơ chế biến thể của một kỹ năng (được chỉnh sửa hiệu ứng so với bản gốc); hiệu lực kéo dài cho đến hết lượt tiếp theo của người chơi nhận được.",
  },
  {
    name: "»Bối Thủy«",
    color_hex: "#f59e0b",
    description:
      "Cơ chế đặc biệt trong các kỹ năng chọn hạng mục: cho phép bạn thực hiện tất cả các hạng mục cùng lúc bằng cách trả cái giá tương ứng được nêu trong mô tả Bối Thủy.",
  },
  {
    name: "»Thừa Thế«",
    color_hex: "#f59e0b",
    description:
      "Thuật ngữ xuất hiện trong bộ Mobile Đại Lục ở các kỹ năng có nhiều hạng mục: khi thỏa mãn điều kiện của tất cả các hạng mục, bạn bắt buộc phải phát động hiệu ứng Thừa Thế.",
  },
];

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

/**
 * Formats a pack sequence number so its leading numeric portion has at least 3 digits (XXX).
 * Examples: "1" -> "001", "14" -> "014", "15a" -> "015a", "0101" -> "0101".
 */
export function formatPackNumber(value?: string | null): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  return raw.replace(/^(\d+)/, (digits) =>
    digits.length < 3 ? digits.padStart(3, "0") : digits
  );
}

/**
 * Formats the trailing number segment of a card code to at least 3 digits (XXX).
 * Examples: "G.WU 5" -> "G.WU 005", "G.WEI 14a" -> "G.WEI 014a", "TRẬN-01" -> "TRẬN-001".
 */
export function formatCardCode(value?: string | null): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  return raw.replace(
    /(^|[\s\-_.])(\d+)([A-Za-z]?)$/,
    (_, sep: string, digits: string, suffix: string) => {
      const padded = digits.length < 3 ? digits.padStart(3, "0") : digits;
      return `${sep}${padded}${suffix}`;
    }
  );
}

/**
 * Ensures a skill description ends with a period on its final line.
 * - Multi-line descriptions: only adjusts the very last line.
 * - Preserves text already ending in `.`, `!`, `?`, `…`, `。` or `. (...)`.
 * - Replaces stray trailing `,` or `;` on the final line with `.`.
 */
export function ensureSkillEndingPeriod(text?: string | null): string {
  const raw = (text ?? "").replace(/[ \t]+$/gm, "").trimEnd();
  if (!raw.trim()) return raw;
  if (/[.!?…。]$/.test(raw)) return raw;
  if (/\.\s*\([^()\n]+\)$/.test(raw)) return raw;
  if (/[,;]$/.test(raw)) {
    return `${raw.slice(0, -1)}.`;
  }
  return `${raw}.`;
}

function escapeRegexChars(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Ensures every leading skill-type tag ending in "Kỹ" (e.g. "Tỏa Định Kỹ",
 * "Trận Pháp Kỹ", "Hạn Định Kỹ", "Chủ Tướng Kỹ (-0.5 Âm Dương Ngư)", plus any
 * dynamic Admin tag ending in "Kỹ") is followed by a period `.`.
 *
 * Strictly scans only the leading tag chain at the start of the description
 * and stops as soon as body text begins, so plain "kỹ năng" phrases or
 * mid-sentence tag mentions are never touched.
 */
export function ensureSkillTagPeriods(
  text?: string | null,
  customTags: string[] = []
): string {
  const raw = text ?? "";
  if (!raw.trim()) return raw;

  const seen = new Set<string>();
  const tagCandidates: string[] = [];
  for (const t of [...SKILL_TAG_OPTIONS, ...customTags]) {
    const clean = t.trim().replace(/\s+/g, " ");
    if (!/\s+kỹ$/i.test(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tagCandidates.push(clean);
  }
  if (tagCandidates.length === 0) return raw;

  tagCandidates.sort((a, b) => b.length - a.length);
  const alternation = tagCandidates
    .map((t) =>
      t
        .split(" ")
        .map((w) => escapeRegexChars(w))
        .join("\\s+")
    )
    .join("|");

  const leadingTagRe = new RegExp(
    `^(${alternation})(?![\\p{L}\\p{N}])(\\s*\\([^()\\n]{1,40}\\))?([ \\t]*[.,;:])?([ \\t]*)`,
    "iu"
  );

  const leadingWsMatch = raw.match(/^[ \t]*/);
  const leadingWs = leadingWsMatch ? leadingWsMatch[0] : "";
  let rest = raw.slice(leadingWs.length);
  const prefixParts: string[] = [];

  for (let guard = 0; guard < 5; guard++) {
    const m = rest.match(leadingTagRe);
    if (!m) break;

    const matchedTag = m[1];
    const parenPart = m[2] ? ` ${m[2].trim()}` : "";
    const afterRest = rest.slice(m[0].length);

    if (/^năng(?![\p{L}\p{N}])/iu.test(afterRest)) break;

    prefixParts.push(`${matchedTag}${parenPart}.`);
    rest = afterRest;
    if (!rest) break;
  }

  if (prefixParts.length === 0) return raw;
  const joinedPrefix = prefixParts.join(" ");
  if (!rest) return `${leadingWs}${joinedPrefix}`;
  if (rest.startsWith("\n")) return `${leadingWs}${joinedPrefix}${rest}`;
  return `${leadingWs}${joinedPrefix} ${rest}`;
}

export function formatSkillDescription(
  text?: string | null,
  customTags: string[] = []
): string {
  return ensureSkillEndingPeriod(ensureSkillTagPeriods(text, customTags));
}
