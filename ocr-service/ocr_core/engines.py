"""
Thread-safe lazy singleton loaders for:
  - VietOCR (vgg_seq2seq) + deterministic OpenCV valley line-splitter for Vietnamese (~98-99%, ~1-2s/card)
  - RapidOCR (PP-OCRv4 ONNX bundled inside PyPI wheel — zero Baidu CDN downloads!) for Chinese & card codes (~0.3s/card)
"""

from __future__ import annotations

import logging
import os
import re
import threading
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image

from .suit_detector import DetectedSuit

logger = logging.getLogger("sgs-ocr")

_lock = threading.Lock()
_viet_predictor: Any = None
_rapid_ocr: Any = None
_torch_patched = False


def _ensure_runtime_compat() -> None:
    """
    Compatibility shims for VietOCR 0.3.x on newer runtimes:
      1) Pillow 10+ removed Image.ANTIALIAS.
      2) PyTorch 2.6+ changed torch.load default to weights_only=True.
    """
    global _torch_patched
    if not hasattr(Image, "ANTIALIAS"):
        Image.ANTIALIAS = Image.Resampling.LANCZOS  # type: ignore[attr-defined]
    if not _torch_patched:
        try:
            import torch

            orig_load = torch.load

            def _compat_load(*args: Any, **kwargs: Any) -> Any:
                kwargs.setdefault("weights_only", False)
                return orig_load(*args, **kwargs)

            torch.load = _compat_load  # type: ignore[assignment]
            _torch_patched = True
        except Exception:
            pass


def get_vietocr() -> Any:
    global _viet_predictor
    if _viet_predictor is not None:
        return _viet_predictor
    with _lock:
        if _viet_predictor is None:
            _ensure_runtime_compat()
            from vietocr.tool.config import Cfg
            from vietocr.tool.predictor import Predictor

            model_name = os.environ.get("VIETOCR_MODEL", "vgg_seq2seq")
            logger.info("Loading VietOCR model: %s (cpu)", model_name)
            cfg = Cfg.load_config_from_name(model_name)
            cfg["device"] = os.environ.get("OCR_DEVICE", "cpu")
            cfg["cnn"]["pretrained"] = False
            cfg["predictor"]["beamsearch"] = False
            _viet_predictor = Predictor(cfg)
            logger.info("VietOCR loaded successfully.")
    return _viet_predictor


def get_rapidocr() -> Any:
    """Bundled PP-OCRv4 ONNX engine for Chinese & English/Numeric card codes (zero external downloads!)."""
    global _rapid_ocr
    if _rapid_ocr is not None:
        return _rapid_ocr
    with _lock:
        if _rapid_ocr is None:
            from rapidocr_onnxruntime import RapidOCR

            logger.info("Loading RapidOCR (PP-OCRv4 ONNX)...")
            _rapid_ocr = RapidOCR()
            logger.info("RapidOCR loaded successfully.")
    return _rapid_ocr


def warmup_models() -> None:
    try:
        get_vietocr()
    except Exception as exc:
        logger.warning("VietOCR warmup skipped: %s", exc)
    try:
        get_rapidocr()
    except Exception as exc:
        logger.warning("RapidOCR warmup skipped: %s", exc)


def get_loaded_status() -> Dict[str, bool]:
    return {
        "vietocr": _viet_predictor is not None,
        "rapidocr": _rapid_ocr is not None,
    }


def recognize_vietnamese_line(pil_img: Image.Image) -> str:
    """Recognize a single cropped Vietnamese text line using VietOCR (vgg_seq2seq)."""
    predictor = get_vietocr()
    rgb = pil_img.convert("RGB")
    if rgb.width < 4 or rgb.height < 4:
        return ""
    text = predictor.predict(rgb)
    return (text or "").strip()


def recognize_vietnamese_lines_batch(pil_imgs: List[Image.Image]) -> List[str]:
    """
    Vectorized batch Vietnamese OCR using VietOCR `predict_batch()` — ~2-3x faster on CPU
    than running `predict()` sequentially line-by-line! Falls back safely if any crop fails.
    """
    if not pil_imgs:
        return []
    if len(pil_imgs) == 1:
        return [recognize_vietnamese_line(pil_imgs[0])]

    predictor = get_vietocr()
    results = [""] * len(pil_imgs)
    valid_indices: List[int] = []
    valid_imgs: List[Image.Image] = []

    for idx, img in enumerate(pil_imgs):
        rgb = img.convert("RGB")
        if rgb.width >= 4 and rgb.height >= 4:
            valid_indices.append(idx)
            valid_imgs.append(rgb)

    if not valid_imgs:
        return results

    # Sort by aspect ratio (w/h) and bucket only similar-width crops together so short segments
    # (e.g. suit-split "trên tay") are never padded out to full-line width!
    items = [
        (idx, img, float(img.width) / float(max(1, img.height)))
        for idx, img in zip(valid_indices, valid_imgs)
    ]
    items.sort(key=lambda it: it[2])

    buckets: List[List[Tuple[int, Image.Image, float]]] = []
    for item in items:
        if (
            buckets
            and len(buckets[-1]) < 6
            and item[2] <= buckets[-1][0][2] * 1.45
        ):
            buckets[-1].append(item)
        else:
            buckets.append([item])

    for bucket in buckets:
        b_imgs = [it[1] for it in bucket]
        b_idx = [it[0] for it in bucket]
        if len(b_imgs) == 1:
            try:
                results[b_idx[0]] = (predictor.predict(b_imgs[0]) or "").strip()
            except Exception:
                results[b_idx[0]] = ""
            continue
        try:
            preds = predictor.predict_batch(b_imgs)
            for ci, txt in zip(b_idx, preds):
                results[ci] = (txt or "").strip()
        except Exception as exc:
            logger.warning("VietOCR predict_batch fallback to single predict: %s", exc)
            for ci, im in zip(b_idx, b_imgs):
                try:
                    results[ci] = (predictor.predict(im) or "").strip()
                except Exception:
                    results[ci] = ""
    return results


