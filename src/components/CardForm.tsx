"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Save,
  ScanText,
  Search,
  Sparkles,
  Star,
  Target,
  Trash2,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import type {
  CardGender,
  CardImage,
  CardSkill,
  CardWithRelations,
  Faction,
  HpMode,
  Pack,
  SkillTaxonomyItem,
} from "@/types/database";
import {
  getEffectiveGameMode,
  getPrimaryImage,
  normalizeName,
  SKILL_FREQUENCY_OPTIONS,
  SKILL_TAG_OPTIONS,
} from "@/lib/utils";
import { OCR_TRANSFER_STORAGE_KEY, OcrStudio } from "./OcrStudio";
import type { ParsedOcrResult } from "@/lib/ocr-parser";
import {
  extractCardFromImage,
  type AutoExtractedCard,
  type AutoOcrQuality,
} from "@/lib/card-auto-ocr";
import {
  fetchCloudinarySignParams,
  uploadImageFast,
} from "@/lib/image-client";
import { ProgressiveCardImage } from "./ProgressiveCardImage";
import {
  applyAllSpellFixes,
  applySingleSpellFix,
  checkSkillText,
  type SpellIssue,
} from "@/lib/skill-spellcheck";

interface CardFormProps {
  mode: "create" | "edit";
  initialCard?: CardWithRelations;
  factions: Faction[];
  initialPacks: Pack[];
  availableCards?: CardWithRelations[];
  skillTaxonomy?: SkillTaxonomyItem[];
  defaultIsDiy?: boolean;
  defaultGameMode?: "guozhan" | "standard";
  isLoggedIn: boolean;
}

