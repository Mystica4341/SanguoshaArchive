import { NextResponse } from "next/server";
import {
  callGradioJsonEndpoint,
  getOcrServiceConfig,
  isGradioSpaceUrl,
} from "@/lib/ocr-service-config";
import { getAllKnownSkillNames } from "@/lib/data-service";
import { wrapKnownSkillNamesInDescription } from "@/lib/skill-links";

export const maxDuration = 60;

async function postProcessExtractedSkillRefs(
  extracted: unknown,
  lang: string
): Promise<unknown> {
  if (lang !== "vie" || !extracted || typeof extracted !== "object") {
    return extracted;
  }
  const obj = extracted as {
    skills?: Array<{ name?: string; description?: string; [k: string]: unknown }>;
  };
  if (!Array.isArray(obj.skills) || obj.skills.length === 0) {
    return extracted;
  }

  try {
    const dbNames = await getAllKnownSkillNames();
    const ownNames = obj.skills
      .map((s) => (typeof s.name === "string" ? s.name.trim() : ""))
      .filter((n) => n.length >= 2);
    const knownNames = Array.from(new Set([...ownNames, ...dbNames]));
    if (knownNames.length === 0) return extracted;

    const updatedSkills = obj.skills.map((sk) => ({
      ...sk,
      description:
        typeof sk.description === "string"
          ? wrapKnownSkillNamesInDescription(sk.description, knownNames)
          : sk.description,
    }));

    return { ...obj, skills: updatedSkills };
  } catch {
    return extracted;
  }
}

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
        { error: "Thiếu ảnh thẻ bài để tự động điền." },
        { status: 400 }
      );
    }

    const lang = String(incoming.get("lang") || "vie");
    const customTags = String(incoming.get("custom_tags") || "[]");
    const customFrequencies = String(
      incoming.get("custom_frequencies") || "[]"
    );
    const aiSpellFix =
      String(incoming.get("ai_spell_fix") ?? "true").toLowerCase() !== "false";

    // 1. Hugging Face Gradio Space path
    if (isGradioSpaceUrl(cfg.url)) {
      const buf = Buffer.from(await file.arrayBuffer());
      const b64 = buf.toString("base64");
      type GradioAutoFillResp = {
        ok?: boolean;
        extracted?: unknown;
        engine?: string;
        error?: string;
      };
      let data: GradioAutoFillResp;
      try {
        data = await callGradioJsonEndpoint<GradioAutoFillResp>(
          cfg.url,
          "ocr_auto_fill",
          [b64, lang, customTags, customFrequencies, cfg.secret, aiSpellFix],
          55000
        );
      } catch {
        // Backward-compatible fallback if HF Space still runs the older 5-input app.py
        data = await callGradioJsonEndpoint<GradioAutoFillResp>(
          cfg.url,
          "ocr_auto_fill",
          [b64, lang, customTags, customFrequencies, cfg.secret],
          55000
        );
      }

      if (!data?.ok || !data?.extracted) {
        return NextResponse.json(
          { error: data?.error || "Gradio Auto-Fill lỗi.", fallback: true },
          { status: 502 }
        );
      }

      const enriched = await postProcessExtractedSkillRefs(data.extracted, lang);
      return NextResponse.json({
        ok: true,
        extracted: enriched,
        engine: data.engine ?? "vietocr+paddleocr",
      });
    }

    // 2. Direct FastAPI (VPS / Docker / localhost)
    const outgoing = new FormData();
    outgoing.append("file", file, "card.png");
    outgoing.append("lang", lang);
    outgoing.append("custom_tags", customTags);
    outgoing.append("custom_frequencies", customFrequencies);
    outgoing.append("ai_spell_fix", String(aiSpellFix));

    const headers: Record<string, string> = {};
    if (cfg.secret) headers["X-OCR-Secret"] = cfg.secret;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 55000);
    try {
      const upstream = await fetch(`${cfg.url}/ocr/auto-fill`, {
        method: "POST",
        headers,
        body: outgoing,
        signal: controller.signal,
      });

      const data = await upstream.json().catch(() => null);
      if (!upstream.ok || !data?.ok || !data?.extracted) {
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

      const enriched = await postProcessExtractedSkillRefs(data.extracted, lang);
      return NextResponse.json({
        ok: true,
        extracted: enriched,
        engine: data.engine ?? "vietocr+paddleocr",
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
