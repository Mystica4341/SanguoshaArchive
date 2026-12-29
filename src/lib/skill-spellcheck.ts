import standards from "@/data/sanguosha-skill-standards.json";
import viSyllables from "@/data/vi-syllables.json";
import type { SkillTaxonomyItem } from "@/types/database";
import { parseSpecialKeywordName } from "@/lib/skill-link-types";
import { SPECIAL_KEYWORD_DEFAULTS } from "@/lib/utils";

export interface SpellCheckOptions {
  /** Dynamic Admin taxonomy items (kind === "keyword" and kind === "tag") */
  skillTaxonomy?: SkillTaxonomyItem[];
}

export type SpellIssueKind =
  | "standard_phrase"
  | "card_name"
  | "spelling"
  | "format"
  | "unknown_word";

export interface SpellIssue {
  id: string;
  start: number;
  end: number;
  original: string;
  suggestion: string | null;
  kind: SpellIssueKind;
  /** 0..1 confidence; >= 0.88 eligible for post-OCR auto-apply */
  confidence: number;
  reason: string;
}

export interface SpellCheckResult {
  issues: SpellIssue[];
  fixableCount: number;
  warningCount: number;
}

/**
 * Compact core Vietnamese syllable vocabulary for general typo suggestions
 * (automatically merged with every word from `sanguosha-skill-standards.json`).
 */
const COMMON_VI_WORDS = [
  "ai", "anh", "ảnh", "áo", "áp", "âm", "ẩn", "bà", "bá", "bác", "bạch", "bài", "bại",
  "bàn", "bản", "bạn", "bảng", "bánh", "bào", "báo", "bảo", "bạo", "bắt", "bằng", "bất",
  "bên", "bền", "bị", "bí", "bích", "biến", "biện", "biết", "bình", "binh", "bỏ", "bổ",
  "bộ", "bốn", "bớt", "bởi", "bùa", "bước", "cả", "cách", "cải", "cam", "cảm", "cẩm",
  "cần", "cận", "cấp", "cất", "câu", "cầu", "cây", "cha", "chấp", "chất", "chết", "chỉ",
  "chí", "chia", "chiến", "chiêu", "chính", "chịu", "cho", "chọn", "chồng", "chống",
  "chơi", "chủ", "chú", "chưa", "chữ", "chứa", "chức", "chuyển", "chuyên", "có", "cơ",
  "cờ", "còn", "con", "công", "cộng", "cố", "cổ", "cự", "của", "cung", "cùng", "cũng",
  "cuối", "cứu", "cướp", "dài", "dành", "danh", "dạng", "dẫn", "dấu", "dậy", "dễ", "di",
  "dị", "dịch", "diệt", "diệu", "dinh", "dính", "do", "dò", "dời", "dùng", "dụng", "dư",
  "dự", "dừng", "dưới", "dương", "đa", "đã", "đả", "đại", "đang", "đánh", "đao", "đào",
  "đạo", "đảo", "đáp", "đạt", "đặt", "đầu", "đấu", "đầy", "đem", "đen", "đến", "để", "đế",
  "đếm", "đều", "đi", "đích", "địch", "điểm", "điền", "điều", "điệu", "định", "đỏ", "đó",
  "đoạn", "đoạt", "đọc", "đổi", "đội", "đối", "độc", "đồng", "động", "đủ", "đúng", "được",
  "đương", "đường", "đứt", "em", "ép", "gần", "gây", "gặp", "ghép", "ghi", "giá", "giả",
  "giải", "giai", "giảm", "gian", "gián", "giao", "giáo", "giáp", "giết", "giữ", "giữa",
  "giới", "gọi", "gồm", "gốc", "gửi", "hạ", "hại", "hai", "hàn", "hạn", "hạng", "hành",
  "hào", "hấp", "hầu", "hậu", "hết", "hiểm", "hiến", "hiện", "hiệp", "hiệu", "hình", "họ",
  "hòa", "hỏa", "hóa", "hoặc", "hoài", "hoàn", "hoàng", "hoành", "học", "hỏi", "hồi", "hối",
  "hồn", "hồng", "hợp", "hơn", "hộ", "hổ", "hội", "hùng", "hung", "huy", "hủy", "hứa",
  "hướng", "hưởng", "hữu", "ích", "ít", "kẻ", "kèm", "kém", "kế", "kết", "kêu", "khá",
  "khả", "khác", "khai", "khái", "khảng", "kháng", "khắc", "khăn", "khi", "khí", "khiên",
  "khiến", "khiêu", "khoảng", "khó", "khỏi", "không", "khống", "khu", "khúc", "kia", "kích",
  "kiểm", "kiếm", "kiên", "kiện", "kiêu", "kiều", "kim", "kính", "kịp", "ký", "kỹ", "kỳ",
  "lá", "là", "lạ", "lạc", "lại", "làm", "lan", "lang", "lão", "lấy", "lệ", "lên", "lệnh",
  "lễ", "liêm", "liên", "liệt", "liệu", "linh", "lĩnh", "loại", "loạn", "lòng", "lỗi", "lôi",
  "lớn", "lợi", "lỗ", "lục", "luật", "lúc", "luôn", "lực", "lượng", "lượt", "lưu", "ly", "lý",
  "mà", "mã", "mạch", "mai", "mạn", "mạng", "mạnh", "mất", "mật", "màu", "máu", "may", "mấy",
  "mệnh", "miễn", "minh", "mình", "mỏ", "mở", "mới", "mỗi", "một", "mục", "muốn", "mưu",
  "nam", "nạn", "nang", "năng", "nặng", "nào", "này", "nằm", "nắm", "nên", "nền", "nếu",
  "ngã", "ngài", "ngang", "ngay", "ngày", "ngăn", "ngẫu", "nghe", "nghĩa", "nghị", "nghịch",
  "nghi", "ngoài", "ngoại", "ngô", "ngọc", "ngũ", "nguồn", "ngụy", "nguy", "nguyên", "nguyệt",
  "ngựa", "ngược", "người", "ngư", "ngừng", "nhà", "nhãn", "nhanh", "nhau", "nhắc", "nhận",
  "nhập", "nhất", "nhi", "nhiên", "nhiều", "nhiệm", "nhìn", "nhỏ", "nhớ", "nhờ", "như",
  "nhưng", "nhượng", "nội", "nói", "nơi", "nữ", "nửa", "nước", "ô", "ổn", "phá", "phải",
  "phạm", "phản", "phán", "pháp", "phát", "phạt", "phần", "phận", "phí", "phi", "phó", "phổ",
  "phong", "phòng", "phụ", "phú", "phủ", "phục", "phúc", "phương", "phượng", "qua", "quá",
  "quả", "quan", "quân", "quần", "quang", "quảng", "quay", "quốc", "quy", "quý", "quyền",
  "quyết", "ra", "ràng", "rất", "riêng", "rõ", "rơi", "rời", "rút", "sách", "sai", "sản",
  "sảng", "sao", "sát", "sau", "sáu", "sắc", "sẵn", "sắt", "sẽ", "sĩ", "sinh", "so", "số",
  "sống", "sở", "sợ", "sử", "sứ", "sự", "sửa", "sức", "sủng", "tả", "tá", "tác", "tại",
  "tài", "tam", "tám", "tạm", "tàn", "tán", "tăng", "tặng", "tâm", "tầm", "tân", "tấn", "tập",
  "tất", "tay", "tên", "tế", "thả", "thái", "tham", "thám", "thản", "thành", "thánh", "thao",
  "tháo", "thảo", "thay", "thắng", "thân", "thần", "thận", "thấp", "thất", "thật", "thấy",
  "thể", "thế", "thêm", "theo", "thị", "thí", "thỉ", "thích", "thiểm", "thiên", "thiện",
  "thiết", "thiếu", "thiểu", "thịnh", "thì", "thoát", "thời", "thông", "thống", "thu", "thủ",
  "thú", "thứ", "thư", "thua", "thuận", "thục", "thuộc", "thủy", "thuyền", "thương", "thưởng",
  "thường", "thượng", "tiếc", "tiên", "tiến", "tiền", "tiễn", "tiếp", "tiết", "tiêu", "tiểu",
  "tìm", "tin", "tín", "tinh", "tính", "tình", "tĩnh", "toàn", "toán", "tỏa", "tổ", "tốc",
  "tôi", "tối", "tội", "tôn", "tồn", "tổn", "tổng", "tốt", "trả", "trái", "trảm", "trang",
  "trạng", "tráng", "tránh", "trao", "trận", "trần", "trên", "trí", "trị", "trì", "tri",
  "triệu", "trình", "trò", "tròn", "trong", "trọng", "trống", "trở", "trợ", "trú", "trừ",
  "trữ", "trực", "trung", "trúng", "trùng", "trước", "trường", "trưởng", "tú", "tụ", "tự",
  "tư", "tử", "từ", "tứ", "tuân", "tuần", "túc", "tục", "tuệ", "tung", "tùng", "tùy", "túy",
  "tuyên", "tuyển", "tuyệt", "tửu", "tướng", "tưởng", "tượng", "tương", "tỷ", "úc", "ung",
  "ủng", "úp", "uy", "uyên", "uyển", "ứng", "ức", "ưu", "và", "vài", "vạn", "vàng", "vào",
  "ván", "văn", "vân", "vẫn", "vận", "vật", "vậy", "về", "vệ", "vì", "vị", "vĩ", "vi",
  "việc", "viêm", "viên", "viễn", "viện", "viết", "vinh", "vĩnh", "vô", "võ", "vòng", "vong",
  "vọng", "với", "vừa", "vũ", "vui", "vùng", "vương", "vượt", "xa", "xả", "xác", "xâm",
  "xem", "xét", "xin", "xóa", "xong", "xung", "xuống", "xuất", "xuyên", "xử", "xưng", "ý",
  "yêm", "yên", "yến", "yêu", "yếu",
];

