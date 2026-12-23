"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Cloud,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Webhook,
  Wifi,
  XCircle,
} from "lucide-react";

interface AdminSettingsTabProps {
  webhookUrl: string;
  setWebhookUrl: (v: string) => void;
  ocrServiceUrl: string;
  setOcrServiceUrl: (v: string) => void;
  ocrHasSecret: boolean;
  setOcrHasSecret: (v: boolean) => void;
  ocrEnvFallbackUrl: string;
  onFlash: (type: "ok" | "err", text: string) => void;
}

export function AdminSettingsTab({
  webhookUrl,
  setWebhookUrl,
  ocrServiceUrl,
  setOcrServiceUrl,
  ocrHasSecret,
  setOcrHasSecret,
  ocrEnvFallbackUrl,
  onFlash,
}: AdminSettingsTabProps) {
  const [importing, setImporting] = useState(false);
  const [ocrSecretInput, setOcrSecretInput] = useState("");
  const [savingOcr, setSavingOcr] = useState(false);
  const [testingOcr, setTestingOcr] = useState(false);
  const [ocrHealth, setOcrHealth] = useState<{
    configured: boolean;
    online: boolean;
    engine?: string;
    model?: string;
    error?: string;
  } | null>(null);
  const [scanningOrphans, setScanningOrphans] = useState(false);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);
  const [maintContent, setMaintContent] = useState("");
  const [maintSource, setMaintSource] = useState<"db" | "local" | "empty">(
    "empty"
  );
  const [maintUpdatedAt, setMaintUpdatedAt] = useState<string | null>(null);
  const [maintLoading, setMaintLoading] = useState(true);
  const [maintSaving, setMaintSaving] = useState(false);
  const [maintOpen, setMaintOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/maintenance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setMaintContent(typeof data.content === "string" ? data.content : "");
        setMaintSource(data.source ?? "empty");
        setMaintUpdatedAt(data.updated_at ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setMaintLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveMaintenance = async (overrideContent?: string) => {
    const nextText = overrideContent ?? maintContent;
    setMaintSaving(true);
    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: nextText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu sổ tay bảo trì thất bại.");
      setMaintContent(nextText);
      setMaintSource("db");
      setMaintUpdatedAt(data.updated_at ?? new Date().toISOString());
      onFlash("ok", "Đã lưu MAINTENANCE.md lên DB (chỉ Admin xem & tải được)!");
    } catch (err) {
      onFlash(
        "err",
        err instanceof Error ? err.message : "Lưu sổ tay bảo trì thất bại."
      );
    } finally {
      setMaintSaving(false);
    }
  };

  const handleUploadMaintenanceFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      setMaintContent(text);
      await handleSaveMaintenance(text);
    } catch {
      onFlash("err", "Không đọc được tệp Markdown đã chọn.");
    }
  };
  const [orphanReport, setOrphanReport] = useState<{
    totalInFolder: number;
    referencedCount: number;
    orphanBytes: number;
    orphans: Array<{
      public_id: string;
      secure_url: string;
      bytes: number;
      created_at: string;
    }>;
  } | null>(null);

  const handleSaveOcrService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOcr(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ocr_service_url: ocrServiceUrl,
          ...(ocrSecretInput.trim()
            ? { ocr_service_secret: ocrSecretInput.trim() }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu cấu hình OCR thất bại.");
      if (ocrSecretInput.trim()) {
        setOcrHasSecret(true);
        setOcrSecretInput("");
      }
      onFlash(
        "ok",
        ocrServiceUrl.trim()
          ? "Đã lưu URL Python OCR Server (VietOCR + PaddleOCR)!"
          : "Đã xóa URL Python OCR Server — hệ thống sẽ dùng OCR trình duyệt (Tesseract)."
      );
      setOcrHealth(null);
    } catch (err) {
      onFlash(
        "err",
        err instanceof Error ? err.message : "Lưu cấu hình OCR thất bại."
      );
    } finally {
      setSavingOcr(false);
    }
  };

  const handleTestOcrHealth = async () => {
    setTestingOcr(true);
    try {
      const res = await fetch("/api/ocr/health", { cache: "no-store" });
      const data = await res.json();
      setOcrHealth(data);
      if (data.online) {
        onFlash(
          "ok",
          `Kết nối Python OCR Server thành công (${data.engine || "VietOCR + PaddleOCR"})!`
        );
      } else if (!data.configured) {
        onFlash(
          "err",
          "Chưa có URL Python OCR Server (hãy dán URL Hugging Face Space / VPS và bấm Lưu trước)."
        );
      } else {
        onFlash(
          "err",
          `Python OCR Server chưa phản hồi: ${data.error || "Offline"}`
        );
      }
    } catch {
      onFlash("err", "Không thể kiểm tra trạng thái Python OCR Server.");
    } finally {
      setTestingOcr(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ discord_webhook_url: webhookUrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Lưu Webhook thất bại.");
    } else {
      onFlash("ok", "Đã lưu cấu hình Discord Webhook!");
    }
  };

  const handleScanOrphans = async () => {
    setScanningOrphans(true);
    try {
      const res = await fetch("/api/admin/cloudinary-cleanup");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Quét ảnh rác thất bại.");
      setOrphanReport(data);
      onFlash(
        "ok",
        data.orphans.length > 0
          ? `Phát hiện ${data.orphans.length} ảnh rác không còn gắn với lá bài hay hồ sơ nào.`
          : "Tuyệt vời! Kho Cloudinary hoàn toàn sạch, không có ảnh rác nào."
      );
    } catch (err) {
      onFlash("err", err instanceof Error ? err.message : "Quét thất bại.");
    } finally {
      setScanningOrphans(false);
    }
  };

  const handleCleanOrphans = async () => {
    if (!orphanReport || orphanReport.orphans.length === 0) return;
    if (
      !confirm(
        `Xác nhận XÓA VĨNH VIỄN ${orphanReport.orphans.length} ảnh rác trên Cloudinary? (Các ảnh đang được dùng bởi lá bài và Avatar sẽ KHÔNG bị ảnh hưởng)`
      )
    ) {
      return;
    }
    setCleaningOrphans(true);
    try {
      const res = await fetch("/api/admin/cloudinary-cleanup", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicIds: orphanReport.orphans.map((o) => o.public_id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Dọn ảnh rác thất bại.");
      onFlash("ok", `Đã xóa sạch ${data.deletedCount} ảnh rác trên Cloudinary!`);
      setOrphanReport((prev) =>
        prev
          ? {
              ...prev,
              totalInFolder: Math.max(0, prev.totalInFolder - data.deletedCount),
              orphans: [],
              orphanBytes: 0,
            }
          : null
      );
    } catch (err) {
      onFlash("err", err instanceof Error ? err.message : "Dọn thất bại.");
    } finally {
      setCleaningOrphans(false);
    }
  };

  const handleImportJson = async (file?: File | null) => {
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import thất bại.");
      onFlash(
        "ok",
        `Import thành công: ${data.importedPacks} Pack mới & ${data.importedCards} lá bài!`
      );
    } catch (err) {
      onFlash(
        "err",
        err instanceof Error ? err.message : "Tệp JSON không hợp lệ."
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
          Import / Export Dữ liệu (JSON)
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Sao lưu toàn bộ Thế lực, Pack và Lá bài (kèm link gốc Cloudinary cho Admin) ra tệp JSON hoặc nhập hàng loạt.
        </p>
        <div className="flex flex-wrap gap-3">
          <a
            href="/api/export"
            className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-4 py-2 text-xs font-semibold hover:bg-[var(--accent-gold-soft)]"
          >
            <Download className="h-4 w-4 text-[var(--accent-gold)]" />
            Xuất toàn bộ (.json)
          </a>
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 cursor-pointer">
            <Upload className="h-4 w-4" />
            {importing ? "Đang Import..." : "Nhập từ tệp (.json)"}
            <input
              type="file"
              accept="application/json"
              disabled={importing}
              className="hidden"
              onChange={(e) => handleImportJson(e.target.files?.[0])}
            />
          </label>
        </div>
      </section>

      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Webhook className="h-4 w-4 text-[var(--accent-gold)]" />
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Discord Webhook
          </h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Tự động gửi thông báo đẹp (kèm diff thay đổi) về kênh Discord mỗi khi có thành viên thêm mới, đề xuất sửa, duyệt đề xuất hoặc Rollback lá bài.
        </p>
        <form onSubmit={handleSaveWebhook} className="flex gap-2">
          <input
            type="url"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://discord.com/api/webhooks/..."
            className="flex-1 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-on-primary)] cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            Lưu
          </button>
        </form>
      </section>

      {/* Self-Hosted Python OCR Server (VietOCR + PaddleOCR) */}
      <section className="surface-card rounded-2xl p-5 space-y-4 lg:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-emerald-400" />
              <h2 className="font-serif-title text-base font-bold text-emerald-400">
                Python OCR Server (VietOCR + PaddleOCR)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Kết nối server tự host trong thư mục{" "}
              <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-xs">
                ocr-service/
              </code>{" "}
              (deploy miễn phí trên Hugging Face Spaces 16GB RAM hoặc VPS). Khi server ngủ/chưa cài, web tự động lùi về Tesseract trên trình duyệt.
            </p>
          </div>

          <button
            type="button"
            disabled={testingOcr}
            onClick={handleTestOcrHealth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
          >
            {testingOcr ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wifi className="h-3.5 w-3.5" />
            )}
            Test kết nối
          </button>
        </div>

        <form
          onSubmit={handleSaveOcrService}
          className="grid grid-cols-1 gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-7">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              URL Python OCR Server (Hugging Face Space / VPS)
            </label>
            <input
              type="url"
              value={ocrServiceUrl}
              onChange={(e) => setOcrServiceUrl(e.target.value)}
              placeholder={
                ocrEnvFallbackUrl
                  ? `Đang dùng .env: ${ocrEnvFallbackUrl}`
                  : "https://<username>-sanguosha-ocr.hf.space"
              }
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              X-OCR-Secret {ocrHasSecret ? "(đã lưu — để trống nếu giữ cũ)" : "(tùy chọn)"}
            </label>
            <input
              type="password"
              value={ocrSecretInput}
              onChange={(e) => setOcrSecretInput(e.target.value)}
              placeholder={ocrHasSecret ? "••••••••" : "Để trống nếu công khai"}
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={savingOcr}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-neutral-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              {savingOcr ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Lưu OCR
            </button>
          </div>
        </form>

        {ocrHealth && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              ocrHealth.online
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-300"
            }`}
          >
            {ocrHealth.online ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Online • Engine: <strong>{ocrHealth.engine}</strong> (
                  {ocrHealth.model || "vgg_seq2seq"}) — Sẵn sàng quét tiếng Việt &amp; tiếng Trung
                </span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>
                  {ocrHealth.configured
                    ? `Không kết nối được server (${ocrHealth.error || "Offline"}) — Web sẽ tự fallback về Tesseract trên trình duyệt.`
                    : "Chưa cấu hình URL Python OCR Server — Web đang dùng Tesseract trên trình duyệt."}
                </span>
              </>
            )}
          </div>
        )}
      </section>

      <section className="surface-card rounded-2xl p-5 space-y-4 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-[var(--accent-gold)]" />
              <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Quét &amp; Dọn ảnh rác Cloudinary
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Đối chiếu toàn bộ tệp trong thư mục Cloudinary của dự án với bảng lá bài &amp; hồ sơ để phát hiện và xóa các ảnh thừa cũ không còn được sử dụng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanningOrphans || cleaningOrphans}
              onClick={handleScanOrphans}
              className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3.5 py-2 text-xs font-semibold hover:bg-[var(--accent-gold-soft)] disabled:opacity-50 cursor-pointer"
            >
              {scanningOrphans ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-gold)]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              )}
              {scanningOrphans ? "Đang quét..." : "Quét ảnh rác"}
            </button>

            {orphanReport && orphanReport.orphans.length > 0 && (
              <button
                type="button"
                disabled={cleaningOrphans}
                onClick={handleCleanOrphans}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
              >
                {cleaningOrphans ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Xóa sạch {orphanReport.orphans.length} ảnh rác (
                {(orphanReport.orphanBytes / (1024 * 1024)).toFixed(2)} MB)
              </button>
            )}
          </div>
        </div>

        {orphanReport && (
          <div className="space-y-3 pt-2 border-t gold-border">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl surface-elevated p-3">
                <span className="text-[var(--text-secondary)] block">
                  Tổng ảnh trên Cloudinary
                </span>
                <strong className="text-base">{orphanReport.totalInFolder}</strong>
              </div>
              <div className="rounded-xl surface-elevated p-3">
                <span className="text-[var(--text-secondary)] block">
                  Đang được sử dụng
                </span>
                <strong className="text-base text-emerald-400">
                  {orphanReport.referencedCount}
                </strong>
              </div>
              <div className="rounded-xl surface-elevated p-3">
                <span className="text-[var(--text-secondary)] block">
                  Ảnh rác có thể xóa
                </span>
                <strong
                  className={`text-base ${
                    orphanReport.orphans.length > 0
                      ? "text-red-400"
                      : "text-emerald-400"
                  }`}
                >
                  {orphanReport.orphans.length} (
                  {(orphanReport.orphanBytes / (1024 * 1024)).toFixed(2)} MB)
                </strong>
              </div>
            </div>

            {orphanReport.orphans.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6">
                {orphanReport.orphans.slice(0, 18).map((o) => (
                  <div
                    key={o.public_id}
                    className="overflow-hidden rounded-lg border border-red-500/30 bg-[var(--bg-canvas)]"
                  >
                    <img
                      src={o.secure_url}
                      alt={o.public_id}
                      className="aspect-[3/4] w-full object-cover"
                      loading="lazy"
                    />
                    <div className="px-1.5 py-1 text-xs text-[var(--text-secondary)] truncate">
                      {(o.bytes / 1024).toFixed(0)} KB
                    </div>
                  </div>
                ))}
                {orphanReport.orphans.length > 18 && (
                  <div className="flex items-center justify-center rounded-lg border gold-border text-xs text-[var(--text-secondary)]">
                    +{orphanReport.orphans.length - 18} ảnh khác
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Admin-only Private Maintenance Handbook (MAINTENANCE.md stored in Supabase, gitignored) */}
      <section className="surface-card rounded-2xl p-5 space-y-4 lg:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-sky-400" />
              <h2 className="font-serif-title text-base font-bold text-sky-400">
                Sổ tay Bảo trì (MAINTENANCE.md)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Lưu riêng trong DB (không đẩy lên Git, chỉ Admin truy cập được) để bạn xem, sửa nhanh hoặc tải về máy bất cứ lúc nào.
              {maintSource === "local" && (
                <span className="ml-1.5 font-semibold text-amber-300">
                  Đang đọc bản local — bấm &ldquo;Lưu lên DB&rdquo; để đồng bộ lên Vercel!
                </span>
              )}
              {maintSource === "db" && maintUpdatedAt && (
                <span className="ml-1.5 text-emerald-400">
                  • Đã lưu trên DB
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {maintContent && (
              <a
                href="/api/admin/maintenance?download=1"
                download="MAINTENANCE.md"
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                Tải MAINTENANCE.md
              </a>
            )}
            <label className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)] cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              Tải lên (.md)
              <input
                type="file"
                accept=".md,text/markdown,text/plain"
                disabled={maintSaving}
                className="hidden"
                onChange={(e) => {
                  void handleUploadMaintenanceFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setMaintOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {maintOpen ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Ẩn nội dung
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Xem / Sửa
                </>
              )}
            </button>
            {maintSource === "local" && maintContent && (
              <button
                type="button"
                disabled={maintSaving}
                onClick={() => void handleSaveMaintenance()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-neutral-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
              >
                {maintSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Lưu lên DB
              </button>
            )}
          </div>
        </div>

        {maintLoading ? (
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Đang tải sổ tay bảo trì...
          </div>
        ) : (
          maintOpen && (
            <div className="space-y-3 pt-2 border-t gold-border">
              <textarea
                rows={16}
                value={maintContent}
                onChange={(e) => setMaintContent(e.target.value)}
                placeholder="Dán nội dung hoặc tải tệp MAINTENANCE.md lên đây..."
                className="w-full rounded-xl border gold-border bg-[var(--bg-canvas)] p-3.5 font-mono text-xs leading-relaxed focus:border-sky-400 focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={maintSaving}
                  onClick={() => void handleSaveMaintenance()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-neutral-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
                >
                  {maintSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Lưu lên DB
                </button>
              </div>
            </div>
          )
        )}
      </section>
    </div>
  );
}
