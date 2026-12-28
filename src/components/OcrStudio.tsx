"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ClipboardPaste,
  Copy,
  Cpu,
  Crop,
  Languages,
  Loader2,
  PlusCircle,
  RotateCw,
  ScanText,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import {
  parseSanguoshaOcrText,
  type ParsedOcrResult,
} from "@/lib/ocr-parser";
import {
  applyAllSpellFixes,
  applySingleSpellFix,
  checkSkillText,
  type SpellIssue,
} from "@/lib/skill-spellcheck";
import { SpellCheckSuggestionsBar } from "@/components/SpellCheckSuggestionsBar";
import type { SkillTaxonomyItem } from "@/types/database";

interface OcrStudioProps {
  /** Optional initial image URL (e.g., when opened from Card Detail page) */
  initialImageUrl?: string | null;
  /** Optional callback when embedded inside Card Detail / Editor */
  onApplyParsed?: (parsed: ParsedOcrResult) => void;
  /** Dynamic Admin taxonomy (keywords & tags) for synced spellcheck suggestions */
  skillTaxonomy?: SkillTaxonomyItem[];
  compact?: boolean;
}

interface CropRect {
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
}

const OCR_LANGUAGES = [
  { value: "vie", label: "Tiếng Việt", short: "Việt" },
  { value: "chi_sim", label: "Tiếng Trung", short: "Trung" },
  { value: "chi_sim_vert", label: "Trung (Dọc)", short: "Trung Dọc" },
];

export const OCR_TRANSFER_STORAGE_KEY = "sgs_ocr_prefill_v1";

/**
 * Tesseract inserts spaces between adjacent CJK characters (e.g. "出 牌 阶 段").
 * This cleans up CJK spacing while preserving line breaks and Latin words.
 */
function cleanOcrTextForLanguage(text: string, lang: string): string {
  let out = text.replace(/\r\n/g, "\n").trim();
  if (lang.startsWith("chi_")) {
    // Remove spaces between CJK characters & CJK punctuation
    const cjk = "[\\u4e00-\\u9fff\\u3000-\\u303f\\uff00-\\uffef【】《》（），。、：；！？]";
    const re = new RegExp(`(${cjk})[ \\t]+(?=${cjk})`, "g");
    out = out.replace(re, "$1").replace(re, "$1");
  }
  return out;
}

