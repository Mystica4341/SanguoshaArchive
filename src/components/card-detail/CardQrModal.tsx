"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  X,
} from "lucide-react";
import type { CardWithRelations } from "@/types/database";
import {
  formatCardCode,
  formatPackNumber,
  GAME_MODE_LABELS,
  getEffectiveGameMode,
} from "@/lib/utils";

interface CardQrModalProps {
  open: boolean;
  card: CardWithRelations;
  onClose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  fontTemplate: (size: number) => string
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = fontTemplate(size);
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minSize;
}

async function renderStyledQrCardDataUrl(
  card: CardWithRelations,
  cardUrl: string
): Promise<string> {
  const W = 1024;
  const H = 1280;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const primaryColor = card.faction?.color_hex || "#bb86fc";
  const secondaryColor = card.secondary_faction?.color_hex || null;

  // Outer card clip & background
  ctx.save();
  drawRoundedRect(ctx, 0, 0, W, H, 44);
  ctx.clip();

  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#1c1c24");
  bgGrad.addColorStop(1, "#121216");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft faction ambient glow at top
  const glowGrad = ctx.createRadialGradient(W / 2, 0, 40, W / 2, 120, 620);
  glowGrad.addColorStop(0, `${primaryColor}38`);
  glowGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, W, 640);

  // Top faction accent bar
  if (secondaryColor) {
    const barGrad = ctx.createLinearGradient(0, 0, W, 0);
    barGrad.addColorStop(0, primaryColor);
    barGrad.addColorStop(0.5, primaryColor);
    barGrad.addColorStop(0.5, secondaryColor);
    barGrad.addColorStop(1, secondaryColor);
    ctx.fillStyle = barGrad;
  } else {
    ctx.fillStyle = primaryColor;
  }
  ctx.fillRect(0, 0, W, 22);

  // Top badges row: Faction pill + Code/Pack pill
  const factionLabel = card.secondary_faction
    ? `${card.faction?.name ?? ""} / ${card.secondary_faction.name}`
    : card.faction?.name ?? "";
  const codeLabel =
    formatCardCode(card.card_code) ||
    (card.pack_number
      ? `#${formatPackNumber(card.pack_number)}`
      : card.pack?.name || "");
  const modeLabel = GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)];

  ctx.font = "700 24px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const pillY = 66;
  const pillH = 48;

  // Faction pill (left)
  const facText = factionLabel.trim();
  if (facText) {
    const facW = ctx.measureText(facText).width + 44;
    drawRoundedRect(ctx, 64, pillY, facW, pillH, 14);
    ctx.fillStyle = primaryColor;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(facText, 86, pillY + pillH / 2 + 1);
  }

  // Right pills (DIY + Code)
  let rightCursor = W - 64;
  if (codeLabel) {
    ctx.font = "700 23px ui-monospace, SFMono-Regular, Menlo, monospace";
    const codeW = ctx.measureText(codeLabel).width + 38;
    rightCursor -= codeW;
    drawRoundedRect(ctx, rightCursor, pillY, codeW, pillH, 14);
    ctx.fillStyle = "rgba(187, 134, 252, 0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(187, 134, 252, 0.48)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#d9b8ff";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(codeLabel, rightCursor + codeW / 2, pillY + pillH / 2 + 1);
    rightCursor -= 14;
  }

  if (card.is_diy) {
    ctx.font = "800 22px system-ui, -apple-system, 'Segoe UI', sans-serif";
    const diyW = ctx.measureText("DIY").width + 32;
    rightCursor -= diyW;
    drawRoundedRect(ctx, rightCursor, pillY, diyW, pillH, 14);
    ctx.fillStyle = "#03dac6";
    ctx.fill();
    ctx.fillStyle = "#081414";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText("DIY", rightCursor + diyW / 2, pillY + pillH / 2 + 1);
  }

  // General Name (centered)
  const nameText = card.name.trim();
  const nameSize = fitFontSize(
    ctx,
    nameText,
    W - 128,
    64,
    36,
    (s) => `700 ${s}px Georgia, 'Times New Roman', serif`
  );
  ctx.font = `700 ${nameSize}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = "#f5f5f7";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(nameText, W / 2, 184);

  // General Title
  if (card.title) {
    const titleSize = fitFontSize(
      ctx,
      card.title,
      W - 140,
      30,
      20,
      (s) => `500 ${s}px system-ui, -apple-system, 'Segoe UI', sans-serif`
    );
    ctx.font = `500 ${titleSize}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.fillStyle = "#bb86fc";
    ctx.fillText(card.title, W / 2, 240);
  }

  // White Rounded QR Box
  const boxSize = 720;
  const boxX = (W - boxSize) / 2;
  const boxY = 296;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 36);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  // Render crisp QR code onto temp canvas and center inside white box
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, cardUrl, {
    width: 656,
    margin: 2,
    errorCorrectionLevel: "H",
    color: {
      dark: "#111116",
      light: "#ffffff",
    },
  });
  ctx.drawImage(qrCanvas, boxX + 32, boxY + 32, 656, 656);

  // Pack + Mode subtitle
  const subParts = [card.pack?.name, modeLabel].filter(Boolean).join("  •  ");
  const subSize = fitFontSize(
    ctx,
    subParts,
    W - 128,
    28,
    18,
    (s) => `600 ${s}px system-ui, -apple-system, 'Segoe UI', sans-serif`
  );
  ctx.font = `600 ${subSize}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillStyle = "#e4e4ec";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(subParts, W / 2, 1084);

  // Divider line
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, 1134);
  ctx.lineTo(W - 140, 1134);
  ctx.stroke();

  // Caption + Clean Domain URL
  ctx.font = "500 22px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillStyle = "#9b9bab";
  ctx.fillText("Quét mã QR để mở nhanh trang chi tiết tướng", W / 2, 1176);

  const cleanDisplayUrl = cardUrl.replace(/^https?:\/\//, "");
  const urlSize = fitFontSize(
    ctx,
    cleanDisplayUrl,
    W - 128,
    22,
    15,
    (s) => `500 ${s}px ui-monospace, SFMono-Regular, Menlo, monospace`
  );
  ctx.font = `500 ${urlSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = "#03dac6";
  ctx.fillText(cleanDisplayUrl, W / 2, 1218);

  // Outer subtle border
  ctx.restore();
  drawRoundedRect(ctx, 2, 2, W - 4, H - 4, 44);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 4;
  ctx.stroke();

  return canvas.toDataURL("image/png");
}

