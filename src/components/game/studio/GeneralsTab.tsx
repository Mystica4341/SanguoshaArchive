"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Crop,
  Download,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UploadCloud,
  UserPlus,
  X,
} from "lucide-react";
import {
  FACTION_COLORS,
  FACTION_LABELS,
  type GeneralSkillMeta,
  type GeneralVariant,
} from "@/game-engine";
import type {
  StudioGeneralRecord,
  StudioSkillRecord,
} from "@/lib/game-studio/types";
import type { SkillTaxonomyItem } from "@/types/database";
import { GeneralArchiveDetailPane } from "../GeneralArchiveDetailPane";

export interface ArchivePackSummary {
  id: string;
  name: string;
  slug: string;
  gameMode: string;
  isDiy: boolean;
}

export interface ArchiveGeneralSummary {
  id: string;
  slug?: string;
  isDiy?: boolean;
  cardCode?: string | null;
  packNumber?: string | null;
  name: string;
  nameZh?: string | null;
  title: string | null;
  titleZh?: string | null;
  hp: number | null;
  hpMax?: number | null;
  gender: string | null;
  factionSlug: string | null;
  secondaryFactionSlug: string | null;
  packId?: string | null;
  packName: string | null;
  companion: string | null;
  faqNotes?: string | null;
  isVerified?: boolean;
  imageUrl: string | null;
  skills: Array<{
    name: string;
    name_zh?: string | null;
    description: string;
    description_zh?: string | null;
    tags?: string[];
    frequency?: string | null;
  }>;
}

interface GeneralsTabProps {
  generals: StudioGeneralRecord[];
  skills: StudioSkillRecord[];
  archiveGenerals: ArchiveGeneralSummary[];
  archivePacks?: ArchivePackSummary[];
  skillTaxonomy?: SkillTaxonomyItem[];
  onRefresh: () => Promise<void>;
  onJumpToNewSkill: (
    suggestedName?: string,
    suggestedDesc?: string,
    suggestedTags?: string[]
  ) => void;
  onToast: (msg: string) => void;
}

