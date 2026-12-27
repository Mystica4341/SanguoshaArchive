"""
Sanguosha card zone analyzer powered by OpenCV + VietOCR (vgg_seq2seq) + PaddleOCR.
Extracts structured card metadata & skills matching the Next.js AutoExtractedCard contract.
"""

from __future__ import annotations

import difflib
import re
import time
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image

from .engines import (
    _group_boxes_into_lines,
    _segment_horizontal_lines_cv,
    recognize_alnum_line,
    recognize_chinese_block,
    recognize_chinese_full_boxes,
    recognize_vietnamese_block,
    recognize_vietnamese_line,
    recognize_vietnamese_lines_batch,
)
from .spell_corrector import (
    correct_vietnamese_text,
    correct_vietnamese_texts_batch,
)
from .suit_detector import DetectedSuit, detect_suits_and_erase, merge_suits_into_lines

FACTION_CODE_TO_SLUG = {
    "WEI": "wei",
    "SHU": "shu",
    "WU": "wu",
    "QUN": "qun",
    "JIN": "jin",
}

SKILL_TAG_DETECTORS = [
    (re.compile(r"chủ\s*tướng\s*kỹ|chu\s*tuong\s*ky|主将技|主將技", re.I), "Chủ Tướng Kỹ"),
    (re.compile(r"phó\s*tướng\s*kỹ|pho\s*tuong\s*ky|副将技|副將技", re.I), "Phó Tướng Kỹ"),
    (re.compile(r"tỏa\s*định\s*kỹ|toa\s*dinh\s*ky|锁定技|鎖定技", re.I), "Tỏa Định Kỹ"),
    (re.compile(r"hạn\s*định\s*kỹ|han\s*dinh\s*ky|限定技", re.I), "Hạn Định Kỹ"),
    (re.compile(r"giác\s*tỉnh\s*kỹ|giac\s*tinh\s*ky|觉醒技|覺醒技", re.I), "Giác Tỉnh Kỹ"),
    (re.compile(r"ẩn\s*nặc\s*kỹ|an\s*nac\s*ky|隐匿技|隱匿技", re.I), "Ẩn Nặc Kỹ"),
    (re.compile(r"chủ\s*công\s*kỹ|chu\s*cong\s*ky|主公技", re.I), "Chủ Công Kỹ"),
    (re.compile(r"quân\s*chủ\s*kỹ|quan\s*chu\s*ky|君主技", re.I), "Quân Chủ Kỹ"),
    (re.compile(r"trận\s*pháp\s*kỹ|tran\s*phap\s*ky|阵法技|陣法技", re.I), "Trận Pháp Kỹ"),
    (re.compile(r"vận\s*luật\s*kỹ|van\s*luat\s*ky|韵律技|韻律技", re.I), "Vận Luật Kỹ"),
    (re.compile(r"súc\s*lực\s*kỹ|suc\s*luc\s*ky|蓄力技", re.I), "Súc Lực Kỹ"),
    (re.compile(r"dã\s*tâm\s*kỹ|da\s*tam\s*ky|野心技", re.I), "Dã Tâm Kỹ"),
    (re.compile(r"chuyển\s*hoán\s*kỹ|chuyen\s*hoan\s*ky|转换技|轉換技", re.I), "Chuyển Hoán Kỹ"),
    (re.compile(r"sứ\s*mệnh\s*kỹ|su\s*menh\s*ky|使命技", re.I), "Sứ Mệnh Kỹ"),
]

SKILL_FREQ_DETECTORS = [
    (
        re.compile(
            r"mỗi\s*(?:lượt\s*(?:1|một)\s*hạng\s*mục\s*(?:1|một)\s*lần|hạng\s*mục\s*giới\s*hạn\s*(?:1|một)\s*lần\s*(?:1|một)\s*lượt)",
            re.I,
        ),
        "Mỗi lượt 1 hạng mục 1 lần",
    ),
    (re.compile(r"giai\s*đoạn\s*ra\s*bài\s*(?:1|một)\s*lần|出牌阶段限一次", re.I), "Giai đoạn ra bài 1 lần"),
    (re.compile(r"mỗi\s*người\s*chơi\s*(?:1|một)\s*lần", re.I), "Mỗi người chơi 1 lần"),
    (re.compile(r"mỗi\s*lượt\s*(?:1|một)\s*lần|每回合限一次", re.I), "Mỗi lượt 1 lần"),
    (re.compile(r"mỗi\s*vòng\s*(?:chơi\s*)?(?:1|một)\s*lần|每轮限一次", re.I), "Mỗi vòng chơi 1 lần"),
    (re.compile(r"mỗi\s*giai\s*đoạn\s*(?:1|một)\s*lần|每阶段限一次", re.I), "Mỗi giai đoạn 1 lần"),
    (re.compile(r"mỗi\s*ván\s*(?:đấu\s*)?(?:1|một)\s*lần", re.I), "Mỗi ván đấu 1 lần"),
    (re.compile(r"mỗi\s*lượt\s*(?:tối\s*đa\s*)?2\s*lần|每回合限两次", re.I), "Mỗi lượt tối đa 2 lần"),
]


def _detect_tags(desc: str, custom_tags: Optional[List[str]] = None) -> List[str]:
    tags: List[str] = []
    for regex, tag in SKILL_TAG_DETECTORS:
        if regex.search(desc) and tag not in tags:
            tags.append(tag)
    if custom_tags:
        dl = re.sub(r"\s+", " ", desc.lower())
        for t in custom_tags:
            tl = re.sub(r"\s+", " ", t.strip().lower())
            if len(tl) >= 4 and tl in dl and t not in tags:
                tags.append(t)
    return tags


def _detect_freq(desc: str, custom_freqs: Optional[List[str]] = None) -> Optional[str]:
    if custom_freqs:
        dl = re.sub(r"\s+", " ", desc.lower())
        for f in sorted(custom_freqs, key=len, reverse=True):
            fl = re.sub(r"\s+", " ", f.strip().lower())
            if len(fl) >= 4 and fl in dl:
                return f
    for regex, freq in SKILL_FREQ_DETECTORS:
        if regex.search(desc):
            return freq
    return None


def _classify_border_faction(rgb600: np.ndarray, x_start: float, x_end: float) -> str:
    h, w = rgb600.shape[:2]
    patch = rgb600[int(0.24 * h) : int(0.52 * h) : 2, int(x_start * w) : int(x_end * w) : 2]
    if patch.size == 0:
        return "qun"
    r, g, b = float(patch[:, :, 0].mean()), float(patch[:, :, 1].mean()), float(patch[:, :, 2].mean())
    sat = max(r, g, b) - min(r, g, b)
    if sat < 22:
        return "qun"
    if b > r + 20 and b >= g:
        return "wei"
    if g > r + 10 and g > b + 10:
        return "wu"
    if r > g + 12 and b > g + 12:
        return "jin"
    if r > b + 25:
        return "shu"
    return "qun"


def _detect_game_mode_visual(rgb600: np.ndarray) -> str:
    h, w = rgb600.shape[:2]
    bx = int(round(0.896 * w))
    strip = rgb600[int(0.22 * h) : int(0.54 * h) : 2, max(0, bx - 3) : min(w, bx + 4)]
    if strip.size == 0:
        return "guozhan"
    lum = 0.299 * strip[:, :, 0] + 0.587 * strip[:, :, 1] + 0.114 * strip[:, :, 2]
    row_min = lum.min(axis=1)
    return "guozhan" if float((row_min < 75).mean()) > 0.72 else "standard"


def _detect_guozhan_hp(rgb600: np.ndarray) -> Optional[float]:
    h, w = rgb600.shape[:2]
    cy = int(round(0.075 * h))
    ry = int(round(0.015 * h))
    rx = int(round(0.024 * w))
    total_hp = 0.0

    for cx_norm in (0.242, 0.312, 0.382, 0.452):
        cx = int(round(cx_norm * w))
        patch = rgb600[max(0, cy - ry) : min(h, cy + ry), max(0, cx - rx) : min(w, cx + rx)]
        if patch.size == 0 or patch.shape[1] < 2:
            continue
        r = patch[:, :, 0].astype(np.float32)
        g = patch[:, :, 1].astype(np.float32)
        b = patch[:, :, 2].astype(np.float32)
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        max_ch = np.maximum(np.maximum(r, g), b)
        sat = max_ch - np.minimum(np.minimum(r, g), b)
        active = (lum > 132) | (max_ch > 155) | ((r > 140) & (sat > 65) & (lum > 95))
        mid = active.shape[1] // 2
        left_r = float(active[:, :mid].mean())
        right_r = float(active[:, mid:].mean())
        if left_r > 0.32 and right_r > 0.32:
            total_hp += 1.0
        elif left_r > 0.32 or right_r > 0.32:
            total_hp += 0.5
        elif total_hp > 0:
            break

    return total_hp if 1.0 <= total_hp <= 6.0 else None