def recognize_alnum_line(pil_img: Image.Image) -> str:
    """Ultra-fast (~30ms) recognizer-only OCR via RapidOCR for single-line card codes (G.WU 006, 3D16J 008)."""
    engine = get_rapidocr()
    rgb = np.array(pil_img.convert("RGB"))
    if rgb.shape[0] < 4 or rgb.shape[1] < 4:
        return ""
    bgr = rgb[:, :, ::-1]
    # Fast path: run recognition-only (~30ms vs ~10s with full DBNet detection!)
    try:
        res, _ = engine(bgr, use_det=False, use_cls=False, use_rec=True)
        if res:
            if isinstance(res[0], (list, tuple)) and len(res[0]) >= 1:
                txt = str(res[0][0]).strip()
                if txt:
                    return txt
    except Exception:
        pass
    res, _ = engine(bgr, use_det=True, use_cls=False, use_rec=True)
    if not res:
        return ""
    items = sorted(res, key=lambda it: min(p[0] for p in it[0]))
    return " ".join(str(it[1]).strip() for it in items if it[1]).strip()


def recognize_vietnamese_scene(
    pil_img: Image.Image,
    suits: Optional[List[DetectedSuit]] = None,
) -> Dict[str, Any]:
    """
    Scene-aware Vietnamese OCR for Tab OCR (/ocr) where users may upload a FULL illustrated card
    or an arbitrary crop with colorful background artwork!
    Uses RapidOCR's bundled PP-OCRv4 DBNet detector (`use_det=True, use_rec=False`) to locate real
    text boxes cleanly (ignoring background art), then reads every line with VietOCR vgg_seq2seq
    while splitting cleanly at any visually-detected playing-card suits (♥ ♦ ♣ ♠)!
    """
    rgb_img = pil_img.convert("RGB")
    w, h = rgb_img.size
    if w < 8 or h < 8:
        return {"text": "", "lines": []}

    # Downscale huge full-card uploads for fast DBNet detection, then map boxes back to original coords
    det_scale = min(1.0, 960.0 / float(max(w, h)))
    rgb_arr = np.array(rgb_img)
    if det_scale < 0.99:
        dw = max(16, int(round(w * det_scale)))
        dh = max(16, int(round(h * det_scale)))
        det_bgr = cv2.resize(rgb_arr[:, :, ::-1], (dw, dh), interpolation=cv2.INTER_AREA)
    else:
        det_bgr = rgb_arr[:, :, ::-1]

    engine = get_rapidocr()
    boxes: List[Tuple[int, int, int, int]] = []
    try:
        det_res, _ = engine(det_bgr, use_det=True, use_cls=False, use_rec=False)
        if det_res:
            for poly in det_res:
                if not poly or len(poly) < 4:
                    continue
                x0, y0, x1, y1 = _poly_to_bbox(poly)
                ox0 = max(0, int(round(x0 / det_scale)))
                oy0 = max(0, int(round(y0 / det_scale)))
                ox1 = min(w - 1, int(round(x1 / det_scale)))
                oy1 = min(h - 1, int(round(y1 / det_scale)))
                if ox1 - ox0 >= 8 and oy1 - oy0 >= 8:
                    boxes.append((ox0, oy0, ox1, oy1))
    except Exception as exc:
        logger.warning("RapidOCR det_only fallback to CV projection: %s", exc)

    if not boxes:
        return recognize_vietnamese_block(rgb_img, suits=suits)

    grouped = _group_boxes_into_lines(boxes)

    # Merge each horizontal line's boxes into a full-line span [lx0, ly0, lx1, ly1]
    line_spans: List[Tuple[int, int, int, int]] = [
        (
            min(b[0] for b in ln),
            min(b[1] for b in ln),
            max(b[2] for b in ln),
            max(b[3] for b in ln),
        )
        for ln in grouped
    ]

    suits_by_line: Dict[int, List[DetectedSuit]] = {i: [] for i in range(len(line_spans))}
    for s in suits or []:
        scy = (s.y0 + s.y1) / 2.0
        best_i = min(
            range(len(line_spans)),
            key=lambda i: abs((line_spans[i][1] + line_spans[i][3]) / 2.0 - scy),
        )
        ly0_b, ly1_b = line_spans[best_i][1], line_spans[best_i][3]
        lh_b = max(10, ly1_b - ly0_b + 1)
        if (ly0_b - max(8, lh_b * 0.35)) <= scy <= (ly1_b + max(8, lh_b * 0.35)):
            suits_by_line[best_i].append(s)

    def _crop_line_pad(x0: int, y0: int, x1: int, y1: int) -> Image.Image:
        bh = max(10, y1 - y0 + 1)
        py = max(3, int(round(bh * 0.16)))
        px = max(4, int(round(bh * 0.14)))
        sub = rgb_arr[max(0, y0 - py) : min(h, y1 + py + 1), max(0, x0 - px) : min(w, x1 + px + 1)]
        if sub.size == 0:
            return Image.new("RGB", (16, 16), (255, 255, 255))
        return Image.fromarray(sub)

    text_lines: List[str] = []
    out_lines: List[Dict[str, Any]] = []

    for li, ln_boxes in enumerate(grouped):
        lx0, ly0, lx1, ly1 = line_spans[li]
        line_suits = sorted(suits_by_line[li], key=lambda s: s.x0)

        # Recognize each DBNet box in reading order, splitting any box that contains a detected suit
        parts: List[Tuple[str, bool]] = []
        used_suits = set()

        for bx0, by0, bx1, by1 in ln_boxes:
            # Insert any suits strictly to the left of this box
            for si, s in enumerate(line_suits):
                if si not in used_suits and s.x1 < bx0:
                    parts.append((s.suit, True))
                    used_suits.add(si)

            inner_suits = [
                (si, s)
                for si, s in enumerate(line_suits)
                if si not in used_suits and bx0 - 4 <= ((s.x0 + s.x1) / 2.0) <= bx1 + 4
            ]
            if not inner_suits:
                txt = recognize_vietnamese_line(_crop_line_pad(bx0, by0, bx1, by1))
                if txt:
                    parts.append((txt, False))
            else:
                cur_x = bx0
                for si, s in inner_suits:
                    if s.x0 - 2 - cur_x >= 6:
                        t_l = recognize_vietnamese_line(_crop_line_pad(cur_x, by0, s.x0 - 2, by1))
                        if t_l:
                            parts.append((t_l, False))
                    parts.append((s.suit, True))
                    used_suits.add(si)
                    cur_x = max(cur_x, s.x1 + 2)
                if bx1 - cur_x >= 6:
                    t_r = recognize_vietnamese_line(_crop_line_pad(cur_x, by0, bx1, by1))
                    if t_r:
                        parts.append((t_r, False))

        for si, s in enumerate(line_suits):
            if si not in used_suits:
                parts.append((s.suit, True))

        buf = ""
        for idx, (txt, is_suit) in enumerate(parts):
            if idx == 0:
                buf = txt
                continue
            prev_txt, prev_is_suit = parts[idx - 1]
            if is_suit and txt in (";", ",", "."):
                # Attach inline-detected punctuation directly without a preceding space
                buf = re.sub(r"[.,;:\s]+$", "", buf) + txt
            elif prev_is_suit and re.match(r"^[.,;:!?)\]}]", txt):
                buf += txt
            elif is_suit and re.search(r"[(\[{\"“‘]$", prev_txt):
                buf += txt
            else:
                buf += " " + txt

        if buf.strip():
            text_lines.append(buf.strip())
            out_lines.append(
                {
                    "text": buf.strip(),
                    "bbox": {"x0": lx0, "y0": ly0, "x1": lx1, "y1": ly1},
                    "segments": [
                        {"text": buf.strip(), "bbox": {"x0": lx0, "y0": ly0, "x1": lx1, "y1": ly1}}
                    ],
                }
            )

    return {"text": "\n".join(text_lines), "lines": out_lines}