export function CardForm({
  mode,
  initialCard,
  factions,
  initialPacks,
  availableCards = [],
  skillTaxonomy = [],
  defaultIsDiy = false,
  defaultGameMode = "guozhan",
  isLoggedIn,
}: CardFormProps) {
  const dynamicTags = useMemo(() => {
    const dbTags = skillTaxonomy.filter((t) => t.kind === "tag");
    if (dbTags.length > 0) return dbTags;
    return SKILL_TAG_OPTIONS.map((name, idx) => ({
      id: `def-t-${idx}`,
      kind: "tag" as const,
      name,
      color_hex: name === "Diễn Sinh Kỹ" ? "#171717" : null,
      sort_order: idx,
    }));
  }, [skillTaxonomy]);

  const dynamicFrequencies = useMemo(() => {
    const dbFreqs = skillTaxonomy.filter((t) => t.kind === "frequency");
    if (dbFreqs.length > 0) return dbFreqs;
    return SKILL_FREQUENCY_OPTIONS.map((name, idx) => ({
      id: `def-f-${idx}`,
      kind: "frequency" as const,
      name,
      color_hex: "#10b981",
      sort_order: idx,
    }));
  }, [skillTaxonomy]);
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
  const [autoCardCode, setAutoCardCode] = useState<boolean>(true);
  const hasMountedCodeRef = useRef(false);
  const [hpMode, setHpMode] = useState<HpMode>(
    initialCard?.extra_metadata?.hp_mode === "position"
      ? "position"
      : "standard"
  );
  const [hp, setHp] = useState(
    initialCard?.hp !== null && initialCard?.hp !== undefined
      ? String(initialCard.hp)
      : defaultGameMode === "guozhan"
      ? "2"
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

  // Multi-select Companion Picker state
  const [companionIds, setCompanionIds] = useState<string[]>(
    initialCard?.extra_metadata?.companion_ids ?? []
  );
  const [companionFallbackNames, setCompanionFallbackNames] = useState<string[]>(
    () => {
      if (initialCard?.extra_metadata?.companion_fallback_names?.length) {
        return initialCard.extra_metadata.companion_fallback_names;
      }
      // Preserve legacy plain-text companion names if no companion_ids were set yet
      if (
        initialCard?.companion &&
        (!initialCard.extra_metadata?.companion_ids ||
          initialCard.extra_metadata.companion_ids.length === 0)
      ) {
        return initialCard.companion
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
      return [];
    }
  );
  const [companionSearch, setCompanionSearch] = useState("");
  const [companionDropdownOpen, setCompanionDropdownOpen] = useState(false);
  const [fallbackInput, setFallbackInput] = useState("");
  const companionPickerRef = useRef<HTMLDivElement>(null);
  const skillTextareaRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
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

  // Image upload, URL input & Smart Auto-Fill OCR state (Deferred Upload: zero Cloudinary orphans!)
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [isDraggingImg, setIsDraggingImg] = useState(false);
  const [manualImgUrl, setManualImgUrl] = useState("");
  const [manualImgLabel, setManualImgLabel] = useState("Bản Việt hóa");
  const pendingFilesRef = useRef<Map<string, File>>(new Map());
  const [keepOriginalUpload, setKeepOriginalUpload] = useState(false);
  const [autoFillOnUpload, setAutoFillOnUpload] = useState<boolean>(
    mode === "create"
  );
  const [autoOcrLang, setAutoOcrLang] = useState<"vie" | "chi_sim">("vie");
  const [autoOcrQuality, setAutoOcrQuality] = useState<AutoOcrQuality>("best");
  const [autoScanning, setAutoScanning] = useState(false);
  const [autoScanStep, setAutoScanStep] = useState("");
  const [autoScanPercent, setAutoScanPercent] = useState(0);
  const [autoFillNotice, setAutoFillNotice] = useState<string | null>(null);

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
      skipNextSpellDebounceRef.current = true;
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

  const applyAutoExtracted = (extracted: AutoExtractedCard) => {
    const filledItems: string[] = [];

    if (extracted.gameMode) {
      setGameMode(extracted.gameMode);
      filledItems.push(
        extracted.gameMode === "guozhan" ? "Chế độ Quốc Chiến" : "Chế độ Vương Triều"
      );
    }
    if (extracted.isDiy) {
      setIsDiy(true);
      filledItems.push("Bài DIY");
    }
    if (extracted.factionSlug) {
      const f1 = factions.find((f) => f.slug === extracted.factionSlug);
      if (f1) {
        setFactionId(f1.id);
        filledItems.push(`Thế lực ${f1.name}`);
      }
    }
    if (extracted.secondaryFactionSlug) {
      const f2 = factions.find((f) => f.slug === extracted.secondaryFactionSlug);
      if (f2) {
        setSecondaryFactionId(f2.id);
        filledItems.push(`Song thế lực ${f2.name}`);
      }
    } else if (extracted.factionSlug) {
      setSecondaryFactionId("");
    }

    if (extracted.packNumber) {
      setPackNumber(extracted.packNumber);
    }
    if (extracted.cardCode) {
      setCardCode(extracted.cardCode);
      filledItems.push(`Mã ${extracted.cardCode}`);
    }
    if (extracted.name) {
      setName(extracted.name);
      filledItems.push(`Tên "${extracted.name}"`);
    }
    if (extracted.title) {
      setTitle(extracted.title);
    }

    if (extracted.hpMode === "position") {
      setHpMode("position");
      if (extracted.hp !== undefined) setHp(String(extracted.hp));
      if (extracted.hpMax !== undefined) setHpMax(String(extracted.hpMax));
      filledItems.push(
        `2 Mode Máu (Chủ ${extracted.hp ?? "?"} / Phó ${extracted.hpMax ?? "?"})`
      );
    } else if (extracted.hp !== undefined) {
      setHpMode("standard");
      setHp(String(extracted.hp));
      setHpMax(String(extracted.hpMax ?? extracted.hp));
      filledItems.push(`${extracted.hp} máu`);
    }

    if (extracted.skills.length > 0) {
      skipNextSpellDebounceRef.current = true;
      setSkills(extracted.skills);
      filledItems.push(`${extracted.skills.length} kỹ năng`);
    }

    // Match companion banner names against existing cards in DB (or add as fallback)
    if (extracted.companionNames && extracted.companionNames.length > 0) {
      const matchedIds: string[] = [];
      const unmatchedNames: string[] = [];
      for (const cName of extracted.companionNames) {
        const norm = normalizeName(cName);
        const match = availableCards.find(
          (c) =>
            c.id !== initialCard?.id &&
            (c.name_normalized === norm || normalizeName(c.name) === norm)
        );
        if (match) {
          matchedIds.push(match.id);
        } else {
          unmatchedNames.push(cName);
        }
      }
      if (matchedIds.length > 0) {
        setCompanionIds((prev) => Array.from(new Set([...prev, ...matchedIds])));
      }
      if (unmatchedNames.length > 0) {
        setCompanionFallbackNames((prev) =>
          Array.from(new Set([...prev, ...unmatchedNames]))
        );
      }
      filledItems.push(`Châu Liên: ${extracted.companionNames.join(", ")}`);
    }

    const extraNote = extracted.detectedPositionHpNote
      ? ` — ${extracted.detectedPositionHpNote}`
      : "";
    setAutoFillNotice(
      filledItems.length > 0
        ? `Đã tự động điền: ${filledItems.join(" • ")}${extraNote}`
        : "Đã quét ảnh xong nhưng chưa trích xuất đủ trường; bạn có thể kiểm tra và sửa thủ công."
    );
  };

  const runAutoFillFromSource = async (source: File | string) => {
    setAutoScanning(true);
    setAutoScanPercent(5);
    setAutoScanStep("Đang chuẩn bị bộ quét OCR thông minh...");
    setAutoFillNotice(null);
    try {
      const extracted = await extractCardFromImage(source, {
        lang: autoOcrLang,
        quality: autoOcrQuality,
        customTags: dynamicTags.map((t) => t.name),
        customFrequencies: dynamicFrequencies.map((f) => f.name),
        extraKnownNames: availableCards.map((c) => ({
          name: c.name,
          factions: [c.faction?.slug, c.secondary_faction?.slug].filter(
            (s): s is string => Boolean(s)
          ),
        })),
        onProgress: (step, percent) => {
          setAutoScanStep(step);
          setAutoScanPercent(percent);
        },
      });
      applyAutoExtracted(extracted);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tự động OCR từ ảnh này."
      );
    } finally {
      setAutoScanning(false);
    }
  };

  // Stage files locally in browser RAM (zero Cloudinary upload until user clicks Save!)
  const handleCloudinaryUploadFiles = async (fileList?: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const validFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/")
    );
    if (validFiles.length === 0) {
      setError("Vui lòng chọn hoặc kéo thả tệp hình ảnh (PNG, JPG, WebP...).");
      return;
    }

    for (const f of validFiles) {
      if (f.size > 10 * 1024 * 1024) {
        setError(`Ảnh "${f.name}" vượt quá giới hạn 10MB.`);
        return;
      }
    }

    setError(null);
    const labelBase = manualImgLabel.trim() || "Ảnh lá bài";
    const stagedBatch: CardImage[] = validFiles.map((file, i) => {
      const id = `img-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`;
      const blobUrl = URL.createObjectURL(file);
      pendingFilesRef.current.set(id, file);
      return {
        id,
        url: blobUrl,
        public_id: null,
        label: validFiles.length > 1 ? `${labelBase} #${i + 1}` : labelBase,
        is_primary: images.length === 0 && i === 0,
      };
    });

    if (stagedBatch.length > 0) {
      setImages((prev) => {
        const hasPrimary = prev.some((img) => img.is_primary);
        return [
          ...prev,
          ...stagedBatch.map((img, idx) => ({
            ...img,
            is_primary: !hasPrimary && idx === 0,
          })),
        ];
      });
      setOcrSourceImg(stagedBatch[0].url);
    }

    // Trigger Smart Auto-Fill OCR immediately on local File (fast, zero upload needed!)
    if (autoFillOnUpload) {
      await runAutoFillFromSource(validFiles[0]);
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
    const target = images.find((img) => img.id === id);
    if (target?.url.startsWith("blob:")) {
      URL.revokeObjectURL(target.url);
    }
    pendingFilesRef.current.delete(id);
    setImages((prev) => {
      const next = prev.filter((img) => img.id !== id);
      if (next.length > 0 && !next.some((i) => i.is_primary)) {
        next[0] = { ...next[0], is_primary: true };
      }
      return next;
    });
  };

  const addSkill = () => {
    skipNextSpellDebounceRef.current = true;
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
    skipNextSpellDebounceRef.current = true;
    setSkills((prev) => prev.filter((_, i) => i !== idx));
  };

  // Debounced spell-check & standard-phrase analysis (320ms idle after typing -> 0ms keystroke lag; instant on fix-click / OCR)
  const skipNextSpellDebounceRef = useRef(false);
  const [debouncedDescriptions, setDebouncedDescriptions] = useState<string[]>(
    () => skills.map((s) => s.description)
  );
  const skillsDescSignature = skills.map((s) => s.description).join("\u0000");

  useEffect(() => {
    const nextDescs = skills.map((s) => s.description);
    if (skipNextSpellDebounceRef.current) {
      skipNextSpellDebounceRef.current = false;
      setDebouncedDescriptions(nextDescs);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedDescriptions(nextDescs);
    }, 320);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skillsDescSignature]);

  const skillSpellResults = useMemo(
    () =>
      debouncedDescriptions.map((desc) =>
        desc.trim().length >= 3
          ? checkSkillText(desc, "description")
          : { issues: [], fixableCount: 0, warningCount: 0 }
      ),
    [debouncedDescriptions]
  );

  const totalFixableSkillIssues = useMemo(
    () => skillSpellResults.reduce((acc, r) => acc + r.fixableCount, 0),
    [skillSpellResults]
  );

  const handleApplySingleSkillFix = (idx: number, issue: SpellIssue) => {
    skipNextSpellDebounceRef.current = true;
    setSkills((prev) =>
      prev.map((s, i) =>
        i === idx
          ? { ...s, description: applySingleSpellFix(s.description, issue) }
          : s
      )
    );
  };

  const handleApplyAllFixesForSkill = (idx: number) => {
    skipNextSpellDebounceRef.current = true;
    setSkills((prev) =>
      prev.map((s, i) =>
        i === idx
          ? { ...s, description: applyAllSpellFixes(s.description, 0, "description").text }
          : s
      )
    );
  };

  const handleApplyAllFixesAllSkills = () => {
    skipNextSpellDebounceRef.current = true;
    setSkills((prev) =>
      prev.map((s) => ({
        ...s,
        description: applyAllSpellFixes(s.description, 0, "description").text,
      }))
    );
  };

  const handleFocusIssueInTextarea = (skillId: string, issue: SpellIssue) => {
    const el = skillTextareaRefs.current.get(skillId);
    if (!el) return;
    el.focus();
    try {
      el.setSelectionRange(issue.start, issue.end);
    } catch {
      // Ignore if selection range out of bounds
    }
  };

  // Compute official auto card code:
  // Guozhan: G.WEI 017 / G.WEI&WU 002 | Standard: SHU 001 / WEI&WU 001
  const generatedCardCode = useMemo(() => {
    const primary = factions.find((f) => f.id === factionId);
    if (!primary) return "";
    const primaryCode = primary.slug.toUpperCase();
    const secondary =
      secondaryFactionId && secondaryFactionId !== factionId
        ? factions.find((f) => f.id === secondaryFactionId)
        : null;
    const facPrefix = secondary
      ? `${primaryCode}&${secondary.slug.toUpperCase()}`
      : primaryCode;
    const modePrefix = gameMode === "guozhan" ? "G." : "";

    const rawNum = packNumber.trim();
    if (!rawNum) return "";
    const formattedNum = rawNum.replace(/^(\d+)/, (digits) =>
      digits.padStart(3, "0")
    );
    return `${modePrefix}${facPrefix} ${formattedNum}`;
  }, [factions, factionId, secondaryFactionId, packNumber, gameMode]);

  // Auto-update cardCode whenever faction or packNumber changes (if autoCardCode is enabled)
  useEffect(() => {
    if (!hasMountedCodeRef.current) {
      hasMountedCodeRef.current = true;
      // On create mode with initial packNumber, populate immediately; on edit mode keep saved code until user changes faction/number
      if (mode === "create" && autoCardCode && generatedCardCode) {
        setCardCode(generatedCardCode);
      }
      return;
    }
    if (autoCardCode) {
      setCardCode(generatedCardCode);
    }
  }, [generatedCardCode, autoCardCode, mode]);

  // Close companion dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (
        companionPickerRef.current &&
        !companionPickerRef.current.contains(e.target as Node)
      ) {
        setCompanionDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // Candidate cards for Companion picker (prioritize same faction & Guozhan)
  const companionCandidates = useMemo(() => {
    const q = normalizeName(companionSearch);
    const list = availableCards.filter((c) => {
      if (initialCard && c.id === initialCard.id) return false;
      if (!q) return true;
      const hay = normalizeName(
        `${c.name} ${c.title ?? ""} ${c.pack?.name ?? ""} ${c.faction?.name ?? ""} ${c.card_code ?? ""}`
      );
      return (
        hay.includes(q) ||
        (c.name_zh ?? "").toLowerCase().includes(companionSearch.trim().toLowerCase())
      );
    });

    list.sort((a, b) => {
      const aSameFac =
        a.faction_id === factionId || a.secondary_faction_id === factionId ? 0 : 1;
      const bSameFac =
        b.faction_id === factionId || b.secondary_faction_id === factionId ? 0 : 1;
      if (aSameFac !== bSameFac) return aSameFac - bSameFac;

      const aGz = getEffectiveGameMode(a.pack?.game_mode) === "guozhan" ? 0 : 1;
      const bGz = getEffectiveGameMode(b.pack?.game_mode) === "guozhan" ? 0 : 1;
      if (aGz !== bGz) return aGz - bGz;

      return a.name.localeCompare(b.name, "vi");
    });
    return list;
  }, [availableCards, initialCard, companionSearch, factionId]);

  const selectedCompanionCards = useMemo(() => {
    const map = new Map(availableCards.map((c) => [c.id, c]));
    return companionIds
      .map((id) => map.get(id))
      .filter((c): c is CardWithRelations => Boolean(c));
  }, [availableCards, companionIds]);

  const toggleCompanionId = (id: string) => {
    setCompanionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addFallbackCompanion = () => {
    const val = fallbackInput.trim();
    if (!val) return;
    if (!companionFallbackNames.includes(val)) {
      setCompanionFallbackNames((prev) => [...prev, val]);
    }
    setFallbackInput("");
  };

  const applyPositionHpDelta = (target: "main" | "deputy", delta: number) => {
    const baseMain = parseFloat(hp) || 2;
    const baseDeputy = parseFloat(hpMax) || baseMain;
    setHpMode("position");
    if (target === "deputy") {
      const next = Math.max(0.5, Math.round((baseMain + delta) * 2) / 2);
      setHpMax(String(next));
    } else {
      const next = Math.max(0.5, Math.round((baseDeputy + delta) * 2) / 2);
      setHp(String(next));
      if (!hpMax.trim()) setHpMax(String(baseDeputy));
    }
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

    const companionDisplayList = [
      ...selectedCompanionCards.map((c) => c.name),
      ...companionFallbackNames,
    ];
    const uniqueCompanionNames = Array.from(new Set(companionDisplayList));

    setSaving(true);
    const newlyUploadedPublicIds: string[] = [];

    try {
      // 1. Upload only staged local files directly to Cloudinary in parallel right at save time
      const pendingList = images.filter((img) =>
        pendingFilesRef.current.has(img.id)
      );

      let completedCount = 0;
      const uploadedByImgId = new Map<string, { url: string; public_id: string }>();

      if (pendingList.length > 0) {
        setUploadingImg(true);
        setUploadProgressText(
          keepOriginalUpload
            ? `Đang tải ${pendingList.length} ảnh gốc trực tiếp lên Cloudinary...`
            : `Đang tối ưu WebP & tải ${pendingList.length} ảnh lên Cloudinary...`
        );

        const signedParams = await fetchCloudinarySignParams();

        await Promise.all(
          pendingList.map(async (img) => {
            const localFile = pendingFilesRef.current.get(img.id);
            if (!localFile) return;
            const uploaded = await uploadImageFast(localFile, {
              signedParams,
              maxEdge: 1600,
              quality: 0.92,
              keepOriginal: keepOriginalUpload,
            });
            newlyUploadedPublicIds.push(uploaded.public_id);
            uploadedByImgId.set(img.id, uploaded);
            completedCount++;
            setUploadProgressText(
              pendingList.length > 1
                ? `Đã tải xong ${completedCount}/${pendingList.length} ảnh...`
                : "Đang hoàn tất lưu lá bài..."
            );
          })
        );
      }

      const finalImages: CardImage[] = [];
      for (const img of images) {
        const up = uploadedByImgId.get(img.id);
        if (up) {
          finalImages.push({
            ...img,
            url: up.url,
            public_id: up.public_id ?? null,
          });
        } else if (!img.url.startsWith("blob:")) {
          finalImages.push(img);
        }
      }

      setUploadingImg(false);
      setUploadProgressText("");

      // 2. Save card to database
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
        companion:
          uniqueCompanionNames.length > 0
            ? uniqueCompanionNames.join(", ")
            : null,
        skills: validSkills,
        images: finalImages,
        faq_notes: faqNotes.trim() || null,
        extra_metadata: {
          ...(initialCard?.extra_metadata ?? {}),
          hp_mode: hpMode,
          companion_ids: companionIds,
          companion_fallback_names: companionFallbackNames,
        },
        summary: summary.trim() || null,
      };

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

      // Revoke local object URLs on success
      for (const img of images) {
        if (img.url.startsWith("blob:")) URL.revokeObjectURL(img.url);
      }
      pendingFilesRef.current.clear();

      router.push(`/cards/${data.card.slug}`);
      router.refresh();
    } catch (err) {
      // Rollback any Cloudinary uploads made during this failed save attempt!
      if (newlyUploadedPublicIds.length > 0) {
        await Promise.allSettled(
          newlyUploadedPublicIds.map((pid) =>
            fetch("/api/upload", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ public_id: pid }),
            })
          )
        );
      }
      setError(err instanceof Error ? err.message : "Lưu lá bài thất bại.");
    } finally {
      setUploadingImg(false);
      setUploadProgressText("");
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
        {/* Section 1 (TOP): Cloudinary Image Upload + Smart Auto-Fill OCR */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                1. Ảnh thẻ bài (Cloudinary) &amp; Tự động điền OCR
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Kéo thả ảnh thẻ vào đây để tải lên Cloudinary — ở chế độ tạo mới, hệ thống sẽ tự động đọc Mã thẻ, Thế lực, Máu (gồm 2 mode Chủ/Phó nếu có -½ Âm Dương Ngư), Xưng hào, Tên tướng, Châu Liên và Kỹ năng!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setAutoOcrLang("vie")}
                  className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                    autoOcrLang === "vie"
                      ? "bg-[var(--accent-gold)] text-neutral-950"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Việt hóa
                </button>
                <button
                  type="button"
                  onClick={() => setAutoOcrLang("chi_sim")}
                  className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                    autoOcrLang === "chi_sim"
                      ? "bg-[var(--accent-gold)] text-neutral-950"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Trung (Giản)
                </button>
              </div>

              {autoOcrLang === "vie" && (
                <div
                  className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-0.5 text-[11px]"
                  title="Chọn giữa độ chính xác dấu tiếng Việt cao nhất (mặc định) hoặc quét siêu nhanh khi nhập nhiều lá"
                >
                  <button
                    type="button"
                    onClick={() => setAutoOcrQuality("best")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                      autoOcrQuality === "best"
                        ? "bg-emerald-500 text-neutral-950"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                    title="Dùng bộ mô hình 4.0.0_best (đọc dấu tiếng Việt chuẩn nhất, tự giữ worker nóng để lá sau quét nhanh)"
                  >
                    <Target className="h-3 w-3" />
                    Chính xác
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoOcrQuality("fast")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                      autoOcrQuality === "fast"
                        ? "bg-amber-400 text-neutral-950"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                    title="Chế độ quét nhanh (~2-3 giây/lá, phù hợp khi nhập số lượng lớn)"
                  >
                    <Zap className="h-3 w-3" />
                    Nhanh
                  </button>
                </div>
              )}

              <label className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoFillOnUpload}
                  onChange={(e) => setAutoFillOnUpload(e.target.checked)}
                />
                <Sparkles className="h-3 w-3" />
                Tự điền khi thả ảnh
              </label>

              <label
                className="inline-flex items-center gap-1.5 rounded-lg border gold-border bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer select-none"
                title="Mặc định tối ưu WebP 92% (tối đa 1600px) giúp upload nhanh hơn 5-8x mà vẫn sắc nét. Tick ô này để giữ nguyên file gốc 100%."
              >
                <input
                  type="checkbox"
                  checked={keepOriginalUpload}
                  onChange={(e) => setKeepOriginalUpload(e.target.checked)}
                />
                Giữ ảnh gốc 100%
              </label>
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
                    ? "Thả ảnh vào đây để tải lên Cloudinary & Tự động điền"
                    : "Kéo & thả ảnh thẻ bài vào đây, hoặc bấm để chọn tệp"}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Hỗ trợ nhiều ảnh (PNG, JPG, WebP ≤ 10MB) • Hoặc bấm vào ô này rồi dán{" "}
                  <kbd className="rounded border gold-border px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                    Ctrl+V
                  </kbd>
                </p>
              </>
            )}
          </label>

          {/* Live Smart Auto-Fill OCR Progress */}
          {autoScanning && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {autoScanStep}
                </span>
                <span className="font-mono text-emerald-300">{autoScanPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/30">
                <div
                  className="h-full bg-emerald-400 transition-all duration-200"
                  style={{ width: `${autoScanPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Auto-Fill Result Summary Notice */}
          {autoFillNotice && !autoScanning && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              <div className="flex items-start gap-2">
                <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{autoFillNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setAutoFillNotice(null)}
                className="text-emerald-400 hover:text-emerald-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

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
                  {img.url.startsWith("blob:") && (
                    <span
                      className="absolute left-1.5 top-1.5 z-10 rounded bg-amber-500/95 px-1.5 py-0.5 text-[9px] font-bold uppercase text-neutral-950 shadow"
                      title="Ảnh chỉ lưu tạm trên trình duyệt, chỉ đẩy lên Cloudinary khi bạn bấm Lưu"
                    >
                      Chờ lưu
                    </span>
                  )}
                  <ProgressiveCardImage
                    src={img.url}
                    alt={img.label}
                    targetWidth={480}
                    lazy
                    className="aspect-[3/4] w-full bg-black/20"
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
                    <button
                      type="button"
                      disabled={autoScanning}
                      onClick={() =>
                        runAutoFillFromSource(
                          pendingFilesRef.current.get(img.id) ?? img.url
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-1 text-[10px] font-semibold text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                      title="Chạy OCR tự động từ ảnh này để điền lại các ô trong form"
                    >
                      <Wand2 className="h-3 w-3" />
                      Quét &amp; tự điền form
                    </button>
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

        {/* Section 2: Category, Factions & Pack */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            2. Phân loại Thế lực, Pack &amp; Số thứ tự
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

          {/* Pack Number & Auto-synced Card Code */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Số thứ tự trong Pack (tự nhập — vd: 1, 14, 15a)
              </label>
              <input
                type="text"
                value={packNumber}
                onChange={(e) => setPackNumber(e.target.value)}
                placeholder="vd: 14"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Mã thẻ (tự động: WEI, SHU, WU, QUN, JIN + số)
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-gold)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCardCode}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAutoCardCode(next);
                      if (next && generatedCardCode) {
                        setCardCode(generatedCardCode);
                      }
                    }}
                  />
                  Tự động
                </label>
              </div>
              <input
                type="text"
                value={cardCode}
                onChange={(e) => {
                  setAutoCardCode(false);
                  setCardCode(e.target.value);
                }}
                placeholder={generatedCardCode || "vd: WEI 014"}
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section 3: General Info */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
            3. Thông tin Tướng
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

          {/* HP (2 Modes: Standard/Max OR Position Main/Deputy) + Gender */}
          <div className="rounded-xl border gold-border bg-[var(--bg-canvas)]/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--accent-gold)]">
                Thể lực (Máu) — Chọn kiểu máu
              </span>
              <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-surface)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setHpMode("standard")}
                  className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                    hpMode === "standard"
                      ? "bg-[var(--accent-gold)] text-neutral-950"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Máu chuẩn / Giới hạn
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHpMode("position");
                    if (!hpMax.trim() && hp.trim()) setHpMax(hp);
                  }}
                  className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                    hpMode === "position"
                      ? "bg-[var(--accent-gold)] text-neutral-950"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Theo vị trí (Chủ / Phó)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {hpMode === "position"
                    ? "Máu Chủ tướng (hỗ trợ 1.5, 2.5...)"
                    : "Máu (hỗ trợ 1.5, 2.5...)"}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="20"
                  value={hp}
                  onChange={(e) => setHp(e.target.value)}
                  className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {hpMode === "position"
                    ? "Máu Phó tướng (tăng/giảm theo vị trí)"
                    : "Giới hạn máu (nếu khác)"}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="20"
                  value={hpMax}
                  onChange={(e) => setHpMax(e.target.value)}
                  placeholder={
                    hpMode === "position"
                      ? "vd: 1.5 hoặc 2.5"
                      : "Bỏ trống = bằng máu"
                  }
                  className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Giới tính
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as CardGender)}
                  className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                >
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                  <option value="unknown">Không rõ</option>
                </select>
              </div>
            </div>

            {hpMode === "position" && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <span className="text-[var(--text-secondary)] mr-1">
                  Chỉnh nhanh chênh lệch vị trí:
                </span>
                {[
                  { label: "Phó -0.5", target: "deputy" as const, delta: -0.5 },
                  { label: "Phó +0.5", target: "deputy" as const, delta: 0.5 },
                  { label: "Chủ -0.5", target: "main" as const, delta: -0.5 },
                  { label: "Chủ +0.5", target: "main" as const, delta: 0.5 },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => applyPositionHpDelta(btn.target, btn.delta)}
                    className="rounded-full border gold-border bg-[var(--bg-surface)] px-2.5 py-0.5 font-medium hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] cursor-pointer"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Multi-select Companion Picker (Châu Liên — 2-way link) */}
          <div
            ref={companionPickerRef}
            className="rounded-xl border gold-border bg-[var(--bg-canvas)]/70 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                <span className="text-xs font-semibold text-[var(--accent-gold)]">
                  Châu Liên (Chọn nhiều tướng từ kho — tự động liên kết 2 chiều)
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Đã chọn: {selectedCompanionCards.length + companionFallbackNames.length}
              </span>
            </div>

            {/* Selected Companions Chips */}
            {(selectedCompanionCards.length > 0 ||
              companionFallbackNames.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {selectedCompanionCards.map((c) => {
                  const thumb = getPrimaryImage(c.images);
                  return (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] pl-1.5 pr-2 py-1 text-xs font-semibold"
                    >
                      {thumb ? (
                        <img
                          src={thumb.url}
                          alt={c.name}
                          className="h-5 w-4 rounded object-cover"
                        />
                      ) : (
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: c.faction?.color_hex }}
                        />
                      )}
                      <span>{c.name}</span>
                      <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                        ({c.pack?.name})
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleCompanionId(c.id)}
                        className="ml-0.5 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                        title="Bỏ chọn"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  );
                })}

                {companionFallbackNames.map((fname) => (
                  <span
                    key={fname}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed gold-border bg-[var(--bg-surface)] px-2.5 py-1 text-xs"
                    title="Tên dự phòng (chưa liên kết lá bài cụ thể)"
                  >
                    <span>{fname}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCompanionFallbackNames((prev) =>
                          prev.filter((n) => n !== fname)
                        )
                      }
                      className="text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Searchable Dropdown Picker */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={companionSearch}
                onFocus={() => setCompanionDropdownOpen(true)}
                onChange={(e) => {
                  setCompanionSearch(e.target.value);
                  setCompanionDropdownOpen(true);
                }}
                placeholder="Tìm và chọn tướng đã có trong kho (ưu tiên cùng Thế lực & Quốc Chiến)..."
                className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
              />

              {companionDropdownOpen && (
                <div className="absolute left-0 right-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-xl border gold-border bg-[var(--bg-surface)] shadow-2xl divide-y divide-[var(--border-subtle)]">
                  {companionCandidates.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[var(--text-secondary)]">
                      Không tìm thấy tướng khớp &ldquo;{companionSearch}&rdquo;. Bạn có thể thêm tên dự phòng ở ô bên dưới.
                    </div>
                  ) : (
                    companionCandidates.slice(0, 40).map((c) => {
                      const picked = companionIds.includes(c.id);
                      const thumb = getPrimaryImage(c.images);
                      const sameFac =
                        c.faction_id === factionId ||
                        c.secondary_faction_id === factionId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleCompanionId(c.id)}
                          className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            picked
                              ? "bg-[var(--accent-gold-soft)]"
                              : "hover:bg-[var(--bg-elevated)]"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-8 w-6 shrink-0 overflow-hidden rounded border gold-border bg-[var(--bg-canvas)] flex items-center justify-center">
                              {thumb ? (
                                <img
                                  src={thumb.url}
                                  alt={c.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span
                                  className="font-serif-title text-[11px] font-bold"
                                  style={{ color: c.faction?.color_hex }}
                                >
                                  {c.faction?.name_zh || c.name[0]}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold truncate">
                                  {c.name}
                                </span>
                                {c.title && (
                                  <span className="text-[11px] text-[var(--text-secondary)] truncate">
                                    • {c.title}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                                <span
                                  className="inline-block h-2 w-2 rounded-full"
                                  style={{ backgroundColor: c.faction?.color_hex }}
                                />
                                <span>{c.faction?.name}</span>
                                <span>• {c.pack?.name}</span>
                                {sameFac && (
                                  <span className="rounded bg-emerald-500/15 px-1 text-emerald-400">
                                    Cùng thế lực
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              picked
                                ? "border-[var(--accent-gold)] bg-[var(--accent-gold)] text-neutral-950"
                                : "gold-border"
                            }`}
                          >
                            {picked && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Optional Fallback Text Input if partner general isn't in DB yet */}
            <div className="flex gap-2">
              <input
                type="text"
                value={fallbackInput}
                onChange={(e) => setFallbackInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addFallbackCompanion();
                  }
                }}
                placeholder="Tướng Châu Liên chưa có trong kho? Gõ tên dự phòng rồi bấm Thêm..."
                className="flex-1 rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-1.5 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
              />
              <button
                type="button"
                onClick={addFallbackCompanion}
                disabled={!fallbackInput.trim()}
                className="rounded-lg border gold-border px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
              >
                + Tên dự phòng
              </button>
            </div>
          </div>
        </section>

        {/* Section 4: Structured Skills */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-title text-base font-bold text-[var(--accent-gold)]">
                4. Danh sách Kỹ năng (Có cấu trúc)
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Tự động dò lỗi chính tả tiếng Việt, dấu ngoặc &amp; đối chiếu mẫu câu chuẩn Tam Quốc Sát khi nhập hoặc quét OCR.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {totalFixableSkillIssues > 0 && (
                <button
                  type="button"
                  onClick={handleApplyAllFixesAllSkills}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                  title="Áp dụng tất cả gợi ý sửa chính tả & mẫu câu chuẩn cho mọi kỹ năng"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Sửa nhanh tất cả ({totalFixableSkillIssues})
                </button>
              )}
              <button
                type="button"
                onClick={addSkill}
                className="inline-flex items-center gap-1 rounded-lg border gold-border px-3 py-1.5 text-xs font-semibold hover:bg-[var(--accent-gold-soft)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                Thêm kỹ năng
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {skills.map((skill, idx) => {
              const spell = skillSpellResults[idx] ?? {
                issues: [],
                fixableCount: 0,
                warningCount: 0,
              };
              return (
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

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    lang="vi"
                    spellCheck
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
                    placeholder="Tên gốc tiếng Trung (tùy chọn)"
                    className="rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                  />
                  <select
                    value={skill.frequency ?? ""}
                    onChange={(e) =>
                      updateSkill(idx, {
                        frequency: e.target.value || null,
                      })
                    }
                    className="rounded-lg border border-emerald-500/30 bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium focus:border-emerald-400 focus:outline-none"
                    title="Tần suất / Giới hạn phát động"
                  >
                    <option value="">Tần suất: Không giới hạn / Không chọn</option>
                    {dynamicFrequencies.map((freq) => (
                      <option key={freq.id} value={freq.name}>
                        {freq.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)] mr-1">
                    Nhãn:
                  </span>
                  {dynamicTags.map((tagItem) => {
                    const tag = tagItem.name;
                    const selected = skill.tags.includes(tag);
                    const isDeriv = tag === "Diễn Sinh Kỹ";
                    const customColor =
                      !isDeriv && tagItem.color_hex ? tagItem.color_hex : null;
                    return (
                      <button
                        key={tagItem.id}
                        type="button"
                        onClick={() => toggleSkillTag(idx, tag)}
                        title={
                          isDeriv
                            ? "Diễn Sinh Kỹ (衍生技 — Kỹ năng thêm nền đen chữ vàng)"
                            : undefined
                        }
                        style={
                          selected && customColor
                            ? {
                                backgroundColor: customColor,
                                borderColor: customColor,
                                color: "#ffffff",
                              }
                            : !selected && customColor
                            ? { borderColor: `${customColor}66` }
                            : undefined
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? isDeriv
                              ? "border border-amber-400 bg-neutral-950 text-amber-300 font-bold"
                              : customColor
                              ? "border font-semibold"
                              : "bg-[var(--accent-gold)] text-neutral-950 font-semibold"
                            : isDeriv
                            ? "border border-amber-500/40 bg-neutral-950/60 text-amber-300/80 hover:text-amber-300"
                            : "border gold-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  ref={(el) => {
                    if (el) skillTextareaRefs.current.set(skill.id, el);
                    else skillTextareaRefs.current.delete(skill.id);
                  }}
                  rows={3}
                  lang="vi"
                  spellCheck
                  value={skill.description}
                  onChange={(e) =>
                    updateSkill(idx, { description: e.target.value })
                  }
                  placeholder="Mô tả chi tiết hiệu ứng kỹ năng..."
                  className="w-full rounded-lg border gold-border bg-[var(--bg-surface)] p-3 text-sm leading-relaxed focus:border-[var(--accent-gold)] focus:outline-none"
                />

                {/* Live Spell-Check & Standard Phrase Bar */}
                {skill.description.trim().length >= 3 && (
                  <div className="rounded-lg border gold-border bg-[var(--bg-surface)]/70 px-3 py-2 text-[11px] space-y-2">
                    {spell.issues.length === 0 ? (
                      <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span>Chuẩn chính tả &amp; mẫu câu Tam Quốc Sát</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            Phát hiện{" "}
                            {spell.fixableCount > 0 && (
                              <span>{spell.fixableCount} gợi ý sửa</span>
                            )}
                            {spell.fixableCount > 0 && spell.warningCount > 0 && " • "}
                            {spell.warningCount > 0 && (
                              <span className="text-rose-300">
                                {spell.warningCount} từ/ngoặc cần xem lại
                              </span>
                            )}
                          </span>
                          {spell.fixableCount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleApplyAllFixesForSkill(idx)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                            >
                              <Wand2 className="h-3 w-3" />
                              Sửa nhanh ({spell.fixableCount})
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {spell.issues.map((issue) =>
                            issue.suggestion !== null ? (
                              <button
                                key={issue.id}
                                type="button"
                                onClick={() =>
                                  handleApplySingleSkillFix(idx, issue)
                                }
                                title={`${issue.reason} — Bấm để sửa ngay`}
                                className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-colors cursor-pointer"
                              >
                                <span className="line-through text-rose-300/90">
                                  {issue.original === " " ? "␣" : issue.original}
                                </span>
                                <span className="text-[var(--text-secondary)]">→</span>
                                <span className="font-semibold text-emerald-300">
                                  {issue.suggestion}
                                </span>
                              </button>
                            ) : (
                              <button
                                key={issue.id}
                                type="button"
                                onClick={() =>
                                  handleFocusIssueInTextarea(skill.id, issue)
                                }
                                title={`${issue.reason} — Bấm để bôi đen vị trí trong ô nhập`}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                              >
                                <span>⚠ &ldquo;{issue.original}&rdquo;</span>
                                <span className="text-[10px] opacity-75">
                                  ({issue.kind === "format" ? issue.reason : "xem lại"})
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </div>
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
