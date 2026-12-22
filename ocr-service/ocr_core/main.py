"""
Sanguosha Archive — Self-Hosted Python OCR Microservice
Powered by VietOCR (vgg_seq2seq) + PaddleOCR (DBNet & PP-OCRv4 Chinese) + 4-Suit CV Detector.
"""

from __future__ import annotations

import io
import json
import logging
import os
import time
from typing import List, Optional

import numpy as np
from fastapi import APIRouter, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from .card_analyzer import auto_extract_card
from .engines import (
    get_loaded_status,
    recognize_chinese_block,
    recognize_vietnamese_line,
    recognize_vietnamese_scene,
)
from .spell_corrector import correct_vietnamese_text, is_spell_model_loaded
from .suit_detector import detect_suits_and_erase, merge_suits_into_lines

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sgs-ocr")

OCR_SECRET = os.environ.get("OCR_SERVICE_SECRET", "").strip()

app = FastAPI(
    title="Sanguosha Archive OCR Service",
    version="1.0.0",
    description="High-accuracy Vietnamese (VietOCR) + Chinese (PaddleOCR) + 4-Suit Card OCR",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

ocr_router = APIRouter()


def _check_secret(x_ocr_secret: Optional[str]) -> None:
    if OCR_SECRET and (x_ocr_secret or "").strip() != OCR_SECRET:
        raise HTTPException(status_code=401, detail="Invalid X-OCR-Secret header.")


def _load_upload_image(raw_bytes: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        return img.convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {exc}") from exc


@ocr_router.get("/health")
def health() -> dict:
    return {
        "ok": True,
        "engine": "vietocr+paddleocr",
        "model": os.environ.get("VIETOCR_MODEL", "vgg_seq2seq"),
        "models_loaded": get_loaded_status(),
    }


@ocr_router.post("/ocr/scan")
async def ocr_scan(
    file: UploadFile = File(...),
    lang: str = Form("vie"),
    single_line: bool = Form(False),
    detect_suits: bool = Form(True),
    x_ocr_secret: Optional[str] = Header(default=None),
) -> dict:
    """General-purpose OCR endpoint for the OCR Studio tab & Card Detail OCR drawer."""
    _check_secret(x_ocr_secret)
    t0 = time.perf_counter()
    raw = await file.read()
    if len(raw) > 12 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds 12MB limit.")

    img = _load_upload_image(raw)
    suits_found: List[str] = []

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
            # Estimate approximate card width for scale-invariant suit detection on arbitrary crops
            est_card_w = max(w, int(round(w / 0.72))) if w < h * 2.5 else w
            est_card_h = max(h, int(round(est_card_w * 1.37)))
            suits, erase_mask = detect_suits_and_erase(
                rgb, scaled_card_w=est_card_w, scaled_card_h=est_card_h
            )
            if suits:
                rgb_clean = rgb.copy()
                rgb_clean[erase_mask > 0] = 255
                img = Image.fromarray(rgb_clean)
                suits_found = [s.suit for s in suits]

        out = recognize_vietnamese_scene(img, suits=suits)
        text = out["text"]

    return {
        "ok": True,
        "text": text.strip(),
        "engine": "vietocr+paddleocr",
        "lang": lang,
        "suits": suits_found,
        "durationMs": int((time.perf_counter() - t0) * 1000),
    }


@ocr_router.post("/ocr/spell-correct")
async def ocr_spell_correct(
    text: str = Form(""),
    x_ocr_secret: Optional[str] = Header(default=None),
) -> dict:
    _check_secret(x_ocr_secret)
    res = correct_vietnamese_text(text)
    return {"ok": True, **res}


@ocr_router.post("/ocr/auto-fill")
async def ocr_auto_fill(
    file: UploadFile = File(...),
    lang: str = Form("vie"),
    custom_tags: str = Form("[]"),
    custom_frequencies: str = Form("[]"),
    ai_spell_fix: bool = Form(True),
    x_ocr_secret: Optional[str] = Header(default=None),
) -> dict:
    """Full structured Sanguosha card extractor for the Create/Edit Card form."""
    _check_secret(x_ocr_secret)
    raw = await file.read()
    if len(raw) > 12 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds 12MB limit.")

    img = _load_upload_image(raw)
    try:
        tags_list = json.loads(custom_tags) if custom_tags else []
    except Exception:
        tags_list = []
    try:
        freqs_list = json.loads(custom_frequencies) if custom_frequencies else []
    except Exception:
        freqs_list = []

    extracted = auto_extract_card(
        img,
        lang=lang,
        custom_tags=tags_list if isinstance(tags_list, list) else [],
        custom_frequencies=freqs_list if isinstance(freqs_list, list) else [],
        ai_spell_fix=bool(ai_spell_fix),
    )
    return {"ok": True, "extracted": extracted, "engine": "vietocr+rapidocr"}


app.include_router(ocr_router)
