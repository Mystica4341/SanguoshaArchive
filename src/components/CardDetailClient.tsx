"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Edit3,
  GitCompare,
  Heart,
  History,
  Image as ImageIcon,
  MessageSquare,
  RotateCcw,
  ScanText,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
  ZoomIn,
} from "lucide-react";
import type {
  CardChangelog,
  CardComment,
  CardWithRelations,
  Profile,
  SkillTaxonomyItem,
} from "@/types/database";
import {
  formatDateVi,
  formatHp,
  formatRelativeTimeVi,
  GAME_MODE_LABELS,
  GENDER_LABELS,
  getEffectiveGameMode,
  getPrimaryImage,
} from "@/lib/utils";
import { FactionBadge } from "./FactionBadge";
import { UserAvatar } from "./UserAvatar";
import { OCR_TRANSFER_STORAGE_KEY, OcrStudio } from "./OcrStudio";
import type { ParsedOcrResult } from "@/lib/ocr-parser";
import { ImageZoomLightbox } from "./ImageZoomLightbox";
import { ProgressiveCardImage } from "./ProgressiveCardImage";

interface CardDetailClientProps {
  card: CardWithRelations;
  variants: CardWithRelations[];
  companionCards: CardWithRelations[];
  changelogs: CardChangelog[];
  initialComments: CardComment[];
  skillTaxonomy?: SkillTaxonomyItem[];
  profile: Profile | null;
}

