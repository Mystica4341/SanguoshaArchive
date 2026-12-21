"use client";

import { useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Cloud,
  Download,
  Edit3,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Shield,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  Users,
  Webhook,
  X,
} from "lucide-react";
import type {
  Faction,
  Pack,
  Profile,
  SkillTaxonomyItem,
  SkillTaxonomyKind,
} from "@/types/database";
import {
  formatDateVi,
  GAME_MODE_LABELS,
  getEffectiveGameMode,
  isProfileBanned,
} from "@/lib/utils";
import { UserAvatar } from "./UserAvatar";

interface AdminDashboardProps {
  initialFactions: Faction[];
  initialPacks: Pack[];
  initialSkillTaxonomy: SkillTaxonomyItem[];
  currentUserId: string;
}

type AdminTab = "users" | "taxonomy" | "packs_factions" | "settings";

export function AdminDashboard({
  initialFactions,
  initialPacks,
  initialSkillTaxonomy,
  currentUserId,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("users");

  const [factions, setFactions] = useState<Faction[]>(initialFactions);
  const [packs, setPacks] = useState<Pack[]>(initialPacks);
  const [taxonomy, setTaxonomy] =
    useState<SkillTaxonomyItem[]>(initialSkillTaxonomy);
  const [users, setUsers] = useState<Profile[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");

  // Ban Modal State
  const [banTarget, setBanTarget] = useState<Profile | null>(null);
  const [banDurationPreset, setBanDurationPreset] = useState<string>("permanent");
  const [banCustomDays, setBanCustomDays] = useState("7");
  const [banReason, setBanReason] = useState("");

  // Add/Edit Skill Taxonomy State
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#d4aa58");
  const [newFreqName, setNewFreqName] = useState("");
  const [newFreqColor, setNewFreqColor] = useState("#10b981");
  const [editingTax, setEditingTax] = useState<SkillTaxonomyItem | null>(null);
  const [editTaxName, setEditTaxName] = useState("");
  const [editTaxColor, setEditTaxColor] = useState("#10b981");

  // Add/Edit Pack State
  const [packName, setPackName] = useState("");
  const [packPrefix, setPackPrefix] = useState("");
  const [packGameMode, setPackGameMode] = useState<"guozhan" | "standard">(
    "guozhan"
  );
  const [packIsDiy, setPackIsDiy] = useState(false);
  const [editingPack, setEditingPack] = useState<Pack | null>(null);
  const [editPackName, setEditPackName] = useState("");
  const [editPackPrefix, setEditPackPrefix] = useState("");
  const [editPackMode, setEditPackMode] = useState<"guozhan" | "standard">(
    "guozhan"
  );
  const [editPackIsDiy, setEditPackIsDiy] = useState(false);
  const [editPackSort, setEditPackSort] = useState("50");

  // Add/Edit Faction State
  const [facName, setFacName] = useState("");
  const [facZh, setFacZh] = useState("");
  const [facColor, setFacColor] = useState("#eab308");
  const [editingFaction, setEditingFaction] = useState<Faction | null>(null);
  const [editFacName, setEditFacName] = useState("");
  const [editFacZh, setEditFacZh] = useState("");
  const [editFacColor, setEditFacColor] = useState("#64748b");
  const [editFacSort, setEditFacSort] = useState("1");

  // Status banner
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  // Cloudinary Orphan Cleaner state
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
    setTimeout(() => setMessage(null), 5500);
  };

  // ==================== USERS & BAN ====================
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
      flash("err", data.error || "Cập nhật quyền thất bại.");
    } else {
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? data.user : u))
      );
      flash("ok", `Đã đổi quyền ${targetUser.display_name} thành ${nextRole}.`);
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
      flash("err", data.error || "Khóa tài khoản thất bại.");
    } else {
      setUsers((prev) =>
        prev.map((u) => (u.id === banTarget.id ? data.user : u))
      );
      flash(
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
      flash("err", data.error || "Gỡ ban thất bại.");
    } else {
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? data.user : u))
      );
      flash("ok", `Đã gỡ khóa cho tài khoản ${targetUser.display_name}.`);
    }
  };

  // ==================== SKILL TAXONOMY ====================
  const tagItems = taxonomy.filter((t) => t.kind === "tag");
  const freqItems = taxonomy.filter((t) => t.kind === "frequency");

  const handleAddTaxonomy = async (
    e: React.FormEvent,
    kind: SkillTaxonomyKind
  ) => {
    e.preventDefault();
    const name = (kind === "tag" ? newTagName : newFreqName).trim();
    const color = kind === "tag" ? newTagColor : newFreqColor;
    if (!name) return;

    const res = await fetch("/api/skill-taxonomy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind,
        name,
        color_hex: color || null,
        sort_order: (kind === "tag" ? tagItems.length : freqItems.length) + 1,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Thêm mục thất bại.");
    } else {
      setTaxonomy((prev) => [...prev, data.item]);
      if (kind === "tag") setNewTagName("");
      else setNewFreqName("");
      flash("ok", `Đã thêm "${data.item.name}"!`);
    }
  };

  const handleSaveTaxonomyEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTax || !editTaxName.trim()) return;
    const res = await fetch(`/api/skill-taxonomy/${editingTax.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editTaxName.trim(),
        color_hex: editTaxColor || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Cập nhật thất bại.");
    } else {
      setTaxonomy((prev) =>
        prev.map((t) => (t.id === editingTax.id ? data.item : t))
      );
      setEditingTax(null);
      flash("ok", `Đã cập nhật "${data.item.name}"!`);
    }
  };

  const handleDeleteTaxonomy = async (item: SkillTaxonomyItem) => {
    if (!confirm(`Xóa "${item.name}" khỏi danh sách?`)) return;
    const res = await fetch(`/api/skill-taxonomy/${item.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Xóa thất bại.");
    } else {
      setTaxonomy((prev) => prev.filter((t) => t.id !== item.id));
      flash("ok", `Đã xóa "${item.name}".`);
    }
  };

  // ==================== PACKS & FACTIONS ====================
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
      flash("ok", `Đã tạo Pack "${data.pack.name}".`);
    }
  };

  const openEditPack = (p: Pack) => {
    setEditingPack(p);
    setEditPackName(p.name);
    setEditPackPrefix(p.code_prefix ?? "");
    setEditPackMode(getEffectiveGameMode(p.game_mode));
    setEditPackIsDiy(p.is_diy);
    setEditPackSort(String(p.sort_order ?? 50));
  };

  const handleSavePackEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPack || !editPackName.trim()) return;
    const res = await fetch(`/api/packs/${editingPack.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editPackName.trim(),
        code_prefix: editPackPrefix.trim() || null,
        game_mode: editPackMode,
        is_diy: editPackIsDiy,
        sort_order: parseInt(editPackSort, 10) || 50,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Sửa Pack thất bại.");
    } else {
      setPacks((prev) =>
        prev.map((p) => (p.id === editingPack.id ? data.pack : p))
      );
      setEditingPack(null);
      flash("ok", `Đã cập nhật Pack "${data.pack.name}".`);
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
      flash("ok", `Đã xóa Pack "${name}".`);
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
      flash("ok", `Đã thêm thế lực "${data.faction.name}".`);
    }
  };

  const openEditFaction = (f: Faction) => {
    setEditingFaction(f);
    setEditFacName(f.name);
    setEditFacZh(f.name_zh ?? "");
    setEditFacColor(f.color_hex);
    setEditFacSort(String(f.sort_order ?? 1));
  };

  const handleSaveFactionEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFaction || !editFacName.trim()) return;
    const res = await fetch(`/api/factions/${editingFaction.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editFacName.trim(),
        name_zh: editFacZh.trim() || null,
        color_hex: editFacColor,
        sort_order: parseInt(editFacSort, 10) || 1,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Sửa thế lực thất bại.");
    } else {
      setFactions((prev) =>
        prev.map((f) => (f.id === editingFaction.id ? data.faction : f))
      );
      setEditingFaction(null);
      flash("ok", `Đã cập nhật thế lực "${data.faction.name}".`);
    }
  };

  const handleDeleteFaction = async (f: Faction) => {
    if (!confirm(`Xóa thế lực "${f.name}"? (Chỉ xóa được khi không còn lá bài nào thuộc thế lực này)`))
      return;
    const res = await fetch(`/api/factions/${f.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      flash("err", data.error || "Không thể xóa thế lực.");
    } else {
      setFactions((prev) => prev.filter((item) => item.id !== f.id));
      flash("ok", `Đã xóa thế lực "${f.name}".`);
    }
  };

  // ==================== SETTINGS & BACKUP ====================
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

  const handleScanOrphans = async () => {
    setScanningOrphans(true);
    try {
      const res = await fetch("/api/admin/cloudinary-cleanup");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Quét ảnh rác thất bại.");
      setOrphanReport(data);
      flash(
        "ok",
        data.orphans.length > 0
          ? `Phát hiện ${data.orphans.length} ảnh rác không còn gắn với lá bài hay hồ sơ nào.`
          : "Tuyệt vời! Kho Cloudinary hoàn toàn sạch, không có ảnh rác nào."
      );
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Quét thất bại.");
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
      flash("ok", `Đã xóa sạch ${data.deletedCount} ảnh rác trên Cloudinary!`);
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
      flash("err", err instanceof Error ? err.message : "Dọn thất bại.");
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

  const TABS: Array<{ id: AdminTab; label: string; icon: typeof Users }> = [
    { id: "users", label: `Thành viên & Ban (${users.length})`, icon: Users },
    { id: "taxonomy", label: `Tag Kỹ năng & Tần suất (${taxonomy.length})`, icon: Tag },
    { id: "packs_factions", label: `Pack (${packs.length}) & Thế lực (${factions.length})`, icon: Layers },
    { id: "settings", label: "Cài đặt & Backup", icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="surface-card rounded-2xl p-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/40 bg-purple-500/10 px-3 py-1 text-xs font-semibold text-purple-400">
          <Shield className="h-3.5 w-3.5" />
          Khu vực Quản trị (Admin)
        </div>
        <h1 className="font-serif-title mt-2 text-2xl sm:text-3xl font-bold">
          Quản trị Hệ thống Archive
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Quản lý tài khoản &amp; khóa vi phạm, danh sách Tag / Tần suất kỹ năng động, Pack, Thế lực, Backup JSON và Discord Webhook.
        </p>

        {/* Tab Bar */}
        <div className="mt-5 flex flex-wrap gap-2 border-t gold-border pt-4">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--accent-gold)] text-neutral-950 shadow-sm"
                    : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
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

      {/* ==================== TAB 1: USERS & BAN ==================== */}
      {activeTab === "users" && (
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
      )}

      {/* ==================== TAB 2: SKILL TAXONOMY ==================== */}
      {activeTab === "taxonomy" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Column 1: Skill Type Tags */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Nhãn loại Kỹ năng ({tagItems.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Hiển thị dưới dạng nút chọn trong Form và tự động đồng bộ màu badge + OCR.
              </p>
            </div>

            <form
              onSubmit={(e) => handleAddTaxonomy(e, "tag")}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="vd: Độc Tôn Kỹ, Thức Tỉnh Kỹ..."
                className="flex-1 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
              <input
                type="color"
                value={newTagColor}
                onChange={(e) => setNewTagColor(e.target.value)}
                className="h-8 w-10 rounded cursor-pointer bg-transparent"
                title="Chọn màu nhãn"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-neutral-950 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm
              </button>
            </form>

            <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
              {tagItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold"
                    style={
                      item.name === "Diễn Sinh Kỹ"
                        ? {
                            backgroundColor: "#0a0a0a",
                            borderColor: "#f59e0b",
                            color: "#fcd34d",
                          }
                        : item.color_hex
                        ? {
                            backgroundColor: `${item.color_hex}22`,
                            borderColor: `${item.color_hex}66`,
                            color: item.color_hex,
                          }
                        : undefined
                    }
                  >
                    {item.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTax(item);
                        setEditTaxName(item.name);
                        setEditTaxColor(item.color_hex || "#d4aa58");
                      }}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                      title="Sửa"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTaxonomy(item)}
                      className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                      title="Xóa"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Column 2: Trigger Frequencies */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-serif-title text-base font-bold text-emerald-400">
                Tần suất / Giới hạn phát động ({freqItems.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Hiển thị trong ô Select riêng của từng kỹ năng (vd: Giai đoạn ra bài 1 lần, Mỗi lượt 1 hạng mục 1 lần...) và tự động khớp khi quét OCR.
              </p>
            </div>

            <form
              onSubmit={(e) => handleAddTaxonomy(e, "frequency")}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                value={newFreqName}
                onChange={(e) => setNewFreqName(e.target.value)}
                placeholder="vd: Mỗi lượt 1 hạng mục 1 lần..."
                className="flex-1 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
              <input
                type="color"
                value={newFreqColor}
                onChange={(e) => setNewFreqColor(e.target.value)}
                className="h-8 w-10 rounded cursor-pointer bg-transparent"
                title="Chọn màu badge tần suất"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-neutral-950 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm
              </button>
            </form>

            <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
              {freqItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span
                    className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold"
                    style={{
                      backgroundColor: `${item.color_hex || "#10b981"}22`,
                      borderColor: `${item.color_hex || "#10b981"}66`,
                      color: item.color_hex || "#10b981",
                    }}
                  >
                    {item.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTax(item);
                        setEditTaxName(item.name);
                        setEditTaxColor(item.color_hex || "#10b981");
                      }}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                      title="Sửa"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTaxonomy(item)}
                      className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                      title="Xóa"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 3: PACKS & FACTIONS ==================== */}
      {activeTab === "packs_factions" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Packs */}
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

            <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
              {packs.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold">{p.name}</span>
                    {p.code_prefix && (
                      <span className="ml-1.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        [{p.code_prefix}]
                      </span>
                    )}
                    <span className="ml-1.5 rounded border gold-border px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {GAME_MODE_LABELS[getEffectiveGameMode(p.game_mode)]}
                    </span>
                    <span
                      className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        p.is_diy
                          ? "bg-amber-500/20 text-amber-400"
                          : "bg-emerald-500/15 text-emerald-400"
                      }`}
                    >
                      {p.is_diy ? "DIY" : "Chính thức"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditPack(p)}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                      title="Sửa Pack"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePack(p.id, p.name)}
                      className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                      title="Xóa Pack"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Factions */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
              Quản lý Thế lực ({factions.length})
            </h2>

            <form
              onSubmit={handleCreateFaction}
              className="grid grid-cols-12 gap-2"
            >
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

            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border gold-border">
              {factions.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-white"
                      style={{ backgroundColor: f.color_hex }}
                    >
                      {f.name_zh && (
                        <span className="font-serif-title">{f.name_zh}</span>
                      )}
                      <span>{f.name}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                      slug: {f.slug} • #{f.sort_order}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditFaction(f)}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                      title="Sửa Thế lực"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFaction(f)}
                      className="p-1 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                      title="Xóa Thế lực"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: SETTINGS & BACKUP ==================== */}
      {activeTab === "settings" && (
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

          {/* Cloudinary Orphan Cleaner */}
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
      )}

      {/* ==================== MODAL: BAN USER ==================== */}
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
              Tài khoản bị khóa sẽ không thể Thêm/Sửa lá bài, Tạo/Sửa Pack, Upload ảnh hay Bình luận (chỉ đọc kho bài).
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
                  <option value="permanent">Vĩnh viễn (cho đến khi Admin gỡ)</option>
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

      {/* ==================== MODAL: EDIT TAXONOMY ==================== */}
      {editingTax && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-sm rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Sửa {editingTax.kind === "tag" ? "Nhãn kỹ năng" : "Tần suất"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTax(null)}
                className="p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTaxonomyEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editTaxName}
                onChange={(e) => setEditTaxName(e.target.value)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">Màu badge:</span>
                <input
                  type="color"
                  value={editTaxColor}
                  onChange={(e) => setEditTaxColor(e.target.value)}
                  className="h-8 w-12 rounded cursor-pointer bg-transparent"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTax(null)}
                  className="rounded-lg border gold-border px-3 py-1.5 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-gold)] px-4 py-1.5 text-xs font-semibold text-neutral-950 cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT PACK ==================== */}
      {editingPack && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Sửa Pack: {editingPack.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPack(null)}
                className="p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSavePackEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editPackName}
                onChange={(e) => setEditPackName(e.target.value)}
                placeholder="Tên Pack"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editPackMode}
                  onChange={(e) =>
                    setEditPackMode(e.target.value as "guozhan" | "standard")
                  }
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                >
                  <option value="guozhan">Quốc Chiến</option>
                  <option value="standard">Vương Triều</option>
                </select>
                <select
                  value={editPackIsDiy ? "diy" : "official"}
                  onChange={(e) => setEditPackIsDiy(e.target.value === "diy")}
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                >
                  <option value="official">Chính thức</option>
                  <option value="diy">DIY</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={editPackPrefix}
                  onChange={(e) => setEditPackPrefix(e.target.value)}
                  placeholder="Mã tiền tố"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-mono"
                />
                <input
                  type="number"
                  value={editPackSort}
                  onChange={(e) => setEditPackSort(e.target.value)}
                  placeholder="Thứ tự sắp xếp"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPack(null)}
                  className="rounded-lg border gold-border px-3 py-1.5 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-gold)] px-4 py-1.5 text-xs font-semibold text-neutral-950 cursor-pointer"
                >
                  Lưu Pack
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT FACTION ==================== */}
      {editingFaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-sm rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                Sửa Thế lực: {editingFaction.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingFaction(null)}
                className="p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFactionEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editFacName}
                onChange={(e) => setEditFacName(e.target.value)}
                placeholder="Tên thế lực"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={editFacZh}
                  onChange={(e) => setEditFacZh(e.target.value)}
                  placeholder="Chữ Hán"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                />
                <input
                  type="color"
                  value={editFacColor}
                  onChange={(e) => setEditFacColor(e.target.value)}
                  className="h-9 w-full rounded cursor-pointer bg-transparent"
                />
                <input
                  type="number"
                  value={editFacSort}
                  onChange={(e) => setEditFacSort(e.target.value)}
                  placeholder="Thứ tự"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingFaction(null)}
                  className="rounded-lg border gold-border px-3 py-1.5 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-gold)] px-4 py-1.5 text-xs font-semibold text-neutral-950 cursor-pointer"
                >
                  Lưu Thế lực
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
