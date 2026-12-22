"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Edit3,
  GitCompare,
  GitPullRequest,
  Loader2,
  QrCode,
  ScanText,
  Trash2,
  X,
} from "lucide-react";
import type {
  CardChangelog,
  CardComment,
  CardEditProposal,
  CardImage,
  CardWithRelations,
  Profile,
  SkillTaxonomyItem,
} from "@/types/database";
import {
  GAME_MODE_LABELS,
  getEffectiveGameMode,
  getPrimaryImage,
} from "@/lib/utils";
import { OCR_TRANSFER_STORAGE_KEY, OcrStudio } from "./OcrStudio";
import type { ParsedOcrResult } from "@/lib/ocr-parser";
import { ImageZoomLightbox } from "./ImageZoomLightbox";
import {
  CardImageGallery,
  type PendingImageIssueBadgeItem,
} from "./card-detail/CardImageGallery";
import { CardInfoPanel } from "./card-detail/CardInfoPanel";
import { CardErrorsPanel } from "./card-detail/CardErrorsPanel";
import { CardQrModal } from "./card-detail/CardQrModal";
import type { CardErrorItem } from "@/lib/card-error-types";
import type { ResolvedSkillRef } from "@/lib/skill-link-types";
import { ImageReportModal } from "./card-detail/ImageReportModal";
import { CardVariantsSection } from "./card-detail/CardVariantsSection";
import { CardCommentsAndLogTabs } from "./card-detail/CardCommentsAndLogTabs";

interface CardDetailClientProps {
  card: CardWithRelations;
  variants: CardWithRelations[];
  companionCards: CardWithRelations[];
  changelogs: CardChangelog[];
  initialComments: CardComment[];
  initialProposals?: CardEditProposal[];
  initialCardErrors?: CardErrorItem[];
  skillRefsMap?: Record<string, ResolvedSkillRef>;
  skillTaxonomy?: SkillTaxonomyItem[];
  profile: Profile | null;
}