export function OcrStudio({
  initialImageUrl,
  onApplyParsed,
  skillTaxonomy,
  compact = false,
}: OcrStudioProps) {
  const router = useRouter();
  const [imageSrc, setImageSrc] = useState<string | null>(
    initialImageUrl ?? null
  );
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [lang, setLang] = useState("vie");

  // Preprocessing controls
  const [rotation, setRotation] = useState(0);
  const [grayscale, setGrayscale] = useState(true);
  const [contrast, setContrast] = useState(150);
  const [useThreshold, setUseThreshold] = useState(false);
  const [threshold, setThreshold] = useState(145);
  const [invert, setInvert] = useState(false);
  const [upscale2x, setUpscale2x] = useState(true);

  // Interactive crop box (normalized 0..1 relative to displayed image)
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const imgContainerRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const rawTextareaRef = useRef<HTMLTextAreaElement>(null);
  const translatedTextareaRef = useRef<HTMLTextAreaElement>(null);

  // OCR state
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState("");
  const [engineMode, setEngineMode] = useState<"auto" | "browser">("auto");
  const [pythonOnline, setPythonOnline] = useState<boolean | null>(null);
  const [lastUsedEngine, setLastUsedEngine] = useState<
    "python-vietocr" | "browser-tesseract" | null
  >(null);
  const [rawText, setRawText] = useState("");
  const [debouncedRawText, setDebouncedRawText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [debouncedTranslatedText, setDebouncedTranslatedText] = useState("");
  const skipRawSpellDebounceRef = useRef(false);
  const skipTranslatedSpellDebounceRef = useRef(false);
  const [translating, setTranslating] = useState(false);
  const [parsed, setParsed] = useState<ParsedOcrResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ocr/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setPythonOnline(Boolean(d.online));
      })
      .catch(() => setPythonOnline(false));
  }, []);

  // Debounced Vietnamese spell-check for rawText & translatedText (zero scan overhead)
  useEffect(() => {
    if (skipRawSpellDebounceRef.current) {
      skipRawSpellDebounceRef.current = false;
      setDebouncedRawText(rawText);
      return;
    }
    const timer = window.setTimeout(() => setDebouncedRawText(rawText), 280);
    return () => window.clearTimeout(timer);
  }, [rawText]);

  useEffect(() => {
    if (skipTranslatedSpellDebounceRef.current) {
      skipTranslatedSpellDebounceRef.current = false;
      setDebouncedTranslatedText(translatedText);
      return;
    }
    const timer = window.setTimeout(
      () => setDebouncedTranslatedText(translatedText),
      280
    );
    return () => window.clearTimeout(timer);
  }, [translatedText]);

  const rawSpell = useMemo(() => {
    if (lang !== "vie" || debouncedRawText.trim().length < 3) return null;
    return checkSkillText(debouncedRawText, "description", { skillTaxonomy });
  }, [lang, debouncedRawText, skillTaxonomy]);

  const translatedSpell = useMemo(() => {
    if (debouncedTranslatedText.trim().length < 3) return null;
    return checkSkillText(debouncedTranslatedText, "description", {
      skillTaxonomy,
    });
  }, [debouncedTranslatedText, skillTaxonomy]);

  const focusIssueInTextarea = (
    ref: React.RefObject<HTMLTextAreaElement | null>,
    issue: SpellIssue
  ) => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    try {
      el.setSelectionRange(issue.start, issue.end);
    } catch {
      // Ignore if range out of bounds
    }
  };

  const handleApplyRawSingleFix = (issue: SpellIssue) => {
    skipRawSpellDebounceRef.current = true;
    const next = applySingleSpellFix(rawText, issue);
    setRawText(next);
    if (!translatedText.trim()) setParsed(parseSanguoshaOcrText(next));
  };

  const handleApplyRawAllFixes = () => {
    skipRawSpellDebounceRef.current = true;
    const next = applyAllSpellFixes(rawText, 0, "description", {
      skillTaxonomy,
    }).text;
    setRawText(next);
    if (!translatedText.trim()) setParsed(parseSanguoshaOcrText(next));
  };

  const handleApplyTranslatedSingleFix = (issue: SpellIssue) => {
    skipTranslatedSpellDebounceRef.current = true;
    const next = applySingleSpellFix(translatedText, issue);
    setTranslatedText(next);
    setParsed(parseSanguoshaOcrText(next));
  };

  const handleApplyTranslatedAllFixes = () => {
    skipTranslatedSpellDebounceRef.current = true;
    const next = applyAllSpellFixes(translatedText, 0, "description", {
      skillTaxonomy,
    }).text;
    setTranslatedText(next);
    setParsed(parseSanguoshaOcrText(next));
  };

  useEffect(() => {
    if (initialImageUrl) {
      setImageSrc(initialImageUrl);
    }
  }, [initialImageUrl]);

  // Load image into HTMLImageElement with CORS support
  useEffect(() => {
    if (!imageSrc) {
      setLoadedImage(null);
      return;
    }
    setError(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      setLoadedImage(img);
      setCrop(null);
    };
    img.onerror = () => {
      setError(
        "Không thể tải ảnh này vào Canvas (có thể do giới hạn CORS của nguồn ảnh ngoài). Hãy tải ảnh về máy rồi kéo thả hoặc dán Ctrl+V."
      );
      setLoadedImage(null);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Global Ctrl+V clipboard paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const file = items[i].getAsFile();
          if (file) {
            const url = URL.createObjectURL(file);
            setImageSrc(url);
            e.preventDefault();
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  // Render preprocessed crop onto preview canvas
  const renderProcessedCanvas = useCallback(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !loadedImage) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const srcW = loadedImage.naturalWidth;
    const srcH = loadedImage.naturalHeight;

    const sx = crop ? Math.round(crop.x * srcW) : 0;
    const sy = crop ? Math.round(crop.y * srcH) : 0;
    const sw = crop ? Math.max(10, Math.round(crop.w * srcW)) : srcW;
    const sh = crop ? Math.max(10, Math.round(crop.h * srcH)) : srcH;

    const scale = upscale2x && Math.max(sw, sh) < 1600 ? 2 : 1;
    const outW = Math.round(sw * scale);
    const outH = Math.round(sh * scale);

    const isRotated90 = rotation === 90 || rotation === 270;
    canvas.width = isRotated90 ? outH : outW;
    canvas.height = isRotated90 ? outW : outH;

    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(
      loadedImage,
      sx,
      sy,
      sw,
      sh,
      -outW / 2,
      -outH / 2,
      outW,
      outH
    );
    ctx.restore();

    if (grayscale || contrast !== 100 || useThreshold || invert) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const contrastFactor = contrast / 100;

      for (let i = 0; i < data.length; i += 4) {
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];

        if (grayscale || useThreshold) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = g = b = lum;
        }

        if (contrast !== 100) {
          r = Math.min(255, Math.max(0, (r - 128) * contrastFactor + 128));
          g = Math.min(255, Math.max(0, (g - 128) * contrastFactor + 128));
          b = Math.min(255, Math.max(0, (b - 128) * contrastFactor + 128));
        }

        if (invert) {
          r = 255 - r;
          g = 255 - g;
          b = 255 - b;
        }

        if (useThreshold) {
          const bin = r >= threshold ? 255 : 0;
          r = g = b = bin;
        }

        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }

      ctx.putImageData(imageData, 0, 0);
    }
  }, [
    loadedImage,
    crop,
    rotation,
    grayscale,
    contrast,
    useThreshold,
    threshold,
    invert,
    upscale2x,
  ]);

  useEffect(() => {
    renderProcessedCanvas();
  }, [renderProcessedCanvas]);

  const handleFileChange = (file?: File | null) => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setImageSrc(url);
  };

  const applySanguoshaSkillPreset = () => {
    setGrayscale(true);
    setContrast(170);
    setUseThreshold(true);
    setThreshold(140);
    setInvert(false);
    setUpscale2x(true);
  };

  // Crop mouse handlers
  const getRelativePoint = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = imgContainerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!loadedImage) return;
    const pt = getRelativePoint(e);
    dragStartRef.current = pt;
    setDragging(true);
    setCrop({ x: pt.x, y: pt.y, w: 0.01, h: 0.01 });
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const pt = getRelativePoint(e);
    const start = dragStartRef.current;
    const x = Math.min(start.x, pt.x);
    const y = Math.min(start.y, pt.y);
    const w = Math.abs(pt.x - start.x);
    const h = Math.abs(pt.y - start.y);
    setCrop({ x, y, w, h });
  };

  const handlePointerUp = () => {
    setDragging(false);
    if (crop && (crop.w < 0.02 || crop.h < 0.02)) {
      setCrop(null);
    }
  };

  // Build a crisp JPEG (~200KB) cropped/rotated color blob for Python VietOCR + 4-suit detector
  const renderColorCropBlob = async (): Promise<Blob | null> => {
    if (!loadedImage) return null;
    const natW = loadedImage.naturalWidth;
    const natH = loadedImage.naturalHeight;
    const sx = crop ? Math.round(crop.x * natW) : 0;
    const sy = crop ? Math.round(crop.y * natH) : 0;
    const sw = crop ? Math.max(10, Math.round(crop.w * natW)) : natW;
    const sh = crop ? Math.max(10, Math.round(crop.h * natH)) : natH;

    const maxEdge = 1500;
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const outW = Math.max(16, Math.round(sw * scale));
    const outH = Math.max(16, Math.round(sh * scale));

    const c = document.createElement("canvas");
    const isRightAngle = rotation % 180 !== 0;
    c.width = isRightAngle ? outH : outW;
    c.height = isRightAngle ? outW : outH;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(
      loadedImage,
      sx,
      sy,
      sw,
      sh,
      -outW / 2,
      -outH / 2,
      outW,
      outH
    );
    ctx.restore();

    return await new Promise<Blob | null>((resolve) =>
      c.toBlob((blob) => resolve(blob), "image/jpeg", 0.92)
    );
  };

  const runOcr = async () => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !loadedImage) return;

    setRunning(true);
    setError(null);
    setTranslatedText("");
    setLastUsedEngine(null);
    setProgress(10);

    try {
      // 1. Try Self-Hosted Python OCR (VietOCR + PaddleOCR) when in Auto mode
      if (engineMode === "auto") {
        setStatusMsg("Đang quét bằng Python OCR (VietOCR + PaddleOCR)...");
        setProgress(35);
        try {
          const colorBlob = await renderColorCropBlob();
          if (colorBlob) {
            const fd = new FormData();
            fd.append("file", colorBlob, "crop.jpg");
            fd.append("lang", lang);
            fd.append("detect_suits", "true");

            const res = await fetch("/api/ocr/scan", {
              method: "POST",
              body: fd,
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.ok) {
              const cleaned = cleanOcrTextForLanguage(data.text || "", lang);
              setRawText(cleaned);
              setParsed(parseSanguoshaOcrText(cleaned));
              setLastUsedEngine("python-vietocr");
              setPythonOnline(true);
              setProgress(100);
              setStatusMsg(
                `Hoàn tất bằng VietOCR + PaddleOCR (${
                  data.durationMs ? `${(data.durationMs / 1000).toFixed(1)}s` : "xong"
                })!`
              );
              return;
            }
          }
        } catch {
          // Fall through cleanly to browser Tesseract
        }
        setStatusMsg(
          "Python OCR chưa sẵn sàng — tự chuyển sang OCR trình duyệt (Tesseract)..."
        );
      } else {
        setStatusMsg(
          `Đang tải gói ngôn ngữ "${lang}" (lần đầu tải ~10-20MB, sau đó lưu cache)...`
        );
      }

      // 2. Free 0-Quota Browser Tesseract.js Fallback
      const { createWorker, PSM } = await import("tesseract.js");
      const worker = await createWorker(lang, 1, {
        logger: (m) => {
          if (m.status === "recognizing text") {
            setStatusMsg("Đang nhận diện văn bản trên thẻ bài (Tesseract)...");
            setProgress(Math.round(m.progress * 100));
          } else if (m.status) {
            setStatusMsg(`Đang chuẩn bị (${m.status})...`);
          }
        },
      });

      if (lang.endsWith("_vert")) {
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SINGLE_BLOCK_VERT_TEXT,
        });
      } else if (crop) {
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        });
      }

      const dataUrl = canvas.toDataURL("image/png");
      const {
        data: { text },
      } = await worker.recognize(dataUrl);

      await worker.terminate();

      const cleaned = cleanOcrTextForLanguage(text, lang);
      setRawText(cleaned);
      setParsed(parseSanguoshaOcrText(cleaned));
      setLastUsedEngine("browser-tesseract");
      setProgress(100);
      setStatusMsg("Hoàn tất nhận diện (Tesseract trình duyệt)!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể chạy OCR trên trình duyệt."
      );
    } finally {
      setRunning(false);
    }
  };

  const handleTranslateToVi = async () => {
    if (!rawText.trim()) return;
    setTranslating(true);
    setError(null);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: rawText, source: "zh-CN", target: "vi" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Dịch thất bại.");
      setTranslatedText(data.translated || "");
      if (data.translated) {
        setParsed(parseSanguoshaOcrText(data.translated));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dịch thất bại.");
    } finally {
      setTranslating(false);
    }
  };

  const handleReparse = () => {
    const source = translatedText.trim() || rawText;
    setParsed(parseSanguoshaOcrText(source));
  };

  const handleCopy = async (textToCopy: string) => {
    if (!textToCopy) return;
    await navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateCardFromOcr = () => {
    const source = translatedText.trim() || rawText;
    const data = parsed ?? parseSanguoshaOcrText(source);
    window.sessionStorage.setItem(
      OCR_TRANSFER_STORAGE_KEY,
      JSON.stringify(data)
    );
    router.push("/cards/new?fromOcr=1");
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Upload + Prominent Language Selector Pills + Scan CTA */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 cursor-pointer">
              <Upload className="h-4 w-4" />
              Tải ảnh lên
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </label>

            <span className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-2 text-xs text-[var(--text-secondary)]">
              <ClipboardPaste className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              Hoặc dán{" "}
              <kbd className="font-mono font-semibold text-[var(--text-primary)]">
                Ctrl+V
              </kbd>
            </span>
          </div>

          <button
            type="button"
            disabled={!loadedImage || running}
            onClick={runOcr}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ScanText className="h-4 w-4" />
            )}
            {running ? `Đang quét (${progress}%)` : "Quét OCR ngay"}
          </button>
        </div>

        {/* Language Selector Pills + Engine Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t gold-border">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)] mr-1">
              Ngôn ngữ trên ảnh:
            </span>
            {OCR_LANGUAGES.map((l) => {
              const active = lang === l.value;
              return (
                <button
                  key={l.value}
                  type="button"
                  onClick={() => setLang(l.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] shadow-sm"
                      : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  {l.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-0.5 text-xs"
              title="VietOCR Pro chạy trên server Python (tự fallback về Tesseract trình duyệt nếu server ngủ/chưa cài)"
            >
              <button
                type="button"
                onClick={() => setEngineMode("auto")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  engineMode === "auto"
                    ? "bg-emerald-500 text-neutral-950"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Cpu className="h-3 w-3" />
                VietOCR Pro
                {pythonOnline === true && (
                  <span className="h-1.5 w-1.5 rounded-full bg-neutral-950" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setEngineMode("browser")}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  engineMode === "browser"
                    ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Trình duyệt
              </button>
            </div>

            {lastUsedEngine && (
              <span
                className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                  lastUsedEngine === "python-vietocr"
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "gold-border text-[var(--text-secondary)]"
                }`}
              >
                {lastUsedEngine === "python-vietocr"
                  ? "Đã quét: VietOCR + PaddleOCR"
                  : "Đã quét: Tesseract trình duyệt"}
              </span>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Main Split Workspace */}
      <div
        className={`grid grid-cols-1 gap-5 ${
          compact ? "lg:grid-cols-2" : "lg:grid-cols-12"
        }`}
      >
        {/* Left: Image Crop & Preprocessing */}
        <div className={`space-y-4 ${compact ? "" : "lg:col-span-6"}`}>
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                <Crop className="h-3.5 w-3.5" />
                1. Chọn vùng chữ cần quét (kéo chuột trên ảnh)
              </span>
              <div className="flex items-center gap-1.5">
                {crop && (
                  <button
                    type="button"
                    onClick={() => setCrop(null)}
                    className="rounded border gold-border px-2 py-1 text-xs hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    Toàn ảnh
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  disabled={!loadedImage}
                  className="inline-flex items-center gap-1 rounded border gold-border px-2 py-1 text-xs hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                  title="Xoay 90° (hữu ích cho tên tướng viết dọc)"
                >
                  <RotateCw className="h-3 w-3" />
                  Xoay {rotation}°
                </button>
              </div>
            </div>

            {!imageSrc ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileChange(e.dataTransfer.files?.[0]);
                }}
                className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border-2 border-dashed gold-border bg-[var(--bg-canvas)] p-6 text-center"
              >
                <ScanText className="h-10 w-10 text-[var(--accent-gold)] opacity-70" />
                <p className="mt-3 text-sm font-medium">
                  Kéo thả ảnh lá bài vào đây, chọn tệp hoặc nhấn Ctrl+V
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Chọn đúng ngôn ngữ trên ảnh (Tiếng Việt / Tiếng Trung) ở thanh trên.
                </p>
              </div>
            ) : (
              <div
                ref={imgContainerRef}
                onMouseDown={handlePointerDown}
                onMouseMove={handlePointerMove}
                onMouseUp={handlePointerUp}
                onMouseLeave={handlePointerUp}
                className="relative mx-auto max-h-[460px] w-fit select-none overflow-hidden rounded-xl border gold-border cursor-crosshair bg-black/20"
              >
                <img
                  src={imageSrc}
                  alt="Ảnh thẻ bài nguồn"
                  draggable={false}
                  className="block max-h-[460px] w-auto object-contain"
                />
                {crop && (
                  <div
                    className="pointer-events-none absolute border-2 border-amber-400 bg-amber-400/15 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.w * 100}%`,
                      height: `${crop.h * 100}%`,
                    }}
                  />
                )}
              </div>
            )}
          </div>

          {/* Preprocessing Filter Controls */}
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                <Sliders className="h-3.5 w-3.5" />
                2. Bộ lọc tăng độ nét chữ (Canvas)
              </span>
              <button
                type="button"
                onClick={applySanguoshaSkillPreset}
                className="rounded-lg border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-gold)] hover:opacity-90 cursor-pointer"
              >
                Preset: Khung Skill TQS
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={grayscale}
                  onChange={(e) => setGrayscale(e.target.checked)}
                />
                Đen trắng
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useThreshold}
                  onChange={(e) => setUseThreshold(e.target.checked)}
                />
                Lọc nền (Threshold)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invert}
                  onChange={(e) => setInvert(e.target.checked)}
                />
                Đảo màu (Chữ sáng)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={upscale2x}
                  onChange={(e) => setUpscale2x(e.target.checked)}
                />
                Phóng to 2x
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[var(--text-secondary)]">Tương phản</span>
                  <span className="font-mono">{contrast}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={260}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-[var(--accent-gold)]"
                />
              </div>
              {useThreshold && (
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[var(--text-secondary)]">Ngưỡng lọc nền</span>
                    <span className="font-mono">{threshold}</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={230}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-[var(--accent-gold)]"
                  />
                </div>
              )}
            </div>

            {/* Live Processed Canvas Preview */}
            {loadedImage && (
              <div className="pt-2 border-t gold-border">
                <p className="mb-1.5 text-xs text-[var(--text-secondary)]">
                  Ảnh sau tiền xử lý gửi vào OCR (bấm &ldquo;Preset: Khung Skill TQS&rdquo; để khử nền giấy vàng cực nét):
                </p>
                <div className="max-h-48 overflow-auto rounded-lg border gold-border bg-white p-2">
                  <canvas
                    ref={previewCanvasRef}
                    className="mx-auto max-h-44 w-auto object-contain"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: OCR Text Output, CN->VN Translate & Parsed Structured Fields */}
        <div className={`space-y-4 ${compact ? "" : "lg:col-span-6"}`}>
          {running && (
            <div className="surface-card rounded-xl p-4 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--accent-gold)] font-medium">
                  {statusMsg}
                </span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  className="h-full bg-[var(--accent-gold)] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Raw Text Output */}
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                3. Văn bản nhận diện
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTranslateToVi}
                  disabled={!rawText.trim() || translating}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/20 disabled:opacity-40 cursor-pointer"
                >
                  {translating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Languages className="h-3.5 w-3.5" />
                  )}
                  Dịch Trung → Việt
                </button>
                <button
                  type="button"
                  onClick={handleReparse}
                  disabled={!rawText.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1 text-xs hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  Tách lại Skill
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(rawText)}
                  disabled={!rawText.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1 text-xs hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Đã copy" : "Copy"}
                </button>
              </div>
            </div>

            <textarea
              ref={rawTextareaRef}
              rows={6}
              lang={lang === "vie" ? "vi" : undefined}
              spellCheck={lang === "vie"}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Kết quả OCR sẽ hiển thị tại đây..."
              className="w-full rounded-xl border gold-border bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed focus:border-[var(--accent-gold)] focus:outline-none"
            />

            {/* Live Vietnamese Spell-Check Suggestions (same as Card Editor, 0 scan overhead) */}
            {rawSpell && (
              <SpellCheckSuggestionsBar
                spell={rawSpell}
                onApplySingleFix={handleApplyRawSingleFix}
                onApplyAllFixes={handleApplyRawAllFixes}
                onFocusIssue={(issue) =>
                  focusIssueInTextarea(rawTextareaRef, issue)
                }
              />
            )}

            {/* Optional Translated Vietnamese box */}
            {translatedText && (
              <div className="space-y-2 pt-2 border-t gold-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-sky-400">
                    Bản dịch tiếng Việt (có thể sửa tay rồi bấm &ldquo;Tách lại Skill&rdquo;)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(translatedText)}
                    className="text-xs text-sky-400 hover:underline cursor-pointer"
                  >
                    Copy bản dịch
                  </button>
                </div>
                <textarea
                  ref={translatedTextareaRef}
                  rows={5}
                  lang="vi"
                  spellCheck
                  value={translatedText}
                  onChange={(e) => setTranslatedText(e.target.value)}
                  className="w-full rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-sm leading-relaxed focus:border-sky-400 focus:outline-none"
                />
                {translatedSpell && (
                  <SpellCheckSuggestionsBar
                    spell={translatedSpell}
                    onApplySingleFix={handleApplyTranslatedSingleFix}
                    onApplyAllFixes={handleApplyTranslatedAllFixes}
                    onFocusIssue={(issue) =>
                      focusIssueInTextarea(translatedTextareaRef, issue)
                    }
                  />
                )}
              </div>
            )}
          </div>

          {/* Parsed Structured Preview */}
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                <Sparkles className="h-3.5 w-3.5" />
                4. Bóc tách tự động sang cấu trúc lá bài
              </span>
            </div>

            {!parsed ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Quét ảnh hoặc dán văn bản ở trên rồi nhấn &ldquo;Tách lại Skill&rdquo; để xem trước dữ liệu có cấu trúc.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg surface-elevated p-2.5">
                    <span className="text-[var(--text-secondary)] block">
                      Tên tướng phát hiện
                    </span>
                    <strong className="text-sm">
                      {parsed.name || "(Chưa rõ)"}
                    </strong>
                  </div>
                  <div className="rounded-lg surface-elevated p-2.5">
                    <span className="text-[var(--text-secondary)] block">
                      Xưng hào / Máu
                    </span>
                    <strong className="text-sm">
                      {parsed.title || "—"} {parsed.hp ? `• ${parsed.hp} máu` : ""}
                    </strong>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Kỹ năng tách được ({parsed.skills.length}):
                  </span>
                  {parsed.skills.map((sk) => (
                    <div
                      key={sk.id}
                      className="rounded-xl border gold-border bg-[var(--bg-canvas)] p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[var(--accent-gold)]">
                          【{sk.name}】
                        </span>
                        {sk.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-xs font-medium text-[var(--accent-gold)]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <p className="text-[var(--text-secondary)] leading-relaxed">
                        {sk.description}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex flex-wrap gap-2">
                  {onApplyParsed ? (
                    <button
                      type="button"
                      onClick={() => onApplyParsed(parsed)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 cursor-pointer"
                    >
                      <Check className="h-4 w-4" />
                      Áp dụng vào Form lá bài
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCreateCardFromOcr}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 cursor-pointer"
                    >
                      <PlusCircle className="h-4 w-4" />
                      Tạo lá bài mới từ kết quả này
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