def _detect_standard_hp(rgb600: np.ndarray) -> Optional[Tuple[int, int]]:
    h, w = rgb600.shape[:2]
    cy = int(round(0.077 * h))
    ry = int(round(0.016 * h))
    rx = int(round(0.020 * w))

    slots = []
    for i in range(8):
        cx = int(round((0.252 + i * 0.0505) * w))
        y0, y1 = max(0, cy - ry), min(h, cy + ry + 1)
        x0, x1 = max(0, cx - rx), min(w, cx + rx + 1)
        patch = rgb600[y0:y1, x0:x1]
        if patch.size == 0:
            continue
        r = patch[:, :, 0].astype(np.float32)
        g = patch[:, :, 1].astype(np.float32)
        b = patch[:, :, 2].astype(np.float32)
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

        yy, xx = np.mgrid[y0 - cy : y1 - cy, x0 - cx : x1 - cx]
        dist = np.hypot(xx / max(1.0, float(rx)), yy / max(1.0, float(ry)))
        core = dist < 0.55
        rim = (dist >= 0.55) & (dist <= 1.05)

        slots.append(
            {
                "sat": float(((sat > 42) & (lum > 65)).mean()),
                "br": float((lum > 180).mean()),
                "sh": float((lum < 60).mean()),
                "dc": float((lum[core] < 55).mean()) if core.any() else 0.0,
                "rim": float((lum[rim] > 140).mean()) if rim.any() else 0.0,
            }
        )

    if not slots:
        return None
    uses_colored = slots[0]["sat"] > 0.4
    hp = 0
    hp_max = 0
    for s in slots:
        if uses_colored:
            if s["sat"] > 0.42:
                hp += 1
                hp_max += 1
            elif hp > 0 and s["dc"] > 0.45 and s["rim"] > 0.08:
                hp_max += 1
            elif hp > 0:
                break
        else:
            is_silver = (
                0.16 <= s["br"] <= 0.55
                and s["dc"] < 0.35
                and s["rim"] >= 0.35
                and s["sh"] >= 0.05
            )
            is_empty = hp > 0 and s["dc"] >= 0.48 and s["rim"] >= 0.06
            if is_silver:
                hp += 1
                hp_max += 1
            elif is_empty:
                hp_max += 1
            elif hp > 0:
                break

    return (hp, hp_max) if hp >= 2 and hp_max <= 10 else None


def _detect_skill_pill_bands(
    rgb600: np.ndarray, game_mode: str = "guozhan"
) -> List[Dict[str, Any]]:
    h, w = rgb600.shape[:2]
    x0, x1 = int(round(0.088 * w)), int(round(0.172 * w))
    y_min, y_max = int(round(0.62 * h)), int(round(0.935 * h))
    strip = rgb600[y_min:y_max, x0:x1]
    sh, sw = strip.shape[:2]
    if sh < 20 or sw < 8:
        return []

    r = strip[:, :, 0].astype(np.float32)
    g = strip[:, :, 1].astype(np.float32)
    b = strip[:, :, 2].astype(np.float32)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    row_pure_white = ((lum > 180) & (sat < 65)).mean(axis=1)
    row_bright_bg = (
        ((lum > 180) & (sat < 65))
        | ((lum > 110) & (r > 135) & (g > 100) & (b < 115) & ((r - b) > 45))
    ).mean(axis=1)
    row_jet_black = (lum < 38).mean(axis=1)
    row_dark_text = (lum < 80).mean(axis=1)
    row_yellow = ((r > 175) & (g > 150) & (b < 105) & ((r - b) > 80)).mean(axis=1)
    row_avg_lum = lum.mean(axis=1)

    raw_pills: List[Dict[str, Any]] = []
    min_inner = int(round(0.016 * h))
    max_inner = int(round(0.044 * h))

    # Pass A: Normal white/cream/gold pills
    y = 2
    while y < sh - min_inner:
        if row_bright_bg[y] < 0.72:
            y += 1
            continue
        has_top = any(
            row_bright_bg[y - k] <= 0.35 or row_avg_lum[y] - row_avg_lum[y - k] >= 48
            for k in range(1, 5)
            if y - k >= 0
        )
        if not has_top:
            y += 1
            continue

        found_end = -1
        for y2 in range(y + min_inner, min(sh - 3, y + max_inner) + 1):
            if row_bright_bg[y2] < 0.55:
                continue
            has_bot = any(
                row_bright_bg[y2 + k] <= 0.35 or row_avg_lum[y2] - row_avg_lum[y2 + k] >= 48
                for k in range(1, 5)
                if y2 + k < sh
            )
            if not has_bot:
                continue
            inner = slice(y + 2, max(y + 3, y2 - 1))
            if (
                float(row_dark_text[inner].max()) >= 0.14
                and float(row_bright_bg[inner].mean()) >= 0.32
                and float(row_bright_bg[inner].min()) >= 0.14
            ):
                found_end = y2

        if found_end > 0:
            raw_pills.append(
                {"start": y + y_min, "end": found_end + y_min, "is_derivative": False}
            )
            y = found_end + 5
        else:
            y += 1

    # Pass B: Jet-black + vivid-yellow Derivative skill pills ("Diễn Sinh Kỹ")
    min_d = int(round(0.014 * h))
    max_d = int(round(0.048 * h))
    in_d = False
    start_d = 0
    gap_d = 0

    def _commit_d(s_idx: int, e_idx: int) -> None:
        length = e_idx - s_idx + 1
        if length < min_d or length > max_d:
            return
        sl = slice(s_idx, e_idx + 1)
        if (
            float(row_jet_black[sl].mean()) >= 0.34
            and float(row_yellow[sl].mean()) >= 0.04
            and float(row_yellow[sl].max()) >= 0.09
            and float(row_pure_white[sl].max()) < 0.22
        ):
            raw_pills.append(
                {"start": s_idx + y_min, "end": e_idx + y_min, "is_derivative": True}
            )

    for y in range(sh):
        ok = (
            row_jet_black[y] + row_yellow[y] > 0.46
            and row_jet_black[y] > 0.22
            and row_pure_white[y] < 0.16
        )
        if ok:
            if not in_d:
                in_d = True
                start_d = y
            gap_d = 0
        elif in_d:
            gap_d += 1
            if gap_d > 2:
                _commit_d(start_d, y - gap_d)
                in_d = False
    if in_d:
        _commit_d(start_d, sh - 1 - gap_d)

    raw_pills.sort(key=lambda p: p["start"])
    deduped: List[Dict[str, Any]] = []
    for p in raw_pills:
        if deduped and p["start"] <= deduped[-1]["end"] + 4:
            if p["is_derivative"] and not deduped[-1]["is_derivative"]:
                deduped[-1] = p
            continue
        deduped.append(p)

    # Verify next to bright skill text box
    verified = []
    for p in deduped:
        mid_y = (p["start"] + p["end"]) // 2
        patch = rgb600[max(0, mid_y - 4) : min(h, mid_y + 4), int(0.24 * w) : int(0.55 * w)]
        if patch.size == 0:
            continue
        p_lum = 0.299 * patch[:, :, 0] + 0.587 * patch[:, :, 1] + 0.114 * patch[:, :, 2]
        if float((p_lum > 155).mean()) > 0.42:
            verified.append(p)

    std_bottom = 0.912 if game_mode == "standard" else 0.922
    bands = []
    for idx, p in enumerate(verified[:4]):
        nxt = verified[idx + 1] if idx + 1 < len(verified) else None
        is_d = p["is_derivative"]
        y_start = max(0.62, (p["start"] - 2) / h) if is_d else p["start"] / h
        pill_h = (
            min(0.044, (p["end"] - p["start"] + 4) / h)
            if is_d
            else min(0.042, (p["end"] - p["start"] + 1) / h)
        )
        desc_start = max(0.62, (p["start"] - 3) / h)
        bot = 0.932 if p["start"] / h > 0.88 else std_bottom
        y_end = min(bot, (nxt["start"] - 5) / h) if nxt else bot
        bands.append(
            {
                "y_start": y_start,
                "desc_start": desc_start,
                "y_end": y_end,
                "pill_height": pill_h,
                "is_derivative": is_d,
            }
        )
    return bands


def _has_companion_banner(rgb600: np.ndarray) -> bool:
    h, w = rgb600.shape[:2]
    patch = rgb600[int(0.63 * h) : int(0.662 * h), int(0.65 * w) : int(0.84 * w)]
    if patch.size == 0:
        return False
    lum = 0.299 * patch[:, :, 0] + 0.587 * patch[:, :, 1] + 0.114 * patch[:, :, 2]
    return float((lum < 75).mean()) > 0.45 and float((lum > 190).mean()) > 0.05