const VALID_ONSETS = new Set([
  "", "b", "c", "ch", "d", "đ", "g", "gh", "gi", "h", "k", "kh", "l", "m",
  "n", "ng", "ngh", "nh", "p", "ph", "qu", "r", "s", "t", "th", "tr", "v", "x",
]);

const VALID_CODAS = new Set(["", "c", "ch", "m", "n", "ng", "nh", "p", "t"]);

const VALID_NUCLEI = new Set([
  "a", "ă", "â", "e", "ê", "i", "y", "o", "ô", "ơ", "u", "ư",
  "ai", "ao", "au", "âu", "ay", "ây", "eo", "êu", "ia", "iê", "yê", "iu",
  "oa", "oă", "oe", "oi", "ôi", "ơi", "oo",
  "ua", "uă", "uâ", "uê", "ui", "uo", "uô", "uơ", "uy",
  "ưa", "ươ", "ưu",
  "iêu", "yêu", "oai", "oao", "oay", "oeo", "uai", "uay", "uôi", "uya", "uyê", "uyu", "ươi", "ươu",
]);

const STOP_CODAS = new Set(["c", "ch", "p", "t"]);
const TONE_MARKS = new Set(["\u0300", "\u0301", "\u0309", "\u0303", "\u0323"]);
const STOP_ALLOWED_TONES = new Set(["\u0301", "\u0323"]);

const PROPER_FIRST_WORDS = new Set([
  "Sát", "Đội", "Ngụy", "Thục", "Ngô", "Quần", "Tấn", "Tỏa", "Hạn", "Chủ",
  "Phó", "Trận", "Chuyển", "Giác", "Sứ", "Diễn", "Hoành", "Ứng", "Âm",
]);

const KNOWN_OCR_WORD_SWAPS = new Set([
  "hạn->bạn", "ban->bạn", "cú->có", "tú->có", "hài->bài", "mắt->mất",
  "mát->mất", "vùng->vòng", "bú->bỏ", "môi->mỗi", "dó->đó", "dú->đó",
  "ho->họ", "nều->nếu", "lân->lần", "dặt->đặt", "dang->đang", "hị->bị",
  "thế->thể", "đôi->đội", "can->cao", "chí->chỉ", "tủa->tỏa",
  "tóa->tỏa", "tôa->tỏa", "bịnh->định", "phú->phó", "hủa->hỏa", "hồi->hối",
  "trông->trống", "nhải->phải", "rứt->rút", "sứ->sử", "doạn->đoạn", "nguy->ngụy",
  "quá->quả", "dem->đem", "dã->đã", "đế->để",
]);

