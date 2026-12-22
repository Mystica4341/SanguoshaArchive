export type CardErrorKind =
  | "missing_taxonomy"
  | "image_report"
  | "missing_data"
  | "syntax_error"
  | "spell_error";

export interface CardErrorItem {
  kind: CardErrorKind;
  shortLabel: string;
  message: string;
}

/**
 * Formats a concise badge label for the archive grid/table based on the card's errors.
 * Kept separate from `card-errors.ts` so client archive pages never bundle dictionary JSON.
 */
export function formatCardErrorBadgeLabel(errors: CardErrorItem[]): string {
  if (errors.length === 0) return "";
  if (errors.length === 1) return errors[0].shortLabel;

  const uniqueKinds = new Set(errors.map((e) => e.kind));
  if (uniqueKinds.size === 1) {
    return `${errors[0].shortLabel} (${errors.length})`;
  }
  return `Lỗi (${errors.length})`;
}
