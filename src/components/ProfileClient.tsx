"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Save,
  Shield,
  Trash2,
} from "lucide-react";
import type { Profile } from "@/types/database";
import { UserAvatar } from "./UserAvatar";
import {
  LinkedAccountsSection,
  type LinkedIdentitySummary,
} from "./LinkedAccountsSection";
import { uploadImageFast } from "@/lib/image-client";

interface ProfileClientProps {
  initialProfile: Profile;
  email?: string | null;
  initialIdentities?: LinkedIdentitySummary[];
  initialLinkSuccess?: string | null;
  initialLinkError?: string | null;
}

export function ProfileClient({
  initialProfile,
  email,
  initialIdentities = [],
  initialLinkSuccess,
  initialLinkError,
}: ProfileClientProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialProfile.display_name);
  const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatar_url ?? "");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSelectAvatar = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Chỉ chấp nhận tệp hình ảnh.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Kích thước ảnh tối đa là 10MB.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPendingFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setError(null);
    setSuccess(
      "Đã chọn ảnh xem trước (chưa upload lên Cloudinary). Nhấn 'Lưu hồ sơ' để áp dụng!"
    );
  };

  const handleRemoveAvatar = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPendingFile(null);
    setPreviewUrl(null);
    setAvatarUrl("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    let uploadedPid: string | null = null;
    try {
      let finalAvatarUrl = avatarUrl.trim() || null;

      // Deferred Direct Upload: optimize to WebP 512px & upload directly to Cloudinary on Save!
      if (pendingFile) {
        const uploaded = await uploadImageFast(pendingFile, {
          maxEdge: 512,
          quality: 0.9,
        });
        finalAvatarUrl = uploaded.url;
        uploadedPid = uploaded.public_id ?? null;
      }

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim(),
          avatar_url: finalAvatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu hồ sơ thất bại.");

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPendingFile(null);
      setPreviewUrl(null);
      setAvatarUrl(finalAvatarUrl ?? "");
      setSuccess("Đã cập nhật hồ sơ thành công!");
      router.refresh();
    } catch (err) {
      // Clean up newly uploaded avatar if profile save failed
      if (uploadedPid) {
        await fetch("/api/upload", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ public_id: uploadedPid }),
        }).catch(() => {});
      }
      setError(err instanceof Error ? err.message : "Lưu hồ sơ thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const displayedAvatar = previewUrl || avatarUrl || null;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border gold-border hover:bg-[var(--bg-elevated)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-serif-title text-2xl font-bold">Hồ sơ cá nhân</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Tùy chỉnh tên hiển thị và ảnh đại diện (Avatar) trên thanh điều hướng &amp; bình luận.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="surface-card rounded-2xl p-6 space-y-5">
        {/* Avatar Preview & Deferred Upload */}
        <div className="flex flex-col sm:flex-row items-center gap-5 pb-5 border-b gold-border">
          <UserAvatar name={displayName} avatarUrl={displayedAvatar} size="lg" />
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="font-serif-title text-lg font-bold">
                {displayName || "Thành viên"}
              </span>
              {initialProfile.role === "admin" ? (
                <span className="inline-flex items-center gap-1 rounded bg-purple-500/20 px-2 py-0.5 text-[11px] font-semibold text-purple-400">
                  <Shield className="h-3 w-3" />
                  Admin
                </span>
              ) : (
                <span className="rounded bg-slate-500/20 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                  Member
                </span>
              )}
              {pendingFile && (
                <span className="rounded bg-[var(--accent-secondary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-secondary)]">
                  Ảnh mới chờ lưu
                </span>
              )}
            </div>
            {email && (
              <p className="text-xs text-[var(--text-secondary)]">{email}</p>
            )}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 cursor-pointer">
                <ImagePlus className="h-3.5 w-3.5" />
                Chọn ảnh Avatar mới
                <input
                  type="file"
                  accept="image/*"
                  disabled={saving}
                  className="hidden"
                  onChange={(e) => {
                    handleSelectAvatar(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {displayedAvatar && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Gỡ ảnh
                </button>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Tên hiển thị *
          </label>
          <input
            type="text"
            required
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            URL ảnh đại diện (tùy chọn — hoặc chọn tệp ở trên)
          </label>
          <input
            type="url"
            value={avatarUrl}
            onChange={(e) => {
              if (previewUrl) URL.revokeObjectURL(previewUrl);
              setPendingFile(null);
              setPreviewUrl(null);
              setAvatarUrl(e.target.value);
            }}
            placeholder="https://..."
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saving ? "Đang tải & lưu..." : "Lưu hồ sơ"}
          </button>
        </div>
      </form>

      <LinkedAccountsSection
        initialIdentities={initialIdentities}
        initialSuccess={initialLinkSuccess}
        initialError={initialLinkError}
      />
    </div>
  );
}