def recognize_chinese_full_boxes(
    pil_img: Image.Image, max_edge: int = 960
) -> List[Tuple[Tuple[int, int, int, int], str]]:
    """
    Single-pass RapidOCR over a downscaled Chinese card (~4-6s on CPU instead of 58s!),
    returning all (bbox_in_original_coords, text) pairs so footer, title, name & skills
    are extracted from ONE single inference call!
    """
    rgb_img = pil_img.convert("RGB")
    w, h = rgb_img.size
    scale = min(1.0, float(max_edge) / float(max(w, h)))
    arr = np.array(rgb_img)
    if scale < 0.99:
        bgr = cv2.resize(
            arr[:, :, ::-1],
            (max(16, int(round(w * scale))), max(16, int(round(h * scale)))),
            interpolation=cv2.INTER_AREA,
        )
    else:
        bgr = arr[:, :, ::-1]

    engine = get_rapidocr()
    raw, _ = engine(bgr, use_det=True, use_cls=False, use_rec=True)
    items: List[Tuple[Tuple[int, int, int, int], str]] = []
    if raw:
        for entry in raw:
            poly, txt = entry[0], str(entry[1] or "").strip()
            if not txt:
                continue
            x0, y0, x1, y1 = _poly_to_bbox(poly)
            items.append(
                (
                    (
                        max(0, int(round(x0 / scale))),
                        max(0, int(round(y0 / scale))),
                        min(w - 1, int(round(x1 / scale))),
                        min(h - 1, int(round(y1 / scale))),
                    ),
                    txt,
                )
            )
    return items


