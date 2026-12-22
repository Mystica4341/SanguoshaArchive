import { NextResponse } from "next/server";
import {
  callGradioJsonEndpoint,
  getOcrServiceConfig,
  isGradioSpaceUrl,
} from "@/lib/ocr-service-config";

export async function GET() {
  const cfg = await getOcrServiceConfig();
  if (!cfg.url) {
    return NextResponse.json({
      configured: false,
      online: false,
      source: "none",
      engine: "tesseract-browser",
    });
  }

  try {
    // 1. Hugging Face Gradio Space: call native /gradio_api/call/health
    if (isGradioSpaceUrl(cfg.url)) {
      const data = await callGradioJsonEndpoint<{
        ok?: boolean;
        engine?: string;
        model?: string;
        models_loaded?: Record<string, boolean>;
      }>(cfg.url, "health", [], 12000);

      return NextResponse.json({
        configured: true,
        online: Boolean(data.ok),
        source: cfg.source,
        engine: data.engine ?? "vietocr+paddleocr",
        model: data.model ?? "vgg_seq2seq",
        models_loaded: data.models_loaded ?? {},
      });
    }

    // 2. Direct FastAPI (VPS / Docker / localhost)
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${cfg.url}/health`, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
      });
      const ct = res.headers.get("content-type") || "";
      if (!res.ok || !ct.includes("application/json")) {
        // Fallback try Gradio API in case a custom domain points to a Gradio app
        const gData = await callGradioJsonEndpoint<{
          ok?: boolean;
          engine?: string;
          model?: string;
          models_loaded?: Record<string, boolean>;
        }>(cfg.url, "health", [], 10000);
        return NextResponse.json({
          configured: true,
          online: Boolean(gData.ok),
          source: cfg.source,
          engine: gData.engine ?? "vietocr+paddleocr",
          model: gData.model ?? "vgg_seq2seq",
          models_loaded: gData.models_loaded ?? {},
        });
      }
      const data = (await res.json()) as {
        ok?: boolean;
        engine?: string;
        model?: string;
        models_loaded?: Record<string, boolean>;
      };
      return NextResponse.json({
        configured: true,
        online: Boolean(data.ok),
        source: cfg.source,
        engine: data.engine ?? "vietocr+paddleocr",
        model: data.model ?? "vgg_seq2seq",
        models_loaded: data.models_loaded ?? {},
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Server phản hồi quá lâu (có thể Hugging Face Space đang khởi động lại)."
        : err instanceof Error
        ? err.message
        : "Không kết nối được Python OCR Server.";
    return NextResponse.json({
      configured: true,
      online: false,
      source: cfg.source,
      error: msg,
    });
  }
}
