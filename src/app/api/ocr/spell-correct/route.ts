import { NextResponse } from "next/server";
import {
  callGradioJsonEndpoint,
  getOcrServiceConfig,
  isGradioSpaceUrl,
} from "@/lib/ocr-service-config";

export const maxDuration = 60;

export async function POST(request: Request) {
  const cfg = await getOcrServiceConfig();
  if (!cfg.url) {
    return NextResponse.json(
      {
        error:
          "Chưa cấu hình Python OCR Server (gắn URL Hugging Face Space trong /admin → Cài đặt).",
      },
      { status: 503 }
    );
  }

  let body: { text?: unknown } | null = null;
  try {
    body = (await request.json()) as { text?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu yêu cầu không hợp lệ." },
      { status: 400 }
    );
  }

  const rawText = typeof body?.text === "string" ? body.text.trim() : "";
  if (!rawText) {
    return NextResponse.json(
      { error: "Vui lòng nhập mô tả kỹ năng trước khi sửa AI." },
      { status: 400 }
    );
  }

  if (rawText.length > 4000) {
    return NextResponse.json(
      { error: "Đoạn văn bản quá dài (tối đa 4.000 ký tự)." },
      { status: 400 }
    );
  }

  try {
    // 1. Hugging Face Gradio Space path
    if (isGradioSpaceUrl(cfg.url)) {
      const data = await callGradioJsonEndpoint<{
        ok?: boolean;
        text?: string;
        changed?: boolean;
        durationMs?: number;
        model?: string;
        error?: string;
      }>(cfg.url, "spell_correct", [rawText, cfg.secret], 45000);

      if (!data?.ok || typeof data.text !== "string") {
        return NextResponse.json(
          { error: data?.error || "Sửa chính tả AI thất bại." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        text: data.text,
        changed: Boolean(data.changed),
        durationMs: data.durationMs ?? 0,
        model: data.model ?? "bmd1905/vietnamese-correction-v2",
      });
    }

    // 2. Direct FastAPI (VPS / Docker / localhost)
    const form = new FormData();
    form.append("text", rawText);

    const headers: Record<string, string> = {};
    if (cfg.secret) headers["X-OCR-Secret"] = cfg.secret;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const upstream = await fetch(`${cfg.url}/ocr/spell-correct`, {
        method: "POST",
        headers,
        body: form,
        signal: controller.signal,
      });

      const data = await upstream.json().catch(() => null);
      if (!upstream.ok || !data?.ok || typeof data.text !== "string") {
        return NextResponse.json(
          {
            error:
              data?.detail ||
              data?.error ||
              `Server AI trả về lỗi HTTP ${upstream.status}.`,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        text: data.text,
        changed: Boolean(data.changed),
        durationMs: data.durationMs ?? 0,
        model: data.model ?? "bmd1905/vietnamese-correction-v2",
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const rawMsg =
      err instanceof Error && err.name === "AbortError"
        ? "AI sửa chính tả quá thời gian chờ (thử lại sau vài giây khi Space đang khởi động)."
        : err instanceof Error
        ? err.message
        : "Không thể kết nối Python OCR Server.";

    const friendlyMsg = /HTTP 404/i.test(rawMsg)
      ? "Hugging Face Space chưa cập nhật phiên bản có AI sửa chính tả (hãy upload các file ocr-service/ mới lên Space)."
      : rawMsg;

    return NextResponse.json({ error: friendlyMsg }, { status: 503 });
  }
}
