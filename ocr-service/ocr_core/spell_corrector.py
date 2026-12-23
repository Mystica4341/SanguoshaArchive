"""
Contextual Vietnamese Spell & Diacritic Corrector powered by `bmd1905/vietnamese-correction-v2`
paired with Sanguosha-specific token protection & terminology normalization.

Protects [Card Name], »Skill«, “Marker”, ♥ ♦ ♣ ♠, (-0.5 Âm Dương Ngư), and canonical Sanguosha
jargon (trữ bài, đả xuất, Hoành Trí, Tỏa Định Kỹ, Tầm Đánh...) using numeric in-vocabulary
placeholders so BARTpho never drops OOV glyphs or mutates domain terms, then runs a deterministic
Sanguosha glossary pass (e.g. `ban choi -> bàn chơi`, `=> -> ≥`, `Hiệu ứng Cường Hóa -> Hiệu quả Ứng Biến`).
"""

from __future__ import annotations

import difflib
import logging
import os
import re
import threading
import time
import unicodedata
from typing import Any, Dict, List, Tuple

logger = logging.getLogger("sgs-ocr")

_lock = threading.Lock()
_tokenizer: Any = None
_model: Any = None

MODEL_ID = os.environ.get("VI_SPELL_MODEL", "bmd1905/vietnamese-correction-v2")

# Order matters: protect full bracketed spans & canonical Sanguosha jargon first, then suit glyphs
_PROTECT_RE = re.compile(
    r"(\(\s*[-+]\s*0\.5\s*Âm\s*Dương\s*Ngư\s*\)"
    r"|\[[^\]\n]{1,40}\]"
    r"|»[^«\n]{1,30}«"
    r"|“[^”\n]{1,30}”"
    r"|(?:Tỏa Định Kỹ|Hạn Định Kỹ|Chủ Tướng Kỹ|Phó Tướng Kỹ|Trận Pháp Kỹ"
    r"|Giác Tỉnh Kỹ|Ẩn Nặc Kỹ|Chủ Công Kỹ|Quân Chủ Kỹ|Chuyển Hoán Kỹ"
    r"|Sứ Mệnh Kỹ|Vận Luật Kỹ|Súc Lực Kỹ|Dã Tâm Kỹ|Diễn Sinh Kỹ)"
    r"|(?:Hiệu quả Ứng Biến|Ứng Biến|Hoành Trí|Tầm Đánh|Đội Hình|trữ bài|đả xuất)"
    r"|[♥♦♣♠≥≤])"
)


def _match_case(orig: str, replacement: str) -> str:
    if orig and orig[0].isupper() and replacement and replacement[0].islower():
        return replacement[0].upper() + replacement[1:]
    return replacement