def _extract_stacked_word_crops(
    mask: np.ndarray, gray_ink: Optional[np.ndarray] = None
) -> Tuple[List[np.ndarray], int]:
    """Segment a vertically-stacked ink mask into ordered per-word grayscale crops and bottom y."""
    h, w = mask.shape[:2]
    row_ink = mask.sum(axis=1) >= 3
    raw_segs: List[Tuple[int, int]] = []
    in_s = False
    s0 = 0
    for y in range(h):
        if row_ink[y] and not in_s:
            in_s = True
            s0 = y
        elif not row_ink[y] and in_s:
            in_s = False
            raw_segs.append((s0, y - 1))
    if in_s:
        raw_segs.append((s0, h - 1))
    if not raw_segs:
        return [], 0

    # Merge micro-breaks <= 4px
    pre: List[List[int]] = []
    for a, b in raw_segs:
        if pre and a - pre[-1][1] <= 4:
            pre[-1][1] = b
        else:
            pre.append([a, b])

    min_body_h = max(14, int(round(h * 0.045)))
    bodies = [s for s in pre if (s[1] - s[0] + 1) >= min_body_h]
    marks = [s for s in pre if (s[1] - s[0] + 1) < min_body_h]

    if not bodies:
        bodies = [s for s in pre if (s[1] - s[0] + 1) >= 8]
    else:
        max_attach = max(10, int(round(h * 0.032)))
        for mk in marks:
            best_b = min(
                bodies,
                key=lambda b: (b[0] - mk[1]) if mk[1] < b[0] else (mk[0] - b[1]) if mk[0] > b[1] else 0,
            )
            dist = (best_b[0] - mk[1]) if mk[1] < best_b[0] else (mk[0] - best_b[1]) if mk[0] > best_b[1] else 0
            if dist <= max_attach:
                best_b[0] = min(best_b[0], mk[0])
                best_b[1] = max(best_b[1], mk[1])

    crops: List[np.ndarray] = []
    # Keep only the contiguous vertical word stack: use 80th-percentile word height (unaffected by small '&')
    # so dual-general 5-6 word stacks stay 100% intact while stray lower ornaments below a huge gap drop out!
    kept_bodies: List[List[int]] = []
    if bodies:
        p80_bh = float(np.percentile([b[1] - b[0] + 1 for b in bodies], 80))
        max_word_gap = max(48.0, p80_bh * 1.65)
        kept_bodies.append(bodies[0])
        for b in bodies[1:]:
            prev_b = kept_bodies[-1]
            if (b[0] - prev_b[1]) > max_word_gap:
                break
            kept_bodies.append(b)

    bottom_y = 0
    for y0, y1 in kept_bodies:
        sub = mask[y0 : y1 + 1, :]
        xs = np.where(sub.any(axis=0))[0]
        if xs.size < 5:
            continue
        x0, x1 = int(xs[0]), int(xs[-1])
        bottom_y = max(bottom_y, y1)
        if gray_ink is not None:
            crops.append(gray_ink[y0 : y1 + 1, x0 : x1 + 1])
        else:
            crops.append(np.where(sub[:, x0 : x1 + 1] > 0, 0, 255).astype(np.uint8))

    return crops, bottom_y


def _reflow_crops_to_strip(crops: List[np.ndarray]) -> Optional[Image.Image]:
    if not crops:
        return None
    max_h = max(c.shape[0] for c in crops)
    gap = max(14, int(round(max_h * 0.48)))
    pad_y = max(4, int(round(max_h * 0.16)))
    pad_x = max(10, int(round(max_h * 0.36)))
    total_w = sum(c.shape[1] for c in crops) + gap * (len(crops) - 1) + pad_x * 2
    canvas = np.full((max_h + pad_y * 2, total_w), 255, dtype=np.uint8)
    cx = pad_x
    for c in crops:
        ch, cw = c.shape
        cy = pad_y + (max_h - ch)
        canvas[cy : cy + ch, cx : cx + cw] = c
        cx += cw + gap
    return Image.fromarray(canvas).convert("RGB")


def _reflow_stacked_words_mask(
    mask: np.ndarray, gray_ink: Optional[np.ndarray] = None
) -> Optional[Image.Image]:
    """Reflow a vertically-stacked ink mask (and optional smooth grayscale map) into one horizontal strip."""
    crops, _ = _extract_stacked_word_crops(mask, gray_ink=gray_ink)
    return _reflow_crops_to_strip(crops)


def _clean_name_chunk(raw: str) -> str:
    s = re.sub(r"^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$", "", (raw or "").strip()).strip()
    return re.sub(r"\s{2,}", " ", s)


def _find_ampersand_crop_index(crops: List[np.ndarray]) -> Optional[int]:
    """
    Locate the narrow '&' glyph inside a verified dual-general word stack (4-6 crops).
    Only called when the vertical name stack extends into the dual-general lower zone (y >= 0.62).
    """
    n = len(crops)
    if n < 4:
        return None
    widths = [c.shape[1] for c in crops]
    heights = [c.shape[0] for c in crops]
    median_w = float(np.median(widths))

    best_idx: Optional[int] = None
    best_score = 999.0
    hi_idx = n - 2 if n >= 5 else n - 1
    for idx in range(2, hi_idx):
        cw, ch = widths[idx], heights[idx]
        aspect = cw / max(1.0, float(ch))
        rel_w = cw / max(1.0, median_w)
        if rel_w <= 0.80 and 0.38 <= aspect <= 1.45:
            score = rel_w + abs(aspect - 0.85) * 0.35
            if score < best_score:
                best_score = score
                best_idx = idx
    return best_idx


def _extract_title_and_name_viet(
    rgb: np.ndarray, game_mode: str, first_skill_y: Optional[float] = None
) -> Tuple[Optional[str], Optional[str]]:
    h, w = rgb.shape[:2]
    is_std = game_mode == "standard"

    # 1. Yellow Title (Xưng Hào) — tighten right edge (0.172) so golden lanterns/armor never leak in,
    #    require pitch-black outline proximity, and render smooth grayscale for VietOCR!
    t_box = (0.08, 0.195, 0.185, 0.415) if is_std else (0.052, 0.135, 0.172, 0.405)
    ty0, ty1 = int(t_box[1] * h), int(t_box[3] * h)
    tx0, tx1 = int(t_box[0] * w), int(t_box[2] * w)
    t_crop = rgb[ty0:ty1, tx0:tx1]
    t_title: Optional[str] = None
    if t_crop.size > 0:
        tw_t = 220
        th_t = max(1, int(round(t_crop.shape[0] / max(1, t_crop.shape[1]) * tw_t)))
        t_res = cv2.resize(t_crop, (tw_t, th_t), interpolation=cv2.INTER_CUBIC)
        r = t_res[:, :, 0].astype(np.float32)
        g = t_res[:, :, 1].astype(np.float32)
        b = t_res[:, :, 2].astype(np.float32)
        lum = 0.299 * r + 0.587 * g + 0.114 * b

        is_dark = (lum < 68.0).astype(np.uint8)
        k_dark = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))
        near_dark = cv2.dilate(is_dark, k_dark)

        y_str = np.maximum(0.0, np.minimum(r, g) - b)
        raw_ymask = (
            (r > 165.0) & (g > 135.0) & (b < 120.0) & ((r - b) > 70.0) & (y_str > 45.0)
        ).astype(np.uint8)
        ymask = (raw_ymask & near_dark).astype(np.uint8)

        num_yt, lab_yt, st_yt, _ = cv2.connectedComponentsWithStats(ymask, connectivity=8)
        clean_y = np.zeros_like(ymask)
        for cid in range(1, num_yt):
            if int(st_yt[cid, cv2.CC_STAT_AREA]) >= 10:
                clean_y[lab_yt == cid] = 1

        near_y = cv2.dilate(clean_y, np.ones((3, 3), dtype=np.uint8), iterations=1)
        y_score = np.where(near_y > 0, y_str, 0.0)
        gray_y = np.clip(255.0 - ((y_score - 22.0) / 115.0) * 255.0, 0.0, 255.0).astype(
            np.uint8
        )

        strip = _reflow_stacked_words_mask(clean_y, gray_ink=gray_y)
        if strip is not None:
            raw_t = recognize_vietnamese_line(strip)
            cleaned_t = re.sub(r"^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$", "", raw_t).strip()
            cleaned_t = re.sub(r"\s{2,}", " ", cleaned_t)
            if 2 <= len(cleaned_t) <= 45:
                t_title = cleaned_t

    # 2. White-Stroke Calligraphy General Name
    # Dynamically extend bottom right down to just above the first skill pill (~0.695-0.705)
    # so 5-6 line dual-general names (Nhan Lương & Văn Xú, Trương Chiêu & Trương Hoành,
    # Tưởng Uyển & Phí Y) are NEVER sliced off at the bottom!
    dyn_y1 = (
        min(0.695, max(0.63, (first_skill_y or 0.71) - 0.012))
        if is_std
        else min(0.705, max(0.60, (first_skill_y or 0.72) - 0.012))
    )
    n_box = (0.08, 0.43, 0.255, dyn_y1) if is_std else (0.042, 0.355, 0.256, dyn_y1)
    ny0, ny1 = int(n_box[1] * h), int(n_box[3] * h)
    nx0, nx1 = int(n_box[0] * w), int(n_box[2] * w)
    n_crop = rgb[ny0:ny1, nx0:nx1]
    t_name: Optional[str] = None
    if n_crop.size > 0:
        tw = 420
        th = max(1, int(round(n_crop.shape[0] / max(1, n_crop.shape[1]) * tw)))
        n_res = cv2.resize(n_crop, (tw, th), interpolation=cv2.INTER_CUBIC)
        r = n_res[:, :, 0].astype(np.float32)
        g = n_res[:, :, 1].astype(np.float32)
        b = n_res[:, :, 2].astype(np.float32)
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
        # Pitch-black calligraphy outline (< 68) rejects blue sleeves/shadows while full rad=12
        # preserves the entire interior of thick white brush strokes (Nhan, Lương, Xú, Hoành)!
        is_dark = (lum < (88 if is_std else 68)).astype(np.uint8)
        is_white = ((lum > (215 if is_std else 180)) & (sat < (38 if is_std else 60))).astype(np.uint8)

        # In Guozhan lower zone (y > 0.585), even Qun's silver jade ring has lum ~180-215 while
        # pure-white brush calligraphy letters (Xú, Hoành, Y) stay snow-white (> 220, sat < 38).
        ornament_row = th
        if not is_std and dyn_y1 > 0.585:
            ornament_row = int(round((0.585 - n_box[1]) / max(0.01, n_box[3] - n_box[1]) * th))
            if 0 < ornament_row < th:
                strict_lower = (
                    (lum[ornament_row:, :] > 220.0) & (sat[ornament_row:, :] < 38.0)
                ).astype(np.uint8)
                is_white[ornament_row:, :] = strict_lower

        # Dilate dark outline to keep white letters enclosed by thick black calligraphy stroke
        rad = 18 if is_std else 12
        k_dark = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (rad * 2 + 1, rad * 2 + 1))
        near_dark = cv2.dilate(is_dark, k_dark)
        enclosed = (is_white & near_dark).astype(np.uint8)

        # Morphological opening strips thin outer white halo ring
        open_r = 2 if is_std else 3
        k_open = np.ones((open_r * 2 + 1, open_r * 2 + 1), dtype=np.uint8)
        no_ring = cv2.morphologyEx(enclosed, cv2.MORPH_OPEN, k_open)

        # Connected component filter: drop tiny dust, tall vertical frame poles, and right-edge artwork blobs
        # (such as Thái Văn Cơ's white fur shoulder cape living strictly on the right half of n_crop!)
        num_c, labels_c, stats_c, _ = cv2.connectedComponentsWithStats(no_ring, connectivity=4)
        clean = np.zeros_like(no_ring)
        for cid in range(1, num_c):
            cx0 = int(stats_c[cid, cv2.CC_STAT_LEFT])
            cy0 = int(stats_c[cid, cv2.CC_STAT_TOP])
            bw = int(stats_c[cid, cv2.CC_STAT_WIDTH])
            bh = int(stats_c[cid, cv2.CC_STAT_HEIGHT])
            area = int(stats_c[cid, cv2.CC_STAT_AREA])
            if area < 35:
                continue
            if bw <= 18 and bh > 60:
                continue
            if area > 25000:
                continue
            # Background capes/clouds sit strictly on the right side and touch the right edge
            if cx0 > int(tw * 0.48) and (cx0 + bw >= tw - 2):
                continue
            # Left jade side-ornament ring in lower zone (y > 0.585, x < 0.115) — never a general name!
            if not is_std and cy0 >= ornament_row and (cx0 + bw) < int(tw * 0.36):
                continue
            clean[labels_c == cid] = 1

        word_crops, bottom_y_px = _extract_stacked_word_crops(clean)
        stack_bottom_card_y = n_box[1] + (bottom_y_px / max(1.0, float(th))) * (n_box[3] - n_box[1])
        is_dual_general_stack = len(word_crops) >= 4 and (
            len(word_crops) >= 5 or stack_bottom_card_y >= 0.62
        )

        if is_dual_general_stack:
            # Dual-general card (4-6 stacked lines extending into y >= 0.62): split at '&' (or midpoint)
            # into two crisp strips so VietOCR never crams 25+ cursive characters into one 32px-high strip!
            amp_idx = _find_ampersand_crop_index(word_crops)
            if amp_idx is not None:
                left_strip = _reflow_crops_to_strip(word_crops[:amp_idx])
                right_strip = _reflow_crops_to_strip(word_crops[amp_idx + 1 :])
                batch_in = [im for im in (left_strip, right_strip) if im is not None]
                if len(batch_in) == 2:
                    preds = recognize_vietnamese_lines_batch(batch_in)
                    left_txt = _clean_name_chunk(preds[0])
                    right_txt = _clean_name_chunk(preds[1])
                    if left_txt and right_txt:
                        candidate = f"{left_txt} & {right_txt}"
                        if 4 <= len(candidate) <= 45:
                            t_name = candidate
            if not t_name:
                mid = len(word_crops) // 2
                s1 = _reflow_crops_to_strip(word_crops[:mid])
                s2 = _reflow_crops_to_strip(word_crops[mid:])
                batch_in = [im for im in (s1, s2) if im is not None]
                if batch_in:
                    preds = recognize_vietnamese_lines_batch(batch_in)
                    joined = " ".join(_clean_name_chunk(p) for p in preds if _clean_name_chunk(p)).strip()
                    # Normalize a single stray middle glyph (misread '&' like 'ả', '8', 's') into '&'
                    joined = re.sub(
                        r"^([A-Za-zÀ-Ỹà-ỹ]+\s+[A-Za-zÀ-Ỹà-ỹ]+)\s+[a-zà-ỹ8&]\s+([A-Za-zÀ-Ỹà-ỹ]+(?:\s+[A-Za-zÀ-Ỹà-ỹ]+)+)$",
                        r"\1 & \2",
                        joined,
                    )
                    if 2 <= len(joined) <= 45:
                        t_name = joined
        elif word_crops:
            strip = _reflow_crops_to_strip(word_crops)
            if strip is not None:
                raw_n = recognize_vietnamese_line(strip)
                cleaned_n = _clean_name_chunk(raw_n)
                if 2 <= len(cleaned_n) <= 35:
                    t_name = cleaned_n

    return t_title, t_name


