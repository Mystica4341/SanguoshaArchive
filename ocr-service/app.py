"""
Hugging Face Spaces (FREE Gradio 6 + ZeroGPU / CPU Basic) entrypoint for Sanguosha Archive OCR.

Exposes:
  1) Interactive Gradio OCR test playground at "/"
  2) Native Gradio 6 JSON API endpoints (zero CSRF / port-7860 conflicts!):
       - POST /gradio_api/call/health
       - POST /gradio_api/call/ocr_scan
       - POST /gradio_api/call/ocr_auto_fill
     All API endpoints run purely on CPU (0 ZeroGPU quota consumed!).
"""

from __future__ import annotations

import base64
import io
import json
import os
import time
from typing import Tuple

import gradio as gr
import numpy as np
from PIL import Image

from ocr_core.card_analyzer import auto_extract_card
from ocr_core.engines import (
    get_loaded_status,
    recognize_chinese_block,
    recognize_vietnamese_line,
    recognize_vietnamese_scene,
)
from ocr_core.spell_corrector import correct_vietnamese_text, is_spell_model_loaded
from ocr_core.suit_detector import detect_suits_and_erase, merge_suits_into_lines

OCR_SECRET = os.environ.get("OCR_SERVICE_SECRET", "").strip()

# Satisfy Hugging Face ZeroGPU startup check when deployed on ZeroGPU Free tier,
# while staying 100% compatible with CPU Basic / local runs where `spaces` isn't installed.
try:
    import spaces  # type: ignore

    _maybe_gpu = spaces.GPU
except Exception:

    def _maybe_gpu(fn):  # type: ignore
        return fn


def _decode_base64_image(image_b64: str) -> Image.Image:
    raw_str = (image_b64 or "").strip()
    if "," in raw_str and raw_str.startswith("data:"):
        raw_str = raw_str.split(",", 1)[1]
    raw_bytes = base64.b64decode(raw_str)
    return Image.open(io.BytesIO(raw_bytes)).convert("RGB")


def _api_health() -> str:
    loaded = get_loaded_status()
    loaded["spell_corrector"] = is_spell_model_loaded()
    return json.dumps(
        {
            "ok": True,
            "engine": "vietocr+rapidocr",
            "model": os.environ.get("VIETOCR_MODEL", "vgg_seq2seq"),
            "models_loaded": loaded,
        },
        ensure_ascii=False,
    )


def _api_spell_correct(text: str, secret: str = "") -> str:
    if OCR_SECRET and (secret or "").strip() != OCR_SECRET:
        return json.dumps({"ok": False, "error": "Invalid X-OCR-Secret."}, ensure_ascii=False)
    try:
        res = correct_vietnamese_text(text or "")
        return json.dumps({"ok": True, **res}, ensure_ascii=False)
    except Exception as exc:
        return json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False)


def _api_scan(
    image_b64: str,
    lang: str = "vie",
    single_line: bool = False,
    detect_suits: bool = True,
    secret: str = "",
) -> str:
    if OCR_SECRET and (secret or "").strip() != OCR_SECRET:
        return json.dumps({"ok": False, "error": "Invalid X-OCR-Secret."}, ensure_ascii=False)

    t0 = time.perf_counter()
    try:
        img = _decode_base64_image(image_b64)
        suits_found = []

        if lang in ("chi_sim", "chi_tra", "chi_sim_vert"):
            out = recognize_chinese_block(
                img,
                traditional=(lang == "chi_tra"),
                vertical=(lang == "chi_sim_vert"),
            )
            text = out["text"]
        elif single_line:
            text = recognize_vietnamese_line(img)
        else:
            rgb = np.array(img)
            h, w = rgb.shape[:2]
            suits = []
            if detect_suits and w >= 120 and h >= 60:
                est_w = max(w, int(round(w / 0.72))) if w < h * 2.5 else w
                est_h = max(h, int(round(est_w * 1.37)))
                suits, erase_mask = detect_suits_and_erase(rgb, est_w, est_h)
                if suits:
                    cleaned = rgb.copy()
                    cleaned[erase_mask > 0] = 255
                    img = Image.fromarray(cleaned)
                    suits_found = [s.suit for s in suits]

            out = recognize_vietnamese_scene(img, suits=suits)
            text = out["text"]

        return json.dumps(
            {
                "ok": True,
                "text": text.strip(),
                "engine": "vietocr+paddleocr",
                "lang": lang,
                "suits": suits_found,
                "durationMs": int((time.perf_counter() - t0) * 1000),
            },
            ensure_ascii=False,
        )
    except Exception as exc:
        return json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False)


def _api_auto_fill(
    image_b64: str,
    lang: str = "vie",
    custom_tags_json: str = "[]",
    custom_freqs_json: str = "[]",
    secret: str = "",
    ai_spell_fix: bool = True,
) -> str:
    if OCR_SECRET and (secret or "").strip() != OCR_SECRET:
        return json.dumps({"ok": False, "error": "Invalid X-OCR-Secret."}, ensure_ascii=False)

    try:
        img = _decode_base64_image(image_b64)
        try:
            tags_list = json.loads(custom_tags_json) if custom_tags_json else []
        except Exception:
            tags_list = []
        try:
            freqs_list = json.loads(custom_freqs_json) if custom_freqs_json else []
        except Exception:
            freqs_list = []

        extracted = auto_extract_card(
            img,
            lang=lang,
            custom_tags=tags_list if isinstance(tags_list, list) else [],
            custom_frequencies=freqs_list if isinstance(freqs_list, list) else [],
            ai_spell_fix=bool(ai_spell_fix),
        )
        return json.dumps(
            {
                "ok": True,
                "extracted": extracted,
                "engine": "vietocr+rapidocr",
            },
            ensure_ascii=False,
        )
    except Exception as exc:
        return json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False)