function triggerPngDownload(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function CardQrModal({ open, card, onClose }: CardQrModalProps) {
  const [previewTab, setPreviewTab] = useState<"card" | "pure">("card");
  const [pureTransparent, setPureTransparent] = useState(false);
  const [styledDataUrl, setStyledDataUrl] = useState<string | null>(null);
  const [pureWhiteDataUrl, setPureWhiteDataUrl] = useState<string | null>(null);
  const [pureTransDataUrl, setPureTransDataUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const cardUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/cards/${card.slug}`
      : `/cards/${card.slug}`;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setGenerating(true);
    setError(null);

    const run = async () => {
      try {
        const [styled, pureWhite, pureTrans] = await Promise.all([
          renderStyledQrCardDataUrl(card, cardUrl),
          QRCode.toDataURL(cardUrl, {
            width: 1024,
            margin: 2,
            errorCorrectionLevel: "H",
            color: { dark: "#000000", light: "#ffffff" },
          }),
          QRCode.toDataURL(cardUrl, {
            width: 1024,
            margin: 2,
            errorCorrectionLevel: "H",
            color: { dark: "#000000", light: "#00000000" },
          }),
        ]);
        if (!cancelled) {
          setStyledDataUrl(styled);
          setPureWhiteDataUrl(pureWhite);
          setPureTransDataUrl(pureTrans);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Không thể tạo mã QR."
          );
        }
      } finally {
        if (!cancelled) setGenerating(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [open, card, cardUrl]);

  if (!open) return null;

  const activePureUrl = pureTransparent ? pureTransDataUrl : pureWhiteDataUrl;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(cardUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif-title text-lg font-bold flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[var(--accent-gold)]" />
              Xuất ảnh QR — {card.name}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Mã QR dẫn trực tiếp tới trang chi tiết lá bài (độ nét cao 1024px).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border gold-border p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Format Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border gold-border bg-[var(--bg-canvas)] p-1">
          <button
            type="button"
            onClick={() => setPreviewTab("card")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              previewTab === "card"
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Thẻ QR có tên tướng
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab("pure")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              previewTab === "pure"
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Mã QR thuần (1024px)
          </button>
        </div>

        {/* Pure QR background toggle */}
        {previewTab === "pure" && (
          <div className="flex items-center justify-between gap-2 rounded-xl border gold-border bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs">
            <span className="font-medium text-[var(--text-secondary)]">
              Nền mã QR thuần:
            </span>
            <div className="inline-flex items-center gap-1 rounded-lg border gold-border bg-[var(--bg-canvas)] p-0.5">
              <button
                type="button"
                onClick={() => setPureTransparent(false)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  !pureTransparent
                    ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Nền trắng
              </button>
              <button
                type="button"
                onClick={() => setPureTransparent(true)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  pureTransparent
                    ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Trong suốt (PNG)
              </button>
            </div>
          </div>
        )}

        {/* Preview Area */}
        <div className="flex items-center justify-center rounded-xl border gold-border bg-[var(--bg-canvas)] p-4">
          {generating ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-gold)]" />
              Đang render mã QR độ phân giải cao...
            </div>
          ) : error ? (
            <p className="py-10 text-xs text-red-400">{error}</p>
          ) : previewTab === "card" && styledDataUrl ? (
            <img
              src={styledDataUrl}
              alt={`Thẻ QR ${card.name}`}
              className="max-h-[360px] w-auto rounded-xl shadow-lg"
            />
          ) : activePureUrl ? (
            <div
              className="rounded-xl p-3 border gold-border"
              style={
                pureTransparent
                  ? {
                      backgroundImage:
                        "linear-gradient(45deg, #c8c8d0 25%, transparent 25%), linear-gradient(-45deg, #c8c8d0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #c8c8d0 75%), linear-gradient(-45deg, transparent 75%, #c8c8d0 75%)",
                      backgroundSize: "16px 16px",
                      backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                      backgroundColor: "#e6e6ec",
                    }
                  : { backgroundColor: "#ffffff" }
              }
            >
              <img
                src={activePureUrl}
                alt={`Mã QR thuần ${card.name}`}
                className="h-60 w-60 object-contain"
              />
            </div>
          ) : null}
        </div>

        {/* Canonical URL & Copy */}
        <div className="flex items-center gap-2 rounded-xl border gold-border bg-[var(--bg-canvas)] px-3 py-2">
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
          <span className="flex-1 truncate font-mono text-[11px] text-[var(--text-secondary)]">
            {cardUrl}
          </span>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border gold-border px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                <span className="text-emerald-400">Đã copy</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy link
              </>
            )}
          </button>
        </div>

        {/* Download Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={!styledDataUrl || generating}
            onClick={() =>
              styledDataUrl &&
              triggerPngDownload(styledDataUrl, `qr-card-${card.slug}.png`)
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-gold)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Tải thẻ QR (.png)
          </button>

          <button
            type="button"
            disabled={!activePureUrl || generating}
            onClick={() =>
              activePureUrl &&
              triggerPngDownload(
                activePureUrl,
                `qr-${pureTransparent ? "transparent" : "white"}-${card.slug}.png`
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border gold-border bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold hover:bg-[var(--accent-gold-soft)] hover:text-[var(--accent-gold)] disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Download className="h-4 w-4" />
            Tải QR thuần ({pureTransparent ? "Trong suốt" : "Nền trắng"})
          </button>
        </div>
      </div>
    </div>
  );
}