def _tight_crop_ink_for_vietocr(
    gray: np.ndarray, ink_thresh: int = 195
) -> Image.Image:
    """
    Tightly crop around actual dark text ink and add VietOCR-optimal small margins (~14% vertical)
    so Vietnamese letters & stacked diacritics fill ~25-27px of VietOCR's fixed 32px input height.
    """
    h, w = gray.shape[:2]
    ys, xs = np.where(gray < ink_thresh)
    if ys.size >= 12 and xs.size >= 12:
        y0, y1 = int(ys.min()), int(ys.max())
        x0, x1 = int(xs.min()), int(xs.max())
        sub = gray[y0 : y1 + 1, x0 : x1 + 1]
    else:
        sub = gray

    sh = max(8, sub.shape[0])
    pad_y = max(3, int(round(sh * 0.15)))
    pad_x = max(8, int(round(sh * 0.36)))
    padded = cv2.copyMakeBorder(
        sub, pad_y, pad_y, pad_x, pad_x, cv2.BORDER_CONSTANT, value=255
    )
    return Image.fromarray(padded).convert("RGB")


def _crop_skill_pill_image(
    rgb: np.ndarray, band: Dict[str, Any], game_mode: str
) -> Image.Image:
    h, w = rgb.shape[:2]
    is_d = band["is_derivative"]
    sx_norm = 0.059
    ex_norm = 0.220 if not is_d else 0.218
    sx = int(round(sx_norm * w))
    ex = min(w, int(round(ex_norm * w)))
    # Use the exact bright interior already found by _detect_skill_pill_bands (min 0.029h
    # so descenders/underdots like ệ, ộ, ậ, y, g are never sliced off!)
    extra_y = max(1, int(round(0.001 * h))) if is_d else 0
    eff_pill_h = band["pill_height"] if is_d else max(band["pill_height"], 0.0295)
    sy = max(0, int(round(band["y_start"] * h)) - extra_y)
    ey = min(h, int(round((band["y_start"] + eff_pill_h) * h)) + extra_y)
    crop = rgb[sy:ey, sx:ex]
    if crop.size == 0:
        return Image.new("RGB", (32, 32), (255, 255, 255))

    scale = 2.0 if w < 900 else 1.25
    nw = max(12, int(round(crop.shape[1] * scale)))
    nh = max(12, int(round(crop.shape[0] * scale)))
    up = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_CUBIC)

    if is_d:
        # Jet-black pill with vivid yellow text: isolate yellow ink -> crisp black on white + tight crop
        r = up[:, :, 0].astype(np.float32)
        g = up[:, :, 1].astype(np.float32)
        b = up[:, :, 2].astype(np.float32)
        y_str = np.maximum(0.0, np.minimum(r, g) - b)
        score = np.where((r + g) / 2.0 > 82.0, y_str, 0.0)
        gray = np.clip(255.0 - ((score - 26.0) / 88.0) * 255.0, 0.0, 255.0).astype(
            np.uint8
        )
        return _tight_crop_ink_for_vietocr(gray, ink_thresh=205)

    # Normal light-background pill:
    # 1) Text inside every normal pill is neutral pitch-black (low saturation), while the
    #    ornate left '[' scroll, top/bottom frame bars & right '>>>' chevrons are colored
    #    (Wu green, Wei purple/blue, Shu red/brown, Jin purple) or dark border-connected strokes (Qun).
    r = up[:, :, 0].astype(np.float32)
    g = up[:, :, 1].astype(np.float32)
    b = up[:, :, 2].astype(np.float32)
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    sat = cmax - cmin
    lum = 0.299 * r + 0.587 * g + 0.114 * b

    # Estimate interior paper brightness from the middle strip
    mid_lum = lum[
        int(nh * 0.22) : max(int(nh * 0.22) + 2, int(nh * 0.78)),
        int(nw * 0.18) : max(int(nw * 0.18) + 4, int(nw * 0.80)),
    ]
    bg_lum = float(np.percentile(mid_lum, 85)) if mid_lum.size > 16 else 225.0
    bg_lum = max(175.0, min(252.0, bg_lum))

    low = max(18.0, bg_lum * 0.16)
    high = max(low + 45.0, bg_lum * 0.84)
    gray = np.clip((lum - low) / (high - low) * 255.0, 0.0, 255.0).astype(np.uint8)

    # Combined (dark OR colored) frame mask BEFORE color stripping so dark interiors
    # inside the left '[' ornate box stay connected to x=0 and are removed cleanly!
    comb = (lum < bg_lum * 0.78).astype(np.uint8)

    # 1) Erase continuous horizontal pill frame bars in top/bottom 14% (handles Qun gray/black frame!)
    top_band = max(3, int(round(nh * 0.15)))
    bot_band = min(nh - 3, int(round(nh * 0.85)))
    min_bar_len = max(12, int(round(nw * 0.16)))

    for row_idx in list(range(0, top_band)) + list(range(bot_band, nh)):
        row = comb[row_idx]
        x = 0
        while x < nw:
            if row[x]:
                x_start = x
                while x < nw and row[x]:
                    x += 1
                if (x - x_start) >= min_bar_len:
                    comb[row_idx, x_start:x] = 0
                    gray[row_idx, x_start:x] = 255
            else:
                x += 1

    # 2) Erase left '[' ornate scroll & right '>>>' outer frame touching x<=2 or x>=nw-3
    #    bounded strictly to left 20% and right 18% so letters like 'Đ', 'Q', 'g' are never harmed!
    erase_frame = np.zeros_like(comb)

    left_lim = max(8, int(round(nw * 0.20)))
    left_slice = comb[:, :left_lim]
    nl, ll, sl, _ = cv2.connectedComponentsWithStats(left_slice, connectivity=8)
    for cid in range(1, nl):
        lx0 = int(sl[cid, cv2.CC_STAT_LEFT])
        if lx0 <= 2:
            erase_frame[:, :left_lim][ll == cid] = 1

    right_start = min(nw - 8, int(round(nw * 0.82)))
    right_slice = comb[:, right_start:]
    nr, lr, sr, _ = cv2.connectedComponentsWithStats(right_slice, connectivity=8)
    rw = right_slice.shape[1]
    for cid in range(1, nr):
        rx0 = int(sr[cid, cv2.CC_STAT_LEFT])
        rcw = int(sr[cid, cv2.CC_STAT_WIDTH])
        if rx0 + rcw >= rw - 2:
            erase_frame[:, right_start:][lr == cid] = 1

    if erase_frame.any():
        erase_dil = cv2.dilate(erase_frame, np.ones((3, 3), dtype=np.uint8), iterations=1)
        surviving_ink = (comb > 0) & (erase_frame == 0)
        gray[(erase_dil > 0) & (~surviving_ink)] = 255

    # 3) Erase remaining colored decorative borders / '>>>' chevrons (Wu green, Wei purple/blue,
    #    Shu red/brown, Jin purple) — neutral black skill text always has sat < 26!
    is_colored_frame = (sat >= 26.0) & ((cmax >= 50.0) | (sat >= 42.0))
    gray[is_colored_frame] = 255

    # 4) Remove tiny 1-2px dust specks & outer top/bottom rail stubs / next-line peek-ins
    #    (real letters extend across the middle 26%..74% band, never trapped in outer edge 22%!)
    mask = (gray < 175).astype(np.uint8)
    num_c, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    erase_small = np.zeros_like(mask)
    for cid in range(1, num_c):
        cy0 = int(stats[cid, cv2.CC_STAT_TOP])
        ch = int(stats[cid, cv2.CC_STAT_HEIGHT])
        area = int(stats[cid, cv2.CC_STAT_AREA])
        cy1 = cy0 + ch - 1
        if area < 3:
            erase_small[labels == cid] = 1
        elif (cy0 <= 1 and cy1 <= int(nh * 0.24)) or (
            cy1 >= nh - 2 and cy0 >= int(nh * 0.76)
        ):
            erase_small[labels == cid] = 1
    if erase_small.any():
        gray[erase_small > 0] = 255

    # Safety fallback: if filtering somehow cleared almost everything, keep un-erased gray center
    if int((gray < 175).sum()) < 25:
        gray_fb = np.clip((lum - low) / (high - low) * 255.0, 0.0, 255.0).astype(
            np.uint8
        )
        return _tight_crop_ink_for_vietocr(
            gray_fb[3 : max(5, nh - 3), int(nw * 0.12) : max(int(nw * 0.12) + 8, int(nw * 0.86))]
        )

    return _tight_crop_ink_for_vietocr(gray, ink_thresh=190)


