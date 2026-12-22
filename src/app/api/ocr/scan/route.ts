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
        error: "Chưa cấu hình Python OCR Server.",
        fallback: true,
      },
      { status: 503 }
    );
  }

  try {
    const incoming = await request.formData();
    const file = incoming.get("file");
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "Thiếu tệp hình ảnh để quét OCR." },
        { status: 400 }
      );
    }

    const lang = String(incoming.get("lang") || "vie");
    const singleLine = String(incoming.get("single_line") || "false") === "true";
    const detectSuits = String(incoming.get("detect_suits") || "true") !== "false";

    // 1. Hugging Face Gradio Space path
    if (isGradioSpaceUrl(cfg.url)) {
      const buf = Buffer.from(await file.arrayBuffer());
      const b64 = buf.toString("base64");
      const data = await callGradioJsonEndpoint<{
        ok?: boolean;
        text?: string;
        engine?: string;
        suits?: string[];
        durationMs?: number;
        error?: string;
      }>(
        cfg.url,
        "ocr_scan",
        [b64, lang, singleLine, detectSuits, cfg.secret],
        52000
      );

      if (!data?.ok) {
        return NextResponse.json(
          { error: data?.error || "Gradio OCR lỗi.", fallback: true },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        text: data.text ?? "",
        engine: data.engine ?? "vietocr+paddleocr",
        suits: data.suits ?? [],
        durationMs: data.durationMs ?? 0,
      });
    }

    // 2. Direct FastAPI (VPS / Docker / localhost)
    const outgoing = new FormData();
    outgoing.append("file", file, "scan.png");
    outgoing.append("lang", lang);
    outgoing.append("single_line", String(singleLine));
    outgoing.append("detect_suits", String(detectSuits));

    const headers: Record<string, string> = {};
    if (cfg.secret) headers["X-OCR-Secret"] = cfg.secret;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const upstream = await fetch(`${cfg.url}/ocr/scan`, {
        method: "POST",
        headers,
        body: outgoing,
        signal: controller.signal,
      });

      const data = await upstream.json().catch(() => null);
      if (!upstream.ok || !data?.ok) {
        return NextResponse.json(
          {
            error:
              data?.detail ||
              data?.error ||
              `Python OCR trả về mã lỗi ${upstream.status}.`,
            fallback: true,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        text: data.text ?? "",
        engine: data.engine ?? "vietocr+paddleocr",
        suits: data.suits ?? [],
        durationMs: data.durationMs ?? 0,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Python OCR Server quá thời gian chờ (tự chuyển về trình duyệt)."
        : err instanceof Error
        ? err.message
        : "Không thể kết nối Python OCR Server.";
    return NextResponse.json({ error: msg, fallback: true }, { status: 503 });
  }
}
