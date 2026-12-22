export type CardErrorKind =
  | "missing_taxonomy"
  | "image_report"
  | "missing_data"
  | "syntax_error"
  | "spell_error";

export interface CardErrorItem {
  /** Stable identifier per error on this card (used for manual dismiss/restore) */
  key: string;
  kind: CardErrorKind;
  shortLabel: string;
  message: string;
  /** True for errors that can be manually muted (false for MISSING taxonomy & pending image reports) */
  dismissible: boolean;
  /** True if currently muted in `card.extra_metadata.ignored_errors` */
  ignored: boolean;
}

export function getActiveCardErrors(errors: CardErrorItem[]): CardErrorItem[] {
  return errors.filter((e) => !e.ignored);
}

/**
 * Formats a concise badge label for the archive grid/table based on active (non-ignored) errors.
 * Kept separate from `card-errors.ts` so client archive pages never bundle dictionary JSON.
 */
export function formatCardErrorBadgeLabel(errors: CardErrorItem[]): string {
  const active = getActiveCardErrors(errors);
  if (active.length === 0) return "";
  if (active.length === 1) return active[0].shortLabel;

  const uniqueKinds = new Set(active.map((e) => e.kind));
  if (uniqueKinds.size === 1) {
    return `${active[0].shortLabel} (${active.length})`;
  }
  return `Lỗi (${active.length})`;
}