def _segment_horizontal_lines_cv(gray: np.ndarray) -> List[Tuple[int, int, int, int]]:
    """
    Robust valley-based horizontal text-line segmenter for Sanguosha skill boxes & crops.
    Uses local morphological background subtraction so translucent dark artwork shadows
    (like Tào Hồng's armor behind the skill box) NEVER merge multiple text lines into
    one tall block, and caps single-line height so stacked lines are always cleanly split!
    """
    h, w = gray.shape[:2]
    if h < 8 or w < 8:
        return []

    margin_x = min(10, w // 20)
    # Local morphological closing estimates the smooth background under text strokes (<0.5ms)
    k_size = max(15, min(27, (min(h, w) // 5) | 1))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_size, k_size))
    local_bg = cv2.morphologyEx(gray, cv2.MORPH_CLOSE, kernel)
    contrast = cv2.subtract(local_bg, gray)

    # True text strokes stand out against local background (contrast >= 42) AND are reasonably dark
    bg_lum = float(np.percentile(gray[:, margin_x : max(margin_x + 4, w - margin_x)], 88))
    abs_thresh = min(180.0, max(105.0, bg_lum * 0.78))
    ink_full = ((contrast >= 40) & (gray < abs_thresh)).astype(np.uint8)
    # Fallback for tiny / flat-contrast crops (e.g. tight binary strips)
    if int(ink_full.sum()) < 20:
        fallback_t = min(165.0, max(95.0, bg_lum * 0.68))
        ink_full = (gray < fallback_t).astype(np.uint8)

    ink_inner = ink_full[:, margin_x : max(margin_x + 4, w - margin_x)]
    inner_w = max(1, ink_inner.shape[1])

    row_counts = ink_inner.sum(axis=1).astype(np.float32)
    if h >= 5:
        row_smooth = np.convolve(
            row_counts, np.array([0.2, 0.6, 0.2], dtype=np.float32), mode="same"
        )
    else:
        row_smooth = row_counts

    # Suppress any stray solid horizontal frame bar at the very top/bottom edge (e.g. Tào Nhân banner border)
    for edge_y in range(min(14, h // 4)):
        if row_counts[edge_y] > inner_w * 0.78:
            row_smooth[edge_y] = 0.0
            ink_full[edge_y, :] = 0
            ink_inner[edge_y, :] = 0
    for edge_y in range(max(0, h - min(14, h // 4)), h):
        if row_counts[edge_y] > inner_w * 0.78:
            row_smooth[edge_y] = 0.0
            ink_full[edge_y, :] = 0
            ink_inner[edge_y, :] = 0

    max_row = float(row_smooth.max())
    if max_row < 6.0:
        return []

    core_thresh = max(10.0, min(max_row * 0.18, float(inner_w) * 0.04))
    is_core = row_smooth >= core_thresh

    raw_cores: List[List[int]] = []
    in_seg = False
    s0 = 0
    for y in range(h):
        if is_core[y] and not in_seg:
            in_seg = True
            s0 = y
        elif not is_core[y] and in_seg:
            in_seg = False
            raw_cores.append([s0, y - 1])
    if in_seg:
        raw_cores.append([s0, h - 1])
    if not raw_cores:
        return []

    cores: List[List[int]] = []
    for a, b in raw_cores:
        if cores and a - cores[-1][1] <= 3:
            cores[-1][1] = b
        else:
            cores.append([a, b])

    heights = [b - a + 1 for a, b in cores]
    max_h = max(heights)
    tall = sorted([ht for ht in heights if ht >= max(8, int(max_h * 0.45))])
    raw_ref_h = tall[len(tall) // 2] if tall else max_h
    # Never allow a merged multi-line blob to inflate `ref_h` past realistic single-line height!
    max_single_line_h = max(24, min(58, int(round(w * 0.068))))
    ref_h = min(raw_ref_h, max_single_line_h)
    min_core_h = max(8, int(ref_h * 0.42))

    split_cores: List[List[int]] = []
    for a, b in cores:
        bh = b - a + 1
        if bh < min_core_h:
            continue
        if bh > max(44, int(ref_h * 1.65)):
            queue = [[a, b]]
            while queue:
                ca, cb = queue.pop(0)
                ch = cb - ca + 1
                if ch <= max(44, int(ref_h * 1.65)):
                    split_cores.append([ca, cb])
                    continue
                lo = ca + int(ch * 0.28)
                hi = cb - int(ch * 0.28)
                if hi <= lo:
                    split_cores.append([ca, cb])
                    continue
                cut = lo + int(np.argmin(row_smooth[lo : hi + 1]))
                queue.insert(0, [cut + 1, cb])
                queue.insert(0, [ca, cut - 1])
        else:
            split_cores.append([a, b])

    if not split_cores:
        split_cores = [c for c in cores if (c[1] - c[0] + 1) >= 6]
    if not split_cores:
        return []

    split_cores.sort(key=lambda s: s[0])

    boxes: List[Tuple[int, int, int, int]] = []
    n_lines = len(split_cores)
    for idx, (ca, cb) in enumerate(split_cores):
        ch = max(12, cb - ca + 1)
        max_up = max(6, int(round(ch * 0.45)))
        max_dn = max(5, int(round(ch * 0.35)))

        if idx > 0:
            prev_b = split_cores[idx - 1][1]
            if ca > prev_b + 1:
                valley_top = prev_b + 1 + int(np.argmin(row_smooth[prev_b + 1 : ca]))
            else:
                valley_top = ca
            y0 = max(valley_top, ca - max_up)
        else:
            y0 = max(0, ca - max_up)

        if idx + 1 < n_lines:
            next_a = split_cores[idx + 1][0]
            if next_a > cb + 1:
                valley_bot = cb + 1 + int(np.argmin(row_smooth[cb + 1 : next_a]))
            else:
                valley_bot = cb
            y1 = min(valley_bot, cb + max_dn)
        else:
            y1 = min(h - 1, cb + max_dn)

        sub_counts = ink_inner[y0 : y1 + 1, :].sum(axis=1)
        ink_ys = np.where(sub_counts >= 2)[0]
        if ink_ys.size > 0:
            y0 = y0 + int(ink_ys[0])
            y1 = y0 + int(ink_ys[-1] - ink_ys[0])

        sub_full = ink_full[y0 : y1 + 1, :]
        col_counts = sub_full.sum(axis=0)
        xs = np.where(col_counts >= 2)[0]
        if xs.size < 4:
            continue
        boxes.append((int(xs[0]), int(y0), int(xs[-1]), int(y1)))

    return boxes


def _detect_leading_bullet_on_line(
    gray: np.ndarray,
    lx0: int,
    ly0: int,
    lx1: int,
    ly1: int,
    existing_suits: List[DetectedSuit],
) -> Optional[DetectedSuit]:
    """
    Detect a leading round bullet dot '•' at the left start of a line (e.g. Tiểu Kiều, Tào Phi).
    VietOCR is not trained on '•' and either drops it or hallucinates 'CONTERSION'/'CONSTRASION'.
    Replacing the bullet dot in CV eliminates hallucinations AND preserves clean multi-line lists!
    """
    lh = ly1 - ly0 + 1
    lw = lx1 - lx0 + 1
    if lh < 16 or lw < 30:
        return None

    sub = gray[ly0 : ly1 + 1, lx0 : lx1 + 1]
    ink = (sub < 155).astype(np.uint8)
    # Only inspect the leftmost portion of the line
    search_w = min(lw, max(24, int(round(lh * 1.4))))
    left_ink = ink[:, :search_w]
    if int(left_ink.sum()) < 8:
        return None

    num_c, _, stats, centroids = cv2.connectedComponentsWithStats(left_ink, connectivity=8)
    if num_c < 2:
        return None

    # Find the leftmost ink component with area >= 6
    leftmost = None
    for cid in range(1, num_c):
        area = int(stats[cid, cv2.CC_STAT_AREA])
        if area < 6:
            continue
        cx0 = int(stats[cid, cv2.CC_STAT_LEFT])
        if leftmost is None or cx0 < leftmost[0]:
            leftmost = (
                cx0,
                int(stats[cid, cv2.CC_STAT_TOP]),
                int(stats[cid, cv2.CC_STAT_WIDTH]),
                int(stats[cid, cv2.CC_STAT_HEIGHT]),
                area,
                float(centroids[cid][1]),
            )

    if leftmost is None:
        return None

    cx0, cy0, cw, ch, area, cy_mid = leftmost
    cx1 = cx0 + cw - 1
    cy1 = cy0 + ch - 1

    # Skip if overlapping an existing suit token
    abs_x0 = lx0 + cx0
    abs_x1 = lx0 + cx1
    for s in existing_suits:
        if abs_x0 <= s.x1 and abs_x1 >= s.x0:
            return None

    # Bullet dot geometry: small solid round dot centered vertically near middle of the line
    min_dim = max(4, int(round(lh * 0.14)))
    max_dim = max(12, int(round(lh * 0.36)))
    if not (min_dim <= cw <= max_dim and min_dim <= ch <= max_dim):
        return None
    aspect = cw / max(1.0, float(ch))
    if not (0.72 <= aspect <= 1.38):
        return None
    fill_ratio = float(area) / max(1.0, float(cw * ch))
    if fill_ratio < 0.52:
        return None
    if not (lh * 0.30 <= cy_mid <= lh * 0.72):
        return None

    # Pure white above and below the dot within its x-span (rules out broken letters)
    if cy0 > 1 and int(ink[: cy0 - 1, cx0 : cx1 + 1].sum()) > 0:
        return None
    if cy1 + 2 < lh and int(ink[cy1 + 2 :, cx0 : cx1 + 1].sum()) > 0:
        return None

    # Must be followed by a clear whitespace gap before the next character
    gap_need = max(3, int(round(lh * 0.14)))
    if cx1 + 1 + gap_need >= lw:
        return None
    if int(ink[:, cx1 + 1 : cx1 + 1 + gap_need].sum()) > 0:
        return None

    return DetectedSuit(
        x0=lx0 + cx0,
        y0=ly0 + cy0,
        x1=lx0 + cx1,
        y1=ly0 + cy1,
        suit="•",
    )


def _detect_semicolons_on_line(
    gray: np.ndarray,
    lx0: int,
    ly0: int,
    lx1: int,
    ly1: int,
    existing_suits: List[DetectedSuit],
) -> List[DetectedSuit]:
    """
    High-resolution visual semicolon (;) detector for a single horizontal Vietnamese text line.
    VietOCR resizes lines to 32px height, washing out the 2px upper dot of ';' so it reads ','.
    On the crisp upscaled grayscale line (lh ~26-38px), ';' has an unmistakable signature:
      1. Small lower comma mark dipping STRICTLY below the line's baseline (rules out ':').
      2. Small nearly-square upper dot directly above it with a clean white gap and pure white above it.
      3. Lower comma is strictly taller than upper dot (double-rules out ':').
      4. Followed by whitespace or end-of-line (rules out mid-word letters like 'i', 'j', 'ị').
    """
    lh = ly1 - ly0 + 1
    lw = lx1 - lx0 + 1
    if lh < 16 or lw < 16:
        return []

    sub = gray[ly0 : ly1 + 1, lx0 : lx1 + 1]
    ink = (sub < 155).astype(np.uint8)
    if int(ink.sum()) < 20:
        return []

    # Mask out already-detected inline tokens (suits / red »Skill«) so they are never inspected
    for s in existing_suits:
        sx0 = max(0, s.x0 - lx0 - 1)
        sx1 = min(lw, s.x1 - lx0 + 2)
        if sx1 > sx0:
            ink[:, sx0:sx1] = 0

    num_c, labels, stats, centroids = cv2.connectedComponentsWithStats(ink, connectivity=8)
    if num_c < 4:
        return []

    # Estimate exact baseline_y from normal letter bodies (height 30%..78% of line height)
    body_bottoms: List[int] = []
    comps: List[Tuple[int, int, int, int, int, int, float, float]] = []
    for cid in range(1, num_c):
        cx0 = int(stats[cid, cv2.CC_STAT_LEFT])
        cy0 = int(stats[cid, cv2.CC_STAT_TOP])
        cw = int(stats[cid, cv2.CC_STAT_WIDTH])
        ch = int(stats[cid, cv2.CC_STAT_HEIGHT])
        area = int(stats[cid, cv2.CC_STAT_AREA])
        if area < 3:
            continue
        cx1 = cx0 + cw - 1
        cy1 = cy0 + ch - 1
        comps.append((cid, cx0, cy0, cx1, cy1, area, float(centroids[cid][0]), float(centroids[cid][1])))
        if int(lh * 0.30) <= ch <= int(lh * 0.80) and cy0 >= int(lh * 0.08) and cy1 <= int(lh * 0.94):
            body_bottoms.append(cy1)

    if len(body_bottoms) < 3:
        return []

    # Median of normal letter bottoms is the true baseline (robust against descenders p/q/g/y)
    baseline_y = float(np.percentile(body_bottoms, 55))

    max_lo_w = max(9, int(round(lh * 0.32)))
    min_lo_h = max(4, int(round(lh * 0.14)))
    max_lo_h = max(13, int(round(lh * 0.42)))
    max_up_dim = max(8, int(round(lh * 0.26)))
    min_dip = max(1.5, lh * 0.055)
    min_gap = max(2, int(round(lh * 0.08)))
    max_gap = max(10, int(round(lh * 0.40)))
    right_space_need = max(3, int(round(lh * 0.12)))

    found: List[DetectedSuit] = []
    used_cids = set()

    for lo in comps:
        lo_id, lx_a, ly_a, lx_b, ly_b, lo_area, lo_cx, _ = lo
        if lo_id in used_cids:
            continue
        lo_w = lx_b - lx_a + 1
        lo_h = ly_b - ly_a + 1

        # Lower mark must be a small comma sitting at/below baseline (never tall like 'i'/'j')
        if not (2 <= lo_w <= max_lo_w and min_lo_h <= lo_h <= max_lo_h):
            continue
        if ly_a < int(lh * 0.46):
            continue
        if float(ly_b) < baseline_y + min_dip:
            continue
        if lo_h < lo_w * 0.92:
            continue

        # Search for matching small round upper dot directly above this comma
        best_up = None
        for up in comps:
            up_id, ux_a, uy_a, ux_b, uy_b, up_area, up_cx, up_cy = up
            if up_id == lo_id or up_id in used_cids:
                continue
            up_w = ux_b - ux_a + 1
            up_h = uy_b - uy_a + 1
            if not (2 <= up_w <= max_up_dim and 2 <= up_h <= max_up_dim):
                continue
            aspect = up_w / max(1.0, float(up_h))
            if not (0.55 <= aspect <= 1.75):
                continue
            # Lower comma must be strictly taller than upper dot (rules out ':')
            if lo_h < up_h * 1.20:
                continue
            # Clean vertical gap between upper dot and lower comma
            gap = ly_a - uy_b
            if not (min_gap <= gap <= max_gap):
                continue
            # Upper dot sits in mid x-height zone (never high diacritic zone)
            if not (lh * 0.22 <= up_cy <= lh * 0.62):
                continue
            # Tight horizontal alignment
            if abs(up_cx - lo_cx) > max(3.5, lh * 0.16):
                continue
            if ux_a < lx_a - 3 or ux_b > lx_b + 4:
                continue

            best_up = up
            break

        if best_up is None:
            continue

        up_id, ux_a, uy_a, ux_b, uy_b, _, _, _ = best_up
        comb_x0 = min(lx_a, ux_a)
        comb_x1 = max(lx_b, ux_b)
        comb_y0 = uy_a
        comb_y1 = ly_b

        # Verify pure white above upper dot and in the gap (rules out 'ị', 'ệ', accented letters)
        if comb_y0 > 1 and int(ink[: comb_y0 - 1, comb_x0 : comb_x1 + 1].sum()) > 1:
            continue
        if ly_a - uy_b >= 2 and int(ink[uy_b + 1 : ly_a, comb_x0 : comb_x1 + 1].sum()) > 0:
            continue

        # Verify right-side isolation: ';' is ALWAYS followed by whitespace or end-of-line
        if comb_x1 < lw - max(4, int(round(lh * 0.15))):
            r_end = min(lw, comb_x1 + 1 + right_space_need)
            if r_end > comb_x1 + 1:
                right_slice = ink[max(0, comb_y0 - 2) : min(lh, comb_y1 + 2), comb_x1 + 1 : r_end]
                if int(right_slice.sum()) > 0:
                    continue

        used_cids.add(lo_id)
        used_cids.add(up_id)
        found.append(
            DetectedSuit(
                x0=lx0 + comb_x0,
                y0=ly0 + comb_y0,
                x1=lx0 + comb_x1,
                y1=ly0 + comb_y1,
                suit=";",
            )
        )

    return found


def recognize_vietnamese_block(
    pil_img: Image.Image,
    suits: Optional[List[DetectedSuit]] = None,
) -> Dict[str, Any]:
    """
    Segment multi-line Vietnamese text cleanly with OpenCV valley projection and recognize
    each line (or inline-token-split sub-segment!) with VietOCR vgg_seq2seq.
    Each detected suit/token is strictly assigned to its single closest line (zero duplicates!).
    Also runs high-resolution CV semicolon (;) verification on every line so ';' is never
    downgraded to ',' by VietOCR's 32px height resize!
    """
    rgb_img = pil_img.convert("RGB")
    w, h = rgb_img.size
    if w < 8 or h < 8:
        return {"text": "", "lines": []}

    rgb_arr = np.array(rgb_img).copy()
    gray = np.minimum(
        np.minimum(rgb_arr[:, :, 0], rgb_arr[:, :, 1]),
        np.minimum(255, rgb_arr[:, :, 2].astype(np.int16) + 12).astype(np.uint8),
    )

    line_boxes = _segment_horizontal_lines_cv(gray)
    if not line_boxes:
        txt = recognize_vietnamese_line(rgb_img)
        return {
            "text": txt,
            "lines": [
                {
                    "text": txt,
                    "bbox": {"x0": 0, "y0": 0, "x1": w, "y1": h},
                    "segments": [{"text": txt, "bbox": {"x0": 0, "y0": 0, "x1": w, "y1": h}}],
                }
            ]
            if txt
            else [],
        }

    # Strictly assign each suit to ONLY its single closest line (prevents cross-line duplication!)
    suits_by_line: Dict[int, List[DetectedSuit]] = {i: [] for i in range(len(line_boxes))}
    for s in suits or []:
        scy = (s.y0 + s.y1) / 2.0
        best_i = min(
            range(len(line_boxes)),
            key=lambda i: abs((line_boxes[i][1] + line_boxes[i][3]) / 2.0 - scy),
        )
        ly0_b, ly1_b = line_boxes[best_i][1], line_boxes[best_i][3]
        lh_b = max(10, ly1_b - ly0_b + 1)
        if (ly0_b - max(6, lh_b * 0.25)) <= scy <= (ly1_b + max(6, lh_b * 0.25)):
            suits_by_line[best_i].append(s)

    # Detect leading bullet dots (•) and crisp high-res semicolons (;) per line and erase their ink before VietOCR
    for li, (lx0, ly0, lx1, ly1) in enumerate(line_boxes):
        bullet = _detect_leading_bullet_on_line(gray, lx0, ly0, lx1, ly1, suits_by_line[li])
        if bullet is not None:
            ey0 = max(0, bullet.y0 - 2)
            ey1 = min(h, bullet.y1 + 3)
            ex0 = max(0, bullet.x0 - 2)
            ex1 = min(w, bullet.x1 + 3)
            rgb_arr[ey0:ey1, ex0:ex1] = 255
            gray[ey0:ey1, ex0:ex1] = 255
            suits_by_line[li].append(bullet)

        semis = _detect_semicolons_on_line(gray, lx0, ly0, lx1, ly1, suits_by_line[li])
        if semis:
            for sc in semis:
                ey0 = max(0, sc.y0 - 2)
                ey1 = min(h, sc.y1 + 3)
                ex0 = max(0, sc.x0 - 2)
                ex1 = min(w, sc.x1 + 3)
                rgb_arr[ey0:ey1, ex0:ex1] = 255
                gray[ey0:ey1, ex0:ex1] = 255
            suits_by_line[li].extend(semis)

    def _crop_padded_white(x0: int, y0: int, x1: int, y1: int) -> Image.Image:
        sub = rgb_arr[max(0, y0) : min(h, y1 + 1), max(0, x0) : min(w, x1 + 1)]
        if sub.size == 0:
            return Image.new("RGB", (16, 16), (255, 255, 255))
        padded = cv2.copyMakeBorder(
            sub, 12, 12, 22, 22, cv2.BORDER_CONSTANT, value=(255, 255, 255)
        )
        return Image.fromarray(padded)

    # Collect ALL crops across all lines and recognize them in ONE single batched VietOCR pass!
    crops_to_run: List[Image.Image] = []
    # Each line template holds list of ("crop", crop_idx) or ("suit", suit_char)
    line_templates: List[Tuple[Tuple[int, int, int, int], List[Tuple[str, Any]]]] = []

    for li, (lx0, ly0, lx1, ly1) in enumerate(line_boxes):
        line_suits = sorted(suits_by_line[li], key=lambda s: s.x0)

        if not line_suits:
            crop_idx = len(crops_to_run)
            crops_to_run.append(_crop_padded_white(lx0, ly0, lx1, ly1))
            line_templates.append(((lx0, ly0, lx1, ly1), [("crop", crop_idx)]))
            continue

        tmpl: List[Tuple[str, Any]] = []
        cursor_x = lx0
        lh = max(10, ly1 - ly0 + 1)

        for s in line_suits:
            seg_end = min(lx1, max(cursor_x, s.x0 - 2))
            if seg_end - cursor_x >= max(8, int(lh * 0.35)):
                sub_gray = gray[ly0 : ly1 + 1, cursor_x : seg_end + 1]
                ink_mask = sub_gray < 175
                if int(ink_mask.sum()) >= 14:
                    # Guard against tiny left-edge comma/dot stub right before a guillemet/suit
                    ink_ys, ink_xs = np.where(ink_mask)
                    iw = int(ink_xs.max() - ink_xs.min() + 1)
                    ih = int(ink_ys.max() - ink_ys.min() + 1)
                    if iw >= max(7, int(lh * 0.30)) or ih >= int(lh * 0.45):
                        crop_idx = len(crops_to_run)
                        crops_to_run.append(_crop_padded_white(cursor_x, ly0, seg_end, ly1))
                        tmpl.append(("crop", crop_idx))

            tmpl.append(("suit", s.suit))
            cursor_x = max(cursor_x, s.x1 + 2)

        if lx1 - cursor_x >= 3:
            sub_gray = gray[ly0 : ly1 + 1, cursor_x : lx1 + 1]
            # Use strict dark ink threshold (< 145) so faint right-edge box shading never creates a blank crop
            ink_mask = sub_gray < 145
            ink_cnt = int(ink_mask.sum())
            last_token_val = tmpl[-1][1] if tmpl and tmpl[-1][0] == "suit" else ""
            if ink_cnt >= 4:
                ink_ys, ink_xs = np.where(ink_mask)
                iw = int(ink_xs.max() - ink_xs.min() + 1)
                ih = int(ink_ys.max() - ink_ys.min() + 1)
                iy0_rel = int(ink_ys.min())
                # Tiny single punctuation mark (. or ,) right after »Skill« or suit icon:
                # emit directly instead of sending a 5px dot to VietOCR (which hallucinates "1"/"IN")!
                if (
                    last_token_val != ";"
                    and iw <= max(11, int(lh * 0.42))
                    and ih <= int(lh * 0.48)
                    and iy0_rel >= int(lh * 0.44)
                ):
                    tmpl.append(("suit", "," if ih > iw * 1.32 else "."))
                elif ink_cnt >= 22 and iw >= max(9, int(lh * 0.32)) and ih >= int(lh * 0.32):
                    crop_idx = len(crops_to_run)
                    crops_to_run.append(_crop_padded_white(cursor_x, ly0, lx1, ly1))
                    tmpl.append(("crop", crop_idx))

        line_templates.append(((lx0, ly0, lx1, ly1), tmpl))

    batch_texts = recognize_vietnamese_lines_batch(crops_to_run)

    out_lines: List[Dict[str, Any]] = []
    text_lines: List[str] = []

    for (lx0, ly0, lx1, ly1), tmpl in line_templates:
        parts: List[Tuple[str, bool]] = []
        for kind, val in tmpl:
            if kind == "suit":
                parts.append((str(val), True))
            else:
                txt = batch_texts[int(val)]
                if txt:
                    parts.append((txt, False))

        buf = ""
        for idx, (txt, is_suit) in enumerate(parts):
            if idx == 0:
                buf = txt
                continue
            prev_txt, prev_is_suit = parts[idx - 1]
            if is_suit and txt in (";", ",", "."):
                # Attach inline-detected punctuation directly without a preceding space
                buf = re.sub(r"[.,;:\s]+$", "", buf) + txt
            elif prev_is_suit and re.match(r"^[.,;:!?)\]}]", txt):
                buf += txt
            elif is_suit and re.search(r"[(\[{\"“‘]$", prev_txt):
                buf += txt
            else:
                buf += " " + txt

        if buf.strip():
            text_lines.append(buf.strip())
            out_lines.append(
                {
                    "text": buf.strip(),
                    "bbox": {"x0": lx0, "y0": ly0, "x1": lx1, "y1": ly1},
                    "segments": [
                        {"text": buf.strip(), "bbox": {"x0": lx0, "y0": ly0, "x1": lx1, "y1": ly1}}
                    ],
                }
            )

    return {"text": "\n".join(text_lines), "lines": out_lines}


def _poly_to_bbox(poly: List[List[float]]) -> Tuple[int, int, int, int]:
    xs = [float(p[0]) for p in poly]
    ys = [float(p[1]) for p in poly]
    return int(round(min(xs))), int(round(min(ys))), int(round(max(xs))), int(round(max(ys)))


def _group_boxes_into_lines(
    boxes: List[Tuple[int, int, int, int]]
) -> List[List[Tuple[int, int, int, int]]]:
    if not boxes:
        return []
    sorted_y = sorted(boxes, key=lambda b: ((b[1] + b[3]) / 2.0, b[0]))
    lines: List[List[Tuple[int, int, int, int]]] = []
    line_centers: List[Tuple[float, float]] = []

    for b in sorted_y:
        cy = (b[1] + b[3]) / 2.0
        bh = max(8.0, float(b[3] - b[1]))
        placed = False
        for idx, (lcy, lh) in enumerate(line_centers):
            if abs(cy - lcy) <= max(lh, bh) * 0.52:
                lines[idx].append(b)
                n = len(lines[idx])
                line_centers[idx] = (
                    (lcy * (n - 1) + cy) / n,
                    (lh * (n - 1) + bh) / n,
                )
                placed = True
                break
        if not placed:
            lines.append([b])
            line_centers.append((cy, bh))

    for ln in lines:
        ln.sort(key=lambda b: b[0])
    return lines


def recognize_chinese_block(
    pil_img: Image.Image,
    traditional: bool = False,
    vertical: bool = False,
) -> Dict[str, Any]:
    """Recognize Simplified/Traditional/Vertical Chinese text using RapidOCR (PP-OCRv4 ONNX)."""
    _ = traditional
    items = recognize_chinese_full_boxes(pil_img, max_edge=1024)
    if not items:
        return {"text": "", "lines": []}

    if vertical:
        items.sort(key=lambda it: (-(it[0][0] + it[0][2]) / 2.0, it[0][1]))
        lines = [
            {
                "text": txt,
                "bbox": {"x0": b[0], "y0": b[1], "x1": b[2], "y1": b[3]},
                "segments": [
                    {"text": txt, "bbox": {"x0": b[0], "y0": b[1], "x1": b[2], "y1": b[3]}}
                ],
            }
            for b, txt in items
        ]
        return {"text": "\n".join(txt for _, txt in items), "lines": lines}

    grouped = _group_boxes_into_lines([b for b, _ in items])
    text_by_box = {b: txt for b, txt in items}
    out_lines: List[Dict[str, Any]] = []
    text_lines: List[str] = []
    for line_boxes in grouped:
        segs = []
        parts = []
        for b in line_boxes:
            t = text_by_box.get(b, "")
            if t:
                parts.append(t)
                segs.append(
                    {"text": t, "bbox": {"x0": b[0], "y0": b[1], "x1": b[2], "y1": b[3]}}
                )
        if parts:
            joined = "".join(parts)
            text_lines.append(joined)
            out_lines.append(
                {
                    "text": joined,
                    "bbox": {
                        "x0": min(b[0] for b in line_boxes),
                        "y0": min(b[1] for b in line_boxes),
                        "x1": max(b[2] for b in line_boxes),
                        "y1": max(b[3] for b in line_boxes),
                    },
                    "segments": segs,
                }
            )

    return {"text": "\n".join(text_lines), "lines": out_lines}