function stripAllAccents(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function decomposeVietnameseTones(word: string): {
  base: string;
  toneCount: number;
  tone: string | null;
  hasIllegalMark: boolean;
} {
  const nfd = word.toLowerCase().normalize("NFD");
  let out = "";
  let toneCount = 0;
  let tone: string | null = null;
  let hasIllegalMark = false;

  for (const ch of nfd) {
    if (TONE_MARKS.has(ch)) {
      toneCount++;
      tone = ch;
    } else if (/[\u0300-\u036f]/.test(ch)) {
      if (ch === "\u0302" || ch === "\u0306" || ch === "\u031b") {
        out += ch;
      } else {
        hasIllegalMark = true;
      }
    } else {
      out += ch;
    }
  }

  return { base: out.normalize("NFC"), toneCount, tone, hasIllegalMark };
}

const syllableCache = new Map<string, boolean>();

/**
 * General-purpose Vietnamese syllable phonology validator (memoized).
 */
export function isValidVietnameseSyllable(rawWord: string): boolean {
  const lower = rawWord.toLowerCase().trim();
  if (!lower) return false;
  const cached = syllableCache.get(lower);
  if (cached !== undefined) return cached;

  const result = computeValidVietnameseSyllable(lower);
  if (syllableCache.size < 2000) syllableCache.set(lower, result);
  return result;
}

function computeValidVietnameseSyllable(lower: string): boolean {
  if (/[^a-zà-ỹđ]/i.test(lower)) return false;

  const { base, toneCount, tone, hasIllegalMark } = decomposeVietnameseTones(lower);
  if (hasIllegalMark || toneCount > 1) return false;
  if (/[fjwz]/.test(base)) return false;
  if (base === "gi") return true;

  const m = base.match(
    /^(ngh|ng|nh|ch|gh|gi|kh|ph|qu|th|tr|[bcdđghklmnpqrstvx])?([aăâeêioôơuưy]+)(ch|ng|nh|[cmnpt])?$/
  );
  if (!m) return false;

  const onset = m[1] ?? "";
  let nucleus = m[2] ?? "";
  const coda = m[3] ?? "";

  if (!VALID_ONSETS.has(onset) || !VALID_CODAS.has(coda)) return false;

  if (onset === "qu" && nucleus === "i" && coda === "") {
    // valid "qui"
  } else if (!VALID_NUCLEI.has(nucleus)) {
    if (onset === "g" && nucleus.startsWith("i") && VALID_NUCLEI.has(nucleus.slice(1))) {
      nucleus = nucleus.slice(1);
    } else {
      return false;
    }
  }

  const startsFrontVowel = /^[ieêy]/.test(nucleus);
  if ((onset === "k" || onset === "gh" || onset === "ngh") && !startsFrontVowel) {
    return false;
  }
  if ((onset === "c" || onset === "g" || onset === "ng") && startsFrontVowel) {
    return false;
  }

  if (STOP_CODAS.has(coda)) {
    if (!tone || !STOP_ALLOWED_TONES.has(tone)) {
      return false;
    }
  }

  if (onset === "p") return false;
  return true;
}

// Fast O(1) lookup table for ASCII OCR-similar pairs (pre-computed as 26x26 bitmask)
const OCR_PAIR_TABLE = new Uint8Array(26 * 26);
for (const pair of [
  "bh", "hb", "ou", "uo", "ao", "oa", "ae", "ea", "cd", "dc", "ct", "tc",
  "mn", "nm", "nh", "hn", "tr", "rt", "bp", "pb", "il", "li", "uy", "yu", "ai", "ia",
]) {
  const c1 = pair.charCodeAt(0) - 97;
  const c2 = pair.charCodeAt(1) - 97;
  if (c1 >= 0 && c1 < 26 && c2 >= 0 && c2 < 26) {
    OCR_PAIR_TABLE[c1 * 26 + c2] = 1;
  }
}

// Reusable flat DP buffers (zero allocations per edit distance call!)
let dpPrev = new Float32Array(128);
let dpCurr = new Float32Array(128);

/**
 * Ultra-fast OCR-aware Levenshtein distance using pre-stripped strings,
 * flat Float32Array rows (0 GC allocations), and early bailout when exceeding `maxDist`.
 */
function ocrEditDistanceFast(
  aLower: string,
  aStripped: string,
  bLower: string,
  bStripped: string,
  maxDist: number
): number {
  const m = aLower.length;
  const n = bLower.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  if (n + 1 > dpPrev.length) {
    dpPrev = new Float32Array(n + 32);
    dpCurr = new Float32Array(n + 32);
  }

  for (let j = 0; j <= n; j++) dpPrev[j] = j;

  for (let i = 1; i <= m; i++) {
    dpCurr[0] = i;
    let rowMin = i;
    const chA = aLower.charCodeAt(i - 1);
    const stA = aStripped.charCodeAt(i - 1);
    const stAIdx = stA - 97;

    for (let j = 1; j <= n; j++) {
      let cost = 1;
      const chB = bLower.charCodeAt(j - 1);
      if (chA === chB) {
        cost = 0;
      } else {
        const stB = bStripped.charCodeAt(j - 1);
        if (stA === stB) {
          cost = 0.42;
        } else {
          const stBIdx = stB - 97;
          if (
            stAIdx >= 0 &&
            stAIdx < 26 &&
            stBIdx >= 0 &&
            stBIdx < 26 &&
            OCR_PAIR_TABLE[stAIdx * 26 + stBIdx]
          ) {
            cost = 0.65;
          }
        }
      }

      const del = dpPrev[j] + 1;
      const ins = dpCurr[j - 1] + 1;
      const sub = dpPrev[j - 1] + cost;
      const best = del < ins ? (del < sub ? del : sub) : ins < sub ? ins : sub;
      dpCurr[j] = best;
      if (best < rowMin) rowMin = best;
    }

    if (rowMin > maxDist) return maxDist + 1;
    const tmp = dpPrev;
    dpPrev = dpCurr;
    dpCurr = tmp;
  }

  return dpPrev[n];
}

// Pre-compile indexes from `sanguosha-skill-standards.json` once
interface CompiledPhrase {
  canonical: string;
  lower: string;
  stripped: string;
  wordsLower: string[];
  wordsStripped: string[];
  wordCount: number;
  digits: string;
  forceCase: boolean;
}

function extractDigits(s: string): string {
  const m = s.match(/\d+/g);
  return m ? m.join(",") : "";
}

const ALLOWED_TOKEN_SET = new Set(
  (standards.styleRules.allowedTokens ?? []).map((t) => t.toLowerCase())
);

const COMPILED_PHRASES_BY_LEN: Map<number, CompiledPhrase[]> = (() => {
  const byLen = new Map<number, CompiledPhrase[]>();
  const seen = new Set<string>();
  const add = (canonical: string, forceCase: boolean) => {
    const trimmed = canonical.trim().replace(/[.,:;!?]+$/, "");
    if (!trimmed) return;
    const dedupKey = `${trimmed.toLowerCase()}|${forceCase ? 1 : 0}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    const words = trimmed.split(/\s+/);
    const entry: CompiledPhrase = {
      canonical: trimmed,
      lower: trimmed.toLowerCase(),
      stripped: stripAllAccents(trimmed),
      wordsLower: words.map((w) => w.toLowerCase()),
      wordsStripped: words.map((w) => stripAllAccents(w)),
      wordCount: words.length,
      digits: extractDigits(trimmed),
      forceCase,
    };
    const arr = byLen.get(entry.wordCount) ?? [];
    arr.push(entry);
    byLen.set(entry.wordCount, arr);
  };

  for (const tag of standards.skillTags) add(tag, true);
  for (const p of standards.standardPhrases) add(p, false);
  for (const term of standards.styleRules.canonicalTerms) {
    if (term.includes(" ")) add(term, true);
  }
  return byLen;
})();

const MAX_PHRASE_WORDS = Math.max(
  2,
  ...Array.from(COMPILED_PHRASES_BY_LEN.keys())
);

const CONTEXT_SENSITIVE_BRACKET_TERMS = new Set([
  "sat",
  "thiem",
  "dao",
  "tuu",
  "co ban",
  "trang bi",
  "vu khi",
  "phong cu",
  "ngua",
  "bao vat",
]);

const COMPILED_BRACKET_TERMS = Array.from(
  new Set([...standards.cardNames, ...(standards.markers ?? [])])
).map((name) => {
  const lower = name.toLowerCase();
  const stripped = stripAllAccents(lower);
  const wordsStripped = stripped.split(/\s+/).filter(Boolean);
  return {
    canonical: name,
    lower,
    stripped,
    wordsStripped,
    compactStripped: stripped.replace(/\s+/g, ""),
    wordCount: wordsStripped.length,
    isContextSensitive: CONTEXT_SENSITIVE_BRACKET_TERMS.has(stripped),
  };
});

const BRACKET_TERM_BY_COMPACT_STRIPPED = new Map(
  COMPILED_BRACKET_TERMS.map((entry) => [entry.compactStripped, entry])
);

const BRACKET_MULTIWORD_BY_STRIPPED = new Map(
  COMPILED_BRACKET_TERMS.filter((entry) => entry.wordCount >= 2).map((entry) => [
    entry.stripped,
    entry,
  ])
);

const MAX_BRACKET_TERM_WORDS = Math.max(
  2,
  ...COMPILED_BRACKET_TERMS.map((entry) => entry.wordCount)
);

const BARE_CARD_TERM_RE: RegExp | null = (() => {
  const variants = new Set<string>();
  for (const entry of COMPILED_BRACKET_TERMS) {
    variants.add(entry.canonical);
    if (entry.canonical === "Cẩm Nang") {
      variants.add("CẩmNang");
    }
  }
  const sorted = Array.from(variants).sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return null;
  const alt = sorted
    .map((v) =>
      v
        .trim()
        .split(/\s+/)
        .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("\\s+")
    )
    .join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])(${alt})(?![\\p{L}\\p{N}])`, "giu");
})();

const BARE_CARD_PRECEDING_CONTEXT_RE =
  /(?:(?<![\p{L}\p{N}])(?:lá|là|bài|loại|như|của|bằng|dùng|sử\s+dụng|đả\s+xuất|thu\s+lấy|bỏ|rút|mở|chọn|lấy|đặt|chuyển|thành|không\s+phải|khác|các|mọi|mỗi|hoặc|và|hay|chỉ|từ|thêm|có|mất|\d+|[XYZxyzNn])|[,\/:])\s+$/iu;

function isTitleCasedPhrase(phrase: string): boolean {
  const words = phrase.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  return words.every((w) => {
    const first = w[0];
    return first === first.toLocaleUpperCase("vi-VN") && first !== first.toLocaleLowerCase("vi-VN");
  });
}

function passesBareCardGuards(
  entry: (typeof COMPILED_BRACKET_TERMS)[number],
  rawMatch: string,
  start: number,
  beforeSlice: string,
  afterSlice: string
): boolean {
  // Explicit negative guards for common Vietnamese prose & Sanguosha terms
  if (entry.stripped === "am duong ngu") {
    if (/[+-]?\s*(?:0?[.,]5|½)\s*$/u.test(beforeSlice)) return false;
  }
  if (entry.stripped === "sat") {
    if (/^\s+thương(?![\p{L}\p{N}])/iu.test(afterSlice)) return false;
    if (/(?:tá\s+đao|truy|đồ|tự)\s+$/iu.test(beforeSlice)) return false;
  }
  if (entry.stripped === "trang bi") {
    if (
      /(?:khu|khu\s+vực|ô|vùng|được|đã|chưa|không|tự|đang|khi|để|có\s+thể|bạn|họ)\s+$/iu.test(
        beforeSlice
      )
    ) {
      return false;
    }
    if (
      /^\s+(?:lá|nó|lên|vào|cho|1|2|X|bài)(?![\p{L}\p{N}])/iu.test(afterSlice)
    ) {
      return false;
    }
  }
  if (entry.stripped === "co ban") {
    if (/về\s+$/iu.test(beforeSlice)) return false;
    // Prevent accent-stripped match on ordinary Vietnamese "có bạn" / "có bàn"
    if (/^c[óòỏõọ]\s+/iu.test(rawMatch) || /\sb[ạáàảã]n$/iu.test(rawMatch)) {
      return false;
    }
  }
  if (entry.stripped === "dao") {
    if (/^\s+(?:viên|cương)(?![\p{L}\p{N}])/iu.test(afterSlice)) return false;
  }
  if (entry.stripped === "thiem") {
    if (/^\s+điện(?![\p{L}\p{N}])/iu.test(afterSlice)) return false;
  }

  // Context-sensitive short/type terms require card-context preceding word OR Title Case
  if (entry.isContextSensitive) {
    const hasCardContext = BARE_CARD_PRECEDING_CONTEXT_RE.test(beforeSlice);
    const atSentenceStart =
      start === 0 || /(?:^|[.!?\n])\s*$/.test(beforeSlice);
    const isProperTitleCase =
      isTitleCasedPhrase(rawMatch) && !atSentenceStart;
    if (!hasCardContext && !isProperTitleCase) return false;
  }

  return true;
}

function matchCompiledBracketTerm(
  inner: string
): { canonical: string; exact: boolean; exactStripped: boolean; sim: number } | null {
  const trimmed = inner.trim();
  if (!trimmed) return null;
  const innerLower = trimmed.toLowerCase();
  const innerStripped = stripAllAccents(innerLower);
  const innerCompact = innerStripped.replace(/\s+/g, "");
  const innerWordsArr = innerStripped.split(/\s+/).filter(Boolean);
  const innerWords = innerWordsArr.length;

  let bestCard: {
    canonical: string;
    exact: boolean;
    exactStripped: boolean;
    sim: number;
  } | null = null;

  for (const entry of COMPILED_BRACKET_TERMS) {
    if (entry.canonical === trimmed) {
      return { canonical: entry.canonical, exact: true, exactStripped: true, sim: 1.0 };
    }
    if (entry.stripped === innerStripped || entry.compactStripped === innerCompact) {
      return {
        canonical: entry.canonical,
        exact: false,
        exactStripped: true,
        sim: 1.0,
      };
    }
    if (entry.wordCount !== innerWords) continue;
    // Skip very short 1-word non-stripped-exact matches (prevents snapping unrelated 1-word tokens)
    if (innerWords === 1 && trimmed.length <= 4) continue;

    // For longer bracketed card names (>= 3 words), if at least half the words match
    // exactly (accent-stripped) in the same positions (e.g. "[Vô ẢI KHẢ KHÍ]" -> "[Vô Giải Khả Kích]"),
    // allow a wider OCR edit budget so heavy OCR drops inside [...] are still caught reliably.
    let exactPosWords = 0;
    if (entry.wordCount >= 3) {
      for (let k = 0; k < entry.wordCount; k++) {
        if (innerWordsArr[k] === entry.wordsStripped[k]) exactPosWords++;
      }
    }
    const strongMultiWordAnchor =
      entry.wordCount >= 3 && exactPosWords >= Math.ceil(entry.wordCount / 2);

    const maxDist = strongMultiWordAnchor
      ? Math.min(5.5, Math.max(2.5, entry.canonical.length * 0.36))
      : Math.min(2.0, Math.max(1.0, entry.canonical.length * 0.22));
    const minSim = strongMultiWordAnchor ? 0.64 : 0.78;

    const dist = ocrEditDistanceFast(
      innerLower,
      innerStripped,
      entry.lower,
      entry.stripped,
      maxDist
    );
    if (dist > maxDist) continue;
    const sim = Math.max(
      0,
      1 - dist / Math.max(trimmed.length, entry.canonical.length)
    );
    if (sim >= minSim && (!bestCard || sim > bestCard.sim)) {
      bestCard = {
        canonical: entry.canonical,
        exact: false,
        exactStripped: false,
        sim,
      };
    }
  }

  return bestCard;
}

const FORBIDDEN_WORDS_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(
    (standards as { forbiddenWords?: Record<string, string> }).forbiddenWords ??
      {}
  ).map(([k, v]) => [k.toLowerCase(), v])
);

