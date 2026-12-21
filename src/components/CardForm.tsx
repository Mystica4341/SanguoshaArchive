"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  ScanText,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  CardGender,
  CardImage,
  CardSkill,
  CardWithRelations,
  Faction,
  Pack,
} from "@/types/database";
import { getEffectiveGameMode, SKILL_TAG_OPTIONS } from "@/lib/utils";
import { OCR_TRANSFER_STORAGE_KEY, OcrStudio } from "./OcrStudio";
import type { ParsedOcrResult } from "@/lib/ocr-parser";

interface CardFormProps {
  mode: "create" | "edit";
  initialCard?: CardWithRelations;
  factions: Faction[];
  initialPacks: Pack[];
  defaultIsDiy?: boolean;
  defaultGameMode?: "guozhan" | "standard";
  isLoggedIn: boolean;
}

export function CardForm({
  mode,
  initialCard,
  factions,
  initialPacks,
  defaultIsDiy = false,
  defaultGameMode = "guozhan",
  isLoggedIn,
}: CardFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [packs, setPacks] = useState<Pack[]>(initialPacks);
  const [gameMode, setGameMode] = useState<"guozhan" | "standard">(
    initialCard?.pack
      ? getEffectiveGameMode(initialCard.pack.game_mode)
      : defaultGameMode
  );
  const [isDiy, setIsDiy] = useState<boolean>(
    initialCard?.is_diy ?? defaultIsDiy
  );

  const visiblePacks = packs.filter(
    (p) =>
      p.is_diy === isDiy &&
      (p.game_mode === "mixed" || getEffectiveGameMode(p.game_mode) === gameMode)
  );

  const [name, setName] = useState(initialCard?.name ?? "");
  const [nameZh, setNameZh] = useState(initialCard?.name_zh ?? "");
  const [title, setTitle] = useState(initialCard?.title ?? "");
  const [titleZh, setTitleZh] = useState(initialCard?.title_zh ?? "");
  const [factionId, setFactionId] = useState(
    initialCard?.faction_id ?? factions[0]?.id ?? ""
  );
  const [secondaryFactionId, setSecondaryFactionId] = useState(
    initialCard?.secondary_faction_id ?? ""
  );
  const [packId, setPackId] = useState(
    initialCard?.pack_id ?? visiblePacks[0]?.id ?? initialPacks[0]?.id ?? ""
  );
  const [cardCode, setCardCode] = useState(initialCard?.card_code ?? "");
  const [packNumber, setPackNumber] = useState(initialCard?.pack_number ?? "");
  const [hp, setHp] = useState(
    initialCard?.hp !== null && initialCard?.hp !== undefined
      ? String(initialCard.hp)
      : "4"
  );
  const [hpMax, setHpMax] = useState(
    initialCard?.hp_max !== null && initialCard?.hp_max !== undefined
      ? String(initialCard.hp_max)
      : ""
  );
  const [gender, setGender] = useState<CardGender>(
    initialCard?.gender ?? "male"
  );
  const [companion, setCompanion] = useState(initialCard?.companion ?? "");
  const [faqNotes, setFaqNotes] = useState(initialCard?.faq_notes ?? "");
  const [skills, setSkills] = useState<CardSkill[]>(
    initialCard?.skills?.length
      ? initialCard.skills
      : [
          {
            id: `sk-${Date.now()}`,
            name: "",
            name_zh: "",
            tags: [],
            description: "",
          },
        ]
  );
  const [images, setImages] = useState<CardImage[]>(initialCard?.images ?? []);
  const [summary, setSummary] = useState("");

  // Inline Create New Pack modal state
  const [showNewPack, setShowNewPack] = useState(false);
  const [newPackName, setNewPackName] = useState("");
  const [newPackPrefix, setNewPackPrefix] = useState("");
  const [creatingPack, setCreatingPack] = useState(false);

  // Image upload & URL input state
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [isDraggingImg, setIsDraggingImg] = useState(false);
  const [manualImgUrl, setManualImgUrl] = useState("");
  const [manualImgLabel, setManualImgLabel] = useState("Bản Việt hóa");

  // Embedded OCR drawer
  const [showOcr, setShowOcr] = useState(false);
  const [ocrSourceImg, setOcrSourceImg] = useState<string | null>(
    initialCard?.images?.[0]?.url ?? null
  );

  // Submit state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ensure packId matches Game Mode & Official/DIY toggle
  useEffect(() => {
    const filtered = packs.filter(
      (p) =>
        p.is_diy === isDiy &&
        (p.game_mode === "mixed" ||
          getEffectiveGameMode(p.game_mode) === gameMode)
    );
    if (filtered.length > 0 && !filtered.some((p) => p.id === packId)) {
      setPackId(filtered[0].id);
    }
  }, [isDiy, gameMode, packs, packId]);

  const applyParsedOcr = (parsed: ParsedOcrResult) => {
    if (parsed.name && !name.trim()) setName(parsed.name);
    if (parsed.name_zh && !nameZh.trim()) setNameZh(parsed.name_zh);
    if (parsed.title && !title.trim()) setTitle(parsed.title);
    if (parsed.hp) setHp(String(parsed.hp));
    if (parsed.factionSlug) {
      const found = factions.find((f) => f.slug === parsed.factionSlug);
      if (found) setFactionId(found.id);
    }
    if (parsed.skills.length > 0) {
      setSkills(
        parsed.skills.map((s, idx) => ({
          ...s,
          id: `ocr-${Date.now()}-${idx}`,
        }))
      );
    }
    setShowOcr(false);
  };

  // Prefill from standalone OCR tab (?fromOcr=1)
  useEffect(() => {
    if (searchParams.get("fromOcr") === "1") {
      try {
        const raw = window.sessionStorage.getItem(OCR_TRANSFER_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as ParsedOcrResult;
          applyParsedOcr(parsed);
          window.sessionStorage.removeItem(OCR_TRANSFER_STORAGE_KEY);
        }
      } catch {
        // Ignore storage error
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreatePack = async () => {
    if (!newPackName.trim()) return;
    setCreatingPack(true);
    setError(null);
    try {
      const res = await fetch("/api/packs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newPackName.trim(),
          code_prefix: newPackPrefix.trim() || null,
          is_diy: isDiy,
          game_mode: gameMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tạo Pack thất bại.");
      const created = data.pack as Pack;
      setPacks((prev) => [...prev, created]);
      setPackId(created.id);
      setNewPackName("");
      setNewPackPrefix("");
      setShowNewPack(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tạo Pack thất bại.");
    } finally {
      setCreatingPack(false);
    }
  };

  const handleCloudinaryUploadFiles = async (fileList?: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const validFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/")
    );
    if (validFiles.length === 0) {
      setError("Vui lòng chọn hoặc kéo thả tệp hình ảnh (PNG, JPG, WebP...).");
      return;
    }

    setUploadingImg(true);
    setError(null);
    const labelBase = manualImgLabel.trim() || "Ảnh lá bài";
    const uploadedBatch: CardImage[] = [];

    try {
      for (let i = 0; i < validFiles.length; i++) {
        setUploadProgressText(
          validFiles.length > 1
            ? `Đang tải ${i + 1}/${validFiles.length} ảnh lên Cloudinary...`
            : "Đang tải ảnh lên Cloudinary..."
        );
        const fd = new FormData();
        fd.append("file", validFiles[i]);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Upload ảnh thất bại.");

        uploadedBatch.push({
          id: `img-${Date.now()}-${i}`,
          url: data.url,
          public_id: data.public_id,
          label:
            validFiles.length > 1 ? `${labelBase} #${i + 1}` : labelBase,
          is_primary: images.length === 0 && i === 0,
        });
      }

      if (uploadedBatch.length > 0) {
        setImages((prev) => {
          const hasPrimary = prev.some((img) => img.is_primary);
          return [
            ...prev,
            ...uploadedBatch.map((img, idx) => ({
              ...img,
              is_primary: !hasPrimary && idx === 0,
            })),
          ];
        });
        setOcrSourceImg(uploadedBatch[0].url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload ảnh thất bại.");
    } finally {
      setUploadingImg(false);
      setUploadProgressText("");
    }
  };

  const handleDropImages = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImg(false);
    if (uploadingImg) return;
    handleCloudinaryUploadFiles(e.dataTransfer.files);
  };

  const handlePasteImages = (e: React.ClipboardEvent<HTMLElement>) => {
    if (uploadingImg) return;
    const files: File[] = [];
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      handleCloudinaryUploadFiles(files);
    }
  };

  const handleAddImageUrl = () => {
    const url = manualImgUrl.trim();
    if (!url) return;
    const newImg: CardImage = {
      id: `img-${Date.now()}`,
      url,
      public_id: null,
      label: manualImgLabel.trim() || "Ảnh lá bài",
      is_primary: images.length === 0,
    };
    setImages((prev) => [...prev, newImg]);
    setOcrSourceImg(newImg.url);
    setManualImgUrl("");
  };

  const setPrimaryImage = (id: string) => {
    setImages((prev) => prev.map((img) => ({ ...img, is_primary: img.id === id })));
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const next = prev.filter((img) => img.id !== id);
      if (next.length > 0 && !next.some((i) => i.is_primary)) {
        next[0] = { ...next[0], is_primary: true };
      }
      return next;
    });
  };

  const addSkill = () => {
    setSkills((prev) => [
      ...prev,
      {
        id: `sk-${Date.now()}-${prev.length}`,
        name: "",
        name_zh: "",
        tags: [],
        description: "",
      },
    ]);
  };

  const updateSkill = (idx: number, patch: Partial<CardSkill>) => {
    setSkills((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, ...patch } : s))
    );
  };

  const toggleSkillTag = (idx: number, tag: string) => {
    setSkills((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        const exists = s.tags.includes(tag);
        return {
          ...s,
          tags: exists ? s.tags.filter((t) => t !== tag) : [...s.tags, tag],
        };
      })
    );
  };

  const removeSkill = (idx: number) => {
    setSkills((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isLoggedIn) {
      setError("Bạn cần đăng nhập tài khoản để lưu hoặc chỉnh sửa lá bài.");
      return;
    }

    const validSkills = skills
      .filter((s) => s.name.trim() || s.description.trim())
      .map((s, i) => ({
        ...s,
        id: s.id || `sk-${i + 1}`,
        name: s.name.trim() || `Kỹ năng ${i + 1}`,
        name_zh: s.name_zh?.trim() || null,
        description: s.description.trim(),
      }));

    const parsedHp = hp.trim() ? parseFloat(hp) : null;
    const parsedHpMax = hpMax.trim() ? parseFloat(hpMax) : parsedHp;

    const payload = {
      card_type: "general",
      is_diy: isDiy,
      name: name.trim(),
      name_zh: nameZh.trim() || null,
      title: title.trim() || null,
      title_zh: titleZh.trim() || null,
      faction_id: factionId,
      secondary_faction_id: secondaryFactionId || null,
      pack_id: packId,
      card_code: cardCode.trim() || null,
      pack_number: packNumber.trim() || null,
      hp: parsedHp && !Number.isNaN(parsedHp) ? parsedHp : null,
      hp_max: parsedHpMax && !Number.isNaN(parsedHpMax) ? parsedHpMax : null,
      gender,
      companion: companion.trim() || null,
      skills: validSkills,
      images,
      faq_notes: faqNotes.trim() || null,
      summary: summary.trim() || null,
    };

    setSaving(true);
    try {
      const url =
        mode === "create"
          ? "/api/cards"
          : `/api/cards/${initialCard?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu lá bài thất bại.");

      router.push(`/cards/${data.card.slug}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lưu lá bài thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={
              mode === "edit" && initialCard
                ? `/cards/${initialCard.slug}`
                : isDiy
                ? "/diy"
                : "/"
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border gold-border hover:bg-[var(--bg-elevated)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-serif-title text-2xl font-bold">
              {mode === "create"
                ? "Thêm lá bài mới"
                : `Chỉnh sửa Wiki: ${initialCard?.name}`}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Mọi thay đổi đều tự động tạo Change Log chi tiết (diff từng trường) và gửi thông báo.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowOcr((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
        >
          <ScanText className="h-4 w-4" />
          {showOcr ? "Đóng công cụ OCR" : "Quét OCR điền nhanh (0 Quota)"}
        </button>
      </div>

      {!isLoggedIn && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
          <span>
            Bạn chưa đăng nhập. Hãy đăng nhập tài khoản để lưu lá bài mới hoặc cập nhật Wiki.
          </span>
          <Link
            href="/login"
            className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-neutral-950"
          >
            Đăng nhập
          </Link>
        </div>
      )}

      {/* Embedded OCR Drawer */}
      {showOcr && (
        <div className="rounded-2xl border border-emerald-500/40 bg-[var(--bg-elevated)]/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-emerald-400">
              Quét OCR trực tiếp để điền vào Form lá bài
            </h2>
            {images.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">Chọn ảnh lá bài:</span>
                {images.map((img, i) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setOcrSourceImg(img.url)}
                    className={`rounded border px-2 py-0.5 cursor-pointer ${
                      ocrSourceImg === img.url
                        ? "border-emerald-400 text-emerald-300"
                        : "gold-border text-[var(--text-secondary)]"
                    }`}
                  >
                    {img.label || `Ảnh ${i + 1}`}
                  </button>
                ))}
              </div>
            )}
          </div>
          <OcrStudio
            compact
            initialImageUrl={ocrSourceImg}
            onApplyParsed={applyParsedOcr}
          />
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Category, Factions & Pack */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            1. Phân loại Thế lực, Pack &amp; Số thứ tự
          </h2>

          {/* Game Mode (Quốc Chiến / Vương Triều) + Official/DIY toggles */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Chế độ chính:
              </span>
              <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setGameMode("guozhan")}
                  className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                    gameMode === "guozhan"
                      ? "bg-[var(--accent-gold)] text-neutral-950"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Quốc Chiến
                </button>
                <button
                  type="button"
                  onClick={() => setGameMode("standard")}
                  className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                    gameMode === "standard"
                      ? "bg-[var(--accent-gold)] text-neutral-950"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Vương Triều
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Nguồn bài:
              </span>
              <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setIsDiy(false)}
                  className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                    !isDiy
                      ? "bg-[var(--accent-gold)] text-neutral-950"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Chính thức
                </button>
                <button
                  type="button"
                  onClick={() => setIsDiy(true)}
                  className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                    isDiy
                      ? "bg-amber-500 text-neutral-950"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  ✦ DIY
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Thế lực chính *
              </label>
              <select
                required
                value={factionId}
                onChange={(e) => setFactionId(e.target.value)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              >
                {factions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} {f.name_zh ? `(${f.name_zh})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Thế lực phụ (Song thế lực Quốc Chiến — tùy chọn)
              </label>
              <select
                value={secondaryFactionId}
                onChange={(e) => setSecondaryFactionId(e.target.value)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              >
                <option value="">(Không có)</option>
                {factions
                  .filter((f) => f.id !== factionId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} {f.name_zh ? `(${f.name_zh})` : ""}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Pack (Phiên bản) *
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewPack((v) => !v)}
                  className="text-[11px] font-semibold text-[var(--accent-gold)] hover:underline cursor-pointer"
                >
                  + Tạo Pack mới
                </button>
              </div>
              <select
                required
                value={packId}
                onChange={(e) => setPackId(e.target.value)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              >
                {visiblePacks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.code_prefix ? `[${p.code_prefix}]` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Inline Create Pack Box */}
          {showNewPack && (
            <div className="rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)]/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--accent-gold)]">
                  Tạo nhanh Pack {gameMode === "guozhan" ? "Quốc Chiến" : "Vương Triều"}{" "}
                  {isDiy ? "(DIY)" : "(Chính thức)"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewPack(false)}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={newPackName}
                  onChange={(e) => setNewPackName(e.target.value)}
                  placeholder="Tên Pack (vd: Âm, Lôi, Phong, Hỏa, DIY...)"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newPackPrefix}
                  onChange={(e) => setNewPackPrefix(e.target.value)}
                  placeholder="Mã tiền tố tùy chọn (vd: ÂM, LÔI)"
                  className="rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={creatingPack || !newPackName.trim()}
                onClick={handleCreatePack}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-neutral-950 disabled:opacity-50 cursor-pointer"
              >
                {creatingPack ? "Đang tạo..." : "Lưu Pack mới"}
              </button>
            </div>
          )}

          {/* Manual Card Code & Pack Number */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Mã thẻ (tự nhập — vd: WEI 001, TRẬN-05)
              </label>
              <input
                type="text"
                value={cardCode}
                onChange={(e) => setCardCode(e.target.value)}
                placeholder="vd: TRẬN-01"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Số thứ tự trong Pack (tự nhập — vd: 1, 02, 15a)
              </label>
              <input
                type="text"
                value={packNumber}
                onChange={(e) => setPackNumber(e.target.value)}
                placeholder="vd: 1"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section 2: General Info */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            2. Thông tin Tướng
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Tên tướng (Tiếng Việt) *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="vd: Tào Tháo"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Các lá bài cùng tên tướng sẽ tự động liên kết biến thể để chuyển nhanh &amp; so sánh.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Tên gốc tiếng Trung (tùy chọn)
              </label>
              <input
                type="text"
                value={nameZh}
                onChange={(e) => setNameZh(e.target.value)}
                placeholder="vd: 曹操"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Xưng hào (Tiếng Việt)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="vd: Ngụy Vũ Đế"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Xưng hào gốc tiếng Trung (tùy chọn)
              </label>
              <input
                type="text"
                value={titleZh}
                onChange={(e) => setTitleZh(e.target.value)}
                placeholder="vd: 魏武帝"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Máu (hỗ trợ 1.5, 2.5...)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="20"
                value={hp}
                onChange={(e) => setHp(e.target.value)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Giới hạn máu (nếu khác)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="20"
                value={hpMax}
                onChange={(e) => setHpMax(e.target.value)}
                placeholder="Bỏ trống = bằng máu"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Giới tính
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as CardGender)}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="male">Nam</option>
                <option value="female">Nữ</option>
                <option value="unknown">Không rõ</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Châu Liên (Quốc Chiến)
              </label>
              <input
                type="text"
                value={companion}
                onChange={(e) => setCompanion(e.target.value)}
                placeholder="vd: Chu Du, Đại Kiều"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Structured Skills */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
              3. Danh sách Kỹ năng (Có cấu trúc)
            </h2>
            <button
              type="button"
              onClick={addSkill}
              className="inline-flex items-center gap-1 rounded-lg border gold-border px-3 py-1.5 text-xs font-semibold hover:bg-[var(--accent-gold-soft)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              Thêm kỹ năng
            </button>
          </div>

          <div className="space-y-4">
            {skills.map((skill, idx) => (
              <div
                key={skill.id}
                className="rounded-xl border gold-border bg-[var(--bg-canvas)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--accent-gold)]">
                    Kỹ năng #{idx + 1}
                  </span>
                  {skills.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSkill(idx)}
                      className="text-xs text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={skill.name}
                    onChange={(e) => updateSkill(idx, { name: e.target.value })}
                    placeholder="Tên kỹ năng (vd: Gian Hùng)"
                    className="rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm font-medium focus:border-[var(--accent-gold)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={skill.name_zh ?? ""}
                    onChange={(e) =>
                      updateSkill(idx, { name_zh: e.target.value })
                    }
                    placeholder="Tên gốc tiếng Trung (vd: 奸雄 — tùy chọn)"
                    className="rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                  />
                </div>

                {/* Tags */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)] mr-1">
                    Nhãn:
                  </span>
                  {SKILL_TAG_OPTIONS.map((tag) => {
                    const selected = skill.tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleSkillTag(idx, tag)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? "bg-[var(--accent-gold)] text-neutral-950 font-semibold"
                            : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={3}
                  value={skill.description}
                  onChange={(e) =>
                    updateSkill(idx, { description: e.target.value })
                  }
                  placeholder="Mô tả chi tiết hiệu ứng kỹ năng..."
                  className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] p-3 text-sm leading-relaxed focus:border-[var(--accent-gold)] focus:outline-none"
                />
              </div>
            ))}
          </div>
        </section>

        {/* Section 4: Cloudinary Image Gallery */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                4. Thư viện Hình ảnh (Cloudinary)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Ảnh tải lên được lưu trực tiếp trên Cloudinary. Hỗ trợ nhiều ảnh (bản Việt hóa, bản gốc tiếng Trung, skin, mặt sau).
              </p>
            </div>
          </div>

          {/* Quick label selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--text-secondary)]">
              Nhãn cho ảnh tải lên:
            </span>
            <input
              type="text"
              value={manualImgLabel}
              onChange={(e) => setManualImgLabel(e.target.value)}
              placeholder="vd: Bản Việt hóa / Gốc TQ"
              className="w-44 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
            />
            {["Bản Việt hóa", "Bản gốc Trung", "Skin", "Mặt sau"].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setManualImgLabel(preset)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  manualImgLabel === preset
                    ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--accent-gold)]/40"
                    : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Drag & Drop Upload Zone */}
          <label
            tabIndex={0}
            onDragEnter={(e) => {
              e.preventDefault();
              setIsDraggingImg(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (!isDraggingImg) setIsDraggingImg(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDraggingImg(false);
            }}
            onDrop={handleDropImages}
            onPaste={handlePasteImages}
            className={`group flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent-gold)]/40 ${
              isDraggingImg
                ? "border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] scale-[1.005]"
                : "gold-border bg-[var(--bg-canvas)] hover:border-[var(--accent-gold)]/70 hover:bg-[var(--accent-gold-soft)]/30"
            } ${uploadingImg ? "pointer-events-none opacity-75" : ""}`}
          >
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={uploadingImg}
              className="hidden"
              onChange={(e) => {
                handleCloudinaryUploadFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {uploadingImg ? (
              <>
                <Loader2 className="h-9 w-9 animate-spin text-[var(--accent-gold)]" />
                <p className="mt-3 text-sm font-semibold text-[var(--accent-gold)]">
                  {uploadProgressText || "Đang đẩy ảnh lên Cloudinary..."}
                </p>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] group-hover:scale-105 transition-transform">
                  <ImagePlus className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-semibold">
                  {isDraggingImg
                    ? "Thả ảnh vào đây để tải lên Cloudinary"
                    : "Kéo & thả ảnh thẻ bài vào đây, hoặc bấm để chọn tệp"}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Hỗ trợ tải nhiều ảnh cùng lúc (PNG, JPG, WebP ≤ 10MB) • Hoặc bấm vào ô này rồi dán{" "}
                  <kbd className="rounded border gold-border px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                    Ctrl+V
                  </kbd>
                </p>
              </>
            )}
          </label>

          {/* Optional Direct URL Input */}
          <div className="flex gap-2">
            <input
              type="url"
              value={manualImgUrl}
              onChange={(e) => setManualImgUrl(e.target.value)}
              placeholder="Hoặc dán URL ảnh trực tiếp (https://...)"
              className="flex-1 rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddImageUrl}
              disabled={!manualImgUrl.trim()}
              className="rounded-lg border gold-border px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
            >
              Thêm URL
            </button>
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 pt-2">
              {images.map((img) => (
                <div
                  key={img.id}
                  className={`relative overflow-hidden rounded-xl border ${
                    img.is_primary
                      ? "border-[var(--accent-gold)] ring-2 ring-[var(--accent-gold)]/30"
                      : "gold-border"
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.label}
                    className="aspect-[3/4] w-full object-cover bg-black/20"
                  />
                  <div className="p-2 bg-[var(--bg-canvas)] space-y-1.5">
                    <input
                      type="text"
                      value={img.label}
                      onChange={(e) =>
                        setImages((prev) =>
                          prev.map((item) =>
                            item.id === img.id
                              ? { ...item, label: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-full rounded border gold-border bg-transparent px-1.5 py-0.5 text-[11px]"
                    />
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setPrimaryImage(img.id)}
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                          img.is_primary
                            ? "bg-[var(--accent-gold)] text-neutral-950"
                            : "border gold-border text-[var(--text-secondary)]"
                        }`}
                      >
                        <Star className="h-3 w-3" />
                        {img.is_primary ? "Ảnh chính" : "Đặt chính"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeImage(img.id)}
                        className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                        title="Xóa ảnh"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 5: FAQ & Change Log Summary */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            5. Ghi chú FAQ &amp; Lý do chỉnh sửa (Change Log)
          </h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Ghi chú luật chơi / FAQ
            </label>
            <textarea
              rows={3}
              value={faqNotes}
              onChange={(e) => setFaqNotes(e.target.value)}
              placeholder="Ghi chú thêm về tương tác skill, combo, hoặc giải thích luật..."
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] p-3 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Ghi chú Change Log (tùy chọn — hệ thống vẫn tự động phát hiện chỗ thay đổi)
            </label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={
                mode === "create"
                  ? "vd: Thêm mới từ ảnh scan bộ Trận"
                  : "vd: Sửa lại mô tả kỹ năng Gian Hùng cho đúng bản Việt hóa mới"
              }
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>
        </section>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-3">
          <Link
            href={
              mode === "edit" && initialCard
                ? `/cards/${initialCard.slug}`
                : isDiy
                ? "/diy"
                : "/"
            }
            className="rounded-lg border gold-border px-4 py-2.5 text-sm font-medium hover:bg-[var(--bg-elevated)]"
          >
            Hủy
          </Link>
          <button
            type="submit"
            disabled={saving || !isLoggedIn}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-gold)] px-6 py-2.5 text-sm font-semibold text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {mode === "create" ? "Lưu lá bài mới" : "Lưu thay đổi & Ghi Change Log"}
          </button>
        </div>
      </form>
    </div>
  );
}
