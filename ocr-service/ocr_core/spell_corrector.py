"""
Contextual Vietnamese Spell & Diacritic Corrector powered by `bmd1905/vietnamese-correction-v2`.
Protects Sanguosha-specific tokens ([Card Name], »Skill«, ♥ ♦ ♣ ♠, (-0.5 Âm Dương Ngư)) using
numeric in-vocabulary placeholders (so BARTpho never drops OOV suit glyphs or mutates card names)
and verifies every placeholder is preserved losslessly before accepting the correction.
"""

from __future__ import annotations

import logging
import os
import re
import threading
import time
from typing import Any, Dict, List, Tuple

logger = logging.getLogger("sgs-ocr")

_lock = threading.Lock()
_tokenizer: Any = None
_model: Any = None

MODEL_ID = os.environ.get("VI_SPELL_MODEL", "bmd1905/vietnamese-correction-v2")

# Order matters: protect full bracketed spans first, then individual suit/special glyphs
_PROTECT_RE = re.compile(
    r"(\(\s*[-+]\s*0\.5\s*Âm\s*Dương\s*Ngư\s*\)"
    r"|\[[^\]\n]{1,40}\]"
    r"|»[^«\n]{1,30}«"
    r"|“[^”\n]{1,30}”"
    r"|[♥♦♣♠])"
)


def is_spell_model_loaded() -> bool:
    return _model is not None and _tokenizer is not None


def get_spell_corrector() -> Tuple[Any, Any]:
    global _tokenizer, _model
    if _tokenizer is not None and _model is not None:
        return _tokenizer, _model
    with _lock:
        if _tokenizer is None or _model is None:
            import torch
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

            logger.info("Loading Vietnamese spell corrector: %s (cpu)...", MODEL_ID)
            _tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
            _model = AutoModelForSeq2SeqLM.from_pretrained(MODEL_ID)
            _model.eval()
            # Keep inference purely on CPU (0 ZeroGPU quota!)
            _model.to(torch.device("cpu"))
            logger.info("Vietnamese spell corrector loaded.")
    return _tokenizer, _model


def _choose_code_base(text: str) -> int:
    for base in (910, 820, 730, 640):
        if str(base)[:2] not in text:
            return base
    return 9101


def _protect_tokens(text: str) -> Tuple[str, List[Tuple[str, str]]]:
    base = _choose_code_base(text)
    mapping: List[Tuple[str, str]] = []

    def _repl(m: re.Match[str]) -> str:
        code = str(base + len(mapping))
        orig = m.group(0)
        mapping.append((code, orig))
        return f" {code} "

    protected = _PROTECT_RE.sub(_repl, text)
    protected = re.sub(r"[ \t]{2,}", " ", protected).strip()
    return protected, mapping


def _restore_tokens(corrected: str, mapping: List[Tuple[str, str]]) -> Tuple[str, bool]:
    """Restore placeholders and verify 100% of protected tokens survived intact."""
    out = corrected
    for code, orig in mapping:
        if code not in out:
            return corrected, False
        out = out.replace(code, orig, 1)

    # Clean up extra spaces introduced around protected punctuation / suits
    out = re.sub(r"[ \t]+([.,;:!?)\]}])", r"\1", out)
    out = re.sub(r"([(\[{])[ \t]+", r"\1", out)
    out = re.sub(r"[ \t]{2,}", " ", out).strip()
    return out, True


def _correct_single_line(line: str, tokenizer: Any, model: Any) -> str:
    stripped = line.strip()
    if len(stripped) < 6:
        return line

    # Preserve leading bullet `• ` outside the neural model
    bullet_prefix = ""
    m_bul = re.match(r"^([•\-]\s+)", stripped)
    if m_bul:
        bullet_prefix = "• "
        body = stripped[m_bul.end() :].strip()
    else:
        body = stripped

    if len(body) < 5:
        return line

    protected, mapping = _protect_tokens(body)

    import torch

    inputs = tokenizer(
        protected,
        return_tensors="pt",
        truncation=True,
        max_length=256,
    )
    in_len = int(inputs["input_ids"].shape[1])
    max_new = min(256, max(24, int(in_len * 1.35) + 12))

    with torch.no_grad():
        outputs = model.generate(
            **inputs,
            max_new_tokens=max_new,
            num_beams=1,
            do_sample=False,
        )

    decoded = tokenizer.decode(outputs[0], skip_special_tokens=True).strip()
    if not decoded:
        return line

    # Safety length guard: reject wild hallucinations
    if len(decoded) < len(protected) * 0.55 or len(decoded) > len(protected) * 1.50:
        return line

    restored, ok = _restore_tokens(decoded, mapping)
    if not ok:
        return line

    # Preserve trailing period/semicolon if original ended with one and model dropped it
    if body[-1] in ".;:" and restored and restored[-1] not in ".;:!?":
        restored += body[-1]

    return f"{bullet_prefix}{restored}"


def correct_vietnamese_text(text: str) -> Dict[str, Any]:
    """
    Correct Vietnamese spelling & diacritics line-by-line while preserving Sanguosha tokens.
    Returns { text, changed, durationMs, model }.
    """
    t0 = time.perf_counter()
    raw = (text or "").strip()
    if len(raw) < 6:
        return {
            "text": raw,
            "changed": False,
            "durationMs": 0,
            "model": MODEL_ID,
        }

    tokenizer, model = get_spell_corrector()
    lines = raw.split("\n")
    out_lines: List[str] = []
    for ln in lines:
        if not ln.strip():
            out_lines.append("")
            continue
        out_lines.append(_correct_single_line(ln, tokenizer, model))

    final_text = "\n".join(out_lines)
    return {
        "text": final_text,
        "changed": final_text != raw,
        "durationMs": int((time.perf_counter() - t0) * 1000),
        "model": MODEL_ID,
    }
