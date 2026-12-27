export type UserRole = "member" | "admin";

export interface Profile {
  id: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  role: UserRole;
  is_banned?: boolean;
  banned_until?: string | null;
  ban_reason?: string | null;
  created_at: string;
  updated_at?: string;
}

export type SkillTaxonomyKind = "tag" | "frequency" | "keyword";

export interface SkillTaxonomyItem {
  id: string;
  kind: SkillTaxonomyKind;
  name: string;
  color_hex: string | null;
  description?: string | null;
  sort_order: number;
  created_at?: string;
}

export interface Faction {
  id: string;
  slug: string;
  name: string;
  name_zh: string | null;
  color_hex: string;
  sort_order: number;
  is_default: boolean;
  created_at?: string;
}

export type PackGameMode = "standard" | "guozhan" | "mixed" | "diy";

export interface Pack {
  id: string;
  slug: string;
  name: string;
  code_prefix: string | null;
  is_diy: boolean;
  game_mode: PackGameMode;
  description: string | null;
  release_year: number | null;
  sort_order: number;
  created_by?: string | null;
  created_at?: string;
}

export type CardType = "general" | "basic" | "scroll" | "equipment" | "command";
export type CardGender = "male" | "female" | "unknown";
export type HpMode = "standard" | "position";

export interface CardExtraMetadata {
  hp_mode?: HpMode;
  companion_ids?: string[];
  companion_fallback_names?: string[];
  is_verified?: boolean;
  verified_by?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  /** Error keys manually dismissed/muted on this card */
  ignored_errors?: string[];
  /** Optional manual pin overrides for »Skill Name« references: normalizedSkillKey -> target card ID */
  skill_links?: Record<string, string>;
  [key: string]: unknown;
}

export interface CardSkill {
  id: string;
  name: string;
  name_zh?: string | null;
  tags: string[];
  frequency?: string | null;
  description: string;
  description_zh?: string | null;
}

export interface CardImage {
  id: string;
  url: string;
  public_id?: string | null;
  label: string;
  is_primary: boolean;
}

export interface Card {
  id: string;
  slug: string;
  card_type: CardType;
  is_diy: boolean;
  name: string;
  name_normalized: string;
  name_zh: string | null;
  title: string | null;
  title_zh: string | null;
  faction_id: string;
  secondary_faction_id: string | null;
  pack_id: string;
  card_code: string | null;
  pack_number: string | null;
  hp: number | null;
  hp_max: number | null;
  gender: CardGender;
  companion: string | null;
  skills: CardSkill[];
  images: CardImage[];
  faq_notes: string | null;
  extra_metadata?: CardExtraMetadata;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CardWithRelations extends Card {
  faction: Faction;
  secondary_faction: Faction | null;
  pack: Pack;
  creator?: Pick<Profile, "id" | "display_name" | "avatar_url" | "role"> | null;
  updater?: Pick<Profile, "id" | "display_name" | "avatar_url" | "role"> | null;
}

export interface ChangeLogDiffItem {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export type ChangeLogAction = "create" | "update" | "rollback";

export interface CardChangelog {
  id: string;
  card_id: string;
  action: ChangeLogAction;
  editor_id: string | null;
  editor_name: string;
  proposer_id?: string | null;
  proposer_name?: string | null;
  proposer_avatar_url?: string | null;
  proposal_id?: string | null;
  summary: string | null;
  diff: ChangeLogDiffItem[];
  snapshot_before: Partial<Card> | null;
  snapshot_after: Partial<Card>;
  created_at: string;
}

export type ProposalStatus = "pending" | "approved" | "rejected";

export interface ImageProposalNote {
  image_id: string;
  image_label: string;
  note: string;
}

export interface CardEditProposal {
  id: string;
  card_id: string;
  proposer_id: string | null;
  proposer_name: string;
  proposer_avatar_url: string | null;
  proposer_role: UserRole;
  status: ProposalStatus;
  summary: string | null;
  diff: ChangeLogDiffItem[];
  proposed_data: Partial<Card> & {
    image_notes?: ImageProposalNote[];
  };
  reviewer_id: string | null;
  reviewer_name: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  proposer?: Pick<Profile, "id" | "display_name" | "avatar_url" | "role"> | null;
  reviewer?: Pick<Profile, "id" | "display_name" | "avatar_url" | "role"> | null;
  card?: Pick<
    Card,
    "id" | "slug" | "name" | "is_diy" | "card_code" | "created_by"
  > & {
    faction?: Pick<Faction, "name" | "name_zh" | "color_hex"> | null;
    pack?: Pick<Pack, "name"> | null;
  };
}

export type NotificationType =
  | "card_create"
  | "card_edit"
  | "card_rollback"
  | "comment_new"
  | "proposal_new"
  | "proposal_approved"
  | "proposal_rejected";

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  card_id: string | null;
  card_slug: string | null;
  changelog_id: string | null;
  actor_id: string | null;
  actor_name: string | null;
  created_at: string;
  is_read?: boolean;
}

export interface CardComment {
  id: string;
  card_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  author?: Pick<Profile, "id" | "display_name" | "avatar_url" | "role"> | null;
}

export interface ArchiveExportPayload {
  version: "1.0";
  exported_at: string;
  factions: Faction[];
  packs: Pack[];
  cards: Card[];
}