export function CardDetailClient({
  card,
  variants,
  companionCards,
  changelogs,
  initialComments,
  initialProposals = [],
  initialCardErrors = [],
  skillRefsMap = {},
  skillTaxonomy = [],
  profile,
}: CardDetailClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const primary = getPrimaryImage(card.images);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(
    primary?.url ?? null
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [reportImageTarget, setReportImageTarget] = useState<CardImage | null>(
    null
  );
  const [showOcrModal, setShowOcrModal] = useState(false);
  const tabsAnchorRef = useRef<HTMLDivElement>(null);

  const [isVerified, setIsVerified] = useState(
    Boolean(card.extra_metadata?.is_verified)
  );
  const [verifiedByName, setVerifiedByName] = useState<string | null>(
    card.extra_metadata?.verified_by_name ?? null
  );
  const [verifiedAt, setVerifiedAt] = useState<string | null>(
    card.extra_metadata?.verified_at ?? null
  );
  const [verifying, setVerifying] = useState(false);

  const pendingProposalsCount = initialProposals.filter(
    (p) => p.status === "pending"
  ).length;

  const [activeTab, setActiveTab] = useState<
    "proposals" | "comments" | "changelog"
  >(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab === "proposals" || paramTab === "changelog") return paramTab;
    return pendingProposalsCount > 0 ? "proposals" : "comments";
  });

  const [showProposedBanner, setShowProposedBanner] = useState(
    searchParams.get("proposed") === "1"
  );
  const [comments, setComments] = useState<CardComment[]>(initialComments);
  const [proposals, setProposals] =
    useState<CardEditProposal[]>(initialProposals);
  const [cardErrors, setCardErrors] =
    useState<CardErrorItem[]>(initialCardErrors);

  // Keep proposals, errors, and verification state in sync on router.refresh()
  useEffect(() => {
    setProposals(initialProposals);
  }, [initialProposals]);

  useEffect(() => {
    setCardErrors(initialCardErrors);
  }, [initialCardErrors]);

  useEffect(() => {
    setIsVerified(Boolean(card.extra_metadata?.is_verified));
    setVerifiedByName(card.extra_metadata?.verified_by_name ?? null);
    setVerifiedAt(card.extra_metadata?.verified_at ?? null);
  }, [
    card.extra_metadata?.is_verified,
    card.extra_metadata?.verified_by_name,
    card.extra_metadata?.verified_at,
  ]);

  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const homePath =
    getEffectiveGameMode(card.pack?.game_mode) === "guozhan"
      ? "/"
      : "/standard";

  const lightboxOpenRef = useRef(lightboxOpen);
  lightboxOpenRef.current = lightboxOpen;
  const qrModalOpenRef = useRef(qrModalOpen);
  qrModalOpenRef.current = qrModalOpen;
  const reportModalOpenRef = useRef(Boolean(reportImageTarget));
  reportModalOpenRef.current = Boolean(reportImageTarget);

  // Browser Back button handler:
  // - If Zoom Lightbox, QR Modal, or Image Report Modal is open -> close it first and keep guard active.
  // - Otherwise -> jump straight to the card's primary mode home (/ or /standard)
  //   instead of getting trapped bouncing back into /edit, /propose, /new, or variants.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const currentState = (window.history.state ?? {}) as Record<
      string,
      unknown
    >;
    if (currentState.sgsCardGuard !== card.slug) {
      window.history.pushState(
        { ...currentState, sgsCardGuard: card.slug },
        "",
        window.location.href
      );
    }

    let navigatingHome = false;

    const handlePopState = () => {
      if (navigatingHome) return;

      if (
        lightboxOpenRef.current ||
        qrModalOpenRef.current ||
        reportModalOpenRef.current
      ) {
        if (lightboxOpenRef.current) setLightboxOpen(false);
        if (qrModalOpenRef.current) setQrModalOpen(false);
        if (reportModalOpenRef.current) setReportImageTarget(null);
        const st = (window.history.state ?? {}) as Record<string, unknown>;
        window.history.pushState(
          { ...st, sgsCardGuard: card.slug },
          "",
          window.location.href
        );
        return;
      }

      navigatingHome = true;
      router.replace(homePath);
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [card.slug, homePath, router]);

  const isAdmin = profile?.role === "admin";
  const canDirectEdit =
    isAdmin || Boolean(profile && card.is_diy && card.created_by === profile.id);

  // Collect all pending image issue notes so the card image frame shows a live warning badge
  // until Admin approves or rejects the proposal.
  const pendingImageNotes: PendingImageIssueBadgeItem[] = [];
  for (const prop of proposals) {
    if (prop.status !== "pending") continue;
    const pName = prop.proposer?.display_name || prop.proposer_name || "Thành viên";
    const structured = prop.proposed_data?.image_notes;
    if (Array.isArray(structured) && structured.length > 0) {
      for (const item of structured) {
        if (!item?.image_id || !item?.note?.trim()) continue;
        pendingImageNotes.push({
          proposalId: prop.id,
          imageId: item.image_id,
          imageLabel: item.image_label || "Ảnh lá bài",
          note: item.note.trim(),
          proposerName: pName,
        });
      }
    } else {
      for (const d of prop.diff ?? []) {
        if (d.field.startsWith("image_note:")) {
          pendingImageNotes.push({
            proposalId: prop.id,
            imageId: d.field.slice("image_note:".length),
            imageLabel: d.label.replace(/^Báo lỗi ảnh\s*\(?|\)?$/g, "") || "Ảnh lá bài",
            note: d.newValue,
            proposerName: pName,
          });
        }
      }
    }
  }

  const jumpToProposalsTab = () => {
    setActiveTab("proposals");
    tabsAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleApplyOcrToEdit = (parsed: ParsedOcrResult) => {
    window.sessionStorage.setItem(
      OCR_TRANSFER_STORAGE_KEY,
      JSON.stringify(parsed)
    );
    router.push(
      canDirectEdit
        ? `/cards/${card.slug}/edit?fromOcr=1`
        : `/cards/${card.slug}/propose?fromOcr=1`
    );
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

  const handleToggleCardError = async (
    action: "ignore" | "restore" | "restore_all",
    errorKey?: string
  ) => {
    const previous = cardErrors;
    setActionError(null);
    setCardErrors((prev) =>
      prev.map((item) => {
        if (action === "restore_all") return { ...item, ignored: false };
        if (item.key === errorKey && item.dismissible) {
          return { ...item, ignored: action === "ignore" };
        }
        return item;
      })
    );

    try {
      const res = await fetch(`/api/cards/${card.id}/ignored-errors`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, errorKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCardErrors(previous);
        throw new Error(data.error || "Không thể cập nhật trạng thái lỗi.");
      }
      router.refresh();
    } catch (err) {
      setCardErrors(previous);
      setActionError(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật trạng thái lỗi."
      );
    }
  };

  const handleToggleVerify = async () => {
    if (!isAdmin || verifying) return;
    const nextVerified = !isVerified;
    setVerifying(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/cards/${card.id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verified: nextVerified }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "Cập nhật trạng thái kiểm duyệt thất bại."
        );
      }
      setIsVerified(Boolean(data.is_verified));
      setVerifiedByName(data.verified_by_name ?? null);
      setVerifiedAt(data.verified_at ?? null);
      router.refresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Cập nhật kiểm duyệt thất bại."
      );
    } finally {
      setVerifying(false);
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
          : "/standard";
      router.replace(backPath);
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
              : "/standard"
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
            OCR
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

          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-1.5 text-xs font-medium hover:bg-[var(--accent-gold-soft)] cursor-pointer transition-colors"
            title="Xuất ảnh mã QR dẫn trực tiếp tới trang tướng này"
          >
            <QrCode className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Xuất QR
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={verifying}
              onClick={handleToggleVerify}
              title={
                isVerified
                  ? "Bỏ đánh dấu đã kiểm duyệt (Admin)"
                  : "Đánh dấu tướng đã kiểm tra & không lỗi (Admin)"
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                isVerified
                  ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-emerald-500/50 hover:text-emerald-400"
              }`}
            >
              {verifying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BadgeCheck
                  className={`h-3.5 w-3.5 ${
                    isVerified ? "text-emerald-400" : ""
                  }`}
                />
              )}
              {isVerified ? "Đã kiểm duyệt" : "Đánh dấu không lỗi"}
            </button>
          )}

          {/* Dedicated Edit Proposal button (Requires Approval — completely separate from direct Sửa Wiki!) */}
          <Link
            href={`/cards/${card.slug}/propose`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 px-3.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 transition-colors"
            title="Gửi đề xuất chỉnh sửa kèm Tên & Avatar của bạn để Admin/chủ bài duyệt trước khi áp dụng"
          >
            <GitPullRequest className="h-3.5 w-3.5" />
            Đề xuất chỉnh sửa
            {pendingProposalsCount > 0 && (
              <span className="rounded-full bg-sky-400 px-1.5 py-0.2 text-[10px] font-bold text-neutral-950">
                {pendingProposalsCount}
              </span>
            )}
          </Link>

          {/* Direct Wiki Edit (Admin or DIY card creator only) */}
          {canDirectEdit && (
            <Link
              href={`/cards/${card.slug}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Sửa
            </Link>
          )}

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

      {showProposedBanner && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            Đã gửi đề xuất chỉnh sửa thành công! Đề xuất của bạn đang chờ Admin (hoặc chủ lá bài DIY) xét duyệt ở tab bên dưới.
          </span>
          <button
            type="button"
            onClick={() => setShowProposedBanner(false)}
            className="text-emerald-400 hover:text-emerald-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
          {actionError}
        </div>
      )}

      {/* Integrated OCR Panel on Card Detail Page */}
      {showOcrModal && (
        <section className="rounded-2xl border border-emerald-500/40 bg-[var(--bg-elevated)]/70 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-emerald-400">
              OCR — {card.name}
            </h2>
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
        <CardImageGallery
          card={card}
          activeImageUrl={activeImageUrl}
          onSelectImageUrl={setActiveImageUrl}
          onOpenLightbox={() => setLightboxOpen(true)}
          isAdmin={isAdmin}
          canDirectEdit={canDirectEdit}
          isLoggedIn={Boolean(profile)}
          pendingImageNotes={pendingImageNotes}
          onOpenReportImage={(img) => setReportImageTarget(img)}
          onJumpToProposals={jumpToProposalsTab}
        />

        <div className="lg:col-span-8 space-y-5">
          <CardErrorsPanel
            errors={cardErrors}
            canManageErrors={Boolean(
              profile &&
                !profile.is_banned &&
                (isAdmin || (card.is_diy && card.created_by === profile.id))
            )}
            onToggleError={handleToggleCardError}
          />
          <CardInfoPanel
            card={card}
            companionCards={companionCards}
            skillTaxonomy={skillTaxonomy}
            skillRefsMap={skillRefsMap}
            highlightedSkillParam={searchParams.get("skill")}
            isVerified={isVerified}
            verifiedByName={verifiedByName}
            verifiedAt={verifiedAt}
          />
          <CardVariantsSection card={card} variants={variants} />
        </div>
      </div>

      {/* Bottom Tabs: Proposals, Comments & Change Log */}
      <div ref={tabsAnchorRef}>
        <CardCommentsAndLogTabs
        card={card}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        proposals={proposals}
        comments={comments}
        changelogs={changelogs}
        profile={profile}
        isAdmin={isAdmin}
        canReviewProposals={canDirectEdit}
        onCommentCreated={(cmt) => setComments((prev) => [cmt, ...prev])}
        onCommentDeleted={(id) =>
          setComments((prev) => prev.filter((c) => c.id !== id))
        }
        onProposalUpdated={() => router.refresh()}
        onProposalDeleted={(id) =>
          setProposals((prev) => prev.filter((p) => p.id !== id))
        }
        onRollback={handleRollback}
        rollingBackId={rollingBackId}
      />
      </div>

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
      <CardQrModal
        open={qrModalOpen}
        card={card}
        onClose={() => setQrModalOpen(false)}
      />

      <ImageReportModal
        open={Boolean(reportImageTarget)}
        cardId={card.id}
        cardName={card.name}
        image={reportImageTarget}
        onClose={() => setReportImageTarget(null)}
        onSubmitted={(newProp) => {
          setProposals((prev) => [newProp, ...prev]);
          setShowProposedBanner(true);
          router.refresh();
        }}
      />
    </div>
  );
}
