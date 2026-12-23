import { z } from "zod";
import {
  ensureSkillEndingPeriod,
  formatCardCode,
  formatPackNumber,
} from "./utils";

const skillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, "Tên kỹ năng không được để trống"),
  name_zh: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
  frequency: z.string().nullable().optional(),
  description: z
    .string()
    .default("")
    .transform((v) => ensureSkillEndingPeriod(v)),
  description_zh: z.string().nullable().optional(),
});

const imageSchema = z.object({
  id: z.string().min(1),
  url: z
    .string()
    .refine(
      (u) =>
        u.startsWith("http://") ||
        u.startsWith("https://") ||
        u.startsWith("/api/card-image/"),
      "URL ảnh không hợp lệ"
    ),
  public_id: z.string().nullable().optional(),
  label: z.string().default("Ảnh chính"),
  is_primary: z.boolean().default(false),
});

export const imageProposalNoteSchema = z.object({
  image_id: z.string().min(1),
  image_label: z.string().trim().default("Ảnh lá bài"),
  note: z.string().trim().min(1, "Nội dung ghi chú lỗi ảnh không được để trống").max(500),
});

export const imageNoteOnlyProposalSchema = z.object({
  mode: z.literal("image_note_only"),
  image_notes: z.array(imageProposalNoteSchema).min(1, "Vui lòng nhập ghi chú lỗi cho ảnh"),
  summary: z.string().trim().max(500).nullable().optional(),
});

export const cardPayloadSchema = z.object({
  card_type: z
    .enum(["general", "basic", "scroll", "equipment", "command"])
    .default("general"),
  is_diy: z.boolean().default(false),
  name: z.string().trim().min(1, "Tên tướng không được để trống"),
  name_zh: z.string().trim().nullable().optional(),
  title: z.string().trim().nullable().optional(),
  title_zh: z.string().trim().nullable().optional(),
  faction_id: z.string().uuid("Thế lực chính không hợp lệ"),
  secondary_faction_id: z.string().uuid().nullable().optional(),
  pack_id: z.string().uuid("Pack không hợp lệ"),
  card_code: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? formatCardCode(v) : v)),
  pack_number: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? formatPackNumber(v) : v)),
  hp: z.number().min(0.5).max(20).nullable().optional(),
  hp_max: z.number().min(0.5).max(20).nullable().optional(),
  gender: z.enum(["male", "female", "unknown"]).default("unknown"),
  companion: z.string().trim().nullable().optional(),
  skills: z.array(skillSchema).default([]),
  images: z.array(imageSchema).default([]),
  faq_notes: z.string().nullable().optional(),
  extra_metadata: z
    .object({
      hp_mode: z.enum(["standard", "position"]).optional(),
      companion_ids: z.array(z.string()).optional(),
      companion_fallback_names: z.array(z.string()).optional(),
    })
    .passthrough()
    .optional(),
  image_notes: z.array(imageProposalNoteSchema).optional(),
  summary: z.string().trim().nullable().optional(),
});
