"use client";

import { useState } from "react";
import { Ban, ShieldCheck, X } from "lucide-react";
import type { Profile } from "@/types/database";
import { formatDateVi, isProfileBanned } from "@/lib/utils";
import { UserAvatar } from "../UserAvatar";

interface AdminUsersTabProps {
  users: Profile[];
  setUsers: React.Dispatch<React.SetStateAction<Profile[]>>;
  currentUserId: string;
  onFlash: (type: "ok" | "err", text: string) => void;
}

export function AdminUsersTab({
  users,
  setUsers,
  currentUserId,
  onFlash,
}: AdminUsersTabProps) {
  const [banTarget, setBanTarget] = useState<Profile | null>(null);
  const [banDurationPreset, setBanDurationPreset] =
    useState<string>("permanent");
  const [banCustomDays, setBanCustomDays] = useState("7");
  const [banReason, setBanReason] = useState("");

  const handleRoleToggle = async (targetUser: Profile) => {
    const nextRole = targetUser.role === "admin" ? "member" : "admin";
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: targetUser.id,
        action: "role",
        role: nextRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Cập nhật quyền thất bại.");
    } else {
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? data.user : u))
      );
      onFlash("ok", `Đã đổi quyền ${targetUser.display_name} thành ${nextRole}.`);
    }
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    const durationDays =
      banDurationPreset === "permanent"
        ? null
        : banDurationPreset === "custom"
        ? Math.max(1, parseInt(banCustomDays, 10) || 1)
        : parseInt(banDurationPreset, 10);

    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: banTarget.id,
        action: "ban",
        durationDays,
        reason: banReason.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Khóa tài khoản thất bại.");
    } else {
      setUsers((prev) =>
        prev.map((u) => (u.id === banTarget.id ? data.user : u))
      );
      onFlash(
        "ok",
        `Đã khóa tài khoản ${banTarget.display_name} (${
          durationDays ? `${durationDays} ngày` : "vĩnh viễn"
        }).`
      );
      setBanTarget(null);
      setBanReason("");
    }
  };

  const handleUnban = async (targetUser: Profile) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: targetUser.id, action: "unban" }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash("err", data.error || "Gỡ ban thất bại.");
    } else {
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? data.user : u))
      );
      onFlash("ok", `Đã gỡ khóa cho tài khoản ${targetUser.display_name}.`);
    }
  };

  return (
    <>
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Danh sách Thành viên, Phân quyền &amp; Ban tài khoản
          </h2>
        </div>

        {users.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Chưa có danh sách người dùng hoặc chưa kết nối Supabase.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b gold-border text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-4">Thành viên</th>
                  <th className="py-2.5 pr-4">Vai trò</th>
                  <th className="py-2.5 pr-4">Trạng thái</th>
                  <th className="py-2.5 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {users.map((u) => {
                  const banned = isProfileBanned(u);
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={u.display_name}
                            avatarUrl={u.avatar_url}
                            size="sm"
                          />
                          <div>
                            <span className="font-semibold">
                              {u.display_name}
                            </span>
                            {isSelf && (
                              <span className="ml-1.5 text-[10px] text-[var(--accent-gold)]">
                                (Bạn)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded px-2 py-0.5 font-semibold uppercase text-[10px] ${
                            u.role === "admin"
                              ? "bg-purple-500/20 text-purple-400"
                              : "bg-slate-500/20 text-slate-300"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        {banned ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-400">
                              <Ban className="h-3 w-3" />
                              Đang bị khóa
                              {u.banned_until
                                ? ` đến ${formatDateVi(u.banned_until)}`
                                : " (Vĩnh viễn)"}
                            </span>
                            {u.ban_reason && (
                              <p className="text-[11px] text-red-300/80">
                                Lý do: {u.ban_reason}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                            <ShieldCheck className="h-3 w-3" />
                            Hoạt động
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        {!isSelf && (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRoleToggle(u)}
                              className="rounded-lg border gold-border px-2.5 py-1 hover:bg-[var(--bg-elevated)] cursor-pointer"
                            >
                              {u.role === "admin"
                                ? "Hạ xuống Member"
                                : "Nâng lên Admin"}
                            </button>
                            {banned ? (
                              <button
                                type="button"
                                onClick={() => handleUnban(u)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                              >
                                <ShieldCheck className="h-3 w-3" />
                                Gỡ ban
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setBanTarget(u);
                                  setBanDurationPreset("permanent");
                                  setBanReason("");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 font-semibold text-red-400 hover:bg-red-500/20 cursor-pointer"
                              >
                                <Ban className="h-3 w-3" />
                                Ban
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {banTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-md rounded-2xl p-6 space-y-4 shadow-2xl border border-red-500/40">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-title text-lg font-bold text-red-400 flex items-center gap-2">
                <Ban className="h-5 w-5" />
                Khóa tài khoản: {banTarget.display_name}
              </h3>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Tài khoản bị khóa sẽ không thể Thêm/Sửa lá bài, Gửi đề xuất, Tạo/Sửa Pack, Upload ảnh hay Bình luận (chỉ đọc kho bài).
            </p>
            <form onSubmit={handleConfirmBan} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Thời hạn khóa
                </label>
                <select
                  value={banDurationPreset}
                  onChange={(e) => setBanDurationPreset(e.target.value)}
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <option value="permanent">
                    Vĩnh viễn (cho đến khi Admin gỡ)
                  </option>
                  <option value="1">1 ngày</option>
                  <option value="3">3 ngày</option>
                  <option value="7">7 ngày</option>
                  <option value="30">30 ngày</option>
                  <option value="custom">Tùy chọn số ngày...</option>
                </select>
              </div>
              {banDurationPreset === "custom" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Số ngày khóa
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={banCustomDays}
                    onChange={(e) => setBanCustomDays(e.target.value)}
                    className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Lý do khóa (hiển thị cho người bị khóa)
                </label>
                <textarea
                  rows={2}
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="vd: Spam sửa phá dữ liệu Wiki..."
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] p-2.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBanTarget(null)}
                  className="rounded-lg border gold-border px-3.5 py-2 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                >
                  Xác nhận Ban
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