_FACTION_NAMES_ASCII = {"nguy", "thuc", "ngo", "quan", "tan"}


def _detect_and_extract_red_guillemet_spans(
    cleaned_rgb: np.ndarray,
    pad_x: int,
    pad_y: int,
) -> Tuple[List[DetectedSuit], np.ndarray]:
    """
    Detect bright-red »Skill Name« spans printed inside Vietnamese Sanguosha skill boxes
    (e.g. »Khảng Khái«, »Phi Ảnh«, »Trấn Nam«, »Võ Thánh«, »Đương Tiên«, »Nhân Đức«).

    Distinguishes guillemet-wrapped skill references from red faction words like 'Thục'
    or translucent red card artwork by verifying BOTH the leftmost and rightmost clusters
    match the compact, vertically-centered geometry of '»' and '«'.

    Crops ONLY the inner text (stripping '»' and '«' so VietOCR never hallucinates
    '-', 'K', or merges '«' with adjacent words), recognizes all spans in ONE batched
    VietOCR pass, returns DetectedSuit inline-token slots `»Skill Name«`, and an erase
    mask so surrounding black text is OCR'd cleanly without red bleed.
    """
    h, w = cleaned_rgb.shape[:2]
    erase = np.zeros((h, w), dtype=np.uint8)
    if h < 14 or w < 30:
        return [], erase

    r = cleaned_rgb[:, :, 0].astype(np.int16)
    g = cleaned_rgb[:, :, 1].astype(np.int16)
    b = cleaned_rgb[:, :, 2].astype(np.int16)
    red_mask = (
        (r >= 165) & (g <= 85) & (b <= 85) & ((r - g) >= 95) & ((r - b) >= 95)
    )
    if int(red_mask.sum()) < 30:
        return [], erase

    row_counts = red_mask.sum(axis=1)
    y_bands: List[List[int]] = []
    in_b = False
    y0 = 0
    for y in range(h):
        if row_counts[y] >= 3 and not in_b:
            in_b = True
            y0 = y
        elif row_counts[y] < 3 and in_b:
            in_b = False
            if y - y0 >= 8:
                y_bands.append([y0, y - 1])
    if in_b and h - y0 >= 8:
        y_bands.append([y0, h - 1])

    if not y_bands:
        return [], erase

    # Merge small vertical gaps (Vietnamese diacritics above red letters)
    merged_y: List[List[int]] = []
    for a, b_y in y_bands:
        if merged_y and a - merged_y[-1][1] <= max(8, int(h * 0.025)):
            merged_y[-1][1] = b_y
        else:
            merged_y.append([a, b_y])

    candidates: List[Tuple[int, int, int, int, Image.Image]] = []

    for ya, yb in merged_y:
        band_h = yb - ya + 1
        if band_h < 12 or band_h > max(68, int(h * 0.45)):
            continue

        sub_red = red_mask[ya : yb + 1, :]
        col_any = sub_red.any(axis=0)
        xs = np.where(col_any)[0]
        if xs.size < 10:
            continue

        # Segment into x-clusters (individual strokes/glyphs, gap <= 2px)
        clusters: List[Tuple[int, int]] = []
        c0 = int(xs[0])
        c1 = int(xs[0])
        for xv in xs[1:]:
            xi = int(xv)
            if xi - c1 <= 2:
                c1 = xi
            else:
                clusters.append((c0, c1))
                c0 = c1 = xi
        clusters.append((c0, c1))

        # Group clusters into spans (inter-word gap <= 0.85 * band_h)
        max_gap = max(12, int(round(band_h * 0.85)))
        span_groups: List[List[Tuple[int, int]]] = []
        cur_grp = [clusters[0]]
        for cl in clusters[1:]:
            if cl[0] - cur_grp[-1][1] <= max_gap:
                cur_grp.append(cl)
            else:
                span_groups.append(cur_grp)
                cur_grp = [cl]
        span_groups.append(cur_grp)

        for grp in span_groups:
            sx0, sx1 = grp[0][0], grp[-1][1]
            sw = sx1 - sx0 + 1
            if len(grp) < 4 or sw < band_h * 1.4:
                continue

            # Measure vertical bounds (min_y, max_y) of each cluster
            cl_stats: List[Tuple[int, int, int, int, int]] = []
            for cx0, cx1 in grp:
                ys_cl = np.where(sub_red[:, cx0 : cx1 + 1].any(axis=1))[0]
                if ys_cl.size == 0:
                    continue
                miny = int(ys_cl[0]) + ya
                maxy = int(ys_cl[-1]) + ya
                cl_stats.append((cx0, cx1, miny, maxy, maxy - miny + 1))

            if len(cl_stats) < 4:
                continue

            inner_stats = cl_stats[1:-1]
            inner_h = max(st[4] for st in inner_stats)
            inner_top = min(st[2] for st in inner_stats)
            if inner_h < 10:
                continue

            def _match_guillemet(
                side: List[Tuple[int, int, int, int, int]]
            ) -> Optional[int]:
                # Try 2 clusters first ('»' / '«' consists of two tiny chevrons), then 1 cluster
                for k in (2, 1):
                    if len(side) < k:
                        continue
                    sub = side[:k]
                    gx0 = min(s[0] for s in sub)
                    gx1 = max(s[1] for s in sub)
                    gtop = min(s[2] for s in sub)
                    gbot = max(s[3] for s in sub)
                    gh = gbot - gtop + 1
                    gw = gx1 - gx0 + 1
                    if gw > inner_h * 0.98:
                        continue
                    if gh <= inner_h * 0.64 and (gtop - inner_top) >= inner_h * 0.13:
                        return k
                return None

            lk = _match_guillemet(cl_stats[:2])
            rk = _match_guillemet(list(reversed(cl_stats[-2:])))
            if not lk or not rk or (lk + rk) >= len(cl_stats):
                continue

            inner_clusters = cl_stats[lk : len(cl_stats) - rk]
            ix0 = inner_clusters[0][0]
            ix1 = inner_clusters[-1][1]
            iy0 = min(s[2] for s in inner_clusters)
            iy1 = max(s[3] for s in inner_clusters)
            if ix1 - ix0 < 10 or iy1 - iy0 < 8:
                continue

            # Build crisp grayscale inner crop using min(G, B) where vivid red text is darkest
            pad_c = max(3, int(round(inner_h * 0.14)))
            cy0 = max(0, iy0 - pad_c)
            cy1 = min(h, iy1 + pad_c + 1)
            cx0_c = max(0, ix0 - 2)
            cx1_c = min(w, ix1 + 3)
            patch = cleaned_rgb[cy0:cy1, cx0_c:cx1_c]
            gb = np.minimum(patch[:, :, 1], patch[:, :, 2]).astype(np.float32)
            gray_in = np.clip((gb - 12.0) / 165.0 * 255.0, 0.0, 255.0).astype(np.uint8)
            pil_crop = _tight_crop_ink_for_vietocr(gray_in, ink_thresh=190)
            candidates.append((sx0, ya, sx1, yb, pil_crop))

    if not candidates:
        return [], erase

    texts = recognize_vietnamese_lines_batch([c[4] for c in candidates])
    tokens: List[DetectedSuit] = []

    for (sx0, sy0, sx1, sy1, _), raw_txt in zip(candidates, texts):
        clean_name = _clean_viet_skill_name(raw_txt, "")
        if len(clean_name) < 2:
            continue
        if _strip_vi_accents(clean_name) in _FACTION_NAMES_ASCII:
            continue

        # Erase the full red »Skill« span (with tiny 2px halo for anti-aliased red fringe)
        ey0 = max(0, sy0 - 2)
        ey1 = min(h, sy1 + 3)
        ex0 = max(0, sx0 - 2)
        ex1 = min(w, sx1 + 3)
        erase[ey0:ey1, ex0:ex1] = 1
        tokens.append(
            DetectedSuit(
                x0=sx0 + pad_x,
                y0=sy0 + pad_y,
                x1=sx1 + pad_x,
                y1=sy1 + pad_y,
                suit=f"»{clean_name}«",
            )
        )

    return tokens, erase