export function CardDetailClient({
  card,
  variants,
  companionCards,
  changelogs,
  initialComments,
  skillTaxonomy = [],
  profile,
}: CardDetailClientProps) {
  const tagColorMap = new Map(
    skillTaxonomy
      .filter((t) => t.kind === "tag" && t.color_hex)
      .map((t) => [t.name, t.color_hex as string])
  );
  const freqColorMap = new Map(
    skillTaxonomy
      .filter((t) => t.kind === "frequency" && t.color_hex)
      .map((t) => [t.name, t.color_hex as string])
  );
  const router = useRouter();
  const primary = getPrimaryImage(card.images);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(
    primary?.url ?? null
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Integrated OCR panel in Card Detail
  const [showOcrModal, setShowOcrModal] = useState(false);

  // Tabs: Comments vs Changelog
  const [activeTab, setActiveTab] = useState<"comments" | "changelog">(
    "comments"
  );

  // Comments state
  const [comments, setComments] = useState<CardComment[]>(initialComments);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  // Admin actions state
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isAdmin = profile?.role === "admin";

  const handleApplyOcrToEdit = (parsed: ParsedOcrResult) => {
    window.sessionStorage.setItem(
      OCR_TRANSFER_STORAGE_KEY,
      JSON.stringify(parsed)
    );
    router.push(`/cards/${card.slug}/edit?fromOcr=1`);
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setPostingComment(true);
    setCommentError(null);
    try {
      const res = await fetch(`/api/cards/${card.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể gửi bình luận.");
      setComments((prev) => [data.comment as CardComment, ...prev]);
      setNewComment("");
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : "Gửi bình luận thất bại."
      );
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm("Bạn có chắc muốn xóa bình luận này?")) return;
    const res = await fetch(`/api/comments/${commentId}`, { method: "DELETE" });
    if (res.ok) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    }
  };

  const handleRollback = async (
    changelogId: string,
    target: "before" | "after"
  ) => {
    if (
      !confirm(
        "Xác nhận Rollback lá bài về phiên bản này? Hành động này cũng sẽ được ghi vào Change Log."
      )
    ) {
      return;
    }
    setRollingBackId(changelogId);
    setActionError(null);
    try {
      const res = await fetch(`/api/cards/${card.id}/rollback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changelogId, target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rollback thất bại.");
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Rollback thất bại.");
    } finally {
      setRollingBackId(null);
    }
  };

  const handleDeleteCard = async () => {
    if (
      !confirm(
        `Xác nhận XÓA VĨNH VIỄN lá bài "${card.name}" (kèm ảnh trên Cloudinary và lịch sử)?`
      )
    ) {
      return;
    }
    setDeleting(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/cards/${card.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xóa lá bài thất bại.");
      const backPath =
        getEffectiveGameMode(card.pack?.game_mode) === "guozhan"
          ? "/"
          : "/vuong-trieu";
      router.push(backPath);
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Xóa thất bại.");
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={
            getEffectiveGameMode(card.pack?.game_mode) === "guozhan"
              ? "/"
              : "/vuong-trieu"
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại {GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)]}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOcrModal((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
          >
            <ScanText className="h-3.5 w-3.5" />
            OCR lá bài này
          </button>

          <Link
            href={`/compare?left=${card.slug}${
              variants[0] ? `&right=${variants[0].slug}` : ""
            }`}
            className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-1.5 text-xs font-medium hover:bg-[var(--accent-gold-soft)]"
          >
            <GitCompare className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            So sánh
          </Link>

          <Link
            href={`/cards/${card.slug}/edit`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3.5 py-1.5 text-xs font-semibold text-neutral-950 hover:opacity-90"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Sửa Wiki
          </Link>

          {isAdmin && (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteCard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500/20 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? "Đang xóa..." : "Xóa"}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
          {actionError}
        </div>
      )}

      {/* Integrated OCR Panel on Card Detail Page */}
      {showOcrModal && (
        <section className="rounded-2xl border border-emerald-500/40 bg-[var(--bg-elevated)]/70 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-emerald-400">
                OCR tích hợp — Quét trực tiếp từ ảnh lá bài {card.name}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Quét miễn phí không quota trên trình duyệt; sau khi quét có thể nhấn &ldquo;Áp dụng vào Form lá bài&rdquo; để mở trang Sửa Wiki điền sẵn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowOcrModal(false)}
              className="rounded-lg border gold-border p-1.5 hover:bg-[var(--bg-surface)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <OcrStudio
            compact
            initialImageUrl={activeImageUrl}
            onApplyParsed={handleApplyOcrToEdit}
          />
        </section>
      )}

      {/* Main Card Detail Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Cloudinary Image Gallery */}
        <div className="lg:col-span-4 space-y-3">
          <div
            className={`overflow-hidden rounded-2xl surface-card ${
              card.is_diy ? "ring-1 ring-amber-500/50" : ""
            }`}
          >
            <div
              className="h-1.5 w-full"
              style={{
                background: card.secondary_faction
                  ? `linear-gradient(90deg, ${card.faction.color_hex} 50%, ${card.secondary_faction.color_hex} 50%)`
                  : card.faction.color_hex,
              }}
            />

            <div className="relative">
              {activeImageUrl ? (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="group relative block w-full cursor-zoom-in bg-black/20"
                  title="Bấm để phóng to & soi chi tiết lá bài"
                >
                  <ProgressiveCardImage
                    src={activeImageUrl}
                    alt={card.name}
                    targetWidth={1000}
                    lazy={false}
                    objectFit="contain"
                    accentColor={card.faction.color_hex}
                    className="aspect-[3/4] w-full bg-black/20"
                  />
                  <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity backdrop-blur-sm">
                    <ZoomIn className="h-3.5 w-3.5 text-amber-400" />
                    Phóng to
                  </span>
                </button>
              ) : (
                <div
                  className="flex aspect-[3/4] flex-col items-center justify-center p-6 text-center"
                  style={{
                    background: `radial-gradient(circle at top, ${card.faction.color_hex}30, transparent 70%)`,
                  }}
                >
                  <span
                    className="font-serif-title text-7xl font-bold opacity-20"
                    style={{ color: card.faction.color_hex }}
                  >
                    {card.faction.name_zh || card.name.slice(0, 1)}
                  </span>
                  <p className="mt-3 font-serif-title text-xl font-bold">
                    {card.name}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Chưa có ảnh thẻ trên Cloudinary
                  </p>
                  <Link
                    href={`/cards/${card.slug}/edit`}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-1.5 text-xs hover:bg-[var(--accent-gold-soft)]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                    Tải ảnh lên ngay
                  </Link>
                </div>
              )}

              {card.is_diy && (
                <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md border border-amber-300/60 bg-amber-500 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-neutral-950 shadow-lg">
                  <Sparkles className="h-3.5 w-3.5" />
                  DIY
                </span>
              )}
            </div>
          </div>

          {/* Download Buttons (Watermarked for everyone; Clean Original for Admin only!) */}
          {activeImageUrl && (() => {
            const baseImgUrl = activeImageUrl.split("?")[0];
            return (
              <div className="flex flex-wrap gap-2">
                <a
                  href={`${baseImgUrl}?download=1`}
                  download
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border gold-border bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-gold-soft)] hover:text-[var(--accent-gold)] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải ảnh (Có Watermark)
                </a>
                {isAdmin && (
                  <a
                    href={`${baseImgUrl}?original=1&download=1`}
                    download
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/25 transition-colors"
                    title="Chỉ Admin mới tải được ảnh gốc không watermark"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Tải ảnh gốc (Admin)
                  </a>
                )}
              </div>
            );
          })()}

          {/* Thumbnail switcher */}
          {card.images && card.images.length > 1 && (
            <div className="grid grid-cols-4 gap-2">
              {card.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageUrl(img.url)}
                  className={`overflow-hidden rounded-lg border transition-all cursor-pointer ${
                    activeImageUrl === img.url
                      ? "border-[var(--accent-gold)] ring-2 ring-[var(--accent-gold)]/40"
                      : "gold-border opacity-75 hover:opacity-100"
                  }`}
                >
                  <ProgressiveCardImage
                    src={img.url}
                    alt={img.label}
                    targetWidth={480}
                    lazy
                    compactError
                    accentColor={card.faction.color_hex}
                    className="aspect-[3/4] w-full"
                  />
                  <span className="block truncate bg-[var(--bg-surface)] px-1 py-0.5 text-[10px] text-center">
                    {img.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Structured Details & Skills */}
        <div className="lg:col-span-8 space-y-5">
          <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <FactionBadge
                faction={card.faction}
                secondaryFaction={card.secondary_faction}
                size="md"
              />
              <span className="rounded-md bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/30 px-2.5 py-1 text-xs font-semibold text-[var(--accent-gold)]">
                Pack: {card.pack?.name}
              </span>
              {card.is_diy && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  DIY
                </span>
              )}
              {card.card_code && (
                <span className="rounded-md border gold-border px-2.5 py-1 font-mono text-xs">
                  {card.card_code}
                </span>
              )}
              {card.pack_number && (
                <span className="rounded-md border gold-border px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)]">
                  STT #{card.pack_number}
                </span>
              )}
            </div>

            {/* Name & Title */}
            <div>
              <h1 className="font-serif-title text-3xl sm:text-4xl font-bold tracking-tight">
                {card.name}
                {card.name_zh && (
                  <span className="ml-2.5 text-xl font-normal text-[var(--text-secondary)]">
                    {card.name_zh}
                  </span>
                )}
              </h1>
              {(card.title || card.title_zh) && (
                <p className="mt-1 text-base text-[var(--accent-gold)] font-medium">
                  {card.title}
                  {card.title_zh && (
                    <span className="ml-2 text-sm text-[var(--text-secondary)]">
                      ({card.title_zh})
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* Quick Stats Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t gold-border text-xs">
              <div className="rounded-xl surface-elevated p-3">
                <span className="text-[var(--text-secondary)] block">
                  {card.extra_metadata?.hp_mode === "position"
                    ? "Thể lực (Chủ / Phó)"
                    : "Thể lực (Máu)"}
                </span>
                <span className="mt-1 inline-flex items-center gap-1 text-base font-bold text-rose-400">
                  <Heart className="h-4 w-4 fill-rose-500 text-rose-500 shrink-0" />
                  {formatHp(
                    card.hp,
                    card.hp_max,
                    card.extra_metadata?.hp_mode ?? "standard"
                  )}
                </span>
              </div>
              <div className="rounded-xl surface-elevated p-3">
                <span className="text-[var(--text-secondary)] block">
                  Giới tính
                </span>
                <span className="mt-1 block text-sm font-semibold">
                  {GENDER_LABELS[card.gender] ?? "Không rõ"}
                </span>
              </div>
              <div className="rounded-xl surface-elevated p-3 col-span-2">
                <span className="text-[var(--text-secondary)] block">
                  Châu Liên (Quốc Chiến)
                </span>
                {(() => {
                  const linkedNamesLower = new Set(
                    companionCards.map((c) => c.name.trim().toLowerCase())
                  );
                  const fallbackList = (
                    card.extra_metadata?.companion_fallback_names?.length
                      ? card.extra_metadata.companion_fallback_names
                      : companionCards.length === 0 && card.companion
                      ? card.companion
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean)
                      : []
                  ).filter((n) => !linkedNamesLower.has(n.toLowerCase()));

                  if (companionCards.length === 0 && fallbackList.length === 0) {
                    return (
                      <span className="mt-1 block text-sm font-semibold">—</span>
                    );
                  }

                  return (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {companionCards.map((comp) => {
                        const cImg = getPrimaryImage(comp.images);
                        return (
                          <Link
                            key={comp.id}
                            href={`/cards/${comp.slug}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] pl-1 pr-2 py-0.5 text-xs font-semibold hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] transition-colors"
                            title={`${comp.name} — ${comp.pack?.name} (${comp.faction?.name})`}
                          >
                            {cImg ? (
                              <img
                                src={cImg.url}
                                alt={comp.name}
                                className="h-5 w-4 rounded object-cover"
                              />
                            ) : (
                              <span
                                className="ml-1 h-2 w-2 rounded-full"
                                style={{ backgroundColor: comp.faction?.color_hex }}
                              />
                            )}
                            <span>{comp.name}</span>
                            <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                              ({comp.pack?.name})
                            </span>
                          </Link>
                        );
                      })}
                      {fallbackList.map((fname) => (
                        <span
                          key={fname}
                          className="inline-flex items-center rounded-lg border border-dashed gold-border px-2 py-0.5 text-xs font-medium"
                        >
                          {fname}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Skills List */}
            <div className="space-y-3 pt-2">
              <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
                Kỹ năng ({card.skills?.length ?? 0})
              </h2>
              {!card.skills || card.skills.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  Chưa có thông tin kỹ năng.
                </p>
              ) : (
                <div className="space-y-3">
                  {card.skills.map((sk) => (
                    <div
                      key={sk.id}
                      className="rounded-xl border gold-border bg-[var(--bg-canvas)] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-serif-title text-base font-bold ${
                            sk.tags?.includes("Diễn Sinh Kỹ")
                              ? "rounded-md border border-amber-400/60 bg-neutral-950 px-2 py-0.5 text-amber-300"
                              : "text-[var(--accent-gold)]"
                          }`}
                        >
                          【{sk.name}】
                        </span>
                        {sk.name_zh && (
                          <span className="text-xs text-[var(--text-secondary)]">
                            {sk.name_zh}
                          </span>
                        )}
                        {sk.frequency && (() => {
                          const fColor = freqColorMap.get(sk.frequency);
                          return (
                            <span
                              style={
                                fColor
                                  ? {
                                      backgroundColor: `${fColor}22`,
                                      borderColor: `${fColor}66`,
                                      color: fColor,
                                    }
                                  : undefined
                              }
                              className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400"
                            >
                              {sk.frequency}
                            </span>
                          );
                        })()}
                        {sk.tags?.map((tag) => {
                          const isDeriv = tag === "Diễn Sinh Kỹ";
                          const tColor = !isDeriv ? tagColorMap.get(tag) : null;
                          return (
                            <span
                              key={tag}
                              style={
                                tColor
                                  ? {
                                      backgroundColor: `${tColor}22`,
                                      borderColor: `${tColor}66`,
                                      color: tColor,
                                    }
                                  : undefined
                              }
                              className={
                                isDeriv
                                  ? "rounded-full border border-amber-400/60 bg-neutral-950 px-2 py-0.5 text-[11px] font-bold text-amber-300"
                                  : "rounded-full bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/30 px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-gold)]"
                              }
                            >
                              {tag}
                            </span>
                          );
                        })}
                      </div>
                      <p className="text-sm leading-relaxed whitespace-pre-line">
                        {sk.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* FAQ / Notes */}
            {card.faq_notes && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-400">
                  Ghi chú / FAQ Luật chơi
                </h3>
                <p className="text-sm text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                  {card.faq_notes}
                </p>
              </div>
            )}

            <div className="pt-2 border-t gold-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>Cập nhật lần cuối: {formatDateVi(card.updated_at)}</span>
              {card.updater && (
                <span>Bởi: {card.updater.display_name}</span>
              )}
            </div>
          </section>

          {/* Same-Name Variants Section (Quick Redirect + Instant Compare!) */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--accent-gold)]" />
                <h2 className="font-serif-title text-base font-bold">
                  Các biến thể khác của {card.name} ({variants.length})
                </h2>
              </div>
              <Link
                href={`/compare?left=${card.slug}`}
                className="text-xs font-medium text-[var(--accent-gold)] hover:underline"
              >
                Mở trang So sánh nâng cao →
              </Link>
            </div>

            {variants.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Chưa có biến thể nào khác của <strong>{card.name}</strong> (vd: Giới Hạn Đột Phá, Quốc Chiến, hoặc DIY). Khi thêm lá bài mới có cùng tên tướng, hệ thống sẽ tự động liên kết tại đây.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {variants.map((v) => {
                  const vImg = getPrimaryImage(v.images);
                  return (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border gold-border bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-gold)]/60 transition-colors"
                    >
                      <Link
                        href={`/cards/${v.slug}`}
                        className="flex items-center gap-3 min-w-0 flex-1 group"
                      >
                        <div className="h-12 w-9 shrink-0 overflow-hidden rounded border gold-border bg-[var(--bg-elevated)] flex items-center justify-center">
                          {vImg ? (
                            <img
                              src={vImg.url}
                              alt={v.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span
                              className="font-serif-title text-sm font-bold"
                              style={{ color: v.faction.color_hex }}
                            >
                              {v.faction.name_zh || v.name[0]}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold group-hover:text-[var(--accent-gold)]">
                              {v.pack?.name}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                v.is_diy
                                  ? "bg-amber-500/20 text-amber-400"
                                  : "bg-emerald-500/15 text-emerald-400"
                              }`}
                            >
                              {v.is_diy ? "DIY" : "Chính thức"}
                            </span>
                          </div>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {v.faction.name} •{" "}
                            {formatHp(
                              v.hp,
                              v.hp_max,
                              v.extra_metadata?.hp_mode ?? "standard",
                              true
                            )}{" "}
                            máu • {v.card_code || `#${v.pack_number || "—"}`}
                          </p>
                        </div>
                      </Link>

                      <Link
                        href={`/compare?left=${card.slug}&right=${v.slug}`}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1.5 text-[11px] font-medium hover:bg-[var(--accent-gold-soft)] hover:text-[var(--accent-gold)]"
                        title="So sánh song song với bản hiện tại"
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        So sánh
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Bottom Tabs: Comments & Change Log */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="flex border-b gold-border bg-[var(--bg-elevated)]/60">
          <button
            type="button"
            onClick={() => setActiveTab("comments")}
            className={`flex items-center gap-2 px-5 py-3.5 text-sm font-semibold transition-colors cursor-pointer border-b-2 ${
              activeTab === "comments"
                ? "border-[var(--accent-gold)] text-[var(--accent-gold)]"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Bình luận ({comments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("changelog")}
            className={`flex items-center gap-2 px-5 py-3.5 text-sm font-semibold transition-colors cursor-pointer border-b-2 ${
              activeTab === "changelog"
                ? "border-[var(--accent-gold)] text-[var(--accent-gold)]"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <History className="h-4 w-4" />
            Lịch sử chỉnh sửa / Change Log ({changelogs.length})
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {activeTab === "comments" ? (
            /* COMMENTS TAB */
            <div className="space-y-5">
              {profile ? (
                <form onSubmit={handlePostComment} className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder={`Thảo luận về combo, sức mạnh hoặc luật chơi của ${card.name}...`}
                    className="w-full rounded-xl border gold-border bg-[var(--bg-canvas)] p-3 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
                  />
                  {commentError && (
                    <p className="text-xs text-red-400">{commentError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={postingComment || !newComment.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {postingComment ? "Đang gửi..." : "Gửi bình luận"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-xl border gold-border bg-[var(--bg-canvas)] p-4 text-center text-xs text-[var(--text-secondary)]">
                  <Link
                    href="/login"
                    className="font-semibold text-[var(--accent-gold)] hover:underline"
                  >
                    Đăng nhập
                  </Link>{" "}
                  để tham gia bình luận và thảo luận về lá bài này.
                </div>
              )}

              {comments.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                  Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ đánh giá!
                </p>
              ) : (
                <div className="space-y-3">
                  {comments.map((cmt) => {
                    const canDelete =
                      isAdmin || (profile && profile.id === cmt.user_id);
                    return (
                      <div
                        key={cmt.id}
                        className="rounded-xl border gold-border bg-[var(--bg-canvas)] p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <UserAvatar
                              name={cmt.author?.display_name || "Thành viên"}
                              avatarUrl={cmt.author?.avatar_url}
                              size="xs"
                            />
                            <span className="font-semibold">
                              {cmt.author?.display_name || "Thành viên"}
                            </span>
                            {cmt.author?.role === "admin" && (
                              <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-400">
                                Admin
                              </span>
                            )}
                            <span className="text-[var(--text-secondary)]">
                              • {formatRelativeTimeVi(cmt.created_at)}
                            </span>
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(cmt.id)}
                              className="text-xs text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                              title="Xóa bình luận"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-sm whitespace-pre-line leading-relaxed">
                          {cmt.content}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* CHANGELOG TAB */
            <div className="space-y-4">
              {changelogs.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                  Chưa có bản ghi Change Log nào cho lá bài này.
                </p>
              ) : (
                changelogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border gold-border bg-[var(--bg-canvas)] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`rounded-md px-2 py-0.5 font-semibold uppercase text-[10px] ${
                            log.action === "create"
                              ? "bg-emerald-500/20 text-emerald-400"
                              : log.action === "rollback"
                              ? "bg-purple-500/20 text-purple-400"
                              : "bg-amber-500/20 text-amber-400"
                          }`}
                        >
                          {log.action === "create"
                            ? "Tạo mới"
                            : log.action === "rollback"
                            ? "Rollback"
                            : "Chỉnh sửa"}
                        </span>
                        <span className="font-semibold">{log.editor_name}</span>
                        <span className="text-[var(--text-secondary)]">
                          • {formatDateVi(log.created_at)}
                        </span>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          {log.snapshot_before && (
                            <button
                              type="button"
                              disabled={rollingBackId === log.id}
                              onClick={() => handleRollback(log.id, "before")}
                              className="inline-flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-400 hover:bg-purple-500/20 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Khôi phục bản TRƯỚC sửa này
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={rollingBackId === log.id}
                            onClick={() => handleRollback(log.id, "after")}
                            className="inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-elevated)] cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Khôi phục bản này
                          </button>
                        </div>
                      )}
                    </div>

                    {log.summary && (
                      <p className="text-xs italic text-[var(--text-secondary)]">
                        Ghi chú: &ldquo;{log.summary}&rdquo;
                      </p>
                    )}

                    {/* Auto-detected Diff Table */}
                    {log.diff && log.diff.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {log.diff.map((d, i) => (
                          <div
                            key={`${log.id}-${d.field}-${i}`}
                            className="rounded-lg border gold-border bg-[var(--bg-surface)] p-2.5 text-xs space-y-1"
                          >
                            <div className="font-semibold text-[var(--accent-gold)]">
                              {d.label}
                            </div>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              <div className="rounded bg-red-500/10 border border-red-500/20 px-2 py-1 text-red-300 whitespace-pre-line">
                                <span className="font-bold mr-1">−</span>
                                {d.oldValue}
                              </div>
                              <div className="rounded bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 text-emerald-300 whitespace-pre-line">
                                <span className="font-bold mr-1">+</span>
                                {d.newValue}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>

      {/* Interactive Zoom Lightbox Modal (Full Resolution) */}
      <ImageZoomLightbox
        open={lightboxOpen && Boolean(activeImageUrl)}
        images={
          card.images && card.images.length > 0
            ? card.images.map((img) => ({
                id: img.id,
                url: img.url,
                label: img.label,
              }))
            : activeImageUrl
            ? [{ id: "primary", url: activeImageUrl, label: card.name }]
            : []
        }
        initialIndex={Math.max(
          0,
          (card.images ?? []).findIndex((img) => img.url === activeImageUrl)
        )}
        title={card.name}
        subtitle={card.title}
        cardId={card.id}
        isAdmin={isAdmin}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
}
