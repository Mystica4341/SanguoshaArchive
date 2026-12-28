import type {
  CardWithRelations,
  ImageProposalNote,
  SkillTaxonomyItem,
} from "@/types/database";
import type { CardErrorItem } from "./card-error-types";
import { checkSkillText } from "./skill-spellcheck";

export type { CardErrorItem, CardErrorKind } from "./card-error-types";
export {
  formatCardErrorBadgeLabel,
  getActiveCardErrors,
} from "./card-error-types";

export interface CardErrorCheckContext {
  tagSet: Set<string>;
  freqSet: Set<string>;
  skillTaxonomy: SkillTaxonomyItem[];
  pendingImageReports: Record<string, ImageProposalNote[]>;
}

const BRACKET_PAIRS: Array<[string, string, string]> = [
  ["[", "]", "ngoặc vuông [...]"],
  ["(", ")", "ngoặc tròn (...)"],
  ["»", "«", "ngoặc kỹ năng »...«"],
  ["“", "”", "ngoặc kép “...”"],
];

const OPERATOR_ONLY_RE = /^[+\-–—=<>≤≥≠!•·~×*→←↑↓]+$/;

function checkUnmatchedBrackets(text: string): string[] {
  const errs: string[] = [];
  // Ignore Chuyển Hoán Kỹ state markers like «1», «2» when checking »...« balance
  const guillemetScanText = text.replace(/«\s*\d+\s*»/g, (m) =>
    " ".repeat(m.length)
  );
  for (const [openCh, closeCh, label] of BRACKET_PAIRS) {
    const scanStr = openCh === "»" ? guillemetScanText : text;
    let depth = 0;
    let extraClose = 0;
    for (let i = 0; i < scanStr.length; i++) {
      if (scanStr[i] === openCh) {
        depth++;
      } else if (scanStr[i] === closeCh) {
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
  return { tagSet, freqSet, skillTaxonomy, pendingImageReports };
}

/**
 * Inspects a card for concrete data, taxonomy, image-report, bracket,
 * and high-confidence spelling/terminology errors.
 * Marks dismissible items as `ignored: true` when their stable `key` is stored
 * in `card.extra_metadata.ignored_errors`.
 */
export function detectCardErrors(
  card: CardWithRelations,
  ctx: CardErrorCheckContext
): CardErrorItem[] {
  const rawIgnored = Array.isArray(card.extra_metadata?.ignored_errors)
    ? card.extra_metadata.ignored_errors
    : [];
  const ignoredSet = new Set(
    rawIgnored.filter((k): k is string => typeof k === "string" && k.length > 0)
  );

  const errors: CardErrorItem[] = [];
  const seenKeys = new Set<string>();

  const pushError = (item: Omit<CardErrorItem, "ignored">) => {
    if (seenKeys.has(item.key)) return;
    seenKeys.add(item.key);
    errors.push({
      ...item,
      ignored: item.dismissible && ignoredSet.has(item.key),
    });
  };

  const skills = Array.isArray(card.skills) ? card.skills : [];

  // 1. Missing Skill Taxonomy (deleted/unknown Tag or Frequency) — NOT dismissible
  for (let idx = 0; idx < skills.length; idx++) {
    const sk = skills[idx];
    const skKey = sk.id || sk.name?.trim() || `idx_${idx}`;
    const skLabel = sk.name?.trim() || "chưa đặt tên";

    if (
      ctx.freqSet.size > 0 &&
      sk.frequency &&
      !ctx.freqSet.has(sk.frequency)
    ) {
      pushError({
        key: `missing_tax:${skKey}:freq:${sk.frequency}`,
        kind: "missing_taxonomy",
        shortLabel: "MISSING",
        message: `MISSING tần suất "${sk.frequency}" (kỹ năng ${skLabel})`,
        dismissible: false,
      });
    }

    if (ctx.tagSet.size > 0 && Array.isArray(sk.tags)) {
      for (const tag of sk.tags) {
        if (tag && !ctx.tagSet.has(tag)) {
          pushError({
            key: `missing_tax:${skKey}:tag:${tag}`,
            kind: "missing_taxonomy",
            shortLabel: "MISSING",
            message: `MISSING tag "${tag}" (kỹ năng ${skLabel})`,
            dismissible: false,
          });
        }
      }
    }
  }

  // 2. Pending Image Error Reports — NOT dismissible
  const imgNotes = ctx.pendingImageReports[card.id] ?? [];
  for (let i = 0; i < imgNotes.length; i++) {
    const note = imgNotes[i];
    const cleanNote = note.note?.trim();
    if (!cleanNote) continue;
    pushError({
      key: `image_report:${note.image_id || i}:${cleanNote.toLowerCase()}`,
      kind: "image_report",
      shortLabel: "Lỗi ảnh",
      message: `Báo lỗi ảnh${note.image_label ? ` (${note.image_label})` : ""}: ${cleanNote}`,
      dismissible: false,
    });
  }

  // 3. Missing core structural fields — dismissible
  if (!card.faction_id || !card.faction) {
    pushError({
      key: "missing_data:faction",
      kind: "missing_data",
      shortLabel: "Thiếu phe",
      message: "Thiếu thông tin Thế lực",
      dismissible: true,
    });
  }
  if (!card.pack_id || !card.pack) {
    pushError({
      key: "missing_data:pack",
      kind: "missing_data",
      shortLabel: "Thiếu Pack",
      message: "Thiếu thông tin Pack",
      dismissible: true,
    });
  }
  if (card.card_type === "general") {
    if (card.hp === null || card.hp === undefined) {
      pushError({
        key: "missing_data:hp",
        kind: "missing_data",
        shortLabel: "Thiếu máu",
        message: "Thiếu thông tin sinh lực (HP)",
        dismissible: true,
      });
    }
    if (skills.length === 0) {
      pushError({
        key: "missing_data:skills",
        kind: "missing_data",
        shortLabel: "Thiếu KN",
        message: "Chưa có kỹ năng nào",
        dismissible: true,
      });
    }
  }

  for (let idx = 0; idx < skills.length; idx++) {
    const sk = skills[idx];
    const skKey = sk.id || sk.name?.trim() || `idx_${idx}`;
    const skName = sk.name?.trim() ?? "";
    const skDesc = sk.description?.trim() ?? "";

    if (!skName) {
      pushError({
        key: `missing_data:skill_name:${skKey}`,
        kind: "missing_data",
        shortLabel: "Thiếu tên KN",
        message: "Có kỹ năng chưa nhập tên",
        dismissible: true,
      });
    }
    if (!skDesc) {
      pushError({
        key: `missing_data:skill_desc:${skKey}`,
        kind: "missing_data",
        shortLabel: "Thiếu mô tả",
        message: `Kỹ năng "${skName || "?"}" chưa có mô tả`,
        dismissible: true,
      });
      continue;
    }

    // 4. Unmatched brackets in skill description — dismissible
    const bracketErrs = checkUnmatchedBrackets(skDesc);
    for (const bErr of bracketErrs) {
      pushError({
        key: `bracket:${skKey}:${bErr}`,
        kind: "syntax_error",
        shortLabel: "Lỗi ngoặc",
        message: `Kỹ năng "${skName || "?"}": ${bErr}`,
        dismissible: true,
      });
    }

    // 5. High-confidence spelling / standard phrase / Admin keyword / illegal syllable errors — individually dismissible
    const { issues } = checkSkillText(skDesc, "description", {
      skillTaxonomy: ctx.skillTaxonomy,
    });
    for (const iss of issues) {
      const origTrim = iss.original.trim();
      if (!origTrim || OPERATOR_ONLY_RE.test(origTrim)) continue;

      if (
        iss.kind === "format" &&
        (iss.reason.includes("Dư dấu đóng") ||
          iss.reason.includes("Thiếu dấu đóng"))
      ) {
        continue;
      }

      const isHighConfFix =
        (iss.kind === "spelling" ||
          iss.kind === "standard_phrase" ||
          iss.kind === "card_name") &&
        iss.suggestion !== null &&
        iss.confidence >= 0.85;

      const isIllegalSyllable =
        iss.kind === "unknown_word" && iss.reason.includes("không hợp lệ");

      if (!isHighConfFix && !isIllegalSyllable) continue;

      const detail = iss.suggestion
        ? `"${origTrim}" → "${iss.suggestion}"`
        : `"${origTrim}"`;

      pushError({
        key: `spell:${skKey}:${origTrim.toLowerCase()}`,
        kind: "spell_error",
        shortLabel: "Chính tả",
        message: `Kỹ năng "${skName || "?"}": ${detail}`,
        dismissible: true,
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
