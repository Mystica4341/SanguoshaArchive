import type { GameState, PlayerState, TriggerTiming } from "../core/types";
import type { RuntimeSkill } from "./framework";

/**
 * 7 Core GuoZhan Skill Tags actively enforced by the game engine.
 */
export const CORE_ENFORCED_SKILL_TAGS = [
  "Tỏa Định Kỹ",
  "Hạn Định Kỹ",
  "Chủ Tướng Kỹ",
  "Phó Tướng Kỹ",
  "Chuyển Hoán Kỹ",
  "Giác Tỉnh Kỹ",
  "Ẩn Nặc Kỹ",
] as const;

export type CoreEnforcedSkillTag = (typeof CORE_ENFORCED_SKILL_TAGS)[number];

/**
 * Full standard tag list (7 enforced + 8 descriptive tags + basic trigger style tags).
 */
export const ALL_STUDIO_SKILL_TAGS = [
  "Tỏa Định Kỹ",
  "Hạn Định Kỹ",
  "Chủ Tướng Kỹ",
  "Phó Tướng Kỹ",
  "Chuyển Hoán Kỹ",
  "Giác Tỉnh Kỹ",
  "Ẩn Nặc Kỹ",
  "Chủ Động",
  "Bị Động",
  "Chuyển Hóa Bài",
  "Trận Pháp Kỹ",
  "Chủ Công Kỹ",
  "Quân Chủ Kỹ",
  "Vận Luật Kỹ",
  "Súc Lực Kỹ",
  "Dã Tâm Kỹ",
  "Sứ Mệnh Kỹ",
  "Diễn Sinh Kỹ",
] as const;

