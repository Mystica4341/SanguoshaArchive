import type {
  CardCategory,
  DamageElement,
  EquipSlot,
  FactionCode,
  Suit,
} from "@/game-engine/core/types";
import type { DeclarativeSkillSpec } from "@/game-engine/skills/framework";
import type {
  FlowCardEffectSpecV2,
  FlowSkillSpecV2,
} from "@/game-engine/skills/flow-dsl-v2";

export type StudioSkillAuthorMode = "dsl" | "code";

export interface StudioSkillRecord {
  id: string;
  name: string;
  description: string;
  tags: string[];
  frequency: string | null;
  compulsory: boolean;
  authorMode: StudioSkillAuthorMode;
  dslSpec: DeclarativeSkillSpec | null;
  flowSpec?: FlowSkillSpecV2 | null;
  codeSource: string | null;
  enabled: boolean;
  isBuiltIn?: boolean;
  updatedAt?: string;
}

export interface StudioGeneralRecord {
  id: string;
  archiveCardId: string | null;
  archiveSlug?: string | null;
  cardCode?: string | null;
  packNumber?: string | null;
  name: string;
  nameZh?: string | null;
  title: string | null;
  titleZh?: string | null;
  packName: string | null;
  faction: Exclude<FactionCode, "hidden" | "careerist">;
  secondaryFaction: Exclude<FactionCode, "hidden" | "careerist"> | null;
  hp: number;
  hpMax?: number | null;
  gender: "male" | "female" | "unknown";
  imageUrl: string | null;
  skillIds: string[];
  companionNames: string[];
  faqNotes?: string | null;
  isVerified?: boolean;
  isDiy?: boolean;
  hasUncodedSkills?: boolean;
  allowIncompletePlay?: boolean;
  enabled: boolean;
  isBuiltIn?: boolean;
  updatedAt?: string;
}

export interface StudioDeckCopySpec {
  suit: Suit;
  rank: number; // 1..13
}

export interface StudioCardEffectDsl {
  targetScope:
    | "self"
    | "other_alive"
    | "other_in_range"
    | "all_other_alive"
    | "all_alive";
  effects: Array<
    | { op: "draw"; target: "self" | "target"; amount: number }
    | { op: "recover"; target: "self" | "target"; amount: number }
    | { op: "lose_hp"; target: "self" | "target"; amount: number }
    | {
        op: "deal_damage";
        target: "target";
        amount: number;
        element?: DamageElement;
      }
  >;
}

export interface StudioCardRecord {
  kind: string;
  name: string;
  shortSubTitle: string | null;
  category: CardCategory;
  isDelayedScroll: boolean;
  packLabel: string;
  timingLabel: string;
  targetLabel: string;
  effectLabel: string;
  description: string;
  element: DamageElement | null;
  equipSlot: EquipSlot | null;
  weaponRange: number | null;
  imagePath: string | null;
  isSlash: boolean;
  isAoeScroll: boolean;
  effectMode: "builtin" | "dsl" | "code";
  effectDsl: StudioCardEffectDsl | null;
  effectFlow?: FlowCardEffectSpecV2 | null;
  effectCode: string | null;
  deckCopies: StudioDeckCopySpec[] | null;
  enabled: boolean;
  isBuiltIn?: boolean;
  updatedAt?: string;
}

export interface StudioSnapshotPayload {
  backend: "supabase" | "local_fallback";
  migrationNeeded: boolean;
  skills: StudioSkillRecord[];
  generals: StudioGeneralRecord[];
  cards: StudioCardRecord[];
}
