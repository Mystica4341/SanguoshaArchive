import { LATEST_APP_VERSION } from "@/data/changelog";

const errRef = { $ref: "#/components/schemas/ErrorResponse" };
const uuidParam = (name: string, description: string) => ({
  name,
  in: "path" as const,
  required: true,
  description,
  schema: { type: "string", format: "uuid" },
});

const jsonContent = (schema: Record<string, unknown>) => ({
  "application/json": { schema },
});

const errorResponses = {
  "400": { description: "Dữ liệu yêu cầu không hợp lệ", content: jsonContent(errRef) },
  "401": { description: "Chưa đăng nhập", content: jsonContent(errRef) },
  "403": { description: "Không đủ quyền truy cập hoặc tài khoản đang bị khóa", content: jsonContent(errRef) },
  "404": { description: "Không tìm thấy tài nguyên", content: jsonContent(errRef) },
  "500": { description: "Lỗi máy chủ", content: jsonContent(errRef) },
  "503": { description: "Supabase / Cloudinary / OCR Server chưa được cấu hình", content: jsonContent(errRef) },
};

const cookieSecurity = [{ supabaseCookieAuth: [] }];

export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: "3.0.3",
    info: {
      title: "Sanguosha Archive API",
      version: LATEST_APP_VERSION.replace(/^v/i, ""),
      description:
        "Tài liệu OpenAPI 3.0 / Swagger cho toàn bộ Next.js Route Handlers của **Tam Quốc Sát Archive** (Cards, Edit Proposals, Comments, Factions, Packs, Skill Taxonomy, Watermarked Image Proxy, Cloudinary Signed Upload, Python OCR / AI Fix Proxy và Admin Panel).\n\n" +
        "**Xác thực:** Các endpoint yêu cầu đăng nhập hoặc quyền Admin sử dụng **Supabase Auth HTTP-only Session Cookie** (tự động đính kèm khi bạn đã đăng nhập trên cùng trình duyệt và bấm **Try it out**).",
    },
    servers: [
      {
        url: serverUrl,
        description: "Current server",
      },
    ],
    tags: [
      { name: "Cards", description: "Quản lý lá bài, Verify, Rollback và tắt/bật cảnh báo lỗi" },
      { name: "Proposals", description: "Đề xuất chỉnh sửa cộng đồng, báo lỗi ảnh và quy trình duyệt" },
      { name: "Comments", description: "Bình luận trên trang chi tiết lá bài" },
      { name: "Factions", description: "Thế lực (Ngụy, Thục, Ngô, Quần, Tấn & mở rộng)" },
      { name: "Packs", description: "Bộ mở rộng (Official & DIY Packs)" },
      { name: "Skill Taxonomy", description: "Tag kỹ năng, tần suất kích hoạt và thuật ngữ Tooltip" },
      { name: "Profile & Notifications", description: "Hồ sơ cá nhân và thông báo trong ứng dụng" },
      { name: "Images & Upload", description: "Proxy ảnh đóng watermark và tải ảnh lên Cloudinary" },
      { name: "OCR & AI", description: "Proxy tới Python OCR Service (VietOCR + RapidOCR + AI Fix) và dịch thuật" },
      { name: "Data Import & Export", description: "Sao lưu & nhập dữ liệu JSON" },
      { name: "Admin", description: "Quản trị tài khoản, cài đặt hệ thống, sổ tay bảo trì và dọn ảnh rác" },
      { name: "Auth & Docs", description: "Callback xác thực Supabase và OpenAPI spec" },
    ],
    components: {
      securitySchemes: {
        supabaseCookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "sb-access-token",
          description:
            "Session cookie do Supabase Auth (`@supabase/ssr`) cấp sau khi đăng nhập tại `/login`. Trình duyệt sẽ tự động gửi cookie này cùng request cùng origin.",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          properties: {
            error: { type: "string", example: "Dữ liệu không hợp lệ." },
          },
          required: ["error"],
        },
        OkResponse: {
          type: "object",
          properties: {
            ok: { type: "boolean", example: true },
          },
          required: ["ok"],
        },
        CardSkill: {
          type: "object",
          required: ["id", "name", "tags", "description"],
          properties: {
            id: { type: "string", example: "sk-1" },
            name: { type: "string", example: "Gian Hùng" },
            name_zh: { type: "string", nullable: true, example: "奸雄" },
            tags: {
              type: "array",
              items: { type: "string" },
              example: ["Tỏa Định Kỹ"],
            },
            frequency: {
              type: "string",
              nullable: true,
              example: "Mỗi lượt 1 lần",
            },
            description: {
              type: "string",
              example: "Khi bạn chịu sát thương, bạn có thể thu lấy lá bài gây sát thương cho bạn.",
            },
            description_zh: { type: "string", nullable: true },
          },
        },
        CardImage: {
          type: "object",
          required: ["id", "url", "label", "is_primary"],
          properties: {
            id: { type: "string", example: "img-1" },
            url: {
              type: "string",
              example: "/api/card-image/00000000-0000-0000-0000-000000000000/img-1",
            },
            public_id: { type: "string", nullable: true },
            label: { type: "string", example: "Ảnh chính" },
            is_primary: { type: "boolean", example: true },
          },
        },
        CardExtraMetadata: {
          type: "object",
          additionalProperties: true,
          properties: {
            hp_mode: { type: "string", enum: ["standard", "position"] },
            companion_ids: { type: "array", items: { type: "string", format: "uuid" } },
            companion_fallback_names: { type: "array", items: { type: "string" } },
            is_verified: { type: "boolean" },
            verified_by: { type: "string", format: "uuid", nullable: true },
            verified_by_name: { type: "string", nullable: true },
            verified_at: { type: "string", format: "date-time", nullable: true },
            ignored_errors: { type: "array", items: { type: "string" } },
            skill_links: {
              type: "object",
              additionalProperties: { type: "string" },
            },
          },
        },
        ImageProposalNote: {
          type: "object",
          required: ["image_id", "note"],
          properties: {
            image_id: { type: "string", example: "img-1" },
            image_label: { type: "string", example: "Ảnh chính" },
            note: { type: "string", example: "Sai số máu trên ảnh, thiếu 0.5 Âm Dương Ngư" },
          },
        },
        CardPayload: {
          type: "object",
          required: ["name", "faction_id", "pack_id"],
          properties: {
            card_type: {
              type: "string",
              enum: ["general", "basic", "scroll", "equipment", "command"],
              default: "general",
            },
            is_diy: { type: "boolean", default: false },
            name: { type: "string", example: "Tào Tháo" },
            name_zh: { type: "string", nullable: true, example: "曹操" },
            title: { type: "string", nullable: true, example: "Ngụy Vũ Đế" },
            title_zh: { type: "string", nullable: true, example: "魏武帝" },
            faction_id: { type: "string", format: "uuid" },
            secondary_faction_id: { type: "string", format: "uuid", nullable: true },
            pack_id: { type: "string", format: "uuid" },
            card_code: { type: "string", nullable: true, example: "G.WEI 001" },
            pack_number: { type: "string", nullable: true, example: "001" },
            hp: { type: "number", minimum: 0.5, maximum: 20, nullable: true, example: 2 },
            hp_max: { type: "number", minimum: 0.5, maximum: 20, nullable: true, example: 2 },
            gender: { type: "string", enum: ["male", "female", "unknown"], default: "unknown" },
            companion: { type: "string", nullable: true, example: "Hạ Hầu Đôn" },
            skills: { type: "array", items: { $ref: "#/components/schemas/CardSkill" } },
            images: { type: "array", items: { $ref: "#/components/schemas/CardImage" } },
            faq_notes: { type: "string", nullable: true },
            extra_metadata: { $ref: "#/components/schemas/CardExtraMetadata" },
            image_notes: {
              type: "array",
              items: { $ref: "#/components/schemas/ImageProposalNote" },
            },
            summary: { type: "string", nullable: true, example: "Cập nhật mô tả kỹ năng theo bản in 2026" },
          },
        },
        Card: {
          allOf: [
            { $ref: "#/components/schemas/CardPayload" },
            {
              type: "object",
              properties: {
                id: { type: "string", format: "uuid" },
                slug: { type: "string", example: "tao-thao-guozhan-standard-001-a1b2" },
                name_normalized: { type: "string", example: "tao thao" },
                created_by: { type: "string", format: "uuid", nullable: true },
                updated_by: { type: "string", format: "uuid", nullable: true },
                created_at: { type: "string", format: "date-time" },
                updated_at: { type: "string", format: "date-time" },
              },
            },
          ],
        },
        ChangeLogDiffItem: {
          type: "object",
          properties: {
            field: { type: "string" },
            label: { type: "string" },
            oldValue: { type: "string" },
            newValue: { type: "string" },
          },
        },
        CardEditProposal: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            card_id: { type: "string", format: "uuid" },
            proposer_id: { type: "string", format: "uuid", nullable: true },
            proposer_name: { type: "string" },
            proposer_avatar_url: { type: "string", nullable: true },
            proposer_role: { type: "string", enum: ["member", "admin"] },
            status: { type: "string", enum: ["pending", "approved", "rejected"] },
            summary: { type: "string", nullable: true },
            diff: { type: "array", items: { $ref: "#/components/schemas/ChangeLogDiffItem" } },
            proposed_data: { type: "object", additionalProperties: true },
            reviewer_id: { type: "string", format: "uuid", nullable: true },
            reviewer_name: { type: "string", nullable: true },
            review_note: { type: "string", nullable: true },
            reviewed_at: { type: "string", format: "date-time", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        CardComment: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            card_id: { type: "string", format: "uuid" },
            user_id: { type: "string", format: "uuid" },
            content: { type: "string" },
            created_at: { type: "string", format: "date-time" },
            updated_at: { type: "string", format: "date-time" },
          },
        },
        Faction: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            slug: { type: "string", example: "wei" },
            name: { type: "string", example: "Ngụy" },
            name_zh: { type: "string", nullable: true, example: "魏" },
            color_hex: { type: "string", example: "#2563eb" },
            sort_order: { type: "integer", example: 1 },
            is_default: { type: "boolean", example: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        Pack: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            slug: { type: "string", example: "guozhan-standard" },
            name: { type: "string", example: "Quốc Chiến Tiêu Chuẩn" },
            code_prefix: { type: "string", nullable: true, example: "G" },
            is_diy: { type: "boolean", example: false },
            game_mode: { type: "string", enum: ["standard", "guozhan", "mixed", "diy"] },
            description: { type: "string", nullable: true },
            release_year: { type: "integer", nullable: true },
            sort_order: { type: "integer", example: 1 },
            created_by: { type: "string", format: "uuid", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        SkillTaxonomyItem: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            kind: { type: "string", enum: ["tag", "frequency", "keyword"] },
            name: { type: "string", example: "Tỏa Định Kỹ" },
            color_hex: { type: "string", nullable: true, example: "#3b82f6" },
            description: { type: "string", nullable: true },
            sort_order: { type: "integer", example: 1 },
            created_at: { type: "string", format: "date-time" },
          },
        },
        Profile: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            username: { type: "string", nullable: true },
            display_name: { type: "string" },
            avatar_url: { type: "string", nullable: true },
            role: { type: "string", enum: ["member", "admin"] },
            is_banned: { type: "boolean" },
            banned_until: { type: "string", format: "date-time", nullable: true },
            ban_reason: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
            updated_at: { type: "string", format: "date-time" },
          },
        },
        NotificationItem: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            type: {
              type: "string",
              enum: [
                "card_create",
                "card_edit",
                "card_rollback",
                "comment_new",
                "proposal_new",
                "proposal_approved",
                "proposal_rejected",
              ],
            },
            title: { type: "string" },
            message: { type: "string" },
            card_id: { type: "string", format: "uuid", nullable: true },
            card_slug: { type: "string", nullable: true },
            changelog_id: { type: "string", format: "uuid", nullable: true },
            actor_id: { type: "string", format: "uuid", nullable: true },
            actor_name: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
            is_read: { type: "boolean" },
          },
        },
      },
    },
    paths: {
      // ============================================================
      // CARDS
      // ============================================================
      "/api/cards": {
        get: {
          tags: ["Cards"],
          summary: "Danh sách & lọc lá bài",
          description:
            "Trả về danh sách lá bài kèm quan hệ `faction`, `secondary_faction`, `pack`. Ảnh của non-admin được rewrite sang đường dẫn proxy watermark `/api/card-image/{cardId}/{imageId}`.",
          parameters: [
            {
              name: "is_diy",
              in: "query",
              schema: { type: "string", enum: ["true", "false"] },
              description: "Lọc theo thẻ DIY (`true`) hoặc Chính thức (`false`)",
            },
            {
              name: "faction_id",
              in: "query",
              schema: { type: "string", format: "uuid" },
              description: "Lọc theo ID thế lực chính hoặc phụ",
            },
            {
              name: "pack_id",
              in: "query",
              schema: { type: "string", format: "uuid" },
              description: "Lọc theo ID Pack",
            },
            {
              name: "search",
              in: "query",
              schema: { type: "string" },
              description: "Tìm kiếm theo tên, danh hiệu, mã bài, châu liên hoặc mô tả kỹ năng",
            },
            {
              name: "sort",
              in: "query",
              schema: {
                type: "string",
                enum: ["pack_number", "name", "updated_at"],
                default: "pack_number",
              },
              description: "Tiêu chí sắp xếp",
            },
          ],
          responses: {
            "200": {
              description: "Danh sách lá bài",
              content: jsonContent({
                type: "object",
                properties: {
                  cards: { type: "array", items: { $ref: "#/components/schemas/Card" } },
                },
              }),
            },
          },
        },
        post: {
          tags: ["Cards"],
          summary: "Tạo lá bài mới",
          description:
            "Tạo lá bài mới, tự động chuẩn hóa mã bài 3 chữ số, liên kết Châu Liên 2 chiều, ghi Change Log, tạo thông báo và gửi Discord Webhook (nếu cấu hình).",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/CardPayload" }),
          },
          responses: {
            "201": {
              description: "Tạo lá bài thành công",
              content: jsonContent({
                type: "object",
                properties: {
                  card: { $ref: "#/components/schemas/Card" },
                },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "503": errorResponses["503"],
          },
        },
      },
      "/api/cards/{id}": {
        patch: {
          tags: ["Cards"],
          summary: "Chỉnh sửa trực tiếp lá bài",
          description:
            "Chỉ **Admin** hoặc **người tạo lá bài DIY** mới được sửa trực tiếp. Tự động tính diff, xóa ảnh Cloudinary bị gỡ bỏ, ghi Change Log (giữ tối đa 5 bản) và gửi thông báo.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của lá bài")],
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/CardPayload" }),
          },
          responses: {
            "200": {
              description: "Cập nhật thành công",
              content: jsonContent({
                type: "object",
                properties: {
                  card: { $ref: "#/components/schemas/Card" },
                  diffs: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ChangeLogDiffItem" },
                  },
                },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "503": errorResponses["503"],
          },
        },
        delete: {
          tags: ["Cards"],
          summary: "Xóa lá bài (Admin)",
          description: "Xóa vĩnh viễn lá bài và tự động dọn toàn bộ ảnh liên kết trên Cloudinary.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của lá bài")],
          responses: {
            "200": {
              description: "Đã xóa lá bài",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "403": errorResponses["403"],
            "500": errorResponses["500"],
            "503": errorResponses["503"],
          },
        },
      },
      "/api/cards/{id}/verify": {
        patch: {
          tags: ["Cards"],
          summary: "Bật / tắt trạng thái Verify (Admin)",
          description: "Đánh dấu hoặc bỏ đánh dấu lá bài đã được Admin kiểm duyệt (`extra_metadata.is_verified`).",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của lá bài")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["verified"],
              properties: {
                verified: { type: "boolean", example: true },
              },
            }),
          },
          responses: {
            "200": {
              description: "Cập nhật trạng thái Verify thành công",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  is_verified: { type: "boolean" },
                  verified_by_name: { type: "string", nullable: true },
                  verified_at: { type: "string", format: "date-time", nullable: true },
                },
              }),
            },
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "503": errorResponses["503"],
          },
        },
      },
      "/api/cards/{id}/ignored-errors": {
        patch: {
          tags: ["Cards"],
          summary: "Tắt / khôi phục cảnh báo lỗi chính tả trên lá bài",
          description:
            "Chỉ Admin hoặc chủ lá bài DIY. Không cho phép tắt thủ công lỗi `missing_tax:*` hoặc `image_report:*`.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của lá bài")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["action"],
              properties: {
                action: { type: "string", enum: ["ignore", "restore", "restore_all"] },
                errorKey: {
                  type: "string",
                  description: "Bắt buộc khi `action` là `ignore` hoặc `restore`",
                },
              },
            }),
          },
          responses: {
            "200": {
              description: "Danh sách `ignored_errors` mới",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  ignored_errors: { type: "array", items: { type: "string" } },
                },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
      },
      "/api/cards/{id}/rollback": {
        post: {
          tags: ["Cards"],
          summary: "Khôi phục (Rollback) lá bài về phiên bản Change Log (Admin)",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của lá bài")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["changelogId"],
              properties: {
                changelogId: { type: "string", format: "uuid" },
                target: {
                  type: "string",
                  enum: ["before", "after"],
                  default: "after",
                  description: "Khôi phục theo `snapshot_before` hay `snapshot_after` của bản ghi Change Log",
                },
              },
            }),
          },
          responses: {
            "200": {
              description: "Rollback thành công",
              content: jsonContent({
                type: "object",
                properties: {
                  card: { $ref: "#/components/schemas/Card" },
                  diffs: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ChangeLogDiffItem" },
                  },
                },
              }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
      },

      // ============================================================
      // PROPOSALS
      // ============================================================
      "/api/cards/{id}/proposals": {
        get: {
          tags: ["Proposals"],
          summary: "Danh sách đề xuất chỉnh sửa của một lá bài",
          parameters: [uuidParam("id", "UUID của lá bài")],
          responses: {
            "200": {
              description: "Danh sách đề xuất (tối đa 50 bản mới nhất)",
              content: jsonContent({
                type: "object",
                properties: {
                  proposals: {
                    type: "array",
                    items: { $ref: "#/components/schemas/CardEditProposal" },
                  },
                },
              }),
            },
          },
        },
        post: {
          tags: ["Proposals"],
          summary: "Gửi đề xuất chỉnh sửa hoặc Báo lỗi ảnh",
          description:
            "Hỗ trợ 2 chế độ: (1) Gửi đầy đủ `CardPayload` để đề xuất chỉnh sửa lá bài, hoặc (2) Gửi `{ mode: 'image_note_only', image_notes: [...] }` để báo lỗi ảnh nhanh.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của lá bài")],
          requestBody: {
            required: true,
            content: jsonContent({
              oneOf: [
                { $ref: "#/components/schemas/CardPayload" },
                {
                  type: "object",
                  required: ["mode", "image_notes"],
                  properties: {
                    mode: { type: "string", enum: ["image_note_only"] },
                    image_notes: {
                      type: "array",
                      minItems: 1,
                      items: { $ref: "#/components/schemas/ImageProposalNote" },
                    },
                    summary: { type: "string", nullable: true },
                  },
                },
              ],
            }),
          },
          responses: {
            "200": {
              description: "Gửi đề xuất thành công",
              content: jsonContent({
                type: "object",
                properties: {
                  proposal: { $ref: "#/components/schemas/CardEditProposal" },
                  cardSlug: { type: "string" },
                  diffs: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ChangeLogDiffItem" },
                  },
                },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
      },
      "/api/proposals": {
        get: {
          tags: ["Proposals"],
          summary: "Hàng đợi toàn bộ đề xuất chỉnh sửa (Admin)",
          security: cookieSecurity,
          parameters: [
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["pending", "approved", "rejected", "all"],
                default: "pending",
              },
            },
          ],
          responses: {
            "200": {
              description: "Danh sách đề xuất và số lượng đang chờ duyệt",
              content: jsonContent({
                type: "object",
                properties: {
                  proposals: {
                    type: "array",
                    items: { $ref: "#/components/schemas/CardEditProposal" },
                  },
                  pendingCount: { type: "integer" },
                },
              }),
            },
            "403": errorResponses["403"],
          },
        },
      },
      "/api/proposals/{id}": {
        delete: {
          tags: ["Proposals"],
          summary: "Rút hoặc xóa đề xuất chỉnh sửa",
          description:
            "Người đề xuất có thể rút khi trạng thái là `pending`; Admin có thể xóa bất kỳ đề xuất nào. Tự động dọn ảnh Cloudinary mồ côi nếu đề xuất đang `pending`.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của đề xuất")],
          responses: {
            "200": {
              description: "Đã xóa đề xuất",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
      },
      "/api/proposals/{id}/review": {
        post: {
          tags: ["Proposals"],
          summary: "Duyệt (Approve) hoặc Từ chối (Reject) đề xuất",
          description:
            "Chỉ Admin hoặc chủ lá bài DIY. Khi `approve`, dữ liệu sẽ được áp dụng lên lá bài, ghi Change Log (ghi công người đề xuất), dọn ảnh cũ và gửi thông báo. Khi `reject`, tự động dọn ảnh mới upload trong đề xuất.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của đề xuất")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["action"],
              properties: {
                action: { type: "string", enum: ["approve", "reject"] },
                review_note: { type: "string", nullable: true, example: "Đã kiểm tra đúng theo bản in 2026" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã xử lý đề xuất",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  status: { type: "string", enum: ["approved", "rejected"] },
                  card: { $ref: "#/components/schemas/Card" },
                  diffs: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ChangeLogDiffItem" },
                  },
                },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
      },

      // ============================================================
      // COMMENTS
      // ============================================================
      "/api/cards/{id}/comments": {
        get: {
          tags: ["Comments"],
          summary: "Danh sách bình luận của lá bài",
          parameters: [uuidParam("id", "UUID của lá bài")],
          responses: {
            "200": {
              description: "Danh sách bình luận mới nhất trước",
              content: jsonContent({
                type: "object",
                properties: {
                  comments: {
                    type: "array",
                    items: { $ref: "#/components/schemas/CardComment" },
                  },
                },
              }),
            },
          },
        },
        post: {
          tags: ["Comments"],
          summary: "Đăng bình luận mới",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của lá bài")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["content"],
              properties: {
                content: { type: "string", minLength: 1, maxLength: 2000 },
              },
            }),
          },
          responses: {
            "201": {
              description: "Đã đăng bình luận",
              content: jsonContent({
                type: "object",
                properties: { comment: { $ref: "#/components/schemas/CardComment" } },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
      },
      "/api/comments/{commentId}": {
        patch: {
          tags: ["Comments"],
          summary: "Chỉnh sửa bình luận",
          security: cookieSecurity,
          parameters: [uuidParam("commentId", "UUID của bình luận")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["content"],
              properties: {
                content: { type: "string", minLength: 1, maxLength: 2000 },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã cập nhật bình luận",
              content: jsonContent({
                type: "object",
                properties: { comment: { $ref: "#/components/schemas/CardComment" } },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
          },
        },
        delete: {
          tags: ["Comments"],
          summary: "Xóa bình luận",
          description: "Chủ bình luận hoặc Admin có quyền xóa.",
          security: cookieSecurity,
          parameters: [uuidParam("commentId", "UUID của bình luận")],
          responses: {
            "200": {
              description: "Đã xóa bình luận",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "401": errorResponses["401"],
            "403": errorResponses["403"],
          },
        },
      },

      // ============================================================
      // FACTIONS
      // ============================================================
      "/api/factions": {
        get: {
          tags: ["Factions"],
          summary: "Danh sách thế lực",
          responses: {
            "200": {
              description: "Danh sách thế lực",
              content: jsonContent({
                type: "object",
                properties: {
                  factions: { type: "array", items: { $ref: "#/components/schemas/Faction" } },
                },
              }),
            },
          },
        },
        post: {
          tags: ["Factions"],
          summary: "Thêm thế lực mở rộng (Admin)",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string", example: "Thần" },
                slug: { type: "string", example: "god" },
                name_zh: { type: "string", nullable: true, example: "神" },
                color_hex: { type: "string", default: "#d97706" },
                sort_order: { type: "integer", default: 10 },
              },
            }),
          },
          responses: {
            "201": {
              description: "Tạo thế lực thành công",
              content: jsonContent({
                type: "object",
                properties: { faction: { $ref: "#/components/schemas/Faction" } },
              }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
          },
        },
      },
      "/api/factions/{id}": {
        patch: {
          tags: ["Factions"],
          summary: "Cập nhật thế lực (Admin)",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của thế lực")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string" },
                slug: { type: "string" },
                name_zh: { type: "string", nullable: true },
                color_hex: { type: "string" },
                sort_order: { type: "integer" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Cập nhật thế lực thành công",
              content: jsonContent({
                type: "object",
                properties: { faction: { $ref: "#/components/schemas/Faction" } },
              }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
          },
        },
        delete: {
          tags: ["Factions"],
          summary: "Xóa thế lực (Admin)",
          description: "Chỉ xóa được nếu không còn lá bài nào sử dụng thế lực này.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của thế lực")],
          responses: {
            "200": {
              description: "Đã xóa thế lực",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
          },
        },
      },

      // ============================================================
      // PACKS
      // ============================================================
      "/api/packs": {
        get: {
          tags: ["Packs"],
          summary: "Danh sách Pack",
          parameters: [
            {
              name: "is_diy",
              in: "query",
              schema: { type: "string", enum: ["true", "false"] },
            },
          ],
          responses: {
            "200": {
              description: "Danh sách Pack",
              content: jsonContent({
                type: "object",
                properties: {
                  packs: { type: "array", items: { $ref: "#/components/schemas/Pack" } },
                },
              }),
            },
          },
        },
        post: {
          tags: ["Packs"],
          summary: "Tạo Pack mới",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string", maxLength: 80, example: "Quốc Chiến — Tung Hoành" },
                code_prefix: { type: "string", maxLength: 20, nullable: true },
                is_diy: { type: "boolean", default: false },
                game_mode: {
                  type: "string",
                  enum: ["standard", "guozhan", "mixed", "diy"],
                  default: "standard",
                },
                description: { type: "string", maxLength: 500, nullable: true },
                release_year: { type: "integer", minimum: 2000, maximum: 2100, nullable: true },
                sort_order: { type: "integer", default: 50 },
              },
            }),
          },
          responses: {
            "201": {
              description: "Tạo Pack thành công",
              content: jsonContent({
                type: "object",
                properties: { pack: { $ref: "#/components/schemas/Pack" } },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
          },
        },
      },
      "/api/packs/{id}": {
        patch: {
          tags: ["Packs"],
          summary: "Cập nhật Pack",
          description: "Chỉ người tạo Pack hoặc Admin mới có quyền chỉnh sửa.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của Pack")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string" },
                code_prefix: { type: "string", nullable: true },
                is_diy: { type: "boolean" },
                game_mode: { type: "string", enum: ["standard", "guozhan", "mixed", "diy"] },
                description: { type: "string", nullable: true },
                sort_order: { type: "integer" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Cập nhật Pack thành công",
              content: jsonContent({
                type: "object",
                properties: { pack: { $ref: "#/components/schemas/Pack" } },
              }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
        delete: {
          tags: ["Packs"],
          summary: "Xóa Pack (Admin)",
          description: "Chỉ xóa được nếu Pack không còn lá bài nào bên trong.",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của Pack")],
          responses: {
            "200": {
              description: "Đã xóa Pack",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
          },
        },
      },

      // ============================================================
      // SKILL TAXONOMY
      // ============================================================
      "/api/skill-taxonomy": {
        get: {
          tags: ["Skill Taxonomy"],
          summary: "Danh sách Tag kỹ năng, Tần suất kích hoạt và Thuật ngữ Tooltip",
          responses: {
            "200": {
              description: "Danh sách mục taxonomy",
              content: jsonContent({
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: { $ref: "#/components/schemas/SkillTaxonomyItem" },
                  },
                },
              }),
            },
          },
        },
        post: {
          tags: ["Skill Taxonomy"],
          summary: "Thêm Tag / Tần suất / Thuật ngữ Tooltip (Admin)",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["name"],
              properties: {
                kind: { type: "string", enum: ["tag", "frequency", "keyword"], default: "tag" },
                name: { type: "string", maxLength: 80, example: "Trận Pháp Kỹ" },
                color_hex: { type: "string", nullable: true, example: "#10b981" },
                description: { type: "string", maxLength: 600, nullable: true },
                sort_order: { type: "integer", default: 50 },
              },
            }),
          },
          responses: {
            "201": {
              description: "Tạo mục taxonomy thành công",
              content: jsonContent({
                type: "object",
                properties: { item: { $ref: "#/components/schemas/SkillTaxonomyItem" } },
              }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
          },
        },
      },
      "/api/skill-taxonomy/{id}": {
        patch: {
          tags: ["Skill Taxonomy"],
          summary: "Sửa mục Taxonomy & tự đồng bộ đổi tên trên toàn bộ lá bài (Admin)",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của mục taxonomy")],
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string" },
                color_hex: { type: "string", nullable: true },
                description: { type: "string", maxLength: 600, nullable: true },
                sort_order: { type: "integer" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Cập nhật thành công kèm số lá bài đã cascade-sync",
              content: jsonContent({
                type: "object",
                properties: {
                  item: { $ref: "#/components/schemas/SkillTaxonomyItem" },
                  updatedCardsCount: { type: "integer" },
                },
              }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
        delete: {
          tags: ["Skill Taxonomy"],
          summary: "Xóa mục Taxonomy & báo cáo các lá bài bị MISSING (Admin)",
          security: cookieSecurity,
          parameters: [uuidParam("id", "UUID của mục taxonomy")],
          responses: {
            "200": {
              description: "Đã xóa và trả về danh sách lá bài bị ảnh hưởng",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  deletedName: { type: "string" },
                  deletedKind: { type: "string", enum: ["tag", "frequency", "keyword"] },
                  affectedCards: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        slug: { type: "string" },
                        name: { type: "string" },
                        card_code: { type: "string", nullable: true },
                        skillNames: { type: "array", items: { type: "string" } },
                      },
                    },
                  },
                },
              }),
            },
            "403": errorResponses["403"],
          },
        },
      },

      // ============================================================
      // PROFILE & NOTIFICATIONS
      // ============================================================
      "/api/profile": {
        get: {
          tags: ["Profile & Notifications"],
          summary: "Lấy hồ sơ người dùng hiện tại",
          security: cookieSecurity,
          responses: {
            "200": {
              description: "Thông tin hồ sơ",
              content: jsonContent({
                type: "object",
                properties: { profile: { $ref: "#/components/schemas/Profile" } },
              }),
            },
            "401": errorResponses["401"],
          },
        },
        patch: {
          tags: ["Profile & Notifications"],
          summary: "Cập nhật tên hiển thị & Avatar",
          description: "Tự động xóa ảnh avatar Cloudinary cũ khi người dùng thay hoặc gỡ ảnh.",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["display_name"],
              properties: {
                display_name: { type: "string", minLength: 1, maxLength: 60 },
                avatar_url: { type: "string", format: "uri", nullable: true },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã cập nhật hồ sơ",
              content: jsonContent({
                type: "object",
                properties: { profile: { $ref: "#/components/schemas/Profile" } },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
          },
        },
      },
      "/api/notifications": {
        get: {
          tags: ["Profile & Notifications"],
          summary: "Lấy thông báo gần đây & số chưa đọc",
          security: cookieSecurity,
          responses: {
            "200": {
              description: "Tối đa 30 thông báo mới nhất",
              content: jsonContent({
                type: "object",
                properties: {
                  notifications: {
                    type: "array",
                    items: { $ref: "#/components/schemas/NotificationItem" },
                  },
                  unreadCount: { type: "integer" },
                },
              }),
            },
          },
        },
        post: {
          tags: ["Profile & Notifications"],
          summary: "Đánh dấu thông báo đã đọc",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              properties: {
                notificationId: { type: "string", format: "uuid" },
                markAll: { type: "boolean" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã đánh dấu đọc",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "401": errorResponses["401"],
          },
        },
      },

      // ============================================================
      // IMAGES & UPLOAD
      // ============================================================
      "/api/card-image/{cardId}/{imageId}": {
        get: {
          tags: ["Images & Upload"],
          summary: "Proxy hình ảnh lá bài (tự đóng watermark trên server)",
          description:
            "Trả về ảnh WebP/JPEG đã đóng `public/watermark.png` bằng Sharp. Chỉ Admin có thể truyền `?original=1` để nhận ảnh gốc không watermark.",
          parameters: [
            uuidParam("cardId", "UUID của lá bài"),
            {
              name: "imageId",
              in: "path",
              required: true,
              schema: { type: "string" },
              description: "ID ảnh hoặc chỉ số (vd: `img-1` hoặc `0`)",
            },
            {
              name: "w",
              in: "query",
              schema: { type: "integer", enum: [32, 480, 1000, 1600] },
              description: "Width bucket (`32` trả về Blur-Up LQIP ~1KB)",
            },
            {
              name: "download",
              in: "query",
              schema: { type: "string", enum: ["1"] },
              description: "Thêm header `Content-Disposition: attachment` và xuất chất lượng cao",
            },
            {
              name: "original",
              in: "query",
              schema: { type: "string", enum: ["1"] },
              description: "**Admin only**: Trả về ảnh gốc không watermark",
            },
          ],
          responses: {
            "200": {
              description: "Dữ liệu nhị phân hình ảnh",
              content: {
                "image/webp": { schema: { type: "string", format: "binary" } },
                "image/jpeg": { schema: { type: "string", format: "binary" } },
              },
            },
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "502": { description: "Không tải được ảnh nguồn", content: jsonContent(errRef) },
          },
        },
      },
      "/api/upload/sign": {
        get: {
          tags: ["Images & Upload"],
          summary: "Xin chữ ký ngắn hạn để upload trực tiếp lên Cloudinary",
          security: cookieSecurity,
          responses: {
            "200": {
              description: "Tham số ký cho Cloudinary Direct Upload",
              content: jsonContent({
                type: "object",
                properties: {
                  cloudName: { type: "string" },
                  apiKey: { type: "string" },
                  folder: { type: "string" },
                  timestamp: { type: "integer" },
                  signature: { type: "string" },
                },
              }),
            },
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "503": errorResponses["503"],
          },
        },
      },
      "/api/upload": {
        post: {
          tags: ["Images & Upload"],
          summary: "Upload ảnh qua server lên Cloudinary",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["file"],
                  properties: {
                    file: {
                      type: "string",
                      format: "binary",
                      description: "Tệp hình ảnh (tối đa 10MB)",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "201": {
              description: "Upload thành công",
              content: jsonContent({
                type: "object",
                properties: {
                  url: { type: "string", format: "uri" },
                  public_id: { type: "string" },
                },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "503": errorResponses["503"],
          },
        },
        delete: {
          tags: ["Images & Upload"],
          summary: "Xóa ảnh trên Cloudinary theo public_id",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["public_id"],
              properties: {
                public_id: { type: "string", example: "sanguosha-archive/cards/abc123" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã xóa ảnh",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
          },
        },
      },

      // ============================================================
      // OCR & AI
      // ============================================================
      "/api/ocr/health": {
        get: {
          tags: ["OCR & AI"],
          summary: "Kiểm tra trạng thái Python OCR Microservice",
          responses: {
            "200": {
              description: "Trạng thái kết nối và các model đã tải",
              content: jsonContent({
                type: "object",
                properties: {
                  configured: { type: "boolean" },
                  online: { type: "boolean" },
                  source: { type: "string", enum: ["db", "env", "none"] },
                  engine: { type: "string", example: "vietocr+rapidocr" },
                  model: { type: "string", example: "vgg_seq2seq" },
                  models_loaded: {
                    type: "object",
                    additionalProperties: { type: "boolean" },
                  },
                  error: { type: "string" },
                },
              }),
            },
          },
        },
      },
      "/api/ocr/scan": {
        post: {
          tags: ["OCR & AI"],
          summary: "Quét OCR văn bản trên ảnh (VietOCR / RapidOCR)",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["file"],
                  properties: {
                    file: { type: "string", format: "binary" },
                    lang: {
                      type: "string",
                      enum: ["vie", "chi_sim", "chi_tra", "chi_sim_vert"],
                      default: "vie",
                    },
                    single_line: { type: "boolean", default: false },
                    detect_suits: { type: "boolean", default: true },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Văn bản trích xuất được",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  text: { type: "string" },
                  engine: { type: "string" },
                  suits: { type: "array", items: { type: "string" } },
                  durationMs: { type: "integer" },
                },
              }),
            },
            "400": errorResponses["400"],
            "502": { description: "Python OCR trả về lỗi (có `fallback: true`)", content: jsonContent(errRef) },
            "503": errorResponses["503"],
          },
        },
      },
      "/api/ocr/auto-fill": {
        post: {
          tags: ["OCR & AI"],
          summary: "Tự động phân tích & điền toàn bộ trường lá bài (Autofill)",
          description:
            "Trích xuất Mode, Thế lực (đơn/song), Mã bài, Danh hiệu, Tên tướng, Châu Liên, HP và danh sách Kỹ năng có cấu trúc (kèm bọc `»Tên Kỹ Năng«` và AI Fix).",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["file"],
                  properties: {
                    file: { type: "string", format: "binary" },
                    lang: {
                      type: "string",
                      enum: ["vie", "chi_sim", "chi_tra"],
                      default: "vie",
                    },
                    custom_tags: {
                      type: "string",
                      default: "[]",
                      description: "JSON string mảng các skill tag tùy chỉnh",
                    },
                    custom_frequencies: {
                      type: "string",
                      default: "[]",
                      description: "JSON string mảng các tần suất kích hoạt tùy chỉnh",
                    },
                    ai_spell_fix: { type: "boolean", default: true },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Dữ liệu trích xuất cho Card Form",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  extracted: { type: "object", additionalProperties: true },
                  engine: { type: "string" },
                },
              }),
            },
            "400": errorResponses["400"],
            "502": { description: "Python OCR lỗi (có `fallback: true`)", content: jsonContent(errRef) },
            "503": errorResponses["503"],
          },
        },
      },
      "/api/ocr/spell-correct": {
        post: {
          tags: ["OCR & AI"],
          summary: "Sửa lỗi chính tả tiếng Việt theo ngữ cảnh (AI Fix)",
          description:
            "Gọi mô hình `bmd1905/vietnamese-correction-v2` trên Python OCR Server với lớp bảo vệ token Tam Quốc Sát (`[Sát]`, `»Kỹ Năng«`, `♥ ♦ ♣ ♠`).",
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["text"],
              properties: {
                text: { type: "string", maxLength: 4000 },
              },
            }),
          },
          responses: {
            "200": {
              description: "Văn bản sau khi AI Fix",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  text: { type: "string" },
                  changed: { type: "boolean" },
                  durationMs: { type: "integer" },
                  model: { type: "string" },
                },
              }),
            },
            "400": errorResponses["400"],
            "502": { description: "Server AI lỗi", content: jsonContent(errRef) },
            "503": errorResponses["503"],
          },
        },
      },
      "/api/translate": {
        post: {
          tags: ["OCR & AI"],
          summary: "Dịch văn bản (CN → VN hoặc tự động)",
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["text"],
              properties: {
                text: { type: "string", maxLength: 4500, example: "奸雄：当你受到伤害后，你可以获得对你造成伤害的牌。" },
                source: { type: "string", default: "auto", example: "zh-CN" },
                target: { type: "string", default: "vi", example: "vi" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Văn bản đã dịch",
              content: jsonContent({
                type: "object",
                properties: {
                  translated: { type: "string" },
                },
              }),
            },
            "400": errorResponses["400"],
            "502": { description: "Dịch vụ dịch không phản hồi", content: jsonContent(errRef) },
          },
        },
      },

      // ============================================================
      // DATA IMPORT & EXPORT
      // ============================================================
      "/api/export": {
        get: {
          tags: ["Data Import & Export"],
          summary: "Xuất toàn bộ dữ liệu kho lưu trữ (JSON)",
          description:
            "Tải về tệp JSON chứa `factions`, `packs` và `cards`. Chỉ Admin nhận URL ảnh Cloudinary gốc; người dùng khác nhận đường dẫn proxy watermark.",
          responses: {
            "200": {
              description: "File JSON sao lưu kho lưu trữ",
              content: jsonContent({
                type: "object",
                properties: {
                  version: { type: "string", example: "1.0" },
                  exported_at: { type: "string", format: "date-time" },
                  factions: { type: "array", items: { $ref: "#/components/schemas/Faction" } },
                  packs: { type: "array", items: { $ref: "#/components/schemas/Pack" } },
                  cards: { type: "array", items: { $ref: "#/components/schemas/Card" } },
                },
              }),
            },
          },
        },
      },
      "/api/import": {
        post: {
          tags: ["Data Import & Export"],
          summary: "Nhập Pack & lá bài từ JSON",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              properties: {
                packs: { type: "array", items: { $ref: "#/components/schemas/Pack" } },
                cards: { type: "array", items: { $ref: "#/components/schemas/CardPayload" } },
              },
            }),
          },
          responses: {
            "200": {
              description: "Kết quả Import",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  importedPacks: { type: "integer" },
                  importedCards: { type: "integer" },
                },
              }),
            },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "503": errorResponses["503"],
          },
        },
      },

      // ============================================================
      // ADMIN
      // ============================================================
      "/api/admin/users": {
        get: {
          tags: ["Admin"],
          summary: "Danh sách toàn bộ tài khoản (Admin)",
          security: cookieSecurity,
          responses: {
            "200": {
              description: "Danh sách người dùng",
              content: jsonContent({
                type: "object",
                properties: {
                  users: { type: "array", items: { $ref: "#/components/schemas/Profile" } },
                },
              }),
            },
            "403": errorResponses["403"],
          },
        },
        patch: {
          tags: ["Admin"],
          summary: "Đổi vai trò / Khóa (Ban) / Mở khóa (Unban) tài khoản (Admin)",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["userId"],
              properties: {
                userId: { type: "string", format: "uuid" },
                action: { type: "string", enum: ["role", "ban", "unban"], default: "role" },
                role: { type: "string", enum: ["member", "admin"] },
                durationDays: {
                  type: "integer",
                  nullable: true,
                  description: "Số ngày khóa (để trống = vĩnh viễn) khi `action = ban`",
                },
                reason: { type: "string", nullable: true },
              },
            }),
          },
          responses: {
            "200": {
              description: "Cập nhật tài khoản thành công",
              content: jsonContent({
                type: "object",
                properties: { user: { $ref: "#/components/schemas/Profile" } },
              }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
          },
        },
      },
      "/api/admin/settings": {
        get: {
          tags: ["Admin"],
          summary: "Đọc cấu hình Discord Webhook & Python OCR Server (Admin)",
          security: cookieSecurity,
          responses: {
            "200": {
              description: "Cấu hình hệ thống",
              content: jsonContent({
                type: "object",
                properties: {
                  discord_webhook_url: { type: "string" },
                  ocr_service_url: { type: "string" },
                  ocr_service_has_secret: { type: "boolean" },
                  ocr_env_fallback_url: { type: "string" },
                },
              }),
            },
            "403": errorResponses["403"],
          },
        },
        put: {
          tags: ["Admin"],
          summary: "Cập nhật Discord Webhook & Python OCR Server (Admin)",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              properties: {
                discord_webhook_url: { type: "string" },
                ocr_service_url: { type: "string" },
                ocr_service_secret: { type: "string" },
                clear_ocr_secret: { type: "boolean" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã lưu cấu hình",
              content: jsonContent({ $ref: "#/components/schemas/OkResponse" }),
            },
            "400": errorResponses["400"],
            "403": errorResponses["403"],
          },
        },
      },
      "/api/admin/maintenance": {
        get: {
          tags: ["Admin"],
          summary: "Đọc hoặc tải xuống sổ tay bảo trì MAINTENANCE.md (Admin)",
          security: cookieSecurity,
          parameters: [
            {
              name: "download",
              in: "query",
              schema: { type: "string", enum: ["1"] },
              description: "Tải trực tiếp dưới dạng tệp `MAINTENANCE.md`",
            },
          ],
          responses: {
            "200": {
              description: "Nội dung sổ tay bảo trì (JSON hoặc text/markdown khi `download=1`)",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      content: { type: "string" },
                      updated_at: { type: "string", format: "date-time", nullable: true },
                      source: { type: "string", enum: ["db", "local", "empty"] },
                    },
                  },
                },
                "text/markdown": { schema: { type: "string" } },
              },
            },
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          },
        },
        put: {
          tags: ["Admin"],
          summary: "Cập nhật sổ tay bảo trì trong app_settings (Admin)",
          security: cookieSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["content"],
              properties: {
                content: { type: "string" },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã lưu sổ tay bảo trì",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  updated_at: { type: "string", format: "date-time" },
                },
              }),
            },
            "403": errorResponses["403"],
          },
        },
      },
      "/api/admin/cloudinary-cleanup": {
        get: {
          tags: ["Admin"],
          summary: "Quét ảnh rác (orphan) trên Cloudinary (Admin)",
          security: cookieSecurity,
          responses: {
            "200": {
              description: "Báo cáo ảnh không còn được tham chiếu trong DB",
              content: jsonContent({
                type: "object",
                properties: {
                  totalInFolder: { type: "integer" },
                  referencedCount: { type: "integer" },
                  orphanBytes: { type: "integer" },
                  orphans: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        public_id: { type: "string" },
                        bytes: { type: "integer" },
                      },
                    },
                  },
                },
              }),
            },
            "403": errorResponses["403"],
            "503": errorResponses["503"],
          },
        },
        delete: {
          tags: ["Admin"],
          summary: "Xóa ảnh rác (orphan) trên Cloudinary (Admin)",
          description:
            "Luôn kiểm tra chéo lại với DB trước khi xóa để không bao giờ xóa nhầm ảnh đang sử dụng.",
          security: cookieSecurity,
          requestBody: {
            required: false,
            content: jsonContent({
              type: "object",
              properties: {
                publicIds: {
                  type: "array",
                  items: { type: "string" },
                  description: "Danh sách `public_id` muốn xóa (bỏ trống = xóa toàn bộ ảnh rác)",
                },
              },
            }),
          },
          responses: {
            "200": {
              description: "Đã dọn ảnh rác",
              content: jsonContent({
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  deletedCount: { type: "integer" },
                },
              }),
            },
            "403": errorResponses["403"],
            "503": errorResponses["503"],
          },
        },
      },

      // ============================================================
      // AUTH & DOCS
      // ============================================================
      "/auth/callback": {
        get: {
          tags: ["Auth & Docs"],
          summary: "Supabase OAuth / Email verification & Identity Linking callback",
          description:
            "Đổi `code` (PKCE) lấy session cookie, tự động bổ sung `profiles.avatar_url` từ Google/Discord nếu hiện đang trống (không ghi đè avatar tự upload), hỗ trợ `x-forwarded-host` trên Vercel và chuyển hướng an toàn về `next` (mặc định `/`, chặn open-redirect).",
          parameters: [
            {
              name: "code",
              in: "query",
              required: false,
              description: "Authorization code do Supabase / OAuth provider trả về",
              schema: { type: "string" },
            },
            {
              name: "next",
              in: "query",
              required: false,
              description: "Đường dẫn nội bộ quay lại sau khi đăng nhập (bắt đầu bằng `/`)",
              schema: { type: "string", default: "/" },
            },
            {
              name: "linked",
              in: "query",
              required: false,
              description: "Provider vừa liên kết từ `/profile` (`google` hoặc `discord`)",
              schema: { type: "string", enum: ["google", "discord"] },
            },
            {
              name: "error",
              in: "query",
              required: false,
              description: "Mã lỗi OAuth (vd: `access_denied`)",
              schema: { type: "string" },
            },
            {
              name: "error_code",
              in: "query",
              required: false,
              description: "Mã lỗi chi tiết từ Supabase Auth",
              schema: { type: "string" },
            },
            {
              name: "error_description",
              in: "query",
              required: false,
              description: "Mô tả lỗi trả về từ OAuth provider",
              schema: { type: "string" },
            },
          ],
          responses: {
            "307": {
              description:
                "Chuyển hướng về `next` (hoặc `/profile?linked=<provider>`), hoặc về `/login?error=...` / `/profile?error=...` nếu thất bại",
            },
          },
        },
      },
      "/api/openapi": {
        get: {
          tags: ["Auth & Docs"],
          summary: "OpenAPI 3.0.3 JSON specification",
          parameters: [
            {
              name: "download",
              in: "query",
              schema: { type: "string", enum: ["1"] },
              description: "Tải file `sanguosha-archive-openapi.json`",
            },
          ],
          responses: {
            "200": {
              description: "Đặc tả OpenAPI 3.0.3 dạng JSON",
              content: jsonContent({ type: "object" }),
            },
          },
        },
      },
    },
  };
}