# Deterministic Sanguosha terminology & OCR fix rules applied cleanly AFTER BARTpho
_GLOSSARY_RULES: List[Tuple[re.Pattern[str], Any]] = [
    # Canonical Sanguosha replacements from editorial style guide
    (re.compile(r"hiệu\s+ứng\s+cường\s+hóa", re.I), "Hiệu quả Ứng Biến"),
    (
        re.compile(
            r"hồi\s+(?:phục\s+)?sinh\s+lực\s+đến\s*(?:=|bằng)\s*giới\s+hạn\s+sinh\s+lực",
            re.I,
        ),
        lambda m: _match_case(m.group(0), "hồi sinh lực đến tối đa"),
    ),
    (re.compile(r"phạm\s+vi\s+công\s+kích", re.I), "Tầm Đánh"),
    (
        re.compile(r"\btầm\s+với\s+1\b", re.I),
        lambda m: _match_case(m.group(0), "tầm 1"),
    ),
    # Unaccented / mis-accented Sanguosha zone & gameplay terms that general models miss
    (
        re.compile(r"\bban\s+choi\b", re.I),
        lambda m: _match_case(m.group(0), "bàn chơi"),
    ),
    (
        re.compile(r"\b(trên|ở|từ|vào|của)\s+bạn\s+chơi\b", re.I),
        lambda m: f"{m.group(1)} bàn chơi",
    ),
    (
        re.compile(r"\bdi\s+dời([^.\n]{0,28})\bbạn\s+chơi\b", re.I),
        lambda m: f"di dời{m.group(1)}bàn chơi",
    ),
    (
        re.compile(r"\bvung\s+choi\b", re.I),
        lambda m: _match_case(m.group(0), "vùng chơi"),
    ),
    (
        re.compile(r"\bkhu\s+trang\s+bi\b", re.I),
        lambda m: _match_case(m.group(0), "khu trang bị"),
    ),
    (
        re.compile(r"\bkhu\s+phan\s+xet\b", re.I),
        lambda m: _match_case(m.group(0), "khu phán xét"),
    ),
    (
        re.compile(r"\bchong\s+bai\s+bo\b", re.I),
        lambda m: _match_case(m.group(0), "chồng bài bỏ"),
    ),
    (re.compile(r"\btam\s+danh\b", re.I), "Tầm Đánh"),
    (
        re.compile(r"\bcu\s+ly\b", re.I),
        lambda m: _match_case(m.group(0), "cự ly"),
    ),
    (
        re.compile(r"\bsinh\s+luc\b", re.I),
        lambda m: _match_case(m.group(0), "sinh lực"),
    ),
    (re.compile(r"\bsat\s+thuong\b", re.I), "Sát thương"),
    (
        re.compile(r"\bthe\s+luc\b", re.I),
        lambda m: _match_case(m.group(0), "thế lực"),
    ),
    (
        re.compile(r"\btru\s+bai\b", re.I),
        lambda m: _match_case(m.group(0), "trữ bài"),
    ),
    (
        re.compile(r"\bda\s+xuat\b", re.I),
        lambda m: _match_case(m.group(0), "đả xuất"),
    ),
    (re.compile(r"\bhoanh\s+tri\b", re.I), "Hoành Trí"),
    (
        re.compile(r"\bthu\s+lay\b", re.I),
        lambda m: _match_case(m.group(0), "thu lấy"),
    ),
    (
        re.compile(r"\bhoan\s+doi\b", re.I),
        lambda m: _match_case(m.group(0), "hoán đổi"),
    ),
    # Classic VietOCR skill-tag diacritic errors (both Đinh/Định and Kỳ/Kỹ/Ky)
    (re.compile(r"\bTỏa\s+Đ[iị]nh\s+K[ỳỹy]\b", re.I), "Tỏa Định Kỹ"),
    (re.compile(r"\bHạn\s+Đ[iị]nh\s+K[ỳỹy]\b", re.I), "Hạn Định Kỹ"),
    (re.compile(r"\bChủ\s+Tư[ơớ]ng\s+K[ỳỹy]\b", re.I), "Chủ Tướng Kỹ"),
    (re.compile(r"\bPhó\s+Tư[ơớ]ng\s+K[ỳỹy]\b", re.I), "Phó Tướng Kỹ"),
    (re.compile(r"\bTrận\s+Ph[aá]p\s+K[ỳỹy]\b", re.I), "Trận Pháp Kỹ"),
    # Fix BARTpho occasionally replacing "giới hạn trữ bài" -> "giới hạn thử bài"
    (re.compile(r"\bgiới\s+hạn\s+thử\s+bài\b", re.I), "giới hạn trữ bài"),
    (re.compile(r"\bcó\s+thê\b"), "có thể"),
    (re.compile(r"\bCó\s+thê\b"), "Có thể"),
    # Keep Sanguosha "Sát thương" capitalized consistently
    (re.compile(r"\bsát\s+thương\b"), "Sát thương"),
]


def apply_sanguosha_glossary(text: str) -> str:
    out = text
    for pat, repl in _GLOSSARY_RULES:
        out = pat.sub(repl, out)
    return out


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