export function normalizeTagName(tag: string): string {
  return tag
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function skillHasTag(
  skill: Pick<RuntimeSkill, "tags">,
  expectedTag: string
): boolean {
  const target = normalizeTagName(expectedTag);
  return (skill.tags ?? []).some((t) => normalizeTagName(t) === target);
}

/**
 * 1. Tỏa Định Kỹ (and Giác Tỉnh Kỹ): compulsory auto-trigger once general is revealed.
 * When general is STILL face-down in Quốc Chiến, player is prompted once to reveal & trigger.
 */
export function isCompulsorySkill(
  skill: Pick<RuntimeSkill, "tags" | "compulsory">
): boolean {
  return (
    Boolean(skill.compulsory) ||
    skillHasTag(skill, "Tỏa Định Kỹ") ||
    skillHasTag(skill, "Giác Tỉnh Kỹ")
  );
}

/**
 * 2. Hạn Định Kỹ (and Giác Tỉnh Kỹ): max 1 activation per entire match.
 */
export function isLimitedSkill(skill: Pick<RuntimeSkill, "tags">): boolean {
  return (
    skillHasTag(skill, "Hạn Định Kỹ") || skillHasTag(skill, "Giác Tỉnh Kỹ")
  );
}

/**
 * 3. Chủ Tướng Kỹ: only active when placed in the Primary slot (in GuoZhan).
 */
export function isPrimaryOnlySkill(skill: Pick<RuntimeSkill, "tags">): boolean {
  return skillHasTag(skill, "Chủ Tướng Kỹ");
}

/**
 * 4. Phó Tướng Kỹ: only active when placed in the Deputy slot (in GuoZhan).
 */
export function isDeputyOnlySkill(skill: Pick<RuntimeSkill, "tags">): boolean {
  return skillHasTag(skill, "Phó Tướng Kỹ");
}

/**
 * 5. Chuyển Hoán Kỹ: alternates between Dương ("yang") and Âm ("yin") on each execution.
 */
export function isSwitchSkill(skill: Pick<RuntimeSkill, "tags">): boolean {
  return skillHasTag(skill, "Chuyển Hoán Kỹ");
}

/**
 * 6. Giác Tỉnh Kỹ: compulsory + limited (1x per game).
 */
export function isAwakeningSkill(skill: Pick<RuntimeSkill, "tags">): boolean {
  return skillHasTag(skill, "Giác Tỉnh Kỹ");
}

/**
 * 7. Ẩn Nặc Kỹ: triggers on reveal (general_revealed) or while unrevealed.
 */
export function isHiddenSkill(skill: Pick<RuntimeSkill, "tags">): boolean {
  return skillHasTag(skill, "Ẩn Nặc Kỹ");
}

export function getSkillSwitchState(
  player: PlayerState,
  skillId: string
): "yang" | "yin" {
  return player.skillSwitchStates?.[skillId] === "yin" ? "yin" : "yang";
}

export function isSkillActiveInSlot(
  state: GameState,
  player: PlayerState,
  skill: Pick<RuntimeSkill, "id" | "tags"> & { compulsory?: boolean },
  slot: "primary" | "deputy",
  timing?: TriggerTiming
): { allowed: boolean; reason?: string } {
  // 0. Temporary disable_skills modifier (e.g. Thiết Kỵ) blocks non-compulsory skills
  const isDisabledTemp = state.modifiers.some(
    (m) => m.type === "disable_skills" && m.targetSeat === player.seatIndex
  );
  if (
    isDisabledTemp &&
    !isCompulsorySkill({ tags: skill.tags, compulsory: Boolean(skill.compulsory) })
  ) {
    return {
      allowed: false,
      reason: "Kỹ năng phi Tỏa Định Kỹ đang bị vô hiệu hóa đến hết lượt.",
    };
  }

  // 3. Chủ Tướng Kỹ
  if (
    state.config.mode === "guozhan" &&
    isPrimaryOnlySkill(skill) &&
    slot !== "primary"
  ) {
    return { allowed: false, reason: "Chủ Tướng Kỹ chỉ hiệu lực ở vị trí Chủ tướng." };
  }

  // 4. Phó Tướng Kỹ
  if (
    state.config.mode === "guozhan" &&
    isDeputyOnlySkill(skill) &&
    slot !== "deputy"
  ) {
    return { allowed: false, reason: "Phó Tướng Kỹ chỉ hiệu lực ở vị trí Phó tướng." };
  }

  // 2 & 6. Hạn Định Kỹ / Giác Tỉnh Kỹ
  if (isLimitedSkill(skill) && (player.skillUsesThisGame?.[skill.id] ?? 0) >= 1) {
    return {
      allowed: false,
      reason: isAwakeningSkill(skill)
        ? "Đã Giác Tỉnh trong ván đấu này."
        : "Hạn Định Kỹ đã được sử dụng trong ván đấu này.",
    };
  }

  // 7. Ẩn Nặc Kỹ
  if (isHiddenSkill(skill) && state.config.mode === "guozhan") {
    const slotObj = slot === "primary" ? player.primary : player.deputy;
    if (timing) {
      // On general_revealed, allow right when this slot just opened; on other timings, only while unrevealed
      if (timing !== "general_revealed" && slotObj?.revealed) {
        return {
          allowed: false,
          reason: "Ẩn Nặc Kỹ chỉ hiệu lực khi tướng đang úp hoặc lúc vừa lật mở.",
        };
      }
    } else if (slotObj?.revealed) {
      return {
        allowed: false,
        reason: "Ẩn Nặc Kỹ chỉ kích hoạt khi tướng đang úp.",
      };
    }
  }

  return { allowed: true };
}

/**
 * Records side effects of executing a skill according to its enforced tags:
 * - Increments skillUsesThisGame (for Hạn Định Kỹ / Giác Tỉnh Kỹ / analytics)
 * - Flips Dương ↔ Âm state for Chuyển Hoán Kỹ
 */
export function recordSkillTagExecution(
  player: PlayerState,
  skill: Pick<RuntimeSkill, "id" | "tags">
): {
  flippedSwitchTo?: "yang" | "yin";
  consumedLimited?: boolean;
  awakened?: boolean;
} {
  player.skillUsesThisGame = player.skillUsesThisGame ?? {};
  player.skillUsesThisGame[skill.id] =
    (player.skillUsesThisGame[skill.id] ?? 0) + 1;

  const out: {
    flippedSwitchTo?: "yang" | "yin";
    consumedLimited?: boolean;
    awakened?: boolean;
  } = {};

  if (isAwakeningSkill(skill)) {
    out.awakened = true;
    out.consumedLimited = true;
  } else if (isLimitedSkill(skill)) {
    out.consumedLimited = true;
  }

  if (isSwitchSkill(skill)) {
    player.skillSwitchStates = player.skillSwitchStates ?? {};
    const cur = getSkillSwitchState(player, skill.id);
    const next = cur === "yang" ? "yin" : "yang";
    player.skillSwitchStates[skill.id] = next;
    out.flippedSwitchTo = next;
  }

  return out;
}
