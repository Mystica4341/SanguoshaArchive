"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ImagePlus,
  Loader2,
  Sparkles,
  Star,
  Target,
  Trash2,
  Wand2,
  X,
  Zap,
  ZoomIn,
} from "lucide-react";
import type { CardImage } from "@/types/database";
import type { AutoOcrQuality } from "@/lib/card-auto-ocr";
import { CardArtworkFrame } from "../CardArtworkFrame";
import { ImageZoomLightbox } from "../ImageZoomLightbox";

const IMAGE_ISSUE_QUICK_NOTES = [
  "Ảnh sai máu",
  "Sai chữ / kỹ năng",
  "Ảnh mờ / vỡ nét",
  "Sai thế lực / khung",
  "Sai mã thẻ / STT",
];

interface CardImagesSectionProps {
  cardName?: string;
  isProposalMode?: boolean;
  imageNotes?: Record<string, string>;
  onChangeImageNote?: (imageId: string, note: string) => void;
  images: CardImage[];
  setImages: React.Dispatch<React.SetStateAction<CardImage[]>>;
  uploadingImg: boolean;
  uploadProgressText: string;
  manualImgUrl: string;
  setManualImgUrl: (v: string) => void;
  manualImgLabel: string;
  setManualImgLabel: (v: string) => void;
  keepOriginalUpload: boolean;
  setKeepOriginalUpload: (v: boolean) => void;
  autoFillOnUpload: boolean;
  setAutoFillOnUpload: (v: boolean) => void;
  aiSpellFixOnOcr: boolean;
  setAiSpellFixOnOcr: (v: boolean) => void;
  autoOcrLang: "vie" | "chi_sim";
  setAutoOcrLang: (v: "vie" | "chi_sim") => void;
  autoOcrQuality: AutoOcrQuality;
  setAutoOcrQuality: (v: AutoOcrQuality) => void;
  autoScanning: boolean;
  autoScanStep: string;
  autoScanPercent: number;
  autoFillNotice: string | null;
  setAutoFillNotice: (v: string | null) => void;
  onUploadFiles: (files?: FileList | File[] | null) => void;
  onAddImageUrl: () => void;
  onSetPrimaryImage: (id: string) => void;
  onRemoveImage: (id: string) => void;
  onRunAutoFillForImage: (img: CardImage) => void;
}

