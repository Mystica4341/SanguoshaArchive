"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Crop,
  Database,
  Layers,
  Loader2,
  ScrollText,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import type { StudioSnapshotPayload } from "@/lib/game-studio/types";
import type { SkillTaxonomyItem } from "@/types/database";
import {
  GeneralsTab,
  type ArchiveGeneralSummary,
  type ArchivePackSummary,
} from "./GeneralsTab";
import { SkillsTab } from "./SkillsTab";
import { CardsTab } from "./CardsTab";
import { DeckTab } from "./DeckTab";

type StudioTabId = "generals" | "skills" | "cards" | "deck";

interface SnapshotResponse extends StudioSnapshotPayload {
  archiveGenerals?: ArchiveGeneralSummary[];
  skillTaxonomy?: SkillTaxonomyItem[];
  archivePacks?: ArchivePackSummary[];
  error?: string;
}

export function GameStudioClient() {
  const [tab, setTab] = useState<StudioTabId>("generals");
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadSnapshot = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/game/studio/snapshot", {
        cache: "no-store",
      });
      const data = (await res.json()) as SnapshotResponse;
      if (!res.ok) {
        setError(data.error ?? "Không tải được dữ liệu Game Studio.");
        return;
      }
      setSnapshot(data);
    } catch {
      setError("Lỗi kết nối khi tải Game Studio.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#12151b] text-slate-100">
      {/* TOP BAR */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 bg-[#181c24] px-5 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/play"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600/70 bg-[#212631] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Về Sảnh Game
          </Link>
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-amber-300" />
            <h1 className="font-serif-title text-base sm:text-lg font-bold tracking-wide text-slate-100">
              TAM QUỐC SÁT · GAME STUDIO
            </h1>
          </div>

          {snapshot && (
            <span
              title={
                snapshot.migrationNeeded
                  ? "Chưa chạy file supabase/migrations/009_game_studio.sql trên Supabase Dashboard — đang tạm lưu vào src/data/game-studio-local.json"
                  : "Đang đồng bộ trực tiếp với Supabase DB"
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                snapshot.backend === "supabase"
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-200"
              }`}
            >
              <Database className="h-3 w-3" />
              {snapshot.backend === "supabase"
                ? "Supabase DB"
                : "Local JSON Fallback"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/play/portrait-cropper"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600/70 bg-[#212631] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400/70 hover:text-sky-200"
          >
            <Crop className="h-3.5 w-3.5" />
            Cắt ảnh tướng
          </Link>
        </div>
      </header>

      {/* TAB BAR */}
      <nav className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 bg-[#161a21] px-5 py-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              {
                id: "generals",
                label: `Tướng (${snapshot?.generals.length ?? 0})`,
                icon: Users,
              },
              {
                id: "skills",
                label: `Kỹ năng (${snapshot?.skills.length ?? 0})`,
                icon: Sparkles,
              },
              {
                id: "cards",
                label: `Bài đánh (${snapshot?.cards.length ?? 0})`,
                icon: ScrollText,
              },
              {
                id: "deck",
                label: "Bộ bài (Deck Setup)",
                icon: Layers,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "border-amber-400/80 bg-amber-400 text-slate-950 shadow-sm"
                    : "border-slate-700/60 bg-[#1e232d] text-slate-300 hover:border-slate-500 hover:text-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {toast && (
          <div className="rounded-lg border border-emerald-400/50 bg-emerald-950/80 px-3 py-1 text-xs font-bold text-emerald-200">
            {toast}
          </div>
        )}
      </nav>

      {/* BODY */}
      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-amber-200">
          <Loader2 className="h-5 w-5 animate-spin" />
          Đang tải Game Studio...
        </div>
      ) : error || !snapshot ? (
        <div className="flex flex-1 items-center justify-center text-sm text-red-300">
          {error ?? "Không tải được dữ liệu."}
        </div>
      ) : (
        <>
          {tab === "generals" && (
            <GeneralsTab
              generals={snapshot.generals}
              skills={snapshot.skills}
              archiveGenerals={snapshot.archiveGenerals ?? []}
              archivePacks={snapshot.archivePacks ?? []}
              skillTaxonomy={snapshot.skillTaxonomy ?? []}
              onRefresh={loadSnapshot}
              onJumpToNewSkill={() => setTab("skills")}
              onToast={showToast}
            />
          )}
          {tab === "skills" && (
            <SkillsTab
              skills={snapshot.skills}
              archiveGenerals={snapshot.archiveGenerals ?? []}
              onRefresh={loadSnapshot}
              onToast={showToast}
            />
          )}
          {tab === "cards" && (
            <CardsTab
              cards={snapshot.cards}
              onRefresh={loadSnapshot}
              onToast={showToast}
            />
          )}
          {tab === "deck" && (
            <DeckTab
              cards={snapshot.cards}
              onRefresh={loadSnapshot}
              onToast={showToast}
            />
          )}
        </>
      )}
    </div>
  );
}
