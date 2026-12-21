"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Plus,
  Save,
  Shield,
  Trash2,
  Upload,
  Users,
  Webhook,
} from "lucide-react";
import type { Faction, Pack, Profile } from "@/types/database";

interface AdminDashboardProps {
  initialFactions: Faction[];
  initialPacks: Pack[];
  currentUserId: string;
}

export function AdminDashboard({
  initialFactions,
  initialPacks,
  currentUserId,
}: AdminDashboardProps) {
  const [factions, setFactions] = useState<Faction[]>(initialFactions);
  const [packs, setPacks] = useState<Pack[]>(initialPacks);
  const [users, setUsers] = useState<Profile[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");

  // Add Pack form
  const [packName, setPackName] = useState("");
  const [packPrefix, setPackPrefix] = useState("");
  const [packGameMode, setPackGameMode] = useState<"guozhan" | "standard">("guozhan");
  const [packIsDiy, setPackIsDiy] = useState(false);

  // Add Faction form
  const [facName, setFacName] = useState("");
  const [facZh, setFacZh] = useState("");
  const [facColor, setFacColor] = useState("#eab308");

  // Status banner
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.discord_webhook_url) setWebhookUrl(d.discord_webhook_url);
      })
      .catch(() => {});

    fetch("/api/admin/users")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.users) setUsers(d.users);
      })
      .catch(() => {});
  }, []);

  const flash = (type: "ok" | "err", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 5000);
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
      flash("err", data.error || "Lưu Webhook thất bại.");
    } else {
      flash("ok", "Đã lưu cấu hình Discord Webhook!");
    }
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packName.trim()) return;
    const res = await fetch("/api/packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: packName.trim(),
        code_prefix: packPrefix.trim() || null,
        is_diy: packIsDiy,
        game_mode: packGameMode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Tạo Pack thất bại.");
    } else {
      setPacks((prev) => [...prev, data.pack]);
      setPackName("");
      setPackPrefix("");
      flash("ok", `Đã tạo Pack "${data.pack.name}"`);
    }
  };

  const handleDeletePack = async (id: string, name: string) => {
    if (!confirm(`Xóa Pack "${name}"? (Chỉ xóa được khi không còn lá bài bên trong)`))
      return;
    const res = await fetch(`/api/packs/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Không thể xóa Pack.");
    } else {
      setPacks((prev) => prev.filter((p) => p.id !== id));
      flash("ok", `Đã xóa Pack "${name}"`);
    }
  };

  const handleCreateFaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facName.trim()) return;
    const res = await fetch("/api/factions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: facName.trim(),
        name_zh: facZh.trim() || null,
        color_hex: facColor,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Thêm thế lực thất bại.");
    } else {
      setFactions((prev) => [...prev, data.faction]);
      setFacName("");
      setFacZh("");
      flash("ok", `Đã thêm thế lực "${data.faction.name}"`);
    }
  };

  const handleRoleToggle = async (targetUser: Profile) => {
    const nextRole = targetUser.role === "admin" ? "member" : "admin";
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: targetUser.id, role: nextRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Cập nhật quyền thất bại.");
    } else {
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, role: nextRole } : u))
      );
      flash("ok", `Đã đổi quyền ${targetUser.display_name} thành ${nextRole}`);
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
      flash(
        "ok",
        `Import thành công: ${data.importedPacks} Pack mới & ${data.importedCards} lá bài!`
      );
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Tệp JSON không hợp lệ.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="surface-card rounded-2xl p-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/40 bg-purple-500/10 px-3 py-1 text-xs font-semibold text-purple-400">
          <Shield className="h-3.5 w-3.5" />
          Khu vực Quản trị (Admin)
        </div>
        <h1 className="font-serif-title mt-2 text-2xl sm:text-3xl font-bold">
          Quản trị Hệ thống Archive
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Quản lý Pack, Thế lực mở rộng, Backup/Import JSON, cấu hình Discord Webhook và phân quyền thành viên.
        </p>
      </section>

      {message && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-xs font-medium ${
            message.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
              : "border-red-500/40 bg-red-500/10 text-red-400"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Import / Export JSON */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Import / Export Dữ liệu (JSON)
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Sao lưu toàn bộ Thế lực, Pack và Lá bài ra tệp JSON hoặc nhập hàng loạt từ tệp JSON.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="/api/export"
              className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-4 py-2 text-xs font-semibold hover:bg-[var(--accent-gold-soft)]"
            >
              <Download className="h-4 w-4 text-[var(--accent-gold)]" />
              Xuất toàn bộ (.json)
            </a>
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-neutral-950 hover:opacity-90 cursor-pointer">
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

        {/* 2. Discord Webhook */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Webhook className="h-4 w-4 text-[var(--accent-gold)]" />
            <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
              Discord Webhook Thông báo Wiki
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Tự động gửi thông báo đẹp (kèm diff thay đổi) về kênh Discord mỗi khi có thành viên thêm mới, sửa Wiki hoặc Rollback lá bài.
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3.5 py-2 text-xs font-semibold text-neutral-950 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Lưu
            </button>
          </form>
        </section>

        {/* 3. Pack Management */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Quản lý Pack ({packs.length})
          </h2>

          <form onSubmit={handleCreatePack} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              required
              value={packName}
              onChange={(e) => setPackName(e.target.value)}
              placeholder="Tên Pack mới..."
              className="col-span-4 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
            />
            <select
              value={packGameMode}
              onChange={(e) =>
                setPackGameMode(e.target.value as "guozhan" | "standard")
              }
              className="col-span-3 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
            >
              <option value="guozhan">Quốc Chiến</option>
              <option value="standard">Vương Triều</option>
            </select>
            <input
              type="text"
              value={packPrefix}
              onChange={(e) => setPackPrefix(e.target.value)}
              placeholder="Tiền tố"
              className="col-span-2 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
            />
            <label className="col-span-2 flex items-center justify-center gap-1 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={packIsDiy}
                onChange={(e) => setPackIsDiy(e.target.checked)}
              />
              DIY
            </label>
            <button
              type="submit"
              className="col-span-1 inline-flex items-center justify-center rounded-lg bg-[var(--accent-gold)] text-neutral-950 font-semibold text-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
            {packs.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{p.name}</span>
                  {p.code_prefix && (
                    <span className="ml-1.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      [{p.code_prefix}]
                    </span>
                  )}
                  <span
                    className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      p.is_diy
                        ? "bg-amber-500/20 text-amber-400"
                        : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    {p.is_diy ? "DIY" : "Chính thức"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePack(p.id, p.name)}
                  className="text-[var(--text-secondary)] hover:text-red-400 p-1 cursor-pointer"
                  title="Xóa Pack"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Factions Management */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Quản lý Thế lực ({factions.length})
          </h2>

          <form onSubmit={handleCreateFaction} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              required
              value={facName}
              onChange={(e) => setFacName(e.target.value)}
              placeholder="Tên thế lực (vd: Thần)"
              className="col-span-5 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={facZh}
              onChange={(e) => setFacZh(e.target.value)}
              placeholder="Chữ Hán (神)"
              className="col-span-3 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
            />
            <input
              type="color"
              value={facColor}
              onChange={(e) => setFacColor(e.target.value)}
              className="col-span-2 h-8 w-full rounded cursor-pointer bg-transparent"
            />
            <button
              type="submit"
              className="col-span-2 inline-flex items-center justify-center rounded-lg bg-[var(--accent-gold)] text-neutral-950 font-semibold text-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {factions.map((f) => (
              <span
                key={f.id}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: f.color_hex }}
              >
                {f.name_zh && <span className="font-serif-title">{f.name_zh}</span>}
                <span>{f.name}</span>
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* 5. User Role Management */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[var(--accent-gold)]" />
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            Phân quyền Thành viên ({users.length})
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
                  <th className="py-2 pr-4">Tên hiển thị</th>
                  <th className="py-2 pr-4">Vai trò</th>
                  <th className="py-2 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-medium">
                      {u.display_name}{" "}
                      {u.id === currentUserId && (
                        <span className="text-[10px] text-[var(--accent-gold)]">(Bạn)</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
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
                    <td className="py-2.5 text-right">
                      {u.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => handleRoleToggle(u)}
                          className="rounded border gold-border px-2.5 py-1 hover:bg-[var(--bg-elevated)] cursor-pointer"
                        >
                          {u.role === "admin" ? "Hạ xuống Member" : "Nâng lên Admin"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
