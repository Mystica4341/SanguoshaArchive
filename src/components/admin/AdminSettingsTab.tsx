"use client";

import { useState } from "react";
import {
  Cloud,
  Download,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Webhook,
} from "lucide-react";

interface AdminSettingsTabProps {
  webhookUrl: string;
  setWebhookUrl: (v: string) => void;
  onFlash: (type: "ok" | "err", text: string) => void;
}

export function AdminSettingsTab({
  webhookUrl,
  setWebhookUrl,
  onFlash,
}: AdminSettingsTabProps) {
  const [importing, setImporting] = useState(false);
  const [scanningOrphans, setScanningOrphans] = useState(false);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);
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
            Discord Webhook Thông báo Wiki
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
                    <div className="px-1.5 py-1 text-[10px] text-[var(--text-secondary)] truncate">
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
    </div>
  );
}
