import type { CardSkill } from "@/types/database";

export interface ParsedOcrResult {
  name?: string;
  name_zh?: string;
  title?: string;
  factionSlug?: string;
  hp?: number;
  skills: CardSkill[];
  rawText: string;
}

const TAG_PATTERNS: Array<{ pattern: RegExp; tag: string }> = [
  { pattern: /tỏa\s*định\s*kỹ|toa\s*dinh\s*ky|锁定技|鎖定技/i, tag: "Tỏa Định Kỹ" },
  { pattern: /hạn\s*định\s*kỹ|han\s*dinh\s*ky|限定技/i, tag: "Hạn Định Kỹ" },
  { pattern: /giác\s*tỉnh\s*kỹ|giac\s*tinh\s*ky|觉醒技|覺醒技/i, tag: "Giác Tỉnh Kỹ" },
  { pattern: /chủ\s*công\s*kỹ|chu\s*cong\s*ky|主公技/i, tag: "Chủ Công Kỹ" },
  { pattern: /chuyển\s*hoán\s*kỹ|chuyen\s*hoan\s*ky|转换技|轉換技/i, tag: "Chuyển Hoán Kỹ" },
  { pattern: /sứ\s*mệnh\s*kỹ|su\s*menh\s*ky|使命技/i, tag: "Sứ Mệnh Kỹ" },
  { pattern: /trận\s*pháp\s*kỹ|tran\s*phap\s*ky|阵法技|陣法技/i, tag: "Trận Pháp Kỹ" },
  { pattern: /chủ\s*tướng\s*kỹ|chu\s*tuong\s*ky|主将技|主將技/i, tag: "Chủ Tướng Kỹ" },
  { pattern: /phó\s*tướng\s*kỹ|pho\s*tuong\s*ky|副将技|副將技/i, tag: "Phó Tướng Kỹ" },
  { pattern: /châu\s*liên|珠联璧合|珠聯璧合/i, tag: "Quốc Chiến" },
];

const FACTION_PATTERNS: Array<{ pattern: RegExp; slug: string }> = [
  { pattern: /\b(ngụy|nguy)\b|魏/i, slug: "wei" },
  { pattern: /\b(thục|thuc)\b|蜀/i, slug: "shu" },
  { pattern: /\b(ngô|ngo)\b|吴|吳/i, slug: "wu" },
  { pattern: /\b(quần|quan)\b|群/i, slug: "qun" },
  { pattern: /\b(tấn|tan)\b|晋|晉/i, slug: "jin" },
];

function detectTags(text: string): string[] {
  const tags: string[] = [];
  for (const { pattern, tag } of TAG_PATTERNS) {
    if (pattern.test(text) && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  return tags;
}

function containsChinese(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

/**
 * Rule-based Sanguosha card parser for raw OCR output (Vietnamese & Chinese).
 * Extracts skill headers (`【Tên Skill】`, `Tên Skill:`, `Tên Skill — ...`),
 * detects standard skill tags, faction hints, and optional general name/title.
 */
export function parseSanguoshaOcrText(rawText: string): ParsedOcrResult {
  const cleaned = rawText
    .replace(/\r\n/g, "\n")
    .replace(/[|¦]/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let factionSlug: string | undefined;
  for (const { pattern, slug } of FACTION_PATTERNS) {
    if (pattern.test(cleaned)) {
      factionSlug = slug;
      break;
    }
  }

  // Detect HP hint e.g. "4 máu", "3.5 HP", "体力：3"
  let hp: number | undefined;
  const hpMatch = cleaned.match(/(\d(?:\.5)?)\s*(?:máu|mau|hp|sinh lực|thể lực|体力)/i);
  if (hpMatch) {
    const val = parseFloat(hpMatch[1]);
    if (!Number.isNaN(val) && val > 0 && val <= 10) {
      hp = val;
    }
  }

  const skills: CardSkill[] = [];
  const headerCandidates: string[] = [];

  // Pattern A: 【Skill Name】 Description...
  // Pattern B: [Skill Name] Description...
  // Pattern C: Short Title: Description... (Vietnamese/Chinese colon)
  const skillStartRegex =
    /^(?:[【\[]\s*([^】\]]{1,24})\s*[】\]]\s*[:：\-—]?\s*(.*)|([A-ZÀ-Ỹa-zà-ỹ\u4e00-\u9fff][^\n:：]{1,22})\s*[:：]\s*(.+))$/;

  let currentSkill: CardSkill | null = null;

  for (const line of lines) {
    const match = line.match(skillStartRegex);
    if (match) {
      const skillName = (match[1] ?? match[3] ?? "").trim();
      const firstDesc = (match[2] ?? match[4] ?? "").trim();

      // Skip metadata labels like "Thế lực: Ngụy" or "Pack: Trận"
      if (
        /^(thế lực|pack|máu|giới tính|xưng hào|châu liên|mã thẻ|số thứ tự|势力|体力|称号)$/i.test(
          skillName
        )
      ) {
        continue;
      }

      if (currentSkill) {
        currentSkill.tags = detectTags(currentSkill.description);
        skills.push(currentSkill);
      }

      const isZh = containsChinese(skillName);
      currentSkill = {
        id: `ocr-skill-${skills.length + 1}`,
        name: isZh ? skillName : skillName,
        name_zh: isZh ? skillName : null,
        tags: [],
        description: firstDesc,
      };
    } else if (currentSkill) {
      currentSkill.description = currentSkill.description
        ? `${currentSkill.description} ${line}`
        : line;
    } else {
      headerCandidates.push(line);
    }
  }

  if (currentSkill) {
    currentSkill.tags = detectTags(currentSkill.description);
    skills.push(currentSkill);
  }

  // If no structured skill pattern matched, create one skill block from the full text
  // so user can still one-click transfer into the editor.
  if (skills.length === 0 && cleaned.length > 0) {
    skills.push({
      id: "ocr-skill-1",
      name: "Kỹ năng 1",
      name_zh: null,
      tags: detectTags(cleaned),
      description: cleaned,
    });
  }

  // Try to extract name / title from short lines above the first skill
  let name: string | undefined;
  let name_zh: string | undefined;
  let title: string | undefined;

  const shortHeaders = headerCandidates.filter(
    (h) => h.length >= 2 && h.length <= 32
  );
  if (shortHeaders.length === 1) {
    if (containsChinese(shortHeaders[0])) {
      name_zh = shortHeaders[0];
      name = shortHeaders[0];
    } else {
      name = shortHeaders[0];
    }
  } else if (shortHeaders.length >= 2) {
    title = shortHeaders[0];
    name = shortHeaders[1];
    if (containsChinese(shortHeaders[1])) {
      name_zh = shortHeaders[1];
    }
  }

  return {
    name,
    name_zh,
    title,
    factionSlug,
    hp,
    skills,
    rawText: cleaned,
  };
}
