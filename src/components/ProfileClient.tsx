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

interface ProfileClientProps {
  initialProfile: Profile;
  email?: string | null;
}

export function ProfileClient({ initialProfile, email }: ProfileClientProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialProfile.display_name);
  const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatar_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleUploadAvatar = async (file?: File | null) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    setSuccess(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload avatar thất bại.");
      setAvatarUrl(data.url);
      setSuccess("Đã tải ảnh lên Cloudinary! Nhấn 'Lưu hồ sơ' để áp dụng.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload avatar thất bại.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim(),
          avatar_url: avatarUrl.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu hồ sơ thất bại.");
      setSuccess("Đã cập nhật hồ sơ thành công!");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lưu hồ sơ thất bại.");
    } finally {
      setSaving(false);
    }
  };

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
        {/* Avatar Preview & Upload */}
        <div className="flex flex-col sm:flex-row items-center gap-5 pb-5 border-b gold-border">
          <UserAvatar name={displayName} avatarUrl={avatarUrl || null} size="lg" />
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
            </div>
            {email && (
              <p className="text-xs text-[var(--text-secondary)]">{email}</p>
            )}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-neutral-950 hover:opacity-90 cursor-pointer">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                {uploading ? "Đang tải lên..." : "Đổi Avatar (Cloudinary)"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => handleUploadAvatar(e.target.files?.[0])}
                />
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl("")}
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
            URL ảnh đại diện (tùy chọn — hoặc dùng nút Upload Cloudinary ở trên)
          </label>
          <input
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-5 py-2.5 text-xs font-semibold text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Lưu hồ sơ
          </button>
        </div>
      </form>
    </div>
  );
}
