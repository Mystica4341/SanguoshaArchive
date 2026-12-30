"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Crop,
  GitPullRequest,
  Layers,
  Settings,
  Shield,
  Tag,
  Users,
  Wrench,
} from "lucide-react";
import type {
  Faction,
  Pack,
  Profile,
  SkillTaxonomyItem,
} from "@/types/database";
import { AdminProposalsTab } from "./admin/AdminProposalsTab";
import { AdminUsersTab } from "./admin/AdminUsersTab";
import { AdminTaxonomyTab } from "./admin/AdminTaxonomyTab";
import { AdminPacksFactionsTab } from "./admin/AdminPacksFactionsTab";
import { AdminSettingsTab } from "./admin/AdminSettingsTab";

interface AdminDashboardProps {
  initialFactions: Faction[];
  initialPacks: Pack[];
  initialSkillTaxonomy: SkillTaxonomyItem[];
  currentUserId: string;
}

type AdminTab =
  | "proposals"
  | "users"
  | "taxonomy"
  | "packs_factions"
  | "settings";

export function AdminDashboard({
  initialFactions,
  initialPacks,
  initialSkillTaxonomy,
  currentUserId,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("proposals");

  const [factions, setFactions] = useState<Faction[]>(initialFactions);
  const [packs, setPacks] = useState<Pack[]>(initialPacks);
  const [taxonomy, setTaxonomy] =
    useState<SkillTaxonomyItem[]>(initialSkillTaxonomy);
  const [users, setUsers] = useState<Profile[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [ocrServiceUrl, setOcrServiceUrl] = useState("");
  const [ocrHasSecret, setOcrHasSecret] = useState(false);
  const [ocrEnvFallbackUrl, setOcrEnvFallbackUrl] = useState("");
  const [pendingProposalsCount, setPendingProposalsCount] = useState(0);

  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.discord_webhook_url) setWebhookUrl(d.discord_webhook_url);
        if (typeof d?.ocr_service_url === "string") {
          setOcrServiceUrl(d.ocr_service_url);
        }
        if (typeof d?.ocr_service_has_secret === "boolean") {
          setOcrHasSecret(d.ocr_service_has_secret);
        }
        if (typeof d?.ocr_env_fallback_url === "string") {
          setOcrEnvFallbackUrl(d.ocr_env_fallback_url);
        }
      })
      .catch(() => {});

    fetch("/api/admin/users")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.users) setUsers(d.users);
      })
      .catch(() => {});

    fetch("/api/proposals?status=pending")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (typeof d?.pendingCount === "number") {
          setPendingProposalsCount(d.pendingCount);
        }
      })
      .catch(() => {});
  }, []);

  const flash = useCallback((type: "ok" | "err", text: string) => {
    setMessage({ type, text });
    window.setTimeout(() => setMessage(null), 5500);
  }, []);

  const TABS: Array<{
    id: AdminTab;
    label: string;
    icon: typeof Users;
    badge?: number;
  }> = [
    {
      id: "proposals",
      label: "Đề xuất chờ duyệt",
      icon: GitPullRequest,
      badge: pendingProposalsCount,
    },
    { id: "users", label: `Thành viên & Ban (${users.length})`, icon: Users },
    {
      id: "taxonomy",
      label: `Tag Kỹ năng & Tần suất (${taxonomy.length})`,
      icon: Tag,
    },
    {
      id: "packs_factions",
      label: `Pack (${packs.length}) & Thế lực (${factions.length})`,
      icon: Layers,
    },
    { id: "settings", label: "Cài đặt & Backup", icon: Settings },
  ];

  return (
    <div className="space-y-6">
      <section className="surface-card rounded-2xl px-5 py-4 space-y-4">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-purple-400 shrink-0" />
          <h1 className="font-serif-title text-xl sm:text-2xl font-bold tracking-tight">
            Quản trị
          </h1>
        </div>

        <div className="flex flex-wrap gap-2 border-t gold-border pt-3.5">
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
                    ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] shadow-sm"
                    : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
                {typeof t.badge === "number" && t.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] font-bold ${
                      active
                        ? "bg-neutral-950 text-sky-400"
                        : "bg-sky-500 text-neutral-950"
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
          <Link
            href="/play/studio"
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
          >
            <Wrench className="h-3.5 w-3.5" />
            Game Studio
          </Link>
          <Link
            href="/play/portrait-cropper"
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3.5 py-2 text-xs font-bold text-purple-300 hover:bg-purple-500/25 transition-colors"
          >
            <Crop className="h-3.5 w-3.5" />
            Cắt ảnh tướng
          </Link>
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

      {activeTab === "proposals" && (
        <AdminProposalsTab
          onFlash={flash}
          onPendingCountChange={setPendingProposalsCount}
        />
      )}

      {activeTab === "users" && (
        <AdminUsersTab
          users={users}
          setUsers={setUsers}
          currentUserId={currentUserId}
          onFlash={flash}
        />
      )}

      {activeTab === "taxonomy" && (
        <AdminTaxonomyTab
          taxonomy={taxonomy}
          setTaxonomy={setTaxonomy}
          onFlash={flash}
        />
      )}

      {activeTab === "packs_factions" && (
        <AdminPacksFactionsTab
          packs={packs}
          setPacks={setPacks}
          factions={factions}
          setFactions={setFactions}
          onFlash={flash}
        />
      )}

      {activeTab === "settings" && (
        <AdminSettingsTab
          webhookUrl={webhookUrl}
          setWebhookUrl={setWebhookUrl}
          ocrServiceUrl={ocrServiceUrl}
          setOcrServiceUrl={setOcrServiceUrl}
          ocrHasSecret={ocrHasSecret}
          setOcrHasSecret={setOcrHasSecret}
          ocrEnvFallbackUrl={ocrEnvFallbackUrl}
          onFlash={flash}
        />
      )}
    </div>
  );
}
