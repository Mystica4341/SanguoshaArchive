import type {
  CardWithRelations,
  ImageProposalNote,
  SkillTaxonomyItem,
} from "@/types/database";
import type { CardErrorItem } from "./card-error-types";
import { checkSkillText } from "./skill-spellcheck";

export type { CardErrorItem, CardErrorKind } from "./card-error-types";
export { formatCardErrorBadgeLabel } from "./card-error-types";

export interface CardErrorCheckContext {
  tagSet: Set<string>;
  freqSet: Set<string>;
  pendingImageReports: Record<string, ImageProposalNote[]>;
}

const BRACKET_PAIRS: Array<[string, string, string]> = [
  ["[", "]", "ngoặc vuông [...]"],
  ["(", ")", "ngoặc tròn (...)"],
  ["»", "«", "ngoặc kỹ năng »...«"],
  ["“", "”", "ngoặc kép “...”"],
];

function checkUnmatchedBrackets(text: string): string[] {
  const errs: string[] = [];
  for (const [openCh, closeCh, label] of BRACKET_PAIRS) {
    let depth = 0;
    let extraClose = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === openCh) {
        depth++;
      } else if (text[i] === closeCh) {
        if (depth === 0) extraClose++;
        else depth--;
      }
    }
    if (extraClose > 0) {
      errs.push(`Dư dấu đóng ${label}`);
    }
    if (depth > 0) {
      errs.push(`Thiếu dấu đóng ${label}`);
    }
  }
  return errs;
}

export function buildCardErrorContext(
  skillTaxonomy: SkillTaxonomyItem[],
  pendingImageReports: Record<string, ImageProposalNote[]> = {}
): CardErrorCheckContext {
  const tagSet = new Set(
    skillTaxonomy.filter((t) => t.kind === "tag").map((t) => t.name)
  );
  const freqSet = new Set(
    skillTaxonomy.filter((t) => t.kind === "frequency").map((t) => t.name)
  );
  return { tagSet, freqSet, pendingImageReports };
}

/**
 * Inspects a card for any concrete data, taxonomy, image-report, bracket,
 * or high-confidence spelling/terminology errors.
 * Designed to run on the server so dictionary data stays out of archive client bundles.
 */