def _crop_and_ocr_skill_desc(
    rgb: np.ndarray,
    band: Dict[str, Any],
    game_mode: str,
) -> Tuple[str, List[str]]:
    h, w = rgb.shape[:2]
    x_start = 0.202 if game_mode == "standard" else 0.184
    x_end = 0.946 if game_mode == "standard" else 0.896
    sx = int(round(x_start * w))
    ex = int(round(x_end * w))
    sy = int(round(band["desc_start"] * h))
    ey = min(h, int(round(max(band["desc_start"] + 0.036, band["y_end"]) * h)))
    crop = rgb[sy:ey, sx:ex]
    if crop.size == 0:
        return "", []

    scale = 1.65 if w < 900 else 1.0
    nw = max(16, int(round(crop.shape[1] * scale)))
    nh = max(16, int(round(crop.shape[0] * scale)))
    up = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_CUBIC)

    pad_x, pad_y = 24, 20
    pill_right_norm = 0.228 if game_mode == "standard" else (0.218 if band["is_derivative"] else 0.222)
    chevron_w = max(0, int(round((pill_right_norm - x_start) * w * scale)))
    chevron_h = min(nh, int(round(band["pill_height"] * h * scale * 1.28)))

    suits, erase_mask = detect_suits_and_erase(
        up,
        scaled_card_w=int(round(w * scale)),
        scaled_card_h=int(round(h * scale)),
        chevron_w=chevron_w,
        chevron_h=chevron_h,
        pad_x=pad_x,
        pad_y=pad_y,
    )

    cleaned = up.copy()
    if chevron_w > 0 and chevron_h > 0:
        cleaned[:chevron_h, :chevron_w] = 255
    cleaned[erase_mask > 0] = 255

    # Detect & OCR bright-red »Skill Name« spans separately so '»' / '«' are 100% preserved!
    guillemet_tokens, guillemet_erase = _detect_and_extract_red_guillemet_spans(
        cleaned, pad_x=pad_x, pad_y=pad_y
    )
    if guillemet_tokens:
        cleaned[guillemet_erase > 0] = 255

    # Smooth min(R, G, B+12) + local morphological background normalization turns shaded
    # translucent artwork backgrounds (e.g. Tào Hồng's armor) pure crisp white while keeping text razor-sharp!
    val_u8 = np.minimum(
        np.minimum(cleaned[:, :, 0], cleaned[:, :, 1]),
        np.minimum(255, cleaned[:, :, 2].astype(np.int16) + 12).astype(np.uint8),
    )
    k_bg = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
    local_bg = cv2.morphologyEx(val_u8, cv2.MORPH_CLOSE, k_bg).astype(np.float32)
    norm_val = np.clip((val_u8.astype(np.float32) / np.maximum(local_bg, 45.0)) * 255.0, 0.0, 255.0)
    gray = np.clip((norm_val - 28.0) / 188.0 * 255.0, 0.0, 255.0).astype(np.uint8)
    padded = cv2.copyMakeBorder(gray, pad_y, pad_y, pad_x, pad_x, cv2.BORDER_CONSTANT, value=255)
    pil_in = Image.fromarray(padded).convert("RGB")

    inline_tokens = list(suits) + list(guillemet_tokens)
    ocr_res = recognize_vietnamese_block(pil_in, suits=inline_tokens)
    return ocr_res["text"], [s.suit for s in suits]


