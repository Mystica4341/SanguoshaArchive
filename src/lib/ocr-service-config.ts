import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export interface OcrServiceConfig {
  url: string;
  secret: string;
  source: "database" | "env" | "none";
}

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export function isGradioSpaceUrl(url: string): boolean {
  return /\.hf\.space(?:\/|$)/i.test(url) || /huggingface\.co\/spaces/i.test(url);
}

/**
 * Call a Gradio 5/6 named API endpoint via its standard 2-step `/gradio_api/call/<apiName>` protocol
 * and parse the JSON string returned in the `event: complete` SSE payload.
 */
export async function callGradioJsonEndpoint<T = Record<string, unknown>>(
  baseUrl: string,
  apiName: string,
  data: unknown[],
  timeoutMs = 50000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const startRes = await fetch(`${baseUrl}/gradio_api/call/${apiName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!startRes.ok) {
      const errBody = await startRes.text().catch(() => "");
      throw new Error(
        `Gradio API (${apiName}) lỗi HTTP ${startRes.status}${
          errBody ? `: ${errBody.slice(0, 140)}` : ""
        }`
      );
    }

    const startJson = (await startRes.json()) as { event_id?: string };
    if (!startJson.event_id) {
      throw new Error("Gradio API không trả về event_id.");
    }

    const streamRes = await fetch(
      `${baseUrl}/gradio_api/call/${apiName}/${startJson.event_id}`,
      {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
      }
    );

    if (!streamRes.ok) {
      throw new Error(`Gradio stream lỗi HTTP ${streamRes.status}.`);
    }

    const sseText = await streamRes.text();
    const lines = sseText.split(/\r?\n/);
    let currentEvent = "";
    let lastData = "";

    for (const line of lines) {
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        const payload = line.slice(5).trim();
        if (currentEvent === "complete") {
          const parsedArr = JSON.parse(payload) as unknown[];
          const first = parsedArr[0];
          if (typeof first === "string") {
            return JSON.parse(first) as T;
          }
          return first as T;
        }
        if (currentEvent === "error") {
          throw new Error(`Gradio OCR báo lỗi: ${payload.slice(0, 200)}`);
        }
        lastData = payload;
      }
    }

    throw new Error(
      `Không nhận được kết quả hoàn tất từ Gradio (${lastData.slice(0, 120) || "empty stream"}).`
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves the self-hosted Python OCR service URL & optional secret.
 * Priority: Supabase `app_settings` (configurable in /admin without redeploy) -> `.env` variables.
 */
export async function getOcrServiceConfig(): Promise<OcrServiceConfig> {
  const envUrl = normalizeBaseUrl(process.env.OCR_SERVICE_URL ?? "");
  const envSecret = (process.env.OCR_SERVICE_SECRET ?? "").trim();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { data } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "ocr_service")
          .maybeSingle();

        const val = data?.value as { url?: string; secret?: string } | null;
        const dbUrl = normalizeBaseUrl(val?.url ?? "");
        const dbSecret = (val?.secret ?? "").trim();

        if (dbUrl) {
          return {
            url: dbUrl,
            secret: dbSecret || envSecret,
            source: "database",
          };
        }
      }
    } catch {
      // Fall back to env if app_settings read fails
    }
  }

  if (envUrl) {
    return { url: envUrl, secret: envSecret, source: "env" };
  }

  return { url: "", secret: "", source: "none" };
}