export function detectCardErrors(
  card: CardWithRelations,
  ctx: CardErrorCheckContext
): CardErrorItem[] {
  const errors: CardErrorItem[] = [];
  const skills = Array.isArray(card.skills) ? card.skills : [];

  // 1. Missing Skill Taxonomy (deleted/unknown Tag or Frequency)
  for (const sk of skills) {
    const skLabel = sk.name?.trim() || "chưa đặt tên";

    if (
      ctx.freqSet.size > 0 &&
      sk.frequency &&
      !ctx.freqSet.has(sk.frequency)
    ) {
      errors.push({
        kind: "missing_taxonomy",
        shortLabel: "MISSING",
        message: `MISSING tần suất "${sk.frequency}" (kỹ năng ${skLabel})`,
      });
    }

    if (ctx.tagSet.size > 0 && Array.isArray(sk.tags)) {
      for (const tag of sk.tags) {
        if (tag && !ctx.tagSet.has(tag)) {
          errors.push({
            kind: "missing_taxonomy",
            shortLabel: "MISSING",
            message: `MISSING tag "${tag}" (kỹ năng ${skLabel})`,
          });
        }
      }
    }
  }

  // 2. Pending Image Error Reports (from card_edit_proposals.proposed_data.image_notes)
  const imgNotes = ctx.pendingImageReports[card.id] ?? [];
  for (const note of imgNotes) {
    const cleanNote = note.note?.trim();
    if (!cleanNote) continue;
    errors.push({
      kind: "image_report",
      shortLabel: "Lỗi ảnh",
      message: `Báo lỗi ảnh${note.image_label ? ` (${note.image_label})` : ""}: ${cleanNote}`,
    });
  }

  // 3. Missing core structural fields
  if (!card.faction_id || !card.faction) {
    errors.push({
      kind: "missing_data",
      shortLabel: "Thiếu phe",
      message: "Thiếu thông tin Thế lực",
    });
  }
  if (!card.pack_id || !card.pack) {
    errors.push({
      kind: "missing_data",
      shortLabel: "Thiếu Pack",
      message: "Thiếu thông tin Pack",
    });
  }
  if (card.card_type === "general") {
    if (card.hp === null || card.hp === undefined) {
      errors.push({
        kind: "missing_data",
        shortLabel: "Thiếu máu",
        message: "Thiếu thông tin thể lực (HP)",
      });
    }
    if (skills.length === 0) {
      errors.push({
        kind: "missing_data",
        shortLabel: "Thiếu KN",
        message: "Chưa có kỹ năng nào",
      });
    }
  }

  for (const sk of skills) {
    const skName = sk.name?.trim() ?? "";
    const skDesc = sk.description?.trim() ?? "";
    if (!skName) {
      errors.push({
        kind: "missing_data",
        shortLabel: "Thiếu tên KN",
        message: "Có kỹ năng chưa nhập tên",
      });
    }
    if (!skDesc) {
      errors.push({
        kind: "missing_data",
        shortLabel: "Thiếu mô tả",
        message: `Kỹ năng "${skName || "?"}" chưa có mô tả`,
      });
      continue;
    }

    // 4. Unmatched brackets in skill description
    const bracketErrs = checkUnmatchedBrackets(skDesc);
    for (const bErr of bracketErrs) {
      errors.push({
        kind: "syntax_error",
        shortLabel: "Lỗi ngoặc",
        message: `Kỹ năng "${skName || "?"}": ${bErr}`,
      });
    }

    // 5. High-confidence spelling / standard phrase / illegal syllable errors
    const { issues } = checkSkillText(skDesc, "description");
    const highConfIssues = issues.filter((iss) => {
      // Skip pure operator / bullet symbols (-, =, >, <, <=, =>, >=, +, •, ...)
      if (/^[+\-–—=<>≤≥≠!•·~×*→←↑↓]+$/.test(iss.original.trim())) {
        return false;
      }
      // Bracket errors already counted in #4
      if (
        iss.kind === "format" &&
        (iss.reason.includes("Dư dấu đóng") || iss.reason.includes("Thiếu dấu đóng"))
      ) {
        return false;
      }
      // Definite spelling or standard-phrase replacement with high confidence
      if (
        (iss.kind === "spelling" ||
          iss.kind === "standard_phrase" ||
          iss.kind === "card_name") &&
        iss.suggestion !== null &&
        iss.confidence >= 0.85
      ) {
        return true;
      }
      // Phonologically invalid Vietnamese token (OCR garbage / obvious typo)
      if (
        iss.kind === "unknown_word" &&
        iss.reason.includes("không hợp lệ")
      ) {
        return true;
      }
      return false;
    });

    if (highConfIssues.length > 0) {
      const preview = highConfIssues
        .slice(0, 2)
        .map((i) =>
          i.suggestion ? `"${i.original}" → "${i.suggestion}"` : `"${i.original}"`
        )
        .join(", ");
      const extra =
        highConfIssues.length > 2 ? ` (+${highConfIssues.length - 2})` : "";
      errors.push({
        kind: "spell_error",
        shortLabel: "Chính tả",
        message: `Kỹ năng "${skName || "?"}": ${preview}${extra}`,
      });
    }
  }

  return errors;
}

export function buildCardErrorsMap(
  cards: CardWithRelations[],
  skillTaxonomy: SkillTaxonomyItem[],
  pendingImageReports: Record<string, ImageProposalNote[]> = {}
): Record<string, CardErrorItem[]> {
  const ctx = buildCardErrorContext(skillTaxonomy, pendingImageReports);
  const map: Record<string, CardErrorItem[]> = {};
  for (const card of cards) {
    const errs = detectCardErrors(card, ctx);
    if (errs.length > 0) {
      map[card.id] = errs;
    }
  }
  return map;
}
