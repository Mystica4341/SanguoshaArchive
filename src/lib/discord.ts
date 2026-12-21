import type { ChangeLogDiffItem } from "@/types/database";
import { createServerSupabaseClient } from "./supabase/server";

interface DiscordNotifyInput {
  action:
    | "create"
    | "update"
    | "rollback"
    | "proposal_new"
    | "proposal_approved"
    | "proposal_rejected";
  cardName: string;
  cardSlug: string;
  packName?: string;
  isDiy?: boolean;
  editorName: string;
  proposerName?: string;
  summary?: string | null;
  diffs?: ChangeLogDiffItem[];
}

export async function sendDiscordWebhookNotification(
  input: DiscordNotifyInput
): Promise<void> {
  let webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim() || "";

  // Check database app_settings override if available
  try {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "discord_webhook_url")
        .maybeSingle();
      const dbUrl = (data?.value as { url?: string } | null)?.url?.trim();
      if (dbUrl) {
        webhookUrl = dbUrl;
      }
    }
  } catch {
    // Ignore DB settings read error
  }

  if (!webhookUrl || !webhookUrl.startsWith("https://")) {
    return;
  }

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  ).replace(/\/$/, "");
  const cardUrl = `${siteUrl}/cards/${input.cardSlug}`;

  const actionMeta = {
    create: { title: "Thêm lá bài mới", color: 0x16a34a },
    update: { title: "Cập nhật lá bài (Wiki)", color: 0xd97706 },
    rollback: { title: "Khôi phục phiên bản (Rollback)", color: 0x9333ea },
    proposal_new: { title: "Đề xuất chỉnh sửa mới (Chờ duyệt)", color: 0x0284c7 },
    proposal_approved: { title: "Đã duyệt đề xuất chỉnh sửa", color: 0x10b981 },
    proposal_rejected: { title: "Đã từ chối đề xuất chỉnh sửa", color: 0xef4444 },
  }[input.action];

  const diffPreview = (input.diffs ?? [])
    .slice(0, 6)
    .map(
      (d) =>
        `• **${d.label}**: \`${d.oldValue.slice(0, 60)}\` → \`${d.newValue.slice(0, 60)}\``
    )
    .join("\n");

  const payload = {
    username: "Sanguosha Archive",
    embeds: [
      {
        title: `${actionMeta.title}: ${input.cardName}${input.isDiy ? " [DIY]" : ""}`,
        url: cardUrl,
        color: actionMeta.color,
        description:
          [
            input.packName ? `**Pack:** ${input.packName}` : null,
            input.proposerName
              ? `**Người đề xuất:** ${input.proposerName}`
              : null,
            `**Người thực hiện:** ${input.editorName}`,
            input.summary ? `**Ghi chú:** ${input.summary}` : null,
            diffPreview ? `\n**Thay đổi phát hiện:**\n${diffPreview}` : null,
          ]
            .filter(Boolean)
            .join("\n") || "Đã cập nhật dữ liệu lá bài.",
        timestamp: new Date().toISOString(),
      },
    ],
  };

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Never block user save if Discord webhook fails
  }
}