function normalizeVi(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function slugifyId(name: string): string {
  return (
    "gz_" +
    normalizeVi(name)
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
  );
}

function slugifySkillId(name: string): string {
  return normalizeVi(name)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function mapArchiveFaction(
  slug?: string | null
): "wei" | "shu" | "wu" | "qun" {
  const s = (slug ?? "").toLowerCase();
  if (s.includes("wei") || s.includes("nguy")) return "wei";
  if (s.includes("shu") || s.includes("thuc")) return "shu";
  if (s.includes("wu") || s.includes("ngo")) return "wu";
  return "qun";
}

function emptyGeneral(): StudioGeneralRecord {
  return {
    id: "",
    archiveCardId: null,
    archiveSlug: null,
    cardCode: null,
    packNumber: null,
    name: "",
    nameZh: null,
    title: "",
    titleZh: null,
    packName: "Studio Custom",
    faction: "wei",
    secondaryFaction: null,
    hp: 2,
    hpMax: 2,
    gender: "male",
    imageUrl: "",
    skillIds: [],
    companionNames: [],
    faqNotes: null,
    isVerified: false,
    isDiy: false,
    hasUncodedSkills: false,
    allowIncompletePlay: false,
    enabled: true,
    isBuiltIn: false,
  };
}

export function GeneralsTab({
  generals,
  skills,
  archiveGenerals,
  archivePacks = [],
  skillTaxonomy = [],
  onRefresh,
  onJumpToNewSkill,
  onToast,
}: GeneralsTabProps) {
  const [search, setSearch] = useState("");
  const [factionFilter, setFactionFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string>(generals[0]?.id ?? "");
  const [draft, setDraft] = useState<StudioGeneralRecord>(
    generals[0] ?? emptyGeneral()
  );
  const [companionText, setCompanionText] = useState<string>(
    (generals[0]?.companionNames ?? []).join(", ")
  );
  const [saving, setSaving] = useState(false);
  const [showArchivePreview, setShowArchivePreview] = useState(true);

  // Archive Import Drawer
  const [importOpen, setImportOpen] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [archivePackFilter, setArchivePackFilter] = useState<string>("all");

  // Push-to-Archive Modal
  const [pushModalOpen, setPushModalOpen] = useState(false);
  const [pushPackId, setPushPackId] = useState<string>("");
  const [pushCardCode, setPushCardCode] = useState<string>("");
  const [pushPackNumber, setPushPackNumber] = useState<string>("");
  const [pushIsDiy, setPushIsDiy] = useState<boolean>(false);
  const [pushSummary, setPushSummary] = useState<string>("");
  const [pushing, setPushing] = useState(false);

  const archiveById = useMemo(
    () => new Map(archiveGenerals.map((a) => [a.id, a])),
    [archiveGenerals]
  );

  const linkedArchiveRow = useMemo(() => {
    if (!draft.archiveCardId) return null;
    return archiveById.get(draft.archiveCardId) ?? null;
  }, [draft.archiveCardId, archiveById]);

  const existingArchiveIdsInGame = useMemo(
    () =>
      new Set(
        generals.map((g) => g.archiveCardId).filter((id): id is string => Boolean(id))
      ),
    [generals]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return generals.filter((g) => {
      if (factionFilter !== "all" && g.faction !== factionFilter) return false;
      if (
        q &&
        !`${g.name} ${g.title ?? ""} ${g.id} ${g.cardCode ?? ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [generals, search, factionFilter]);

  const archivePackNames = useMemo(() => {
    const set = new Set<string>();
    for (const a of archiveGenerals) {
      if (a.packName) set.add(a.packName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [archiveGenerals]);

  const filteredArchive = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    return archiveGenerals
      .filter((a) => {
        if (archivePackFilter !== "all" && a.packName !== archivePackFilter) {
          return false;
        }
        if (
          q &&
          !`${a.name} ${a.title ?? ""} ${a.packName ?? ""} ${a.cardCode ?? ""}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 60);
  }, [archiveGenerals, archiveSearch, archivePackFilter]);

  // Build live Archive-style preview GeneralVariant from current draft + linkedArchiveRow + skills registry!
  const previewVariant = useMemo<GeneralVariant>(() => {
    const skillsById = new Map(skills.map((s) => [s.id, s]));
    const skillsByName = new Map(skills.map((s) => [normalizeVi(s.name), s]));
    const companions = companionText
      .split(/[,;/|]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const skillsMeta: GeneralSkillMeta[] = [];
    if (linkedArchiveRow && linkedArchiveRow.skills.length > 0) {
      for (const ask of linkedArchiveRow.skills) {
        const matched =
          draft.skillIds
            .map((sid) => skillsById.get(sid))
            .find((s) => s && normalizeVi(s.name) === normalizeVi(ask.name)) ??
          skillsById.get(slugifySkillId(ask.name)) ??
          skillsByName.get(normalizeVi(ask.name));
        skillsMeta.push({
          id: matched?.id ?? slugifySkillId(ask.name),
          name: ask.name,
          nameZh: ask.name_zh ?? null,
          description: ask.description,
          descriptionZh: ask.description_zh ?? null,
          tags: ask.tags ?? [],
          frequency: ask.frequency ?? null,
          isCoded: Boolean(matched),
        });
      }
      // Include any extra skills checked in Studio that aren't yet on Archive
      for (const sid of draft.skillIds) {
        const sk = skillsById.get(sid);
        if (!sk) continue;
        if (
          !skillsMeta.some(
            (m) =>
              m.id === sid || normalizeVi(m.name) === normalizeVi(sk.name)
          )
        ) {
          skillsMeta.push({
            id: sk.id,
            name: sk.name,
            description: sk.description,
            tags: sk.tags,
            frequency: sk.frequency,
            isCoded: true,
          });
        }
      }
    } else {
      for (const sid of draft.skillIds) {
        const sk = skillsById.get(sid);
        skillsMeta.push({
          id: sid,
          name: sk?.name ?? sid,
          description: sk?.description ?? "",
          tags: sk?.tags ?? [],
          frequency: sk?.frequency ?? null,
          isCoded: Boolean(sk),
        });
      }
    }

    return {
      id: draft.id || slugifyId(draft.name || "custom"),
      archiveCardId: draft.archiveCardId ?? undefined,
      archiveSlug: linkedArchiveRow?.slug ?? draft.archiveSlug ?? null,
      cardCode: linkedArchiveRow?.cardCode ?? draft.cardCode ?? null,
      packNumber: linkedArchiveRow?.packNumber ?? draft.packNumber ?? null,
      name: draft.name || "(Chưa đặt tên)",
      nameZh: linkedArchiveRow?.nameZh ?? draft.nameZh ?? null,
      title: draft.title || linkedArchiveRow?.title || null,
      titleZh: linkedArchiveRow?.titleZh ?? draft.titleZh ?? null,
      packName: draft.packName || linkedArchiveRow?.packName || null,
      faction: draft.faction,
      secondaryFaction: draft.secondaryFaction,
      hp: draft.hp,
      hpMax: linkedArchiveRow?.hpMax ?? draft.hpMax ?? draft.hp,
      gender: draft.gender,
      imageUrl: draft.imageUrl || linkedArchiveRow?.imageUrl || null,
      skillIds: draft.skillIds,
      skillsMeta,
      companionNames: companions,
      faqNotes: linkedArchiveRow?.faqNotes ?? draft.faqNotes ?? null,
      isVerified: linkedArchiveRow?.isVerified ?? draft.isVerified,
      isDiy: linkedArchiveRow?.isDiy ?? draft.isDiy,
      hasUncodedSkills: skillsMeta.some((s) => s.isCoded === false),
      allowIncompletePlay: draft.allowIncompletePlay,
    };
  }, [draft, companionText, linkedArchiveRow, skills]);

  const selectGeneral = (g: StudioGeneralRecord) => {
    setSelectedId(g.id);
    setDraft({
      ...g,
      skillIds: [...g.skillIds],
      companionNames: [...g.companionNames],
    });
    setCompanionText(g.companionNames.join(", "));
  };

  const handleNew = () => {
    const blank = emptyGeneral();
    setSelectedId("__new__");
    setDraft(blank);
    setCompanionText("");
  };

  const applyArchiveRowToDraft = (
    row: ArchiveGeneralSummary,
    keepExistingId = false
  ) => {
    const genId = keepExistingId && draft.id ? draft.id : slugifyId(row.name);
    const companions = row.companion
      ? row.companion
          .split(/[,;/|]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const matchedSkillIds: string[] = [];
    for (const ask of row.skills) {
      const found =
        skills.find((s) => normalizeVi(s.name) === normalizeVi(ask.name)) ??
        skills.find((s) => s.id === slugifySkillId(ask.name));
      if (found) matchedSkillIds.push(found.id);
    }

    const next: StudioGeneralRecord = {
      ...draft,
      id: genId,
      archiveCardId: row.id,
      archiveSlug: row.slug ?? null,
      cardCode: row.cardCode ?? null,
      packNumber: row.packNumber ?? null,
      name: row.name,
      nameZh: row.nameZh ?? null,
      title: row.title ?? "",
      titleZh: row.titleZh ?? null,
      packName: row.packName ?? "Quốc Chiến",
      faction: mapArchiveFaction(row.factionSlug),
      secondaryFaction: row.secondaryFactionSlug
        ? mapArchiveFaction(row.secondaryFactionSlug)
        : null,
      hp: row.hp && row.hp > 0 ? row.hp : 2,
      hpMax: row.hpMax ?? row.hp ?? 2,
      gender:
        row.gender === "female"
          ? "female"
          : row.gender === "unknown"
            ? "unknown"
            : "male",
      imageUrl: keepExistingId && draft.imageUrl ? draft.imageUrl : (row.imageUrl ?? ""),
      skillIds: matchedSkillIds,
      companionNames: companions,
      faqNotes: row.faqNotes ?? null,
      isVerified: Boolean(row.isVerified),
      isDiy: Boolean(row.isDiy),
      hasUncodedSkills: matchedSkillIds.length < row.skills.length,
      enabled: true,
      isBuiltIn: keepExistingId ? draft.isBuiltIn : false,
    };
    if (!keepExistingId) {
      const existingById = generals.find((g) => g.id === genId);
      setSelectedId(existingById ? existingById.id : "__new__");
    }
    setDraft(next);
    setCompanionText(companions.join(", "));
    setImportOpen(false);
    const missing = row.skills.length - matchedSkillIds.length;
    onToast(
      `Đã đồng bộ [${row.name}] từ Archive (${matchedSkillIds.length}/${row.skills.length} skill đã code${missing > 0 ? ` · ⚠ ${missing} skill chưa code` : ""}). Bấm LƯU & HOT-RELOAD để áp dụng!`
    );
  };

  const toggleSkill = (sid: string) => {
    setDraft((prev) => ({
      ...prev,
      skillIds: prev.skillIds.includes(sid)
        ? prev.skillIds.filter((x) => x !== sid)
        : [...prev.skillIds, sid],
    }));
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      onToast("Vui lòng nhập Tên tướng.");
      return;
    }
    const finalId = draft.id.trim() || slugifyId(draft.name);
    setSaving(true);
    try {
      const payload: StudioGeneralRecord = {
        ...draft,
        id: finalId,
        companionNames: companionText
          .split(/[,;/|]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = await fetch("/api/game/studio/generals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        hotReloaded?: boolean;
        backend?: string;
      };
      if (!res.ok || !data.ok) {
        onToast(`Lỗi: ${data.error ?? "Lưu thất bại"}`);
        return;
      }
      await onRefresh();
      setSelectedId(finalId);
      setDraft(payload);
      onToast(
        `Đã lưu tướng [${payload.name}] (${data.backend === "supabase" ? "Supabase" : "Local JSON"} · ${data.hotReloaded ? "Hot-reload OK" : "Chưa sync game-server"})!`
      );
    } finally {
      setSaving(false);
    }
  };

  const openPushToArchiveModal = () => {
    if (!draft.name.trim()) {
      onToast("Hãy nhập Tên tướng trước khi đẩy lên Archive.");
      return;
    }
    const matchedPack =
      archivePacks.find((p) => p.id === linkedArchiveRow?.packId) ??
      archivePacks.find(
        (p) =>
          draft.packName &&
          normalizeVi(p.name) === normalizeVi(draft.packName)
      ) ??
      archivePacks.find((p) => p.gameMode === "guozhan") ??
      archivePacks[0];

    setPushPackId(matchedPack?.id ?? "");
    setPushCardCode(linkedArchiveRow?.cardCode ?? draft.cardCode ?? "");
    setPushPackNumber(linkedArchiveRow?.packNumber ?? draft.packNumber ?? "");
    setPushIsDiy(linkedArchiveRow?.isDiy ?? matchedPack?.isDiy ?? false);
    setPushSummary(
      draft.archiveCardId
        ? "Đồng bộ cập nhật từ Game Studio"
        : "Import ngược tướng mới từ Game Studio"
    );
    setPushModalOpen(true);
  };

  const handlePushToArchive = async () => {
    if (!pushPackId) {
      onToast("Vui lòng chọn Pack trên Archive.");
      return;
    }
    setPushing(true);
    try {
      const finalId = draft.id.trim() || slugifyId(draft.name);
      // Save local Studio record first if brand new
      if (selectedId === "__new__") {
        await fetch("/api/game/studio/generals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...draft,
            id: finalId,
            companionNames: companionText
              .split(/[,;/|]+/)
              .map((s) => s.trim())
              .filter(Boolean),
          }),
        });
      }

      const skillsPayload = previewVariant.skillsMeta.map((sk) => ({
        id: sk.id,
        name: sk.name,
        name_zh: sk.nameZh ?? null,
        tags: sk.tags ?? [],
        frequency: sk.frequency ?? null,
        description: sk.description,
        description_zh: sk.descriptionZh ?? null,
      }));

      const res = await fetch("/api/game/studio/generals/push-archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generalId: finalId,
          mode: draft.archiveCardId ? "update" : "create",
          archiveCardId: draft.archiveCardId,
          packId: pushPackId,
          isDiy: pushIsDiy,
          name: draft.name.trim(),
          nameZh: draft.nameZh ?? null,
          title: draft.title ?? null,
          titleZh: draft.titleZh ?? null,
          cardCode: pushCardCode.trim() || null,
          packNumber: pushPackNumber.trim() || null,
          factionSlug: draft.faction,
          secondaryFactionSlug: draft.secondaryFaction,
          hp: draft.hp,
          hpMax: draft.hpMax ?? draft.hp,
          gender: draft.gender,
          companion: companionText.trim() || null,
          faqNotes: draft.faqNotes ?? null,
          imageUrl: draft.imageUrl ?? null,
          skills: skillsPayload,
          summary: pushSummary.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        action?: "created" | "updated";
        card?: { id: string; slug: string; name: string; packName: string };
        error?: string;
      };
      if (!res.ok || !data.ok || !data.card) {
        onToast(`Lỗi đẩy Archive: ${data.error ?? "Thất bại"}`);
        return;
      }

      setPushModalOpen(false);
      await onRefresh();
      setSelectedId(finalId);
      setDraft((prev) => ({
        ...prev,
        id: finalId,
        archiveCardId: data.card!.id,
        archiveSlug: data.card!.slug,
        packName: data.card!.packName,
        cardCode: pushCardCode.trim() || prev.cardCode,
        packNumber: pushPackNumber.trim() || prev.packNumber,
      }));
      onToast(
        data.action === "created"
          ? `Đã tạo mới [${data.card.name}] trên Archive (${data.card.packName}) và liên kết 2 chiều!`
          : `Đã cập nhật [${data.card.name}] lên Archive (${data.card.packName}) + ghi Changelog!`
      );
    } finally {
      setPushing(false);
    }
  };

  const handleDelete = async () => {
    if (!draft.id || saving) return;
    if (
      !window.confirm(
        draft.isBuiltIn
          ? `Xóa bản chỉnh sửa của tướng [${draft.name}] (quay về mặc định)?`
          : `Xóa tướng tùy chỉnh [${draft.name}]?`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/game/studio/generals?id=${encodeURIComponent(draft.id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await onRefresh();
        onToast(`Đã xóa/reset tướng [${draft.name}].`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`grid min-h-0 flex-1 grid-cols-1 ${
        showArchivePreview
          ? "lg:grid-cols-[290px_1fr_390px]"
          : "lg:grid-cols-[310px_1fr]"
      }`}
    >
      {/* LEFT LIST */}
      <aside className="flex min-h-0 flex-col border-b border-amber-500/20 bg-[#15110d] lg:border-b-0 lg:border-r">
        <div className="space-y-2 border-b border-amber-500/15 p-3">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={handleNew}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-black text-black hover:bg-amber-400"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Tướng mới
            </button>
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              Import Archive
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tướng, mã thẻ..."
              className="w-full rounded-lg border border-stone-700 bg-black/50 py-1.5 pl-8 pr-2.5 text-xs text-stone-100 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(["all", "wei", "shu", "wu", "qun"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFactionFilter(f)}
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  factionFilter === f
                    ? "border border-amber-400/60 bg-amber-500/25 text-amber-200"
                    : "border border-stone-800 bg-stone-900 text-stone-400 hover:text-stone-200"
                }`}
              >
                {f === "all" ? `Tất cả (${generals.length})` : FACTION_LABELS[f]}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {filtered.map((g) => {
            const active = selectedId === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => selectGeneral(g)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? "border-amber-400 bg-amber-500/20 text-amber-100"
                    : "border-transparent bg-black/25 text-stone-300 hover:bg-black/45"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: FACTION_COLORS[g.faction] }}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{g.name}</p>
                    <p className="truncate text-[10px] text-stone-400">
                      {g.hp}♥ · {g.skillIds.length} skill
                      {g.packNumber ? ` · #${g.packNumber}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {g.hasUncodedSkills && (
                    <span
                      className="rounded bg-amber-500/25 px-1 py-0.5 text-[9px] font-bold text-amber-200"
                      title="Có kỹ năng chưa code"
                    >
                      ⚠
                    </span>
                  )}
                  {g.archiveCardId && (
                    <span
                      className="rounded bg-sky-500/20 px-1 py-0.5 text-[9px] font-bold text-sky-300"
                      title="Đã liên kết Archive (sync live)"
                    >
                      🔗
                    </span>
                  )}
                  <span className="rounded bg-stone-900 px-1.5 py-0.5 text-[10px] text-stone-400">
                    {g.enabled ? (g.isBuiltIn ? "Core" : "Custom") : "Ẩn"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* CENTER EDITOR */}
      <main className="min-h-0 overflow-y-auto bg-[#0e0b09] p-5">
        {importOpen && (
          <div className="mb-5 rounded-xl border border-sky-400/40 bg-sky-950/25 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black text-sky-200">
                📥 IMPORT TƯỚNG TỪ SANGUOSHA ARCHIVE ({archiveGenerals.length} lá)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="text-xs text-stone-400 hover:text-white"
              >
                Đóng
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_220px]">
              <input
                value={archiveSearch}
                onChange={(e) => setArchiveSearch(e.target.value)}
                placeholder="Gõ tên tướng, xưng hào hoặc mã thẻ..."
                className="w-full rounded-lg border border-sky-400/40 bg-black/60 px-3 py-2 text-xs text-stone-100 focus:border-sky-300 focus:outline-none"
              />
              <select
                value={archivePackFilter}
                onChange={(e) => setArchivePackFilter(e.target.value)}
                className="rounded-lg border border-sky-400/40 bg-black/60 px-2.5 py-2 text-xs text-sky-100 focus:border-sky-300 focus:outline-none"
              >
                <option value="all">Tất cả Pack Archive</option>
                {archivePackNames.map((pn) => (
                  <option key={pn} value={pn}>
                    {pn}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {filteredArchive.map((row) => {
                const alreadyLinked = existingArchiveIdsInGame.has(row.id);
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => applyArchiveRowToDraft(row, false)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-stone-800 bg-black/45 px-2.5 py-2 text-left text-xs hover:border-sky-400"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-amber-100">
                        {row.name}
                        {row.packNumber ? (
                          <span className="ml-1.5 font-mono text-[10px] text-stone-400">
                            #{row.packNumber}
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-[10px] text-stone-400">
                        {row.packName ?? "Archive"} · {row.hp ?? "?"}♥ ·{" "}
                        {row.skills.length} skill
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        alreadyLinked
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-sky-500/20 text-sky-200"
                      }`}
                    >
                      {alreadyLinked ? "Đã có" : "Import"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mx-auto max-w-3xl space-y-4">
          {/* Header & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-3">
            <div>
              <h2 className="font-serif-title text-base font-black text-amber-200">
                {selectedId === "__new__"
                  ? "TẠO NHÂN VẬT MỚI"
                  : `CHỈNH SỬA: ${draft.name}`}
              </h2>
              <p className="text-[11px] text-stone-400">
                Archive là nguồn chuẩn metadata; bấm Đẩy lên Archive để đồng bộ 2 chiều.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowArchivePreview((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  showArchivePreview
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-stone-700 bg-stone-900 text-stone-300 hover:text-white"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview Archive
              </button>
              <button
                type="button"
                onClick={openPushToArchiveModal}
                disabled={saving || pushing}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/60 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                {draft.archiveCardId
                  ? "Đẩy cập nhật lên Archive"
                  : "Đẩy ngược lên Archive"}
              </button>
              {draft.id && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 px-2.5 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {draft.isBuiltIn ? "Reset" : "Xóa"}
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-amber-400 to-amber-600 px-3.5 py-1.5 text-xs font-black text-black shadow hover:from-amber-300 hover:to-amber-500 disabled:opacity-40"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                LƯU &amp; HOT-RELOAD
              </button>
            </div>
          </div>

          {/* Archive 2-Way Link Status Banner */}
          {linkedArchiveRow ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/40 bg-sky-950/25 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Link2 className="h-4 w-4 text-sky-300 shrink-0" />
                <span className="font-bold text-sky-100">
                  Đang liên kết Archive: {linkedArchiveRow.name}
                </span>
                <span className="rounded bg-black/40 px-1.5 py-0.5 text-[10px] text-sky-200">
                  {linkedArchiveRow.packName ?? "Archive"}
                  {linkedArchiveRow.packNumber
                    ? ` · #${linkedArchiveRow.packNumber}`
                    : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyArchiveRowToDraft(linkedArchiveRow, true)}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/30"
                >
                  <RefreshCw className="h-3 w-3" />
                  Sync từ Archive
                </button>
                {linkedArchiveRow.slug && (
                  <Link
                    href={`/cards/${linkedArchiveRow.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-stone-600 bg-stone-900 px-2 py-1 text-[11px] font-bold text-stone-200 hover:border-amber-400 hover:text-amber-200"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Mở trên Archive
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-700/70 bg-stone-900/50 px-3.5 py-2 text-xs text-stone-300">
              <span>
                Tướng này chưa gắn với lá nào trên Archive. Bạn có thể{" "}
                <strong className="text-sky-300">Đẩy ngược lên Archive</strong>{" "}
                hoặc chọn từ <strong className="text-sky-300">Import Archive</strong>.
              </span>
            </div>
          )}

          {/* Core Fields Grid */}
          <div className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Tên Tướng *
              </label>
              <input
                value={draft.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setDraft((prev) => ({
                    ...prev,
                    name,
                    id: selectedId === "__new__" ? slugifyId(name) : prev.id,
                  }));
                }}
                placeholder="vd: Tư Mã Ý"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                ID (duy nhất) *
              </label>
              <input
                value={draft.id}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, id: e.target.value }))
                }
                placeholder="vd: gz_si_ma_yi"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-amber-200 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Xưng hào (Title)
              </label>
              <input
                value={draft.title ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="vd: Lang Cố Chi Quỷ"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Thế lực chính
              </label>
              <select
                value={draft.faction}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    faction: e.target.value as StudioGeneralRecord["faction"],
                  }))
                }
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="wei">Ngụy</option>
                <option value="shu">Thục</option>
                <option value="wu">Ngô</option>
                <option value="qun">Quần</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Thế lực phụ (Song thế lực)
              </label>
              <select
                value={draft.secondaryFaction ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    secondaryFaction: e.target.value
                      ? (e.target.value as StudioGeneralRecord["faction"])
                      : null,
                  }))
                }
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="">Không có</option>
                <option value="wei">Ngụy</option>
                <option value="shu">Thục</option>
                <option value="wu">Ngô</option>
                <option value="qun">Quần</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Sinh lực (♥)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="10"
                  value={draft.hp}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      hp: Number(e.target.value) || 2,
                    }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Giới tính
                </label>
                <select
                  value={draft.gender}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      gender: e.target.value as StudioGeneralRecord["gender"],
                    }))
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
                >
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                  <option value="unknown">Ẩn</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-bold text-stone-300">
                Gói mở rộng (Pack)
              </label>
              <input
                value={draft.packName ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, packName: e.target.value }))
                }
                placeholder="Quốc Chiến – Tiêu Chuẩn"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-stone-300">
                Cặp Châu Liên (cách nhau bởi dấu phẩy)
              </label>
              <input
                value={companionText}
                onChange={(e) => setCompanionText(e.target.value)}
                placeholder="vd: Trương Xuân Hoa, Gia Cát Lượng"
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 flex items-center justify-between font-bold text-stone-300">
                <span>
                  Ảnh chân dung (tự ưu tiên ảnh đã cắt tại Cắt ảnh tướng)
                </span>
                <Link
                  href="/play/portrait-cropper"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-300 hover:underline"
                >
                  <Crop className="h-3 w-3" />
                  Mở Studio Cắt ảnh
                </Link>
              </label>
              <input
                value={draft.imageUrl ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, imageUrl: e.target.value }))
                }
                placeholder="Để trống nếu đã cắt tại /play/portrait-cropper hoặc dán URL ảnh..."
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap items-center gap-5 text-xs text-stone-200">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                }
                className="accent-amber-400"
              />
              Bật tướng này trong Kho Tướng / ván đấu
            </label>

            <label
              className="inline-flex cursor-pointer items-center gap-2 text-amber-200"
              title="Mặc định tướng có skill chưa code sẽ tạm ẩn khỏi chia tướng khi vào trận; bật mục này để cho chơi thử."
            >
              <input
                type="checkbox"
                checked={Boolean(draft.allowIncompletePlay)}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    allowIncompletePlay: e.target.checked,
                  }))
                }
                className="accent-amber-400"
              />
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              Cho chơi thử dù thiếu kỹ năng chưa code
            </label>
          </div>

          {/* Skill Picker */}
          <div className="rounded-xl border border-amber-500/25 bg-[#15110d] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-black text-amber-200">
                  KỸ NĂNG ĐÃ CODE GẮN CHO TƯỚNG ({draft.skillIds.length} đã chọn)
                </h3>
                <p className="text-[11px] text-stone-400">
                  Tick chọn kỹ năng đã code trong Engine hoặc bấm Tạo kỹ năng mới.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToNewSkill()}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo kỹ năng mới
              </button>
            </div>

            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {skills.map((sk) => {
                const checked = draft.skillIds.includes(sk.id);
                return (
                  <label
                    key={sk.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-xs transition-colors ${
                      checked
                        ? "border-amber-400 bg-amber-500/15 text-amber-50"
                        : "border-stone-800 bg-black/30 text-stone-300 hover:border-stone-600"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSkill(sk.id)}
                      className="mt-0.5 accent-amber-400"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold">{sk.name}</span>
                        <span className="font-mono text-[10px] text-stone-400">
                          {sk.id}
                        </span>
                        {sk.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-200"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[10.5px] text-stone-400">
                        {sk.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* RIGHT: Live Archive-Style Preview Pane */}
      {showArchivePreview && (
        <aside className="min-h-0 overflow-y-auto border-t border-amber-500/20 bg-[#15100c] p-4 lg:border-t-0 lg:border-l">
          <div className="mb-3 flex items-center justify-between border-b border-amber-500/20 pb-2">
            <span className="text-[11px] font-black uppercase tracking-widest text-amber-300">
              XEM TRƯỚC CHUẨN ARCHIVE
            </span>
            <span className="text-[10px] text-stone-400">
              Tag màu + Tooltip live
            </span>
          </div>
          <GeneralArchiveDetailPane
            general={previewVariant}
            skillTaxonomy={skillTaxonomy}
            isAdmin
            showVoicePreview
            onCodeSkill={(sk) =>
              onJumpToNewSkill(sk.name, sk.description, sk.tags)
            }
          />
        </aside>
      )}

      {/* PUSH-TO-ARCHIVE MODAL */}
      {pushModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-sky-400/50 bg-[#151210] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <div>
                <h3 className="font-serif-title text-base font-black text-sky-200">
                  {draft.archiveCardId
                    ? `ĐẨY CẬP NHẬT LÊN ARCHIVE: ${draft.name}`
                    : `IMPORT NGƯỢC LÊN ARCHIVE: ${draft.name}`}
                </h3>
                <p className="text-[11px] text-stone-400">
                  Ghi thẳng vào bảng <code>cards</code> + tự ghi{" "}
                  <code>card_changelogs</code> và gắn liên kết 2 chiều.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPushModalOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Pack trên Archive *
                </label>
                <select
                  value={pushPackId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setPushPackId(pid);
                    const p = archivePacks.find((x) => x.id === pid);
                    if (p) setPushIsDiy(p.isDiy);
                  }}
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-sky-400 focus:outline-none"
                >
                  <option value="">-- Chọn Pack Archive --</option>
                  {archivePacks.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.isDiy ? "DIY" : p.gameMode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-stone-300">
                    Mã thẻ (card_code)
                  </label>
                  <input
                    value={pushCardCode}
                    onChange={(e) => setPushCardCode(e.target.value)}
                    placeholder="vd: WEI 001"
                    className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-stone-100 focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-stone-300">
                    Số thứ tự (STT / pack_number)
                  </label>
                  <input
                    value={pushPackNumber}
                    onChange={(e) => setPushPackNumber(e.target.value)}
                    placeholder="vd: 001"
                    className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-stone-100 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-stone-200">
                <input
                  type="checkbox"
                  checked={pushIsDiy}
                  onChange={(e) => setPushIsDiy(e.target.checked)}
                  className="accent-sky-400"
                />
                Đánh dấu là thẻ DIY (tướng tự chế)
              </label>

              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Tóm tắt thay đổi (ghi vào Changelog Archive)
                </label>
                <input
                  value={pushSummary}
                  onChange={(e) => setPushSummary(e.target.value)}
                  placeholder="vd: Tạo tướng mới từ Game Studio"
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="rounded-lg border border-stone-800 bg-black/40 p-2.5 text-[11px] text-stone-300">
                Sẽ đồng bộ: <strong>{draft.name}</strong> ({FACTION_LABELS[draft.faction]}
                {draft.secondaryFaction
                  ? `/${FACTION_LABELS[draft.secondaryFaction]}`
                  : ""}{" "}
                · {draft.hp}♥ · {previewVariant.skillsMeta.length} kỹ năng).
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-stone-800 pt-3">
              <button
                type="button"
                onClick={() => setPushModalOpen(false)}
                className="rounded-lg border border-stone-700 bg-stone-900 px-3.5 py-1.5 text-xs font-bold text-stone-300 hover:text-white"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handlePushToArchive}
                disabled={pushing || !pushPackId}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-black text-slate-950 hover:bg-sky-400 disabled:opacity-40"
              >
                {pushing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="h-3.5 w-3.5" />
                )}
                {draft.archiveCardId ? "Cập nhật lên Archive" : "Tạo mới trên Archive"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