def _strip_vi_accents(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return s.replace("đ", "d")


def _clean_viet_skill_name(raw: str, fallback: str) -> str:
    s = raw.strip()
    # Strip stray right-chevron '>>' artifact sometimes read as trailing standalone consonant (s/m/n/x/v/r/z)
    s = re.sub(r"\s+[b-df-hj-np-tv-xzB-DF-HJ-NP-TV-XZ»>]+$", "", s)
    s = re.sub(r"^[^A-Za-zÀ-Ỹà-ỹ]+|[^A-Za-zÀ-Ỹà-ỹ]+$", "", s).strip()
    s = re.sub(r"\s{2,}", " ", s)
    if not s:
        return fallback
    # Normalize ALL-CAPS OCR noise (e.g. "HỘ VIỆN" -> "Hộ Viện") into clean Vietnamese Title Case
    words = s.split(" ")
    fixed_words = []
    for w_tok in words:
        if len(w_tok) >= 2 and w_tok.isupper():
            fixed_words.append(w_tok[0].upper() + w_tok[1:].lower())
        elif w_tok:
            fixed_words.append(w_tok[0].upper() + w_tok[1:])
    return " ".join(fixed_words)


def _reconcile_skill_names_from_descriptions(skills: List[Dict[str, Any]]) -> None:
    """
    If any skill description on the SAME card explicitly references a skill in »Skill Name« quotes
    (e.g. »Phi Ảnh«, »Trấn Nam«), snap any closely-matching extracted skill name (such as a slightly
    mis-accented pill like 'Trần Nam') to that exact verbatim spelling!
    """
    mentioned: List[str] = []
    for sk in skills:
        for m in re.finditer(r"»([^«\n]{2,26})«", sk.get("description", "")):
            cand = m.group(1).strip()
            if cand and cand not in mentioned:
                mentioned.append(cand)
    if not mentioned:
        return

    for sk in skills:
        cur = (sk.get("name") or "").strip()
        if not cur:
            continue
        cur_ascii = _strip_vi_accents(cur)
        best_match: Optional[str] = None
        best_ratio = 0.0
        for cand in mentioned:
            cand_ascii = _strip_vi_accents(cand)
            if cur_ascii == cand_ascii:
                best_match = cand
                best_ratio = 1.0
                break
            ratio = difflib.SequenceMatcher(None, cur_ascii, cand_ascii).ratio()
            if ratio > best_ratio and ratio >= 0.78:
                best_ratio = ratio
                best_match = cand
        if best_match:
            sk["name"] = best_match


def _clean_desc(text: str) -> str:
    s = text.replace("\r\n", "\n")
    s = re.sub(r"\(\s*[-–—][^)\n]{0,5}\)", "(-0.5 Âm Dương Ngư)", s)
    # Normalize ASCII >>Skill<< or reversed «Skill» into canonical »Skill«
    s = re.sub(r">>\s*([^<\n]{2,26}?)\s*<<", r"»\1«", s)
    s = re.sub(r"«\s*([A-ZÀ-Ỹ][^»\n]{1,24}?)\s*»", r"»\1«", s)
    s = re.sub(r"(^|\n)[ \t]*[-–—][ \t]+(?=[A-ZÀ-Ỹ])", r"\1• ", s)
    s = re.sub(r"\n+(?![•\-])", " ", s)
    s = re.sub(r"[ \t]{2,}", " ", s).strip()
    # Tighten space before punctuation / after closing guillemet
    s = re.sub(r"«[ \t]+([.,;:!?)'\"])", r"«\1", s)
    s = re.sub(r"[ \t]+;", ";", s)
    s = re.sub(r"^[„.,;:_\-–—+*=~'\"`^\\/|<>»«\s]{1,5}(?=[A-ZÀ-Ỹ0-9•])", "", s)
    # Structural safety net: in multi-item bullet lists (• ... / - ...), non-final items end with ';' not ','
    if "\n" in s:
        lines = s.split("\n")
        bullet_idxs = [i for i, ln in enumerate(lines) if re.match(r"^[•\-]\s+", ln.strip())]
        if len(bullet_idxs) >= 2:
            for bi in bullet_idxs[:-1]:
                lines[bi] = re.sub(r",\s*$", ";", lines[bi].rstrip())
            s = "\n".join(lines)
    return s


def _detect_position_hp_modifier(skills: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    for sk in skills:
        text = sk.get("description", "")
        is_main = bool(re.search(r"chủ\s*tướng\s*kỹ|chu\s*tuong\s*ky", text, re.I))
        is_deputy = bool(re.search(r"phó\s*tướng\s*kỹ|pho\s*tuong\s*ky", text, re.I))
        has_minus = bool(re.search(r"(?:chủ|phó|chu|pho)\s*tướng\s*kỹ[^\n]{0,16}\(\s*[-–—]", text, re.I))
        has_plus = bool(re.search(r"(?:chủ|phó|chu|pho)\s*tướng\s*kỹ[^\n]{0,16}\(\s*\+", text, re.I))

        if has_minus and is_main:
            return {"target": "main", "delta": -0.5, "note": f'Phát hiện "{sk["name"]}" có Chủ Tướng Kỹ (-½ Âm Dương Ngư) → tự bật 2 chế độ máu (Chủ tướng -0.5).'}
        if has_minus and is_deputy:
            return {"target": "deputy", "delta": -0.5, "note": f'Phát hiện "{sk["name"]}" có Phó Tướng Kỹ (-½ Âm Dương Ngư) → tự bật 2 chế độ máu (Phó tướng -0.5).'}
        if has_plus and is_main:
            return {"target": "main", "delta": 0.5, "note": f'Phát hiện "{sk["name"]}" có Chủ Tướng Kỹ (+½ Âm Dương Ngư) → tự bật 2 chế độ máu (Chủ tướng +0.5).'}
        if has_plus and is_deputy:
            return {"target": "deputy", "delta": 0.5, "note": f'Phát hiện "{sk["name"]}" có Phó Tướng Kỹ (+½ Âm Dương Ngư) → tự bật 2 chế độ máu (Phó tướng +0.5).'}
    return None


def auto_extract_card(
    pil_img: Image.Image,
    lang: str = "vie",
    custom_tags: Optional[List[str]] = None,
    custom_frequencies: Optional[List[str]] = None,
    ai_spell_fix: bool = True,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    rgb = np.array(pil_img.convert("RGB"))
    h, w = rgb.shape[:2]

    s600_w = 600
    s600_h = max(1, int(round((h / max(1, w)) * s600_w)))
    rgb600 = cv2.resize(rgb, (s600_w, s600_h), interpolation=cv2.INTER_AREA)

    result: Dict[str, Any] = {"skills": [], "engine": "vietocr+paddleocr"}

    # 1. Footer code + visual mode + border faction
    # For Chinese cards, run ONE single full-card RapidOCR pass (~4-6s total instead of 58s!)
    # and slice footer, title, name, and structured skills from those exact boxes!
    zh_full_items: List[Tuple[Tuple[int, int, int, int], str]] = []
    footer_text = ""

    if lang.startswith("chi"):
        zh_full_items = recognize_chinese_full_boxes(pil_img, max_edge=960)
        footer_parts = [
            txt
            for (bx0, by0, bx1, by1), txt in zh_full_items
            if by0 >= int(0.90 * h) and bx0 >= int(0.50 * w)
        ]
        footer_text = " ".join(footer_parts).upper()
    else:
        footer_crop = rgb[int(0.920 * h) : int(0.968 * h), int(0.71 * w) : int(0.895 * w)]
        if footer_crop.size > 0:
            f_lum = (
                0.299 * footer_crop[:, :, 0]
                + 0.587 * footer_crop[:, :, 1]
                + 0.114 * footer_crop[:, :, 2]
            )
            inv = np.clip((255.0 - f_lum - 15.0) / 165.0 * 255.0, 0.0, 255.0).astype(np.uint8)
            f_boxes = _segment_horizontal_lines_cv(inv)
            if f_boxes:
                fx0, fy0, fx1, fy1 = f_boxes[0]
                inv = inv[fy0 : fy1 + 1, fx0 : fx1 + 1]
            inv_pad = cv2.copyMakeBorder(inv, 8, 8, 12, 12, cv2.BORDER_CONSTANT, value=255)
            footer_text = recognize_alnum_line(Image.fromarray(inv_pad).convert("RGB")).upper()
            if not re.search(r"(WEI|SHU|WU|QUN|JIN|CHPD|SP|OL|MB|SY|YJ|G\.?\s*X{2,3})", footer_text):
                footer_text += " " + recognize_alnum_line(Image.fromarray(footer_crop)).upper()

    code_m = re.search(r"(G\.)?\s*(WEI|SHU|WU|QUN|JIN)(?:\s*[&/8]\s*(WEI|SHU|WU|QUN|JIN))?\s*(\d{1,3}[A-Z]?)", footer_text)
    diy_m = re.search(r"G\.?\s*X{2,3}\s*0?X{1,3}", footer_text)
    custom_std_m = re.search(r"\b(CHPD|SP|OL|MB|SY|YJ)\s*(\d{1,3}[A-Z]?)\b", footer_text)
    custom_any_m = re.search(r"\b(3D\d+[A-Z]?)\s*(\d{1,3}[A-Z]?)\b", footer_text)

    if diy_m or (code_m and code_m.group(1)):
        result["gameMode"] = "guozhan"
    elif custom_std_m:
        result["gameMode"] = "standard"
    else:
        result["gameMode"] = _detect_game_mode_visual(rgb600)

    if diy_m:
        result["isDiy"] = True

    left_fac = _classify_border_faction(rgb600, 0.012, 0.048)
    right_fac = (
        _classify_border_faction(rgb600, 0.945, 0.985)
        if result["gameMode"] == "guozhan"
        else left_fac
    )
    result["factionSlug"] = left_fac
    if right_fac != left_fac:
        result["secondaryFactionSlug"] = right_fac

    if code_m:
        is_gz = result["gameMode"] == "guozhan"
        fac1 = FACTION_CODE_TO_SLUG[code_m.group(2)]
        fac2 = FACTION_CODE_TO_SLUG[code_m.group(3)] if code_m.group(3) else None
        num_raw = code_m.group(4)
        num_trimmed = re.sub(r"^0+(?=\d)", "", num_raw)
        num_padded = re.sub(r"^(\d+)", lambda m: m.group(1).zfill(3), num_raw)
        if fac2 and fac2 != fac1:
            result["factionSlug"] = fac1
            result["secondaryFactionSlug"] = fac2
        elif not result.get("secondaryFactionSlug"):
            result["factionSlug"] = fac1
        result["packNumber"] = num_trimmed
        result["cardCode"] = f"{'G.' if is_gz else ''}{code_m.group(2)}{'&' + code_m.group(3) if code_m.group(3) else ''} {num_padded}"
    elif custom_std_m or custom_any_m:
        m_used = custom_std_m or custom_any_m
        assert m_used is not None
        num_raw = m_used.group(2)
        num_padded = re.sub(r"^(\d+)", lambda m: m.group(1).zfill(3), num_raw)
        result["packNumber"] = re.sub(r"^0+(?=\d)", "", num_raw)
        result["cardCode"] = f"{m_used.group(1)} {num_padded}"

    # 2. HP
    if result["gameMode"] == "standard":
        std_hp = _detect_standard_hp(rgb600)
        if std_hp:
            result["hp"], result["hpMax"] = std_hp
            result["hpMode"] = "standard"
    else:
        gz_hp = _detect_guozhan_hp(rgb600)
        if gz_hp is not None:
            result["hp"] = gz_hp
            result["hpMax"] = gz_hp
            result["hpMode"] = "standard"

    # Pre-detect skill pill bands so name extraction dynamically extends down to just above skill 1
    bands = _detect_skill_pill_bands(rgb600, result["gameMode"])
    first_skill_y = bands[0]["y_start"] if bands else None

    # 3. Title & General Name
    if lang == "vie":
        t_title, t_name = _extract_title_and_name_viet(
            rgb, result["gameMode"], first_skill_y=first_skill_y
        )
        if t_title:
            result["title"] = t_title
        if t_name:
            result["name"] = t_name
    elif lang.startswith("chi"):
        # Slice Title & Name directly from our single-pass zh_full_items (0 extra OCR calls!)
        title_boxes = [
            (b, t)
            for b, t in zh_full_items
            if b[0] < int(0.18 * w) and int(0.12 * h) <= b[1] <= int(0.36 * h)
        ]
        name_boxes = [
            (b, t)
            for b, t in zh_full_items
            if b[0] < int(0.20 * w) and int(0.32 * h) < b[1] <= int(0.62 * h)
        ]
        if title_boxes:
            title_boxes.sort(key=lambda it: it[0][1])
            t_zh = "".join(re.findall(r"[\u4e00-\u9fff]", "".join(t for _, t in title_boxes)))
            if 2 <= len(t_zh) <= 10:
                result["title"] = t_zh
        if name_boxes:
            name_boxes.sort(key=lambda it: it[0][1])
            n_zh = "".join(re.findall(r"[\u4e00-\u9fff]", "".join(t for _, t in name_boxes)))
            if 1 <= len(n_zh) <= 6:
                result["name"] = n_zh
                result["nameZh"] = n_zh

    # 4. Companion Banner (Châu Liên — isolate clean white text line inside dark gradient bar!)
    if result["gameMode"] != "standard" and _has_companion_banner(rgb600):
        comp_crop = rgb[int(0.628 * h) : int(0.668 * h), int(0.62 * w) : int(0.865 * w)]
        if comp_crop.size > 0:
            c_lum = (
                0.299 * comp_crop[:, :, 0]
                + 0.587 * comp_crop[:, :, 1]
                + 0.114 * comp_crop[:, :, 2]
            )
            # Crisp dark text on white: keep only bright white letters (lum > 150)
            inv = np.clip((235.0 - c_lum) / 115.0 * 255.0, 0.0, 255.0).astype(np.uint8)
            c_boxes = _segment_horizontal_lines_cv(inv)
            if c_boxes:
                lx0, ly0, lx1, ly1 = c_boxes[0]
                inv = inv[ly0 : ly1 + 1, lx0 : lx1 + 1]
            inv_pad = cv2.copyMakeBorder(inv, 12, 12, 18, 18, cv2.BORDER_CONSTANT, value=255)
            comp_txt = (
                recognize_alnum_line(Image.fromarray(inv_pad).convert("RGB"))
                if lang.startswith("chi")
                else recognize_vietnamese_line(Image.fromarray(inv_pad).convert("RGB"))
            )
            comp_names = [
                re.sub(r"^[^A-Za-zÀ-Ỹà-ỹ\u4e00-\u9fff0-9]+|[^A-Za-zÀ-Ỹà-ỹ\u4e00-\u9fff0-9]+$", "", s).strip()
                for s in re.split(r"[,，/·•;、]", comp_txt)
            ]
            comp_names = [c for c in comp_names if len(c) >= 2]
            if comp_names:
                result["companionNames"] = comp_names

    # 5. Skills
    now_ms = int(time.time() * 1000)

    if lang == "vie" and bands:
        # Batch all skill pill name crops in ONE single VietOCR predict_batch() call!
        pill_imgs = [
            _crop_skill_pill_image(rgb, band, result["gameMode"]) for band in bands
        ]
        raw_pill_names = recognize_vietnamese_lines_batch(pill_imgs)

        raw_entries: List[Tuple[int, Dict[str, Any], str, str]] = []
        for idx, band in enumerate(bands):
            raw_sk_name = raw_pill_names[idx] if idx < len(raw_pill_names) else ""
            sk_name = _clean_viet_skill_name(raw_sk_name, f"Kỹ năng {idx + 1}")
            raw_desc, _suits = _crop_and_ocr_skill_desc(rgb, band, result["gameMode"])
            sk_desc = _clean_desc(raw_desc)
            raw_entries.append((idx, band, sk_name, sk_desc))

        if ai_spell_fix and raw_entries:
            try:
                fixed_descs = correct_vietnamese_texts_batch(
                    [e[3] for e in raw_entries], num_beams=1
                )
            except Exception:
                fixed_descs = [e[3] for e in raw_entries]
        else:
            fixed_descs = [e[3] for e in raw_entries]

        skills: List[Dict[str, Any]] = []
        for (idx, band, sk_name, _orig_desc), sk_desc in zip(raw_entries, fixed_descs):
            if len(sk_desc) > 2 or len(sk_name) > 1:
                tags = _detect_tags(sk_desc, custom_tags)
                if band["is_derivative"] and "Diễn Sinh Kỹ" not in tags:
                    tags.insert(0, "Diễn Sinh Kỹ")
                skills.append(
                    {
                        "id": f"py-sk-{now_ms}-{idx}",
                        "name": sk_name,
                        "name_zh": None,
                        "tags": tags,
                        "frequency": _detect_freq(sk_desc, custom_frequencies),
                        "description": sk_desc,
                    }
                )
        _reconcile_skill_names_from_descriptions(skills)
        result["skills"] = skills
    elif lang.startswith("chi"):
        # Slice skill-box items directly from single-pass zh_full_items (0 extra RapidOCR calls -> ~5s total!)
        sk_items = [
            (b, t)
            for b, t in zh_full_items
            if int(0.66 * h) <= ((b[1] + b[3]) // 2) <= int(0.955 * h)
            and b[0] >= int(0.04 * w)
            and b[2] <= int(0.97 * w)
        ]
        # Ignore bottom copyright / footer line if it sits inside y > 0.925
        sk_items = [
            (b, t)
            for b, t in sk_items
            if not (b[1] > int(0.92 * h) and re.search(r"202\d|游卡|G\.|illustration|插画|设计", t, re.I))
        ]
        grouped_zh = _group_boxes_into_lines([b for b, _ in sk_items])
        txt_by_box = {b: t for b, t in sk_items}

        zh_skills: List[Dict[str, Any]] = []
        cur_sk: Optional[Dict[str, Any]] = None
        for ln_boxes in grouped_zh:
            if not ln_boxes:
                continue
            first_b = ln_boxes[0]
            fx0 = first_b[0]
            ftxt = re.sub(r"\s+", "", txt_by_box.get(first_b, ""))
            rest_txt = "".join(
                re.sub(r"\s+", "", txt_by_box.get(b, "")) for b in ln_boxes[1:]
            )

            # Case A: RapidOCR detected the skill pill as its own left-margin box (x0 < 18% of card width)
            if fx0 < int(w * 0.18) and 2 <= len(ftxt) <= 4 and re.fullmatch(r"[\u4e00-\u9fff]{2,4}", ftxt):
                if cur_sk:
                    zh_skills.append(cur_sk)
                cur_sk = {"name": ftxt, "desc_parts": [rest_txt] if rest_txt else []}
                continue

            # Case B: RapidOCR merged the 2-char pill with the first line (x0 < 18% and starts with pill + desc)
            full_line = ftxt + rest_txt
            if fx0 < int(w * 0.18) and len(full_line) >= 6:
                m_pill = re.match(
                    r"^([\u4e00-\u9fff]{2})(出牌|锁定技|限定技|主将技|副将技|阵法技|每回合|当你|若你|你距离|其他|摸牌|准备|结束|弃牌|回合)",
                    full_line,
                )
                if m_pill:
                    if cur_sk:
                        zh_skills.append(cur_sk)
                    cur_sk = {
                        "name": m_pill.group(1),
                        "desc_parts": [full_line[len(m_pill.group(1)) :]],
                    }
                    continue

            if cur_sk is None:
                cur_sk = {"name": "技能1", "desc_parts": [full_line]}
            else:
                cur_sk["desc_parts"].append(full_line)

        if cur_sk:
            zh_skills.append(cur_sk)

        skills_out: List[Dict[str, Any]] = []
        for idx, zsk in enumerate(zh_skills):
            desc_zh = "".join(zsk["desc_parts"]).strip()
            name_zh = zsk["name"].strip() or f"技能{idx + 1}"
            if len(desc_zh) > 1 or len(name_zh) > 1:
                skills_out.append(
                    {
                        "id": f"py-sk-{now_ms}-{idx}",
                        "name": name_zh,
                        "name_zh": name_zh,
                        "tags": _detect_tags(desc_zh, custom_tags),
                        "frequency": _detect_freq(desc_zh, custom_frequencies),
                        "description": desc_zh,
                    }
                )
        result["skills"] = skills_out
    else:
        skill_crop = rgb[int(0.66 * h) : int(0.955 * h), int(0.06 * w) : int(0.94 * w)]
        pil_sk = Image.fromarray(skill_crop)
        ocr_out = recognize_vietnamese_block(pil_sk)
        txt = _clean_desc(ocr_out["text"])
        if txt:
            result["skills"] = [
                {
                    "id": f"py-sk-{now_ms}-0",
                    "name": "Kỹ năng 1",
                    "name_zh": None,
                    "tags": _detect_tags(txt, custom_tags),
                    "frequency": _detect_freq(txt, custom_frequencies),
                    "description": txt,
                }
            ]

    # 6. Auto-enable 2-mode position HP if (-½) detected
    pos_mod = _detect_position_hp_modifier(result["skills"])
    if pos_mod:
        detected = float(result.get("hp") or 2.0)
        full_hp = float(int(-(-detected // 1))) if pos_mod["delta"] < 0 else detected
        adj_hp = max(0.5, round((full_hp + pos_mod["delta"]) * 2.0) / 2.0)
        result["hpMode"] = "position"
        if pos_mod["target"] == "main":
            result["hp"] = adj_hp
            result["hpMax"] = full_hp
        else:
            result["hp"] = full_hp
            result["hpMax"] = adj_hp
        result["detectedPositionHpNote"] = pos_mod["note"]

    result["aiSpellApplied"] = bool(ai_spell_fix and lang == "vie")
    result["durationMs"] = int((time.perf_counter() - t0) * 1000)
    return result