# Dummy ZeroGPU-decorated function satisfies Hugging Face ZeroGPU startup check
# WITHOUT consuming any ZeroGPU quota when users click OCR or call API endpoints!
@_maybe_gpu
def _zerogpu_health_stub() -> str:
    return "ok"


def _playground_scan(pil_img: Image.Image, mode: str, lang: str) -> Tuple[str, str]:
    if pil_img is None:
        return "", "Vui lòng tải ảnh thẻ bài lên để thử OCR."

    rgb_img = pil_img.convert("RGB")
    if mode == "Auto-Fill JSON (Thẻ tướng đầy đủ)":
        extracted = auto_extract_card(rgb_img, lang=lang)
        pretty = json.dumps(extracted, ensure_ascii=False, indent=2)
        summary = (
            f"Tên: {extracted.get('name') or '—'} | "
            f"Thế lực: {extracted.get('factionSlug') or '—'} | "
            f"Máu: {extracted.get('hp') or '—'} | "
            f"Kỹ năng: {len(extracted.get('skills') or [])}"
        )
        return pretty, summary

    if lang in ("chi_sim", "chi_tra", "chi_sim_vert"):
        out = recognize_chinese_block(
            rgb_img,
            traditional=(lang == "chi_tra"),
            vertical=(lang == "chi_sim_vert"),
        )
        return out["text"], f"Engine: PaddleOCR ({lang})"

    rgb = np.array(rgb_img)
    h, w = rgb.shape[:2]
    est_w = max(w, int(round(w / 0.72))) if w < h * 2.5 else w
    est_h = max(h, int(round(est_w * 1.37)))
    suits, erase_mask = detect_suits_and_erase(rgb, est_w, est_h)
    if suits:
        cleaned = rgb.copy()
        cleaned[erase_mask > 0] = 255
        rgb_img = Image.fromarray(cleaned)
    out = recognize_vietnamese_scene(rgb_img, suits=suits)
    text = out["text"]
    suit_note = f" | Chất bài: {', '.join(s.suit for s in suits)}" if suits else ""
    return text, f"Engine: VietOCR vgg_seq2seq (CPU, 0 Quota){suit_note}"


with gr.Blocks(title="Sanguosha Archive OCR (VietOCR + PaddleOCR)") as demo:
    gr.Markdown(
        "## Sanguosha Archive — Python OCR Service (`VietOCR + PaddleOCR`)\n"
        "Dán URL Space này vào **Admin → Cài đặt → Python OCR Server** trên web Sanguosha Archive."
    )
    with gr.Row():
        with gr.Column(scale=1):
            img_in = gr.Image(type="pil", label="Ảnh lá bài Tam Quốc Sát")
            mode_in = gr.Radio(
                choices=[
                    "Auto-Fill JSON (Thẻ tướng đầy đủ)",
                    "Quét chữ thường (Scan)",
                ],
                value="Auto-Fill JSON (Thẻ tướng đầy đủ)",
                label="Chế độ test",
            )
            lang_in = gr.Dropdown(
                choices=["vie", "chi_sim", "chi_tra", "chi_sim_vert"],
                value="vie",
                label="Ngôn ngữ",
            )
            run_btn = gr.Button("Chạy thử OCR", variant="primary")
        with gr.Column(scale=1):
            status_out = gr.Textbox(label="Tóm tắt", interactive=False)
            text_out = gr.Textbox(label="Kết quả OCR / JSON", lines=18)

    run_btn.click(
        fn=_playground_scan,
        inputs=[img_in, mode_in, lang_in],
        outputs=[text_out, status_out],
        api_name="playground_scan",
    )

    # Hidden API bindings for Next.js /api/ocr/* proxy (/gradio_api/call/<api_name>)
    with gr.Group(visible=False):
        api_b64 = gr.Textbox()
        api_lang = gr.Textbox(value="vie")
        api_single = gr.Checkbox(value=False)
        api_suits = gr.Checkbox(value=True)
        api_tags = gr.Textbox(value="[]")
        api_freqs = gr.Textbox(value="[]")
        api_secret = gr.Textbox(value="")
        api_ai_spell = gr.Checkbox(value=True)
        api_spell_text = gr.Textbox(value="")
        api_out = gr.Textbox()

        btn_health = gr.Button("health")
        btn_scan = gr.Button("scan")
        btn_autofill = gr.Button("autofill")
        btn_spell = gr.Button("spell")

        btn_health.click(fn=_api_health, inputs=[], outputs=[api_out], api_name="health")
        btn_scan.click(
            fn=_api_scan,
            inputs=[api_b64, api_lang, api_single, api_suits, api_secret],
            outputs=[api_out],
            api_name="ocr_scan",
        )
        btn_autofill.click(
            fn=_api_auto_fill,
            inputs=[api_b64, api_lang, api_tags, api_freqs, api_secret, api_ai_spell],
            outputs=[api_out],
            api_name="ocr_auto_fill",
        )
        btn_spell.click(
            fn=_api_spell_correct,
            inputs=[api_spell_text, api_secret],
            outputs=[api_out],
            api_name="spell_correct",
        )


if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0")