const FORBIDDEN_WORDS_RE: RegExp | null = (() => {
  const keys = Object.keys(FORBIDDEN_WORDS_MAP).sort((a, b) => b.length - a.length);
  if (keys.length === 0) return null;
  const alt = keys
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])(${alt})(?![\\p{L}\\p{N}])`, "giu");
})();

interface CompiledContextualFix {
  re: RegExp;
  replace: string;
  reason: string;
  confidence: number;
}

const COMPILED_CONTEXTUAL_FIXES: CompiledContextualFix[] = (
  (
    standards as {
      contextualFixes?: Array<{
        pattern: string;
        replace: string;
        reason: string;
        confidence?: number;
      }>;
    }
  ).contextualFixes ?? []
).map((item) => ({
  re: new RegExp(item.pattern, "giu"),
  replace: item.replace,
  reason: item.reason,
  confidence: item.confidence ?? 0.95,
}));

const COMPILED_SKILL_REFS = Array.from(
  new Set([...standards.styleRules.canonicalTerms, ...standards.skillTags])
).map((name) => ({
  canonical: name,
  lower: name.toLowerCase(),
  stripped: stripAllAccents(name),
}));

const COMBINED_VOCAB: Array<{ word: string; stripped: string }> = (() => {
  const map = new Map<string, string>();
  const addWords = (text: string) => {
    const matches = text.match(/[A-Za-zÀ-Ỹà-ỹđĐ]+/g) ?? [];
    for (const w of matches) {
      const lw = w.toLowerCase();
      if (lw.length >= 1 && !map.has(lw)) {
        map.set(lw, stripAllAccents(lw));
      }
    }
  };
  for (const w of COMMON_VI_WORDS) addWords(w);
  for (const t of standards.skillTags) addWords(t);
  for (const c of standards.cardNames) addWords(c);
  for (const mk of (standards as { markers?: string[] }).markers ?? []) addWords(mk);
  for (const p of standards.standardPhrases) addWords(p);
  for (const ct of standards.styleRules.canonicalTerms) addWords(ct);

  return Array.from(map.entries()).map(([word, stripped]) => ({ word, stripped }));
})();

const COMBINED_VOCAB_SET = new Set(COMBINED_VOCAB.map((v) => v.word));

// Full official Vietnamese syllable set (~6,571 entries from dictionary-vi + Sanguosha terms) — O(1) lookup!
const OFFICIAL_VI_DICT_SET = new Set<string>([
  ...(viSyllables as string[]),
  ...COMBINED_VOCAB_SET,
]);

// O(1) stripped-accent bucket map for instant diacritic suggestions across all 6,571 syllables
const OFFICIAL_VI_BY_STRIPPED = (() => {
  const map = new Map<string, string[]>();
  for (const w of OFFICIAL_VI_DICT_SET) {
    const st = stripAllAccents(w);
    const arr = map.get(st);
    if (arr) arr.push(w);
    else map.set(st, [w]);
  }
  return map;
})();

function applyCaseFromOriginal(
  original: string,
  canonical: string,
  forceCase: boolean,
  isSentenceStart: boolean
): string {
  if (forceCase) return canonical;
  const origStartsUpper =
    original.length > 0 &&
    original[0] === original[0].toUpperCase() &&
    original[0] !== original[0].toLowerCase();

  if (origStartsUpper || isSentenceStart) {
    return canonical[0].toUpperCase() + canonical.slice(1);
  }
  const firstWord = canonical.split(/\s+/)[0];
  if (!PROPER_FIRST_WORDS.has(firstWord) && canonical[0] !== canonical[0].toLowerCase()) {
    return canonical[0].toLowerCase() + canonical.slice(1);
  }
  return canonical;
}

interface TextToken {
  text: string;
  lower: string;
  stripped: string;
  start: number;
  end: number;
}

function tokenizeWords(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  const re = /[^\s.,;:!?()[\]»«“”"'•–—]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    const lower = raw.toLowerCase();
    tokens.push({
      text: raw,
      lower,
      stripped: stripAllAccents(lower),
      start: m.index,
      end: m.index + raw.length,
    });
  }
  return tokens;
}

function isRangeOccupied(
  occupied: Array<{ start: number; end: number }>,
  start: number,
  end: number
): boolean {
  for (let i = 0; i < occupied.length; i++) {
    if (start < occupied[i].end && end > occupied[i].start) return true;
  }
  return false;
}

// Pre-compiled dynamic Admin taxonomy (keywords + custom tags), memoized by fingerprint
interface CompiledDynamicKeyword {
  canonical: string;
  bracket: "plain" | "square" | "guillemet";
  innerText: string;
  innerLower: string;
  innerStripped: string;
  innerCompact: string;
  wordsStripped: string[];
  wordCount: number;
}

interface CompiledDynamicTaxonomy {
  fingerprint: string;
  keywords: CompiledDynamicKeyword[];
  keywordsByLen: Map<number, CompiledDynamicKeyword[]>;
  keywordByInnerKey: Map<string, CompiledDynamicKeyword>;
  maxKeywordWords: number;
  extraTagsByLen: Map<number, CompiledPhrase[]>;
  maxExtraTagWords: number;
}

const STATIC_SKILL_TAG_LOWER = new Set(
  standards.skillTags.map((t) => t.trim().toLowerCase())
);

const dynamicTaxonomyCache = new Map<string, CompiledDynamicTaxonomy>();

function compileDynamicTaxonomy(
  skillTaxonomy?: SkillTaxonomyItem[]
): CompiledDynamicTaxonomy {
  const dbKeywords = (skillTaxonomy ?? []).filter(
    (t) => t.kind === "keyword" && t.name?.trim()
  );
  const kwSource: Array<{ name: string }> =
    dbKeywords.length > 0 ? dbKeywords : SPECIAL_KEYWORD_DEFAULTS;

  const extraTagNames = (skillTaxonomy ?? [])
    .filter(
      (t) =>
        t.kind === "tag" &&
        t.name?.trim() &&
        !STATIC_SKILL_TAG_LOWER.has(t.name.trim().toLowerCase())
    )
    .map((t) => t.name.trim());

  const adminFreqNames = (skillTaxonomy ?? [])
    .filter((t) => t.kind === "frequency" && t.name?.trim())
    .map((t) => t.name.trim());

  const fingerprint =
    kwSource.map((k) => k.name.trim()).join("|") +
    "||" +
    extraTagNames.join("|") +
    "||" +
    adminFreqNames.join("|");

  const cached = dynamicTaxonomyCache.get(fingerprint);
  if (cached) return cached;

  const keywords: CompiledDynamicKeyword[] = [];
  const keywordsByLen = new Map<number, CompiledDynamicKeyword[]>();
  const keywordByInnerKey = new Map<string, CompiledDynamicKeyword>();
  let maxKeywordWords = 1;

  for (const item of kwSource) {
    const parsed = parseSpecialKeywordName(item.name);
    if (!parsed.innerKey || !parsed.innerText) continue;
    const canonical =
      parsed.bracket === "square"
        ? `[${parsed.innerText}]`
        : parsed.bracket === "guillemet"
        ? `»${parsed.innerText}«`
        : parsed.innerText;
    const innerLower = parsed.innerText.toLowerCase();
    const innerStripped = stripAllAccents(innerLower);
    const wordsStripped = innerStripped.split(/\s+/).filter(Boolean);
    const wordCount = wordsStripped.length;
    if (wordCount === 0) continue;

    const entry: CompiledDynamicKeyword = {
      canonical,
      bracket: parsed.bracket,
      innerText: parsed.innerText,
      innerLower,
      innerStripped,
      innerCompact: innerStripped.replace(/\s+/g, ""),
      wordsStripped,
      wordCount,
    };
    keywords.push(entry);
    keywordByInnerKey.set(parsed.innerKey, entry);
    if (wordCount > maxKeywordWords) maxKeywordWords = wordCount;
    const list = keywordsByLen.get(wordCount) ?? [];
    list.push(entry);
    keywordsByLen.set(wordCount, list);
  }

  const extraTagsByLen = new Map<number, CompiledPhrase[]>();
  let maxExtraTagWords = 0;
  const seenDynPhrase = new Set<string>();
  const addDynPhrase = (raw: string, forceCase: boolean) => {
    const trimmed = raw.replace(/[.,:;!?]+$/, "").trim();
    if (!trimmed) return;
    const key = `${trimmed.toLowerCase()}|${forceCase ? 1 : 0}`;
    if (seenDynPhrase.has(key)) return;
    seenDynPhrase.add(key);
    const words = trimmed.split(/\s+/);
    const entry: CompiledPhrase = {
      canonical: trimmed,
      lower: trimmed.toLowerCase(),
      stripped: stripAllAccents(trimmed),
      wordsLower: words.map((w) => w.toLowerCase()),
      wordsStripped: words.map((w) => stripAllAccents(w)),
      wordCount: words.length,
      digits: extractDigits(trimmed),
      forceCase,
    };
    if (entry.wordCount > maxExtraTagWords) maxExtraTagWords = entry.wordCount;
    const arr = extraTagsByLen.get(entry.wordCount) ?? [];
    arr.push(entry);
    extraTagsByLen.set(entry.wordCount, arr);
  };
  for (const rawTag of extraTagNames) addDynPhrase(rawTag, true);
  for (const rawFreq of adminFreqNames) addDynPhrase(rawFreq, false);

  const compiled: CompiledDynamicTaxonomy = {
    fingerprint,
    keywords,
    keywordsByLen,
    keywordByInnerKey,
    maxKeywordWords,
    extraTagsByLen,
    maxExtraTagWords,
  };

  if (dynamicTaxonomyCache.size >= 24) {
    const oldest = dynamicTaxonomyCache.keys().next().value;
    if (oldest) dynamicTaxonomyCache.delete(oldest);
  }
  dynamicTaxonomyCache.set(fingerprint, compiled);
  return compiled;
}

// LRU Cache so unchanged skill descriptions return instantaneously (<0.001ms)
const spellResultCache = new Map<string, SpellCheckResult>();

/**
 * Analyze a skill description or skill name against:
 *  0.5. Dynamic Admin keywords (`kind = "keyword"`) & custom tags (`kind = "tag"`) — highest priority
 *  1. `[CardName]` & `»SkillRef«` standards from `sanguosha-skill-standards.json`
 *  2. Dynamic n-gram fuzzy phrase matching against `standardPhrases` & `skillTags`
 *  3. Formatting & bracket balance checks (`[...]`, `»...«`, `(...)`, `“...”`, spacing)
 *  4. General-purpose Vietnamese syllable phonology validation + closest-word suggestion
 */
export function checkSkillText(
  text: string,
  mode: "description" | "name" = "description",
  options?: SpellCheckOptions
): SpellCheckResult {
  if (!text || !text.trim()) {
    return { issues: [], fixableCount: 0, warningCount: 0 };
  }

  const dyn = compileDynamicTaxonomy(options?.skillTaxonomy);
  const cacheKey = `${mode}:${dyn.fingerprint}:${text}`;
  const cached = spellResultCache.get(cacheKey);
  if (cached) return cached;

  const issues: SpellIssue[] = [];
  const occupied: Array<{ start: number; end: number }> = [];
  let seq = 0;
  const nextId = () => `sp-${++seq}`;

  const addIssue = (issue: Omit<SpellIssue, "id">) => {
    if (isRangeOccupied(occupied, issue.start, issue.end)) return;
    if (issue.suggestion !== null && issue.suggestion === issue.original) return;
    occupied.push({ start: issue.start, end: issue.end });
    issues.push({ ...issue, id: nextId() });
  };

  const tokens = tokenizeWords(text);

  // ==================== PASS 1: Admin Dynamic Keywords, `[Card Name / Marker]` & `»Skill Ref«` ====================
  // Protected bracketed ranges that forbiddenWords should never touch (proper names/markers)
  const bracketProtectedRanges: Array<{ start: number; end: number }> = [];

  if (mode === "description") {
    // Track all `»...«`, `[...]`, and `“...”` ranges so forbiddenWords never alter proper names
    for (const protectRe of [/»[^«\n]{1,40}«/g, /\[[^\]\n]{1,48}\]/g, /“[^”\n]{1,40}”/g]) {
      let pm: RegExpExecArray | null;
      while ((pm = protectRe.exec(text)) !== null) {
        bracketProtectedRanges.push({
          start: pm.index,
          end: pm.index + pm[0].length,
        });
      }
    }

    // PASS 0.5A: Dynamic Admin Keywords inside ANY brackets ([...], (...), {...}, »...«, >>...<<)
    // Always runs FIRST so Admin keyword format overrides static JSON defaults!
    if (dyn.keywords.length > 0) {
      const anyBracketKwRe =
        />>([^<\n]{1,40})<<|([(\[{»])([^()\[\]{}»«\n]{1,40})([)\]}«])/g;
      let kwm: RegExpExecArray | null;
      while ((kwm = anyBracketKwRe.exec(text)) !== null) {
        const start = kwm.index;
        const end = start + kwm[0].length;
        if (isRangeOccupied(occupied, start, end)) continue;

        const innerRaw = (kwm[1] ?? kwm[3] ?? "").trim();
        if (!innerRaw) continue;
        const innerLower = innerRaw.toLowerCase();
        const innerStripped = stripAllAccents(innerLower);
        const innerCompact = innerStripped.replace(/\s+/g, "");
        const innerWords = innerStripped.split(/\s+/).filter(Boolean);

        let matchedKw: {
          kw: CompiledDynamicKeyword;
          exactStripped: boolean;
          sim: number;
        } | null = null;

        for (const kw of dyn.keywords) {
          if (kw.innerStripped === innerStripped || kw.innerCompact === innerCompact) {
            matchedKw = { kw, exactStripped: true, sim: 1.0 };
            break;
          }
          if (kw.wordCount >= 2 && innerWords.length === kw.wordCount) {
            const exactWordHits = innerWords.filter(
              (w, idx) => w === kw.wordsStripped[idx]
            ).length;
            if (exactWordHits === 0) continue;
            const maxDist = Math.min(1.5, Math.max(1.0, kw.innerText.length * 0.18));
            const dist = ocrEditDistanceFast(
              innerLower,
              innerStripped,
              kw.innerLower,
              kw.innerStripped,
              maxDist
            );
            if (dist <= maxDist) {
              const sim = Math.max(
                0,
                1 - dist / Math.max(innerRaw.length, kw.innerText.length)
              );
              if (sim >= 0.80 && (!matchedKw || sim > matchedKw.sim)) {
                matchedKw = { kw, exactStripped: false, sim };
              }
            }
          }
        }

        if (!matchedKw) continue;
        bracketProtectedRanges.push({ start, end });
        if (kwm[0] === matchedKw.kw.canonical) {
          occupied.push({ start, end });
        } else {
          addIssue({
            start,
            end,
            original: kwm[0],
            suggestion: matchedKw.kw.canonical,
            kind: "card_name",
            confidence: matchedKw.exactStripped ? 0.95 : 0.91,
            reason: `Chuẩn hóa thuật ngữ theo Admin: ${matchedKw.kw.canonical}`,
          });
        }
      }

      // PASS 0.5B: Dynamic Admin Keywords appearing bare (unbracketed) in text
      if (tokens.length > 0) {
        for (let i = 0; i < tokens.length; i++) {
          const maxLenHere = Math.min(dyn.maxKeywordWords, tokens.length - i);
          let bestKwMatch: {
            len: number;
            start: number;
            end: number;
            slice: string;
            kw: CompiledDynamicKeyword;
            exactStripped: boolean;
            sim: number;
          } | null = null;

          for (let len = maxLenHere; len >= 1; len--) {
            const list = dyn.keywordsByLen.get(len);
            if (!list || list.length === 0) continue;

            const firstTok = tokens[i];
            const lastTok = tokens[i + len - 1];
            if (isRangeOccupied(occupied, firstTok.start, lastTok.end)) continue;
            if (isRangeOccupied(bracketProtectedRanges, firstTok.start, lastTok.end)) {
              continue;
            }

            const slice = text.slice(firstTok.start, lastTok.end);
            if (/[.;:\n\[\]»«()<>\/]/.test(slice)) continue;
            const prevCh = firstTok.start > 0 ? text[firstTok.start - 1] : "";
            const nextCh = lastTok.end < text.length ? text[lastTok.end] : "";
            if (
              prevCh === "[" ||
              prevCh === "»" ||
              nextCh === "]" ||
              nextCh === "«"
            ) {
              continue;
            }

            const sliceLower = slice.toLowerCase();
            const sliceStripped = stripAllAccents(sliceLower);
            const sliceCompact = sliceStripped.replace(/\s+/g, "");

            for (const kw of list) {
              if (slice === kw.canonical) {
                // Exact match for plain Admin keyword — reserve so downstream passes don't touch it
                occupied.push({ start: firstTok.start, end: lastTok.end });
                bestKwMatch = null;
                i += len - 1;
                len = 0; // break outer len loop
                break;
              }

              if (
                sliceStripped === kw.innerStripped ||
                sliceCompact === kw.innerCompact
              ) {
                bestKwMatch = {
                  len,
                  start: firstTok.start,
                  end: lastTok.end,
                  slice,
                  kw,
                  exactStripped: true,
                  sim: 1.0,
                };
                break;
              }

              // Light 1-char OCR fuzzy match ONLY for multi-word (>= 2 words) Admin keywords
              if (len >= 2) {
                let exactWordHits = 0;
                for (let k = 0; k < len; k++) {
                  if (tokens[i + k].stripped === kw.wordsStripped[k]) {
                    exactWordHits++;
                  }
                }
                if (exactWordHits === 0) continue;
                const maxDist = Math.min(1.25, Math.max(0.95, kw.innerText.length * 0.16));
                const dist = ocrEditDistanceFast(
                  sliceLower,
                  sliceStripped,
                  kw.innerLower,
                  kw.innerStripped,
                  maxDist
                );
                if (dist <= maxDist) {
                  const sim = Math.max(
                    0,
                    1 - dist / Math.max(slice.length, kw.innerText.length)
                  );
                  if (sim >= 0.80 && (!bestKwMatch || sim > bestKwMatch.sim)) {
                    bestKwMatch = {
                      len,
                      start: firstTok.start,
                      end: lastTok.end,
                      slice,
                      kw,
                      exactStripped: false,
                      sim,
                    };
                  }
                }
              }
            }

            if (bestKwMatch?.exactStripped) break;
          }

          if (bestKwMatch) {
            addIssue({
              start: bestKwMatch.start,
              end: bestKwMatch.end,
              original: bestKwMatch.slice,
              suggestion: bestKwMatch.kw.canonical,
              kind: "card_name",
              confidence: bestKwMatch.exactStripped ? 0.94 : 0.90,
              reason: `Chuẩn hóa thuật ngữ theo Admin: ${bestKwMatch.kw.canonical}`,
            });
            i += bestKwMatch.len - 1;
          }
        }
      }
    }

    // PASS 1A: Strict `[Card Name]` & `[Marker]` matching against `cardNames` + `markers`
    // Snaps ANY accent/diacritic or 1-2 char OCR slip (e.g. [Quyết Đầu] -> [Quyết Đấu],
    // [Điệu Hõ Ly Sơn] -> [Điệu Hổ Ly Sơn], [CẩmNang] -> [Cẩm Nang]) unconditionally!
    const cardBracketRe = /\[([^\]\n]{1,48})\]/g;
    let bm: RegExpExecArray | null;
    while ((bm = cardBracketRe.exec(text)) !== null) {
      const matched = matchCompiledBracketTerm(bm[1]);
      if (!matched) continue;

      if (matched.exact) {
        // Reserve exact valid `[Card Name]` so downstream passes never touch it
        occupied.push({ start: bm.index, end: bm.index + bm[0].length });
      } else {
        addIssue({
          start: bm.index,
          end: bm.index + bm[0].length,
          original: bm[0],
          suggestion: `[${matched.canonical}]`,
          kind: "card_name",
          confidence: matched.exactStripped ? 0.97 : 0.93,
          reason: `Chuẩn hóa tên lá bài / tiêu ký: [${matched.canonical}]`,
        });
      }
    }

    // PASS 1A-2: Wrong or mismatched brackets around card names / card types / markers
    // e.g. (Cẩm Nang) -> [Cẩm Nang], (Sát) -> [Sát], [Trang Bị) -> [Trang Bị], {Tửu} -> [Tửu]
    // Suggestion-only (confidence 0.84 < 0.85 so never auto-mutates silently on OCR/blur).
    const wrongBracketRe = /([(\[{])([^()\[\]{}\n]{1,48})([)\]}])/g;
    let wb: RegExpExecArray | null;
    while ((wb = wrongBracketRe.exec(text)) !== null) {
      if (wb[1] === "[" && wb[3] === "]") continue;
      const start = wb.index;
      const end = start + wb[0].length;
      if (isRangeOccupied(occupied, start, end)) continue;

      const matched = matchCompiledBracketTerm(wb[2]);
      if (!matched) continue;

      bracketProtectedRanges.push({ start, end });
      addIssue({
        start,
        end,
        original: wb[0],
        suggestion: `[${matched.canonical}]`,
        kind: "card_name",
        confidence: 0.84,
        reason: `Tên bài / loại bài / tiêu ký dùng ngoặc vuông: [${matched.canonical}]`,
      });
    }

    // PASS 1A-3: Bare (unbracketed) card names / 3 card types / sub-types / markers
    // Protected by strict Vietnamese context guards (never flags "Sát thương", "khu trang bị",
    // "ô trang bị", verb "trang bị lá...", "về cơ bản", or "-0.5 Âm Dương Ngư").
    if (BARE_CARD_TERM_RE) {
      BARE_CARD_TERM_RE.lastIndex = 0;
      let cm: RegExpExecArray | null;
      while ((cm = BARE_CARD_TERM_RE.exec(text)) !== null) {
        const start = cm.index;
        const end = start + cm[0].length;
        if (isRangeOccupied(occupied, start, end)) continue;
        if (
          bracketProtectedRanges.some((r) => start < r.end && end > r.start)
        ) {
          continue;
        }
        // Skip half-bracketed tokens (already handled by PASS 1A-2 or bracket checker)
        const prevChar = start > 0 ? text[start - 1] : "";
        const nextChar = end < text.length ? text[end] : "";
        if (prevChar === "[" || nextChar === "]") continue;

        const rawMatch = cm[0];
        const compactKey = stripAllAccents(rawMatch.toLowerCase()).replace(
          /\s+/g,
          ""
        );
        const entry = BRACKET_TERM_BY_COMPACT_STRIPPED.get(compactKey);
        if (!entry) continue;

        const beforeSlice = text.slice(Math.max(0, start - 36), start);
        const afterSlice = text.slice(end, Math.min(text.length, end + 28));

        if (!passesBareCardGuards(entry, rawMatch, start, beforeSlice, afterSlice)) {
          continue;
        }

        addIssue({
          start,
          end,
          original: rawMatch,
          suggestion: `[${entry.canonical}]`,
          kind: "card_name",
          confidence: 0.83,
          reason: `Bọc ngoặc vuông cho tên bài / loại bài / tiêu ký: [${entry.canonical}]`,
        });
      }
    }

    // PASS 1A-4: Accent-insensitive O(1) n-gram lookup for bare multi-word card names / types / markers
    // Catches OCR accent slips outside brackets like "Phong Cu" -> "[Phòng Cụ]",
    // "Bát Quải Trân" -> "[Bát Quái Trận]" while preserving all Vietnamese context guards.
    if (tokens.length >= 2) {
      for (let i = 0; i < tokens.length; i++) {
        const maxLenHere = Math.min(MAX_BRACKET_TERM_WORDS, tokens.length - i);
        for (let len = maxLenHere; len >= 2; len--) {
          const firstTok = tokens[i];
          const lastTok = tokens[i + len - 1];
          const start = firstTok.start;
          const end = lastTok.end;
          if (isRangeOccupied(occupied, start, end)) continue;
          if (isRangeOccupied(bracketProtectedRanges, start, end)) continue;

          const slice = text.slice(start, end);
          if (/[.;:\n\[\]»«()<>\/]/.test(slice)) continue;
          const prevChar = start > 0 ? text[start - 1] : "";
          const nextChar = end < text.length ? text[end] : "";
          if (prevChar === "[" || nextChar === "]") continue;

          let strippedKey = tokens[i].stripped;
          for (let k = 1; k < len; k++) {
            strippedKey += " " + tokens[i + k].stripped;
          }
          const entry = BRACKET_MULTIWORD_BY_STRIPPED.get(strippedKey);
          if (!entry) continue;

          const beforeSlice = text.slice(Math.max(0, start - 36), start);
          const afterSlice = text.slice(end, Math.min(text.length, end + 28));
          if (!passesBareCardGuards(entry, slice, start, beforeSlice, afterSlice)) {
            continue;
          }

          const hasAccentSlip = slice.toLowerCase() !== entry.lower;
          addIssue({
            start,
            end,
            original: slice,
            suggestion: `[${entry.canonical}]`,
            kind: "card_name",
            confidence: hasAccentSlip ? 0.91 : 0.83,
            reason: hasAccentSlip
              ? `Sửa chính tả & bọc ngoặc vuông: [${entry.canonical}]`
              : `Bọc ngoặc vuông cho tên bài / loại bài / tiêu ký: [${entry.canonical}]`,
          });
          i += len - 1;
          break;
        }
      }
    }

    const skillRefRe = /»([^«\n]{2,32})«/g;
    let sm: RegExpExecArray | null;
    while ((sm = skillRefRe.exec(text)) !== null) {
      const inner = sm[1].trim();
      const innerLower = inner.toLowerCase();
      const innerStripped = stripAllAccents(innerLower);
      let best: { canonical: string; sim: number } | null = null;
      for (const ref of COMPILED_SKILL_REFS) {
        if (ref.canonical === inner) {
          best = null;
          break;
        }
        const dist = ocrEditDistanceFast(
          innerLower,
          innerStripped,
          ref.lower,
          ref.stripped,
          1.8
        );
        if (dist > 1.8) continue;
        const sim = Math.max(0, 1 - dist / Math.max(inner.length, ref.canonical.length));
        if (sim >= 0.74 && (!best || sim > best.sim)) {
          best = { canonical: ref.canonical, sim };
        }
      }
      if (best) {
        addIssue({
          start: sm.index,
          end: sm.index + sm[0].length,
          original: sm[0],
          suggestion: `»${best.canonical}«`,
          kind: "standard_phrase",
          confidence: 0.93,
          reason: `Chuẩn hóa tên kỹ năng tham chiếu`,
        });
      }
    }
  }

  // ==================== PASS 2: Fast Pre-Filtered N-Gram Matching ====================
  if (mode === "description" && tokens.length >= 2) {
    const effectiveMaxPhraseWords = Math.max(
      MAX_PHRASE_WORDS,
      dyn.maxExtraTagWords
    );
    for (let i = 0; i < tokens.length; i++) {
      let bestMatch: {
        len: number;
        start: number;
        end: number;
        original: string;
        suggestion: string;
        confidence: number;
        reason: string;
        score: number;
      } | null = null;

      const maxLenHere = Math.min(effectiveMaxPhraseWords, tokens.length - i);

      for (let len = maxLenHere; len >= 2; len--) {
        const staticPhrases = COMPILED_PHRASES_BY_LEN.get(len);
        const dynTagPhrases = dyn.extraTagsByLen.get(len);
        if (!staticPhrases && !dynTagPhrases) continue;
        const phrases =
          staticPhrases && dynTagPhrases
            ? [...dynTagPhrases, ...staticPhrases]
            : dynTagPhrases ?? staticPhrases!;

        const firstTok = tokens[i];
        const lastTok = tokens[i + len - 1];
        if (isRangeOccupied(occupied, firstTok.start, lastTok.end)) continue;

        const slice = text.slice(firstTok.start, lastTok.end);
        if (/[.;:\n\[\]»«()]/.test(slice)) continue;

        const sliceLower = slice.toLowerCase();
        const sliceStripped = stripAllAccents(sliceLower);
        const sliceDigits = extractDigits(slice);

        for (let pIdx = 0; pIdx < phrases.length; pIdx++) {
          const phrase = phrases[pIdx];
          if (slice === phrase.canonical) {
            if (dynTagPhrases && pIdx < dynTagPhrases.length) {
              // Exact match for custom Admin tag — reserve so PASS 4 never marks its words unknown
              occupied.push({ start: firstTok.start, end: lastTok.end });
            }
            continue;
          }
          if (slice.includes("/") !== phrase.canonical.includes("/")) continue;
          if (sliceDigits !== phrase.digits) continue;

          // Ultra-fast length pre-filter (rejects ~80% in O(1))
          const maxLenDiff = Math.max(2, Math.floor(phrase.canonical.length * 0.22));
          if (Math.abs(slice.length - phrase.canonical.length) > maxLenDiff) {
            continue;
          }

          // Ultra-fast word-overlap pre-filter (rejects ~95% of remaining phrases before DP!)
          // At least half the words must share exact stripped form OR same length ±1 & 1 common char
          let closeWords = 0;
          for (let k = 0; k < len; k++) {
            const tokSt = tokens[i + k].stripped;
            const phrSt = phrase.wordsStripped[k];
            if (
              tokSt === phrSt ||
              (Math.abs(tokSt.length - phrSt.length) <= 1 &&
                (tokSt[0] === phrSt[0] ||
                  tokSt[tokSt.length - 1] === phrSt[phrSt.length - 1]))
            ) {
              closeWords++;
            }
          }
          if (closeWords * 2 < len) continue;

          const maxLen = Math.max(slice.length, phrase.canonical.length);
          const minSim = len <= 2 ? 0.83 : len <= 3 ? 0.81 : 0.8;
          const maxAllowedDist = (1 - minSim) * maxLen;

          const dist = ocrEditDistanceFast(
            sliceLower,
            sliceStripped,
            phrase.lower,
            phrase.stripped,
            maxAllowedDist
          );

          if (dist === 0 && phrase.forceCase && slice !== phrase.canonical) {
            const score = 1.0 + len * 0.02;
            if (!bestMatch || score > bestMatch.score) {
              bestMatch = {
                len,
                start: firstTok.start,
                end: lastTok.end,
                original: slice,
                suggestion: phrase.canonical,
                confidence: 0.92,
                reason: `Viết hoa đúng chuẩn thuật ngữ Tam Quốc Sát`,
                score,
              };
            }
            continue;
          }

          if (dist > maxAllowedDist || dist === 0) continue;
          const sim = Math.max(0, 1 - dist / maxLen);

          let suspiciousWordChanged = 0;
          let realDifferentWords = 0;
          for (let k = 0; k < len; k++) {
            const tok = tokens[i + k];
            const wA = tok.lower;
            const wB = phrase.wordsLower[k];
            if (wA === wB) continue;
            if (
              COMBINED_VOCAB_SET.has(wA) &&
              tok.stripped !== phrase.wordsStripped[k]
            ) {
              const wDist = ocrEditDistanceFast(
                wA,
                tok.stripped,
                wB,
                phrase.wordsStripped[k],
                2
              );
              if (wDist >= 1.1) {
                if (KNOWN_OCR_WORD_SWAPS.has(`${wA}->${wB}`)) {
                  suspiciousWordChanged++;
                } else {
                  realDifferentWords++;
                }
              } else {
                suspiciousWordChanged++;
              }
            } else {
              suspiciousWordChanged++;
            }
          }

          if (realDifferentWords > 0 || suspiciousWordChanged === 0) continue;

          const beforeText = text.slice(0, firstTok.start).trimEnd();
          const isSentenceStart =
            beforeText.length === 0 || /[.!?;\n•]$/.test(beforeText);

          const suggestion = applyCaseFromOriginal(
            slice,
            phrase.canonical,
            phrase.forceCase,
            isSentenceStart
          );

          if (suggestion !== slice) {
            const score = sim + len * 0.015;
            if (!bestMatch || score > bestMatch.score) {
              bestMatch = {
                len,
                start: firstTok.start,
                end: lastTok.end,
                original: slice,
                suggestion,
                confidence: sim >= 0.86 ? 0.93 : 0.84,
                reason: `Khớp mẫu câu chuẩn: "${phrase.canonical}"`,
                score,
              };
            }
          }
        }
      }

      if (bestMatch) {
        addIssue({
          start: bestMatch.start,
          end: bestMatch.end,
          original: bestMatch.original,
          suggestion: bestMatch.suggestion,
          kind: "standard_phrase",
          confidence: bestMatch.confidence,
          reason: bestMatch.reason,
        });
        i += bestMatch.len - 1;
      }
    }
  }

  // ==================== PASS 2.5: Sanguosha Terminology & Editorial Style Rules ====================
  if (mode === "description") {
    const styleFixRules: Array<{
      re: RegExp;
      replace: (m: RegExpExecArray) => string;
      confidence: number;
      reason: string;
    }> = [
      {
        re: /hiệu\s+ứng\s+cường\s+hóa/gi,
        replace: () => "Hiệu quả Ứng Biến",
        confidence: 0.95,
        reason: 'Quy chuẩn thuật ngữ: đổi thành "Hiệu quả Ứng Biến"',
      },
      {
        re: /hồi\s+(?:phục\s+)?sinh\s+lực\s+đến\s*(?:=|bằng)\s*giới\s+hạn\s+sinh\s+lực/gi,
        replace: (m) =>
          m[0][0] === m[0][0].toUpperCase()
            ? "Hồi sinh lực đến tối đa"
            : "hồi sinh lực đến tối đa",
        confidence: 0.95,
        reason: 'Quy chuẩn thuật ngữ: đổi thành "Hồi sinh lực đến tối đa"',
      },
      {
        re: /phạm\s+vi\s+công\s+kích/gi,
        replace: () => "Tầm Đánh",
        confidence: 0.94,
        reason: 'Quy chuẩn thuật ngữ: đổi thành "Tầm Đánh"',
      },
      {
        re: /\btầm\s+với\s+1\b/gi,
        replace: (m) =>
          m[0][0] === m[0][0].toUpperCase() ? "Tầm 1" : "tầm 1",
        confidence: 0.94,
        reason: 'Quy chuẩn thuật ngữ: Tầm với 1 → "tầm 1"',
      },
      {
        re: /\btầm\s+với\b/gi,
        replace: (m) =>
          m[0][0] === m[0][0].toUpperCase() ? "Cự ly" : "cự ly",
        confidence: 0.92,
        reason: 'Quy chuẩn thuật ngữ: Tầm với → "cự ly"',
      },
      {
        re: /\blụm\s+(bài|\d+\s+lá)\b/gi,
        replace: (m) =>
          (m[0][0] === m[0][0].toUpperCase() ? "Thu lấy " : "thu lấy ") + m[1],
        confidence: 0.92,
        reason: 'Quy chuẩn thuật ngữ: Lụm bài → "thu lấy"',
      },
      {
        re: /\bban\s+choi\b/gi,
        replace: (m) =>
          m[0][0] === m[0][0].toUpperCase() ? "Bàn chơi" : "bàn chơi",
        confidence: 0.96,
        reason: 'Sửa thuật ngữ "bàn chơi" (khu trang bị & phán xét)',
      },
      {
        re: /\b(trên|ở|từ|vào|của)\s+bạn\s+chơi\b/gi,
        replace: (m) => `${m[1]} bàn chơi`,
        confidence: 0.94,
        reason: 'Sửa nhầm "bạn chơi" → "bàn chơi"',
      },
    ];

    for (const rule of styleFixRules) {
      let m: RegExpExecArray | null;
      while ((m = rule.re.exec(text)) !== null) {
        const s = m.index;
        const e = s + m[0].length;
        if (isRangeOccupied(occupied, s, e)) continue;
        const sug = rule.replace(m);
        if (sug === m[0]) continue;
        addIssue({
          start: s,
          end: e,
          original: m[0],
          suggestion: sug,
          kind: "standard_phrase",
          confidence: rule.confidence,
          reason: rule.reason,
        });
      }
    }
    // PASS 2.6: JSON-driven Contextual Fixes (e.g. "rút 1 là" -> "rút 1 lá", "có thế" -> "có thể")
    for (const cRule of COMPILED_CONTEXTUAL_FIXES) {
      cRule.re.lastIndex = 0;
      let cm: RegExpExecArray | null;
      while ((cm = cRule.re.exec(text)) !== null) {
        const s = cm.index;
        const e = s + cm[0].length;
        if (isRangeOccupied(occupied, s, e)) continue;
        let effectiveReplace = cRule.replace;
        // If Admin defined Trọng Chú with a specific format (plain vs [] vs »«), follow Admin!
        if (effectiveReplace === "Trọng Chú") {
          const adminTrongChu = dyn.keywordByInnerKey.get("trong chu");
          if (adminTrongChu) effectiveReplace = adminTrongChu.canonical;
        }
        const rawRepl = cm[0].replace(
          new RegExp(cRule.re.source, "iu"),
          effectiveReplace
        );
        // Preserve leading uppercase if original started uppercase (except forced canonical brackets/tags)
        const sug =
          cm[0][0] === cm[0][0].toUpperCase() &&
          cm[0][0] !== cm[0][0].toLowerCase() &&
          rawRepl[0] === rawRepl[0].toLowerCase() &&
          rawRepl[0] !== rawRepl[0].toUpperCase()
            ? rawRepl[0].toUpperCase() + rawRepl.slice(1)
            : rawRepl;
        if (sug === cm[0]) continue;
        addIssue({
          start: s,
          end: e,
          original: cm[0],
          suggestion: sug,
          kind: "standard_phrase",
          confidence: cRule.confidence,
          reason: cRule.reason,
        });
      }
    }

    // PASS 2.7: JSON-driven Forbidden Words (words that NEVER appear in Sanguosha descriptions,
    // e.g. "mát" -> "mất", "hài" -> "bài", "thi" -> "thì" — skips inside [...], »...«, “...”)
    if (FORBIDDEN_WORDS_RE) {
      FORBIDDEN_WORDS_RE.lastIndex = 0;
      let fm: RegExpExecArray | null;
      while ((fm = FORBIDDEN_WORDS_RE.exec(text)) !== null) {
        const s = fm.index;
        const e = s + fm[0].length;
        if (isRangeOccupied(occupied, s, e)) continue;
        if (isRangeOccupied(bracketProtectedRanges, s, e)) continue;
        const orig = fm[0];
        const baseRepl = FORBIDDEN_WORDS_MAP[orig.toLowerCase()];
        if (!baseRepl) continue;
        const sug =
          orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()
            ? baseRepl[0].toUpperCase() + baseRepl.slice(1)
            : baseRepl;
        if (sug === orig) continue;
        addIssue({
          start: s,
          end: e,
          original: orig,
          suggestion: sug,
          kind: "spelling",
          confidence: 0.96,
          reason: `Từ "${orig}" không dùng trong Tam Quốc Sát — đổi thành "${sug}"`,
        });
      }
    }
  }

  // ==================== PASS 3: Formatting, Spacing & Bracket Integrity ====================
  const jammedNumRe = /(?<![\p{L}\d])(\d+)(\p{L}{2,})(?![\p{L}\d])/gu;
  let jm: RegExpExecArray | null;
  while ((jm = jammedNumRe.exec(text)) !== null) {
    if (/^\d+[vx]\d+$/i.test(jm[0])) continue;
    addIssue({
      start: jm.index,
      end: jm.index + jm[0].length,
      original: jm[0],
      suggestion: `${jm[1]} ${jm[2]}`,
      kind: "format",
      confidence: 0.95,
      reason: "Thiếu khoảng trắng giữa số và chữ",
    });
  }

  const jammedCamelRe = /(?<![\p{L}\d])(\p{Lu}\p{Ll}+)(\p{Lu}\p{Ll}+)(?![\p{L}\d])/gu;
  let cm: RegExpExecArray | null;
  while ((cm = jammedCamelRe.exec(text)) !== null) {
    addIssue({
      start: cm.index,
      end: cm.index + cm[0].length,
      original: cm[0],
      suggestion: `${cm[1]} ${cm[2]}`,
      kind: "format",
      confidence: 0.94,
      reason: "Thiếu khoảng trắng giữa hai từ viết hoa",
    });
  }

  const badSpaceRe = / {2,}| +([.,;:])/g;
  let spm: RegExpExecArray | null;
  while ((spm = badSpaceRe.exec(text)) !== null) {
    addIssue({
      start: spm.index,
      end: spm.index + spm[0].length,
      original: spm[0],
      suggestion: spm[1] ? spm[1] : " ",
      kind: "format",
      confidence: 0.95,
      reason: spm[1]
        ? `Thừa khoảng trắng trước dấu "${spm[1]}"`
        : "Thừa khoảng trắng liên tiếp",
    });
  }

  if (mode === "description") {
    // Ignore Chuyển Hoán Kỹ state markers like «1», «2» when checking »...« balance
    const guillemetScanText = text.replace(/«\s*\d+\s*»/g, (m) =>
      " ".repeat(m.length)
    );
    const pairs: Array<[string, string, string]> = [
      ["[", "]", "ngoặc vuông [...]"],
      ["»", "«", "ngoặc kỹ năng »...«"],
      ["(", ")", "ngoặc tròn (...)"],
      ["“", "”", "ngoặc kép “...”"],
    ];
    for (const [openCh, closeCh, label] of pairs) {
      const scanStr = openCh === "»" ? guillemetScanText : text;
      let depth = 0;
      let lastOpenIdx = -1;
      for (let idx = 0; idx < scanStr.length; idx++) {
        if (scanStr[idx] === openCh) {
          depth++;
          lastOpenIdx = idx;
        } else if (scanStr[idx] === closeCh) {
          if (depth === 0) {
            addIssue({
              start: idx,
              end: idx + 1,
              original: closeCh,
              suggestion: null,
              kind: "format",
              confidence: 0.7,
              reason: `Dư dấu đóng ${label}`,
            });
          } else {
            depth--;
          }
        }
      }
      if (depth > 0 && lastOpenIdx >= 0) {
        addIssue({
          start: lastOpenIdx,
          end: Math.min(text.length, lastOpenIdx + 12),
          original: text.slice(lastOpenIdx, Math.min(text.length, lastOpenIdx + 12)),
          suggestion: null,
          kind: "format",
          confidence: 0.7,
          reason: `Thiếu dấu đóng ${label}`,
        });
      }
    }
  }

  // ==================== PASS 4: General Vietnamese Syllable Phonology Check ====================
  for (const tok of tokens) {
    if (isRangeOccupied(occupied, tok.start, tok.end)) continue;

    const subParts = tok.text.split("/");
    let subOffset = tok.start;

    for (const rawPart of subParts) {
      const partStart = subOffset;
      const partEnd = subOffset + rawPart.length;
      subOffset = partEnd + 1;

      const part = rawPart.trim();
      if (!part) continue;
      if (isRangeOccupied(occupied, partStart, partEnd)) continue;

      if (/^[+\-–—=<>≤≥≠!•·~×*→←↑↓]+$/.test(part)) continue;
      if (/^[+\-≤≥<>=]?\d+(?:[.,\-]\d+)?%?$/.test(part)) continue;
      if (/^[+\-]?[XYZ]$/i.test(part)) continue;
      if (/^[♠♥♣♦]+$/.test(part)) continue;
      if (ALLOWED_TOKEN_SET.has(part.toLowerCase())) continue;

      const cleanLower = part.toLowerCase();
      // Fast O(1) official Vietnamese dictionary check (dictionary-vi + Sanguosha vocabulary)
      if (OFFICIAL_VI_DICT_SET.has(cleanLower)) continue;

      const isCapitalizedProper =
        part[0] === part[0].toUpperCase() && part[0] !== part[0].toLowerCase();
      // Allow capitalized proper Han-Viet names (generals/places) if phonologically valid
      if (isCapitalizedProper && isValidVietnameseSyllable(part)) continue;

      const cleanStripped = stripAllAccents(cleanLower.replace(/[^a-zà-ỹđ]/gi, ""));

      let bestWord: { word: string; sim: number } | null = null;
      if (part.length >= 2 && /[a-zà-ỹđ]/i.test(part)) {
        // 1. O(1) same-stripped-accent lookup across all 6,571 official Vietnamese syllables
        const sameStripped = OFFICIAL_VI_BY_STRIPPED.get(cleanStripped);
        if (sameStripped) {
          for (const cand of sameStripped) {
            const dist = ocrEditDistanceFast(
              cleanLower,
              cleanStripped,
              cand,
              cleanStripped,
              1.2
            );
            const sim = Math.max(0, 1 - dist / Math.max(part.length, cand.length));
            // Prefer core Sanguosha/common vocab on ties
            const boost = COMBINED_VOCAB_SET.has(cand) ? 0.03 : 0;
            if (sim >= 0.72 && (!bestWord || sim + boost > bestWord.sim)) {
              bestWord = { word: cand, sim: sim + boost };
            }
          }
        }
        // 2. Fuzzy OCR edit-distance lookup across core Sanguosha + common Vietnamese vocab
        for (const v of COMBINED_VOCAB) {
          if (Math.abs(v.word.length - part.length) > 2) continue;
          const dist = ocrEditDistanceFast(
            cleanLower,
            cleanStripped,
            v.word,
            v.stripped,
            1.2
          );
          if (dist > 1.2) continue;
          const sim = Math.max(0, 1 - dist / Math.max(part.length, v.word.length));
          if (sim >= 0.72 && (!bestWord || sim > bestWord.sim)) {
            bestWord = { word: v.word, sim };
          }
        }
      }

      if (bestWord) {
        const startsUpper = isCapitalizedProper;
        const sug = startsUpper
          ? bestWord.word[0].toUpperCase() + bestWord.word.slice(1)
          : bestWord.word;
        addIssue({
          start: partStart,
          end: partEnd,
          original: part,
          suggestion: sug,
          kind: "spelling",
          confidence: bestWord.sim >= 0.82 ? 0.9 : 0.78,
          reason: `Không có trong từ điển tiếng Việt — gợi ý "${sug}"`,
        });
      } else if (!isValidVietnameseSyllable(part)) {
        addIssue({
          start: partStart,
          end: partEnd,
          original: part,
          suggestion: null,
          kind: "unknown_word",
          confidence: 0.6,
          reason: "Từ không hợp lệ tiếng Việt (nghi lỗi chính tả hoặc rác OCR)",
        });
      } else {
        addIssue({
          start: partStart,
          end: partEnd,
          original: part,
          suggestion: null,
          kind: "unknown_word",
          confidence: 0.55,
          reason: "Không có trong từ điển tiếng Việt (hãy kiểm tra lại dấu/chính tả)",
        });
      }
    }
  }

  issues.sort((a, b) => a.start - b.start);

  const fixableCount = issues.filter((i) => i.suggestion !== null).length;
  const warningCount = issues.length - fixableCount;
  const result: SpellCheckResult = { issues, fixableCount, warningCount };

  if (spellResultCache.size >= 600) {
    const oldest = spellResultCache.keys().next().value;
    if (oldest) spellResultCache.delete(oldest);
  }
  spellResultCache.set(cacheKey, result);
  return result;
}

export function applySingleSpellFix(text: string, issue: SpellIssue): string {
  if (issue.suggestion === null) return text;
  if (text.slice(issue.start, issue.end) !== issue.original) {
    return text.replace(issue.original, issue.suggestion);
  }
  return text.slice(0, issue.start) + issue.suggestion + text.slice(issue.end);
}

export function applyAllSpellFixes(
  text: string,
  minConfidence = 0,
  mode: "description" | "name" = "description",
  options?: SpellCheckOptions
): { text: string; appliedCount: number } {
  let current = text;
  let totalApplied = 0;

  for (let pass = 0; pass < 2; pass++) {
    const { issues } = checkSkillText(current, mode, options);
    const fixable = issues
      .filter((i) => i.suggestion !== null && i.confidence >= minConfidence)
      .sort((a, b) => b.start - a.start);

    if (fixable.length === 0) break;

    for (const issue of fixable) {
      if (issue.suggestion === null) continue;
      current =
        current.slice(0, issue.start) +
        issue.suggestion +
        current.slice(issue.end);
      totalApplied++;
    }
  }

  return { text: current, appliedCount: totalApplied };
}