def _strip_vi(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return s.replace("đ", "d")


_WORD_SPLIT_RE = re.compile(r"([A-Za-zÀ-Ỹà-ỹđĐ]+)")


def _merge_words_preserving_punctuation(original: str, corrected: str) -> str:
    """
    Merge ONLY Vietnamese word/diacritic corrections from `corrected` back onto `original`,
    guaranteeing 100% of original punctuation (`.`, `,`, `;`, `:`, `[]`, `()`, `»«`, spaces)
    remains in its exact original position without BARTpho ever swapping `.` <-> `,`!
    """
    parts = _WORD_SPLIT_RE.split(original)
    # Odd indices in `parts` are words; even indices are exact original separators/punctuation
    orig_words = [parts[idx] for idx in range(1, len(parts), 2)]
    corr_words = _WORD_SPLIT_RE.findall(corrected)
    if not orig_words or not corr_words:
        return original

    orig_ascii = [_strip_vi(w) for w in orig_words]
    corr_ascii = [_strip_vi(w) for w in corr_words]

    sm = difflib.SequenceMatcher(None, orig_ascii, corr_ascii, autojunk=False)
    merged_words = list(orig_words)

    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                ow = orig_words[i1 + k]
                cw = corr_words[j1 + k]
                # Preserve intentional Title/Sentence uppercase on the original word
                if ow and ow[0].isupper() and cw and cw[0].islower():
                    cw = cw[0].upper() + cw[1:]
                merged_words[i1 + k] = cw
        elif tag == "replace" and (i2 - i1) == (j2 - j1):
            for k in range(i2 - i1):
                ow = orig_words[i1 + k]
                cw = corr_words[j1 + k]
                ratio = difflib.SequenceMatcher(
                    None, orig_ascii[i1 + k], corr_ascii[j1 + k]
                ).ratio()
                if ratio >= 0.52:
                    if ow and ow[0].isupper() and cw and cw[0].islower():
                        cw = cw[0].upper() + cw[1:]
                    merged_words[i1 + k] = cw

    for wi, w in enumerate(merged_words):
        parts[wi * 2 + 1] = w
    return "".join(parts)


def _correct_single_line(
    line: str, tokenizer: Any, model: Any, num_beams: int = 2
) -> str:
    stripped = line.strip()
    if len(stripped) < 3:
        return line

    # Preserve leading bullet `• ` outside the neural model
    bullet_prefix = ""
    m_bul = re.match(r"^([•\-]\s+)", stripped)
    if m_bul:
        bullet_prefix = "• "
        body = stripped[m_bul.end() :].strip()
    else:
        body = stripped

    if len(body) < 3:
        return line

    # Pre-normalize deterministic Sanguosha glossary before neural pass so BARTpho sees clean context
    pre_fixed = apply_sanguosha_glossary(body)
    protected, mapping = _protect_tokens(pre_fixed)

    # If the entire line was protected tokens or very short, skip neural model and return glossary result
    non_code_words = [
        w for w in re.findall(r"[A-Za-zÀ-Ỹà-ỹđĐ]+", protected) if len(w) >= 1
    ]
    if not non_code_words:
        return f"{bullet_prefix}{pre_fixed}"

    import torch

    inputs = tokenizer(
        protected,
        return_tensors="pt",
        truncation=True,
        max_length=256,
    )
    in_len = int(inputs["input_ids"].shape[1])
    max_new = min(256, max(24, int(in_len * 1.35) + 12))

    gen_kwargs: Dict[str, Any] = {
        "max_new_tokens": max_new,
        "num_beams": max(1, int(num_beams)),
        "do_sample": False,
    }
    if gen_kwargs["num_beams"] > 1:
        gen_kwargs["early_stopping"] = True

    with torch.no_grad():
        outputs = model.generate(**inputs, **gen_kwargs)

    decoded = tokenizer.decode(outputs[0], skip_special_tokens=True).strip()
    if not decoded:
        return f"{bullet_prefix}{pre_fixed}"

    # Safety length guard: reject wild hallucinations
    if len(decoded) < len(protected) * 0.55 or len(decoded) > len(protected) * 1.50:
        return f"{bullet_prefix}{pre_fixed}"

    restored, ok = _restore_tokens(decoded, mapping)
    if not ok:
        return f"{bullet_prefix}{pre_fixed}"

    # Merge ONLY word/diacritic fixes back onto `pre_fixed`, locking 100% of `.`, `,`, `;`, `:`, `[]`, `()`
    merged = _merge_words_preserving_punctuation(pre_fixed, restored)

    # Run deterministic Sanguosha glossary post-pass after restoration
    merged = apply_sanguosha_glossary(merged)
    return f"{bullet_prefix}{merged}"


def correct_vietnamese_text(text: str, num_beams: int = 2) -> Dict[str, Any]:
    """
    Correct Vietnamese spelling & diacritics line-by-line while preserving Sanguosha tokens
    and locking 100% of original punctuation (`.`, `,`, `;`, `:`, `[]`, `()`).
    Returns { text, changed, durationMs, model }.
    """
    t0 = time.perf_counter()
    raw = (text or "").strip()
    if len(raw) < 3:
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
        out_lines.append(_correct_single_line(ln, tokenizer, model, num_beams=num_beams))

    final_text = "\n".join(out_lines)
    return {
        "text": final_text,
        "changed": final_text != raw,
        "durationMs": int((time.perf_counter() - t0) * 1000),
        "model": MODEL_ID,
    }


def _has_ocr_repetition_loop(text: str) -> bool:
    """Detect degenerate VietOCR decoder repetition loops (e.g. 'thi thi thi thi thi')."""
    words = text.lower().split()
    if len(words) < 8:
        return False
    run = 1
    for i in range(1, len(words)):
        if words[i] == words[i - 1]:
            run += 1
            if run >= 5:
                return True
        else:
            run = 1
    return False


def correct_vietnamese_texts_batch(
    texts: List[str], num_beams: int = 1
) -> List[str]:
    """
    Batched CPU inference across all skills of a card in ONE single `model.generate(...)` call.
    Significantly faster than sequential per-skill calls on 2-3 skill cards while keeping
    identical Sanguosha token protection & punctuation preservation.
    """
    if not texts:
        return []

    # Prepare line-level items across all input texts
    line_slots: List[List[str]] = [t.split("\n") if t else [""] for t in texts]
    jobs: List[Tuple[int, int, str, str, str, List[Tuple[str, str]]]] = []

    for ti, lines in enumerate(line_slots):
        for li, line in enumerate(lines):
            stripped = line.strip()
            if len(stripped) < 6 or _has_ocr_repetition_loop(stripped):
                continue

            bullet_prefix = ""
            m_bul = re.match(r"^([•\-]\s+)", stripped)
            if m_bul:
                bullet_prefix = "• "
                body = stripped[m_bul.end() :].strip()
            else:
                body = stripped

            if len(body) < 3:
                continue

            pre_fixed = apply_sanguosha_glossary(body)
            protected, mapping = _protect_tokens(pre_fixed)
            non_code_words = [
                w for w in re.findall(r"[A-Za-zÀ-Ỹà-ỹđĐ]+", protected) if len(w) >= 1
            ]
            if not non_code_words:
                line_slots[ti][li] = f"{bullet_prefix}{pre_fixed}"
                continue

            jobs.append((ti, li, bullet_prefix, pre_fixed, protected, mapping))

    if not jobs:
        return ["\n".join(lines) for lines in line_slots]

    tokenizer, model = get_spell_corrector()
    import torch

    protected_batch = [j[4] for j in jobs]
    inputs = tokenizer(
        protected_batch,
        return_tensors="pt",
        padding=True,
        truncation=True,
        max_length=256,
    )
    in_len = int(inputs["input_ids"].shape[1])
    max_new = min(256, max(24, int(in_len * 1.35) + 12))

    gen_kwargs: Dict[str, Any] = {
        "max_new_tokens": max_new,
        "num_beams": max(1, int(num_beams)),
        "do_sample": False,
    }
    if gen_kwargs["num_beams"] > 1:
        gen_kwargs["early_stopping"] = True

    with torch.no_grad():
        outputs = model.generate(**inputs, **gen_kwargs)

    decoded_batch = tokenizer.batch_decode(outputs, skip_special_tokens=True)

    for (ti, li, bullet_prefix, pre_fixed, protected, mapping), decoded_raw in zip(
        jobs, decoded_batch
    ):
        decoded = decoded_raw.strip()
        if (
            not decoded
            or len(decoded) < len(protected) * 0.55
            or len(decoded) > len(protected) * 1.50
        ):
            line_slots[ti][li] = f"{bullet_prefix}{pre_fixed}"
            continue

        restored, ok = _restore_tokens(decoded, mapping)
        if not ok:
            line_slots[ti][li] = f"{bullet_prefix}{pre_fixed}"
            continue

        merged = _merge_words_preserving_punctuation(pre_fixed, restored)
        merged = apply_sanguosha_glossary(merged)
        line_slots[ti][li] = f"{bullet_prefix}{merged}"

    return ["\n".join(lines) for lines in line_slots]