export function CardImagesSection({
  cardName = "Ảnh lá bài",
  isProposalMode = false,
  imageNotes = {},
  onChangeImageNote,
  images,
  setImages,
  uploadingImg,
  uploadProgressText,
  manualImgUrl,
  setManualImgUrl,
  manualImgLabel,
  setManualImgLabel,
  keepOriginalUpload,
  setKeepOriginalUpload,
  autoFillOnUpload,
  setAutoFillOnUpload,
  aiSpellFixOnOcr,
  setAiSpellFixOnOcr,
  autoOcrLang,
  setAutoOcrLang,
  autoOcrQuality,
  setAutoOcrQuality,
  autoScanning,
  autoScanStep,
  autoScanPercent,
  autoFillNotice,
  setAutoFillNotice,
  onUploadFiles,
  onAddImageUrl,
  onSetPrimaryImage,
  onRemoveImage,
  onRunAutoFillForImage,
}: CardImagesSectionProps) {
  const [isDraggingImg, setIsDraggingImg] = useState(false);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);

  const appendQuickNote = (imageId: string, chip: string) => {
    if (!onChangeImageNote) return;
    const current = (imageNotes[imageId] ?? "").trim();
    if (!current) {
      onChangeImageNote(imageId, chip);
      return;
    }
    if (current.toLowerCase().includes(chip.toLowerCase())) return;
    onChangeImageNote(imageId, `${current}; ${chip}`);
  };

  const handleDropImages = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImg(false);
    if (uploadingImg) return;
    onUploadFiles(e.dataTransfer.files);
  };

  const handlePasteImages = (e: React.ClipboardEvent<HTMLElement>) => {
    if (uploadingImg) return;
    const files: File[] = [];
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      onUploadFiles(files);
    }
  };

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            1. Ảnh lá bài
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Kéo thả ảnh thẻ vào đây để lưu tạm — ở chế độ tạo mới, hệ thống sẽ tự động đọc Mã thẻ, Thế lực, Máu (gồm 2 mode Chủ/Phó nếu có -½ Âm Dương Ngư), Xưng hào, Tên tướng, Châu Liên và Kỹ năng!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setAutoOcrLang("vie")}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                autoOcrLang === "vie"
                  ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Việt hóa
            </button>
            <button
              type="button"
              onClick={() => setAutoOcrLang("chi_sim")}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                autoOcrLang === "chi_sim"
                  ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Trung (Giản)
            </button>
          </div>

          {autoOcrLang === "vie" && (
            <div
              className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-0.5 text-[11px]"
              title="Chọn giữa độ chính xác dấu tiếng Việt cao nhất (mặc định) hoặc quét siêu nhanh khi nhập nhiều lá"
            >
              <button
                type="button"
                onClick={() => setAutoOcrQuality("best")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  autoOcrQuality === "best"
                    ? "bg-emerald-500 text-neutral-950"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
                title="Dùng bộ mô hình 4.0.0_best (đọc dấu tiếng Việt chuẩn nhất, tự giữ worker nóng để lá sau quét nhanh)"
              >
                <Target className="h-3 w-3" />
                Chính xác
              </button>
              <button
                type="button"
                onClick={() => setAutoOcrQuality("fast")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  autoOcrQuality === "fast"
                    ? "diy-solid"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
                title="Chế độ quét nhanh (~2-3 giây/lá, phù hợp khi nhập số lượng lớn)"
              >
                <Zap className="h-3 w-3" />
                Nhanh
              </button>
            </div>
          )}

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoFillOnUpload}
              onChange={(e) => setAutoFillOnUpload(e.target.checked)}
            />
            <Sparkles className="h-3 w-3" />
            Tự điền khi thả ảnh
          </label>

          {autoOcrLang === "vie" && (
            <label
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-300 cursor-pointer select-none"
              title="Tự động chạy AI sửa lỗi chính tả theo ngữ cảnh (bmd1905/vietnamese-correction-v2) sau khi quét OCR tiếng Việt. Bỏ tick nếu muốn quét nhanh hơn ~2-4 giây."
            >
              <input
                type="checkbox"
                checked={aiSpellFixOnOcr}
                onChange={(e) => setAiSpellFixOnOcr(e.target.checked)}
              />
              <Wand2 className="h-3 w-3" />
              Sửa chính tả AI
            </label>
          )}

          <label
            className="inline-flex items-center gap-1.5 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer select-none"
            title="Mặc định tối ưu WebP 92% (tối đa 1600px) giúp upload nhanh hơn 5-8x mà vẫn sắc nét. Tick ô này để giữ nguyên file gốc 100%."
          >
            <input
              type="checkbox"
              checked={keepOriginalUpload}
              onChange={(e) => setKeepOriginalUpload(e.target.checked)}
            />
            Giữ ảnh gốc 100%
          </label>
        </div>
      </div>

      {/* Quick label selector */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[var(--text-secondary)]">
          Nhãn cho ảnh tải lên:
        </span>
        <input
          type="text"
          value={manualImgLabel}
          onChange={(e) => setManualImgLabel(e.target.value)}
          placeholder="vd: Bản Việt hóa / Gốc TQ"
          className="w-44 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
        />
        {["Bản Việt hóa", "Bản gốc Trung", "Skin", "Mặt sau"].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setManualImgLabel(preset)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              manualImgLabel === preset
                ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--accent-gold)]/40"
                : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {preset}
          </button>
        ))}
      </div>

      {/* Drag & Drop Upload Zone */}
      <label
        tabIndex={0}
        onDragEnter={(e) => {
          e.preventDefault();
          setIsDraggingImg(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDraggingImg) setIsDraggingImg(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDraggingImg(false);
        }}
        onDrop={handleDropImages}
        onPaste={handlePasteImages}
        className={`group flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent-gold)]/40 ${
          isDraggingImg
            ? "border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] scale-[1.005]"
            : "gold-border bg-[var(--bg-canvas)] hover:border-[var(--accent-gold)]/70 hover:bg-[var(--accent-gold-soft)]/30"
        } ${uploadingImg ? "pointer-events-none opacity-75" : ""}`}
      >
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={uploadingImg}
          className="hidden"
          onChange={(e) => {
            onUploadFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {uploadingImg ? (
          <>
            <Loader2 className="h-9 w-9 animate-spin text-[var(--accent-gold)]" />
            <p className="mt-3 text-sm font-semibold text-[var(--accent-gold)]">
              {uploadProgressText || "Đang đẩy ảnh lên Cloudinary..."}
            </p>
          </>
        ) : (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] group-hover:scale-105 transition-transform">
              <ImagePlus className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold">
              {isDraggingImg
                ? "Thả ảnh vào đây để tải lên Cloudinary & Tự động điền"
                : "Kéo & thả ảnh thẻ bài vào đây, hoặc bấm để chọn tệp"}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Hỗ trợ nhiều ảnh (PNG, JPG, WebP ≤ 10MB) • Hoặc bấm vào ô này rồi dán{" "}
              <kbd className="rounded border gold-border px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                Ctrl+V
              </kbd>
            </p>
          </>
        )}
      </label>

      {/* Live Smart Auto-Fill OCR Progress */}
      {autoScanning && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {autoScanStep}
            </span>
            <span className="font-mono text-emerald-300">{autoScanPercent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/30">
            <div
              className="h-full bg-emerald-400 transition-all duration-200"
              style={{ width: `${autoScanPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Auto-Fill Result Summary Notice */}
      {autoFillNotice && !autoScanning && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          <div className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>{autoFillNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setAutoFillNotice(null)}
            className="text-emerald-400 hover:text-emerald-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Optional Direct URL Input */}
      <div className="flex gap-2">
        <input
          type="url"
          value={manualImgUrl}
          onChange={(e) => setManualImgUrl(e.target.value)}
          placeholder="Hoặc dán URL ảnh trực tiếp (https://...)"
          className="flex-1 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
        />
        <button
          type="button"
          onClick={onAddImageUrl}
          disabled={!manualImgUrl.trim()}
          className="rounded-lg border gold-border px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
        >
          Thêm URL
        </button>
      </div>

      {images.length > 0 && (
        <div
          className={`grid gap-3 pt-2 ${
            isProposalMode
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
          }`}
        >
          {images.map((img, idx) => {
            const noteVal = imageNotes[img.id] ?? "";
            return (
              <div
                key={img.id}
                className={`relative overflow-hidden rounded-xl border ${
                  noteVal.trim()
                    ? "border-rose-400/70 ring-2 ring-rose-500/25"
                    : img.is_primary
                    ? "border-[var(--accent-gold)] ring-2 ring-[var(--accent-gold)]/30"
                    : "gold-border"
                }`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setZoomIndex(idx)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setZoomIndex(idx);
                    }
                  }}
                  title="Bấm để phóng to & soi chi tiết ảnh này"
                  className="group relative block w-full cursor-zoom-in text-left focus:outline-none"
                >
                  <CardArtworkFrame
                    src={img.url}
                    alt={img.label}
                    targetWidth={480}
                    lazy
                  >
                    {img.url.startsWith("blob:") && (
                      <span
                        className="absolute left-1.5 top-1.5 z-10 rounded diy-solid px-1.5 py-0.5 text-[9px] font-bold uppercase shadow"
                        title="Ảnh chỉ lưu tạm trên trình duyệt, chỉ đẩy lên Cloudinary khi bạn bấm Lưu"
                      >
                        Chờ lưu
                      </span>
                    )}
                    <span className="pointer-events-none absolute right-1.5 top-1.5 z-10 inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <ZoomIn className="h-3 w-3 text-[#bb86fc]" />
                      Zoom
                    </span>
                  </CardArtworkFrame>
                </div>

                <div className="p-2 bg-[var(--bg-canvas)] space-y-1.5">
                  <input
                    type="text"
                    value={img.label}
                    onChange={(e) =>
                      setImages((prev) =>
                        prev.map((item) =>
                          item.id === img.id
                            ? { ...item, label: e.target.value }
                            : item
                        )
                      )
                    }
                    className="w-full rounded border gold-border bg-transparent px-1.5 py-0.5 text-[11px]"
                  />

                  {isProposalMode && onChangeImageNote && (
                    <div className="rounded-lg border border-rose-500/35 bg-rose-500/[0.06] p-2 space-y-1.5">
                      <label className="flex items-center gap-1 text-[10px] font-semibold text-rose-300">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        Ghi chú lỗi ảnh gửi Admin (tùy chọn):
                      </label>
                      <textarea
                        rows={2}
                        value={noteVal}
                        onChange={(e) =>
                          onChangeImageNote(img.id, e.target.value)
                        }
                        placeholder="vd: Ảnh này sai máu (trên ảnh 2 máu nhưng đúng là 1.5 máu)..."
                        className="w-full rounded-md border border-rose-500/30 bg-[var(--bg-surface)] px-2 py-1 text-[11px] focus:border-rose-400 focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-1">
                        {IMAGE_ISSUE_QUICK_NOTES.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => appendQuickNote(img.id, chip)}
                            className="rounded-full border border-rose-400/30 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/20 cursor-pointer transition-colors"
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={autoScanning}
                    onClick={() => onRunAutoFillForImage(img)}
                    className="w-full inline-flex items-center justify-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-1 text-[10px] font-semibold text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                    title="Chạy OCR tự động từ ảnh này để điền lại các ô trong form"
                  >
                    <Wand2 className="h-3 w-3" />
                    Quét &amp; tự điền form
                  </button>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onSetPrimaryImage(img.id)}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                        img.is_primary
                          ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                          : "border gold-border text-[var(--text-secondary)]"
                      }`}
                    >
                      <Star className="h-3 w-3" />
                      {img.is_primary ? "Ảnh chính" : "Đặt chính"}
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setZoomIndex(idx)}
                        className="text-[var(--text-secondary)] hover:text-[var(--accent-gold)] p-1 cursor-pointer"
                        title="Phóng to ảnh này"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveImage(img.id)}
                        className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                        title="Xóa ảnh"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ImageZoomLightbox
        open={zoomIndex !== null && images.length > 0}
        images={images.map((img) => ({
          id: img.id,
          url: img.url,
          label: img.label,
        }))}
        initialIndex={zoomIndex ?? 0}
        title={cardName}
        subtitle="Xem phóng to ảnh trực tiếp trong trình chỉnh sửa"
        onClose={() => setZoomIndex(null)}
      />
    </section>
  );
}
