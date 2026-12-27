import type {
  Card,
  CardImage,
  CardSkill,
  ChangeLogDiffItem,
  Faction,
  Pack,
} from "@/types/database";
import { formatHp, GENDER_LABELS } from "./utils";

interface DiffLookup {
  factions: Map<string, Faction>;
  packs: Map<string, Pack>;
}

function formatSkillsForDiff(skills: CardSkill[] = []): string {
  if (!skills.length) return "(Không có kỹ năng)";
  return skills
    .map((s) => {
      const tags = s.tags?.length ? ` [${s.tags.join(", ")}]` : "";
      const freq = s.frequency ? ` <${s.frequency}>` : "";
      const zh = s.name_zh ? ` (${s.name_zh})` : "";
      return `• ${s.name}${zh}${tags}${freq}: ${s.description}`;
    })
    .join("\n");
}

function formatImagesForDiff(images: CardImage[] = []): string {
  if (!images.length) return "(Chưa có ảnh)";
  return images
    .map((img, i) => `${i + 1}. ${img.label || "Ảnh"}${img.is_primary ? " [Chính]" : ""}`)
    .join(", ");
}

function cleanStr(val: string | null | undefined): string {
  return (val ?? "").trim() || "(Trống)";
}

/**
 * Automatically detects every changed field between two card states
 * to generate a clean human-readable Change Log diff.
 */
export function computeCardDiff(
  before: Partial<Card>,
  after: Partial<Card>,
  lookup: DiffLookup
): ChangeLogDiffItem[] {
  const diffs: ChangeLogDiffItem[] = [];

  const compareScalar = (
    field: string,
    label: string,
    oldRaw: string,
    newRaw: string
  ) => {
    if (oldRaw !== newRaw) {
      diffs.push({
        field,
        label,
        oldValue: oldRaw,
        newValue: newRaw,
      });
    }
  };

  compareScalar("name", "Tên tướng", cleanStr(before.name), cleanStr(after.name));
  compareScalar(
    "name_zh",
    "Tên gốc (Trung)",
    cleanStr(before.name_zh),
    cleanStr(after.name_zh)
  );
  compareScalar("title", "Xưng hào", cleanStr(before.title), cleanStr(after.title));
  compareScalar(
    "title_zh",
    "Xưng hào (Trung)",
    cleanStr(before.title_zh),
    cleanStr(after.title_zh)
  );

  const oldFaction = before.faction_id
    ? lookup.factions.get(before.faction_id)?.name ?? before.faction_id
    : "(Trống)";
  const newFaction = after.faction_id
    ? lookup.factions.get(after.faction_id)?.name ?? after.faction_id
    : "(Trống)";
  compareScalar("faction_id", "Thế lực chính", oldFaction, newFaction);

  const oldSecFaction = before.secondary_faction_id
    ? lookup.factions.get(before.secondary_faction_id)?.name ??
      before.secondary_faction_id
    : "(Không)";
  const newSecFaction = after.secondary_faction_id
    ? lookup.factions.get(after.secondary_faction_id)?.name ??
      after.secondary_faction_id
    : "(Không)";
  compareScalar(
    "secondary_faction_id",
    "Thế lực phụ (Song thế lực)",
    oldSecFaction,
    newSecFaction
  );

  const oldPack = before.pack_id
    ? lookup.packs.get(before.pack_id)?.name ?? before.pack_id
    : "(Trống)";
  const newPack = after.pack_id
    ? lookup.packs.get(after.pack_id)?.name ?? after.pack_id
    : "(Trống)";
  compareScalar("pack_id", "Pack (Phiên bản)", oldPack, newPack);

  compareScalar(
    "is_diy",
    "Khu vực kho bài",
    before.is_diy ? "DIY" : "Chính thức",
    after.is_diy ? "DIY" : "Chính thức"
  );
  compareScalar(
    "card_code",
    "Mã thẻ",
    cleanStr(before.card_code),
    cleanStr(after.card_code)
  );
  compareScalar(
    "pack_number",
    "Số thứ tự trong Pack",
    cleanStr(before.pack_number),
    cleanStr(after.pack_number)
  );
  compareScalar(
    "hp",
    "Sinh lực (Máu)",
    formatHp(before.hp, before.hp_max, before.extra_metadata?.hp_mode ?? "standard"),
    formatHp(after.hp, after.hp_max, after.extra_metadata?.hp_mode ?? "standard")
  );
  compareScalar(
    "gender",
    "Giới tính",
    GENDER_LABELS[before.gender ?? "unknown"] ?? "Không rõ",
    GENDER_LABELS[after.gender ?? "unknown"] ?? "Không rõ"
  );
  compareScalar(
    "companion",
    "Châu Liên (Quốc Chiến)",
    cleanStr(before.companion),
    cleanStr(after.companion)
  );

  const oldSkillsStr = formatSkillsForDiff(before.skills ?? []);
  const newSkillsStr = formatSkillsForDiff(after.skills ?? []);
  compareScalar("skills", "Kỹ năng", oldSkillsStr, newSkillsStr);

  const oldImgKey = JSON.stringify(
    (before.images ?? []).map((i) => [i.url, i.label, i.is_primary])
  );
  const newImgKey = JSON.stringify(
    (after.images ?? []).map((i) => [i.url, i.label, i.is_primary])
  );
  if (oldImgKey !== newImgKey) {
    diffs.push({
      field: "images",
      label: "Thư viện hình ảnh",
      oldValue: formatImagesForDiff(before.images ?? []),
      newValue: formatImagesForDiff(after.images ?? []),
    });
  }

  compareScalar(
    "faq_notes",
    "Ghi chú / FAQ",
    cleanStr(before.faq_notes),
    cleanStr(after.faq_notes)
  );

  return diffs;
}

export function extractCardSnapshot(card: Partial<Card>): Partial<Card> {
  return {
    card_type: card.card_type ?? "general",
    is_diy: Boolean(card.is_diy),
    name: card.name ?? "",
    name_normalized: card.name_normalized ?? "",
    name_zh: card.name_zh ?? null,
    title: card.title ?? null,
    title_zh: card.title_zh ?? null,
    faction_id: card.faction_id ?? "",
    secondary_faction_id: card.secondary_faction_id ?? null,
    pack_id: card.pack_id ?? "",
    card_code: card.card_code ?? null,
    pack_number: card.pack_number ?? null,
    hp: card.hp ?? null,
    hp_max: card.hp_max ?? null,
    gender: card.gender ?? "unknown",
    companion: card.companion ?? null,
    skills: card.skills ?? [],
    images: card.images ?? [],
    faq_notes: card.faq_notes ?? null,
    extra_metadata: card.extra_metadata ?? {},
  };
}
