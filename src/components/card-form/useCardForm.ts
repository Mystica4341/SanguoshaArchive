"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  formatCardCode,
  formatPackNumber,
  formatSkillDescription,
  getEffectiveGameMode,
  normalizeName,
  SKILL_FREQUENCY_OPTIONS,
  SKILL_TAG_DEFAULT_COLORS,
  SKILL_TAG_OPTIONS,
  SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS,
} from "@/lib/utils";
import { OCR_TRANSFER_STORAGE_KEY } from "../OcrStudio";
import type { ParsedOcrResult } from "@/lib/ocr-parser";
import {
  extractCardFromImage,
  type AutoExtractedCard,
} from "@/lib/card-auto-ocr";
import { pickBestCompanionMatch } from "@/lib/companion-links";
import {
  fetchCloudinarySignParams,
  uploadImageFast,
} from "@/lib/image-client";

export interface UseCardFormOptions {
  mode: "create" | "edit" | "propose";
  initialCard?: CardWithRelations;
  factions: Faction[];
  initialPacks: Pack[];
  availableCards: CardWithRelations[];
  skillTaxonomy: SkillTaxonomyItem[];
  defaultIsDiy: boolean;
  defaultGameMode: "guozhan" | "standard";
  isLoggedIn: boolean;
}

export function useCardForm({
  mode,
  initialCard,
  factions,
  initialPacks,
  availableCards,
  skillTaxonomy,
  defaultIsDiy,
  defaultGameMode,
  isLoggedIn,
}: UseCardFormOptions) {
  const isProposalMode = mode === "propose";
  const router = useRouter();
  const searchParams = useSearchParams();

  const dynamicTags = useMemo(() => {
    const dbTags = skillTaxonomy.filter((t) => t.kind === "tag");
    if (dbTags.length > 0) return dbTags;
    return SKILL_TAG_OPTIONS.map((name, idx) => ({
      id: `def-t-${idx}`,
      kind: "tag" as const,
      name,
      color_hex: SKILL_TAG_DEFAULT_COLORS[name] ?? null,
      description: SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[name] ?? null,
      sort_order: idx,
    }));
  }, [skillTaxonomy]);

  const dynamicFrequencies = useMemo(() => {
    const dbFreqs = skillTaxonomy.filter((t) => t.kind === "frequency");
    const list =
      dbFreqs.length > 0
        ? [...dbFreqs]
        : SKILL_FREQUENCY_OPTIONS.map((name, idx) => ({
            id: `def-f-${idx}`,
            kind: "frequency" as const,
            name,
            color_hex: "#10b981",
            description: SKILL_TAXONOMY_DEFAULT_DESCRIPTIONS[name] ?? null,
            sort_order: idx,
          }));
    return list.sort((a, b) =>
      a.name.localeCompare(b.name, "vi", { numeric: true, sensitivity: "base" })
    );
  }, [skillTaxonomy]);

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
      (p.game_mode === "mixed" ||
        getEffectiveGameMode(p.game_mode) === gameMode)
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
  const [cardCode, setCardCode] = useState(() =>
    formatCardCode(initialCard?.card_code)
  );
  const [packNumber, setPackNumber] = useState(() =>
    formatPackNumber(initialCard?.pack_number)
  );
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

  const [companionIds, setCompanionIds] = useState<string[]>(
    initialCard?.extra_metadata?.companion_ids ?? []
  );
  const [skillLinks, setSkillLinks] = useState<Record<string, string>>(() => ({
    ...(initialCard?.extra_metadata?.skill_links ?? {}),
  }));
  const [companionFallbackNames, setCompanionFallbackNames] = useState<string[]>(
    () => {
      if (initialCard?.extra_metadata?.companion_fallback_names?.length) {
        return initialCard.extra_metadata.companion_fallback_names;
      }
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
  const [skillsExternalNonce, setSkillsExternalNonce] = useState(0);
  const [images, setImages] = useState<CardImage[]>(initialCard?.images ?? []);
  const [imageNotes, setImageNotes] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState("");

  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [manualImgUrl, setManualImgUrl] = useState("");
  const pendingFilesRef = useRef<Map<string, File>>(new Map());
  const [keepOriginalUpload, setKeepOriginalUpload] = useState(false);
  const [autoFillOnUpload, setAutoFillOnUpload] = useState<boolean>(
    mode === "create"
  );
  const [aiSpellFixOnOcr, setAiSpellFixOnOcr] = useState<boolean>(true);
  const [autoScanning, setAutoScanning] = useState(false);
  const [autoScanStep, setAutoScanStep] = useState("");
  const [autoScanPercent, setAutoScanPercent] = useState(0);
  const [autoScanElapsedMs, setAutoScanElapsedMs] = useState(0);
  const [autoFillNotice, setAutoFillNotice] = useState<string | null>(null);

  const [showOcr, setShowOcr] = useState(false);
  const [ocrSourceImg, setOcrSourceImg] = useState<string | null>(
    initialCard?.images?.[0]?.url ?? null
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

    const formattedNum = formatPackNumber(packNumber);
    if (!formattedNum) return "";
    return `${modePrefix}${facPrefix} ${formattedNum}`;
  }, [factions, factionId, secondaryFactionId, packNumber, gameMode]);

  useEffect(() => {
    if (!hasMountedCodeRef.current) {
      hasMountedCodeRef.current = true;
      if (mode === "create" && autoCardCode && generatedCardCode) {
        setCardCode(generatedCardCode);
      }
      return;
    }
    if (autoCardCode) {
      setCardCode(generatedCardCode);
    }
  }, [generatedCardCode, autoCardCode, mode]);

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
      const tagNames = dynamicTags.map((t) => t.name);
      setSkillsExternalNonce((n) => n + 1);
      setSkills(
        parsed.skills.map((s, idx) => ({
          ...s,
          id: `ocr-${Date.now()}-${idx}`,
          description: formatSkillDescription(s.description, tagNames),
        }))
      );
    }
    setShowOcr(false);
  };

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

  const handleCreatePack = async (
    packName: string,
    packPrefix: string
  ): Promise<boolean> => {
    setError(null);
    try {
      const res = await fetch("/api/packs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: packName,
          code_prefix: packPrefix || null,
          is_diy: isDiy,
          game_mode: gameMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tạo Pack thất bại.");
      const created = data.pack as Pack;
      setPacks((prev) => [...prev, created]);
      setPackId(created.id);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tạo Pack thất bại.");
      return false;
    }
  };

  const applyAutoExtracted = (
    extracted: AutoExtractedCard,
    elapsedMs?: number
  ) => {
    const filledItems: string[] = [];

    if (extracted.gameMode) {
      setGameMode(extracted.gameMode);
      filledItems.push(
        extracted.gameMode === "guozhan"
          ? "Chế độ Quốc Chiến"
          : "Chế độ Vương Triều"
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
      const f2 = factions.find(
        (f) => f.slug === extracted.secondaryFactionSlug
      );
      if (f2) {
        setSecondaryFactionId(f2.id);
        filledItems.push(`Song thế lực ${f2.name}`);
      }
    } else if (extracted.factionSlug) {
      setSecondaryFactionId("");
    }

    if (extracted.packNumber) {
      setPackNumber(formatPackNumber(extracted.packNumber));
    }
    if (extracted.cardCode) {
      const formattedCode = formatCardCode(extracted.cardCode);
      setCardCode(formattedCode);
      filledItems.push(`Mã ${formattedCode}`);
    }
    if (extracted.name) {
      setName(extracted.name);
      filledItems.push(`Tên "${extracted.name}"`);
    }
    if (extracted.nameZh) {
      setNameZh(extracted.nameZh);
    }
    if (extracted.title) setTitle(extracted.title);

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
      const tagNames = dynamicTags.map((t) => t.name);
      setSkillsExternalNonce((n) => n + 1);
      setSkills(
        extracted.skills.map((s) => ({
          ...s,
          description: formatSkillDescription(s.description, tagNames),
        }))
      );
      filledItems.push(`${extracted.skills.length} kỹ năng`);
    }

    if (extracted.companionNames && extracted.companionNames.length > 0) {
      const effectiveMode = extracted.gameMode ?? gameMode;
      const effectiveIsDiy = extracted.isDiy ? true : isDiy;
      const effFaction1 = extracted.factionSlug
        ? factions.find((f) => f.slug === extracted.factionSlug)?.id ?? factionId
        : factionId;
      const effFaction2 = extracted.secondaryFactionSlug
        ? factions.find((f) => f.slug === extracted.secondaryFactionSlug)?.id ??
          null
        : extracted.factionSlug
        ? null
        : secondaryFactionId || null;

      const matchedIds: string[] = [];
      const unmatchedNames: string[] = [];
      for (const cName of extracted.companionNames) {
        const norm = normalizeName(cName);
        const sameNameCandidates = availableCards.filter(
          (c) =>
            c.id !== initialCard?.id &&
            (c.name_normalized === norm || normalizeName(c.name) === norm)
        );
        const bestMatch = pickBestCompanionMatch(
          {
            id: initialCard?.id ?? "",
            name: extracted.name || name,
            is_diy: effectiveIsDiy,
            faction_id: effFaction1,
            secondary_faction_id: effFaction2,
            pack: { game_mode: effectiveMode, sort_order: 0 },
          },
          sameNameCandidates
        );
        if (bestMatch) matchedIds.push(bestMatch.id);
        else unmatchedNames.push(cName);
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

    const timePart =
      typeof elapsedMs === "number" && elapsedMs > 0
        ? ` • ${(elapsedMs / 1000).toFixed(1)}s`
        : "";
    const engineBadge =
      extracted.usedEngine === "python-vietocr"
        ? extracted.aiSpellApplied
          ? `[VietOCR Pro + AI Fix${timePart}]`
          : `[VietOCR Pro${timePart}]`
        : `[Tesseract Trình duyệt${timePart}]`;
    const extraNote = extracted.detectedPositionHpNote
      ? ` — ${extracted.detectedPositionHpNote}`
      : "";
    setAutoFillNotice(
      filledItems.length > 0
        ? `${engineBadge} Autofill: ${filledItems.join(" • ")}${extraNote}`
        : `${engineBadge} Đã quét ảnh xong nhưng chưa trích xuất đủ trường; bạn có thể kiểm tra và sửa thủ công.`
    );
  };

  const runAutoFillFromSource = async (source: File | string) => {
    const startTs = performance.now();
    setAutoScanning(true);
    setAutoScanPercent(5);
    setAutoScanElapsedMs(0);
    setAutoScanStep("Đang chuẩn bị bộ quét OCR thông minh...");
    setAutoFillNotice(null);

    const timerId = window.setInterval(() => {
      const elapsed = Math.max(0, Math.round(performance.now() - startTs));
      setAutoScanElapsedMs(elapsed);
      // Smoothly ease progress up toward 86% while waiting on server so the bar feels responsive
      setAutoScanPercent((prev) => {
        if (prev < 18 || prev >= 86) return prev;
        const target = Math.min(86, 18 + Math.round((elapsed / 9500) * 68));
        return Math.max(prev, target);
      });
    }, 100);

    try {
      const extracted = await extractCardFromImage(source, {
        lang: "vie",
        quality: "best",
        aiSpellFix: aiSpellFixOnOcr,
        customTags: dynamicTags.map((t) => t.name),
        customFrequencies: dynamicFrequencies.map((f) => f.name),
        skillTaxonomy,
        extraKnownNames: availableCards.map((c) => ({
          name: c.name,
          factions: [c.faction?.slug, c.secondary_faction?.slug].filter(
            (s): s is string => Boolean(s)
          ),
        })),
        onProgress: (step, percent) => {
          setAutoScanStep(step);
          setAutoScanPercent((prev) =>
            percent >= 90 || percent <= 15 ? percent : Math.max(prev, percent)
          );
        },
      });
      const totalElapsed = Math.round(performance.now() - startTs);
      setAutoScanElapsedMs(totalElapsed);
      applyAutoExtracted(extracted, totalElapsed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tự động OCR từ ảnh này."
      );
    } finally {
      window.clearInterval(timerId);
      setAutoScanning(false);
    }
  };

  const handleCloudinaryUploadFiles = async (
    fileList?: FileList | File[] | null
  ) => {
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
    const labelBase = "Bản Việt hóa";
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

    if (autoFillOnUpload) {
      await runAutoFillFromSource(validFiles[0]);
    }
  };

  const handleAddImageUrl = () => {
    const url = manualImgUrl.trim();
    if (!url) return;
    const newImg: CardImage = {
      id: `img-${Date.now()}`,
      url,
      public_id: null,
      label: "Ảnh lá bài",
      is_primary: images.length === 0,
    };
    setImages((prev) => [...prev, newImg]);
    setOcrSourceImg(newImg.url);
    setManualImgUrl("");
  };

  const setPrimaryImage = (id: string) => {
    setImages((prev) =>
      prev.map((img) => ({ ...img, is_primary: img.id === id }))
    );
  };

  const setImageNote = (imageId: string, note: string) => {
    setImageNotes((prev) => ({ ...prev, [imageId]: note }));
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

  const runAutoFillForImage = (img: CardImage) =>
    runAutoFillFromSource(pendingFilesRef.current.get(img.id) ?? img.url);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isLoggedIn) {
      setError("Bạn cần đăng nhập tài khoản để thực hiện thao tác này.");
      return;
    }

    const tagNames = dynamicTags.map((t) => t.name);
    const validSkills = skills
      .filter((s) => s.name.trim() || s.description.trim())
      .map((s, i) => ({
        ...s,
        id: s.id || `sk-${i + 1}`,
        name: s.name.trim() || `Kỹ năng ${i + 1}`,
        name_zh: s.name_zh?.trim() || null,
        description: formatSkillDescription(s.description.trim(), tagNames),
      }));

    const parsedHp = hp.trim() ? parseFloat(hp) : null;
    const parsedHpMax = hpMax.trim() ? parseFloat(hpMax) : parsedHp;

    const selectedCompMap = new Map(availableCards.map((c) => [c.id, c]));
    const companionDisplayList = [
      ...companionIds
        .map((id) => selectedCompMap.get(id)?.name)
        .filter((n): n is string => Boolean(n)),
      ...companionFallbackNames,
    ];
    const uniqueCompanionNames = Array.from(new Set(companionDisplayList));

    setSaving(true);
    const newlyUploadedPublicIds: string[] = [];

    try {
      const pendingList = images.filter((img) =>
        pendingFilesRef.current.has(img.id)
      );

      let completedCount = 0;
      const uploadedByImgId = new Map<
        string,
        { url: string; public_id: string }
      >();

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
                : "Đang hoàn tất..."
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

      const imageNotePayload = isProposalMode
        ? finalImages
            .map((img) => ({
              image_id: img.id,
              image_label: img.label || "Ảnh lá bài",
              note: (imageNotes[img.id] ?? "").trim(),
            }))
            .filter((n) => n.note.length > 0)
        : undefined;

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
        card_code: formatCardCode(cardCode) || null,
        pack_number: formatPackNumber(packNumber) || null,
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
          skill_links: Object.fromEntries(
            Object.entries(skillLinks).filter(([, v]) => Boolean(v))
          ),
        },
        ...(imageNotePayload && imageNotePayload.length > 0
          ? { image_notes: imageNotePayload }
          : {}),
        summary: summary.trim() || null,
      };

      const url =
        mode === "create"
          ? "/api/cards"
          : mode === "propose"
          ? `/api/cards/${initialCard?.id}/proposals`
          : `/api/cards/${initialCard?.id}`;
      const method = mode === "edit" ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isProposalMode
              ? "Gửi đề xuất chỉnh sửa thất bại."
              : "Lưu lá bài thất bại.")
        );
      }

      for (const img of images) {
        if (img.url.startsWith("blob:")) URL.revokeObjectURL(img.url);
      }
      pendingFilesRef.current.clear();

      if (isProposalMode && initialCard) {
        router.replace(`/cards/${initialCard.slug}?tab=proposals&proposed=1`);
      } else {
        router.replace(`/cards/${data.card.slug}`);
      }
      router.refresh();
    } catch (err) {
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
      setError(
        err instanceof Error ? err.message : "Thao tác lưu dữ liệu thất bại."
      );
    } finally {
      setUploadingImg(false);
      setUploadProgressText("");
      setSaving(false);
    }
  };

  return {
    isProposalMode,
    dynamicTags,
    dynamicFrequencies,
    visiblePacks,
    gameMode,
    setGameMode,
    isDiy,
    setIsDiy,
    name,
    setName,
    nameZh,
    setNameZh,
    title,
    setTitle,
    titleZh,
    setTitleZh,
    factionId,
    setFactionId,
    secondaryFactionId,
    setSecondaryFactionId,
    packId,
    setPackId,
    cardCode,
    setCardCode,
    packNumber,
    setPackNumber,
    autoCardCode,
    setAutoCardCode,
    generatedCardCode,
    hpMode,
    setHpMode,
    hp,
    setHp,
    hpMax,
    setHpMax,
    gender,
    setGender,
    companionIds,
    setCompanionIds,
    companionFallbackNames,
    setCompanionFallbackNames,
    faqNotes,
    setFaqNotes,
    skills,
    setSkills,
    skillLinks,
    setSkillLinks,
    skillsExternalNonce,
    images,
    setImages,
    imageNotes,
    setImageNote,
    summary,
    setSummary,
    uploadingImg,
    uploadProgressText,
    manualImgUrl,
    setManualImgUrl,
    keepOriginalUpload,
    setKeepOriginalUpload,
    autoFillOnUpload,
    setAutoFillOnUpload,
    aiSpellFixOnOcr,
    setAiSpellFixOnOcr,
    autoScanning,
    autoScanStep,
    autoScanPercent,
    autoScanElapsedMs,
    autoFillNotice,
    setAutoFillNotice,
    showOcr,
    setShowOcr,
    ocrSourceImg,
    setOcrSourceImg,
    saving,
    error,
    applyParsedOcr,
    handleCreatePack,
    handleCloudinaryUploadFiles,
    handleAddImageUrl,
    setPrimaryImage,
    removeImage,
    runAutoFillForImage,
    handleSubmit,
  };
}
