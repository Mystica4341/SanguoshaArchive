"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buildLoginHref } from "@/lib/auth-redirect";
import {
  AlertCircle,
  ArrowLeft,
  GitPullRequest,
  Loader2,
  Save,
  ScanText,
  Send,
} from "lucide-react";
import type {
  CardWithRelations,
  Faction,
  Pack,
  SkillTaxonomyItem,
} from "@/types/database";
import { OcrStudio } from "./OcrStudio";
import { CardImagesSection } from "./card-form/CardImagesSection";
import { CardClassificationSection } from "./card-form/CardClassificationSection";
import { CardGeneralInfoSection } from "./card-form/CardGeneralInfoSection";
import { CardSkillsSection } from "./card-form/CardSkillsSection";
import { useCardForm } from "./card-form/useCardForm";

interface CardFormProps {
  mode: "create" | "edit" | "propose";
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
  const pathname = usePathname();
  const loginHref = buildLoginHref(pathname);
  const f = useCardForm({
    mode,
    initialCard,
    factions,
    initialPacks,
    availableCards,
    skillTaxonomy,
    defaultIsDiy,
    defaultGameMode,
    isLoggedIn,
  });

  const backHref =
    (mode === "edit" || mode === "propose") && initialCard
      ? `/cards/${initialCard.slug}`
      : f.isDiy
      ? "/diy"
      : f.gameMode === "standard"
      ? "/standard"
      : "/guozhan";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            replace={mode === "edit" || mode === "propose"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border gold-border hover:bg-[var(--bg-elevated)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-serif-title text-2xl font-bold flex items-center gap-2">
              {f.isProposalMode && (
                <GitPullRequest className="h-5 w-5 text-sky-400" />
              )}
              {mode === "create"
                ? "Thêm lá bài mới"
                : mode === "propose"
                ? `Đề xuất chỉnh sửa: ${initialCard?.name}`
                : `Chỉnh sửa Wiki: ${initialCard?.name}`}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {f.isProposalMode
                ? "Chỉnh sửa các trường bạn muốn thay đổi rồi gửi đi — đề xuất sẽ hiển thị kèm Tên & Avatar của bạn để Admin (hoặc chủ bài DIY) duyệt trước khi áp dụng."
                : "Mọi thay đổi đều tự động tạo Change Log chi tiết (diff từng trường) và gửi thông báo."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => f.setShowOcr((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
        >
          <ScanText className="h-4 w-4" />
          {f.showOcr ? "Đóng OCR" : "OCR"}
        </button>
      </div>

      {f.isProposalMode && (
        <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/40 bg-sky-500/10 p-3.5 text-xs text-sky-200">
          <GitPullRequest className="h-4 w-4 shrink-0 mt-0.5 text-sky-400" />
          <div>
            <span className="font-semibold text-sky-300">
              Chế độ Đề xuất chỉnh sửa (cần phê duyệt):
            </span>{" "}
            Thay đổi của bạn sẽ chưa sửa trực tiếp lá bài ngay mà được lưu vào danh sách Đề xuất cùng bảng so sánh Cũ → Mới. Khi được duyệt, tên &amp; avatar của bạn sẽ được ghi nhận trong Lịch sử Change Log!
          </div>
        </div>
      )}

      {!isLoggedIn && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] p-4 text-xs text-[var(--accent-gold)]">
          <span>
            Bạn chưa đăng nhập. Hãy đăng nhập tài khoản để{" "}
            {f.isProposalMode
              ? "gửi đề xuất chỉnh sửa."
              : "lưu lá bài mới hoặc cập nhật Wiki."}
          </span>
          <Link
            href={loginHref}
            className="shrink-0 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 font-semibold text-[var(--accent-on-primary)]"
          >
            Đăng nhập
          </Link>
        </div>
      )}

      {/* Embedded OCR Drawer */}
      {f.showOcr && (
        <div className="rounded-2xl border border-emerald-500/40 bg-[var(--bg-elevated)]/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-emerald-400">
              Quét OCR trực tiếp để điền vào Form lá bài
            </h2>
            {f.images.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">
                  Chọn ảnh lá bài:
                </span>
                {f.images.map((img, i) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => f.setOcrSourceImg(img.url)}
                    className={`rounded border px-2 py-0.5 cursor-pointer ${
                      f.ocrSourceImg === img.url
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
            initialImageUrl={f.ocrSourceImg}
            onApplyParsed={f.applyParsedOcr}
          />
        </div>
      )}

      {f.error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{f.error}</span>
        </div>
      )}

      <form onSubmit={f.handleSubmit} className="space-y-6">
        <CardImagesSection
          cardName={f.name || initialCard?.name || "Ảnh lá bài"}
          isProposalMode={f.isProposalMode}
          imageNotes={f.imageNotes}
          onChangeImageNote={f.setImageNote}
          images={f.images}
          setImages={f.setImages}
          uploadingImg={f.uploadingImg}
          uploadProgressText={f.uploadProgressText}
          manualImgUrl={f.manualImgUrl}
          setManualImgUrl={f.setManualImgUrl}
          keepOriginalUpload={f.keepOriginalUpload}
          setKeepOriginalUpload={f.setKeepOriginalUpload}
          autoFillOnUpload={f.autoFillOnUpload}
          setAutoFillOnUpload={f.setAutoFillOnUpload}
          aiSpellFixOnOcr={f.aiSpellFixOnOcr}
          setAiSpellFixOnOcr={f.setAiSpellFixOnOcr}
          autoScanning={f.autoScanning}
          autoScanStep={f.autoScanStep}
          autoScanPercent={f.autoScanPercent}
          autoScanElapsedMs={f.autoScanElapsedMs}
          autoFillNotice={f.autoFillNotice}
          setAutoFillNotice={f.setAutoFillNotice}
          onUploadFiles={f.handleCloudinaryUploadFiles}
          onAddImageUrl={f.handleAddImageUrl}
          onSetPrimaryImage={f.setPrimaryImage}
          onRemoveImage={f.removeImage}
          onRunAutoFillForImage={f.runAutoFillForImage}
        />

        <CardClassificationSection
          gameMode={f.gameMode}
          setGameMode={f.setGameMode}
          isDiy={f.isDiy}
          setIsDiy={f.setIsDiy}
          factions={factions}
          factionId={f.factionId}
          setFactionId={f.setFactionId}
          secondaryFactionId={f.secondaryFactionId}
          setSecondaryFactionId={f.setSecondaryFactionId}
          visiblePacks={f.visiblePacks}
          packId={f.packId}
          setPackId={f.setPackId}
          packNumber={f.packNumber}
          setPackNumber={f.setPackNumber}
          cardCode={f.cardCode}
          setCardCode={f.setCardCode}
          autoCardCode={f.autoCardCode}
          setAutoCardCode={f.setAutoCardCode}
          generatedCardCode={f.generatedCardCode}
          onCreatePack={f.handleCreatePack}
        />

        <CardGeneralInfoSection
          name={f.name}
          setName={f.setName}
          nameZh={f.nameZh}
          setNameZh={f.setNameZh}
          title={f.title}
          setTitle={f.setTitle}
          titleZh={f.titleZh}
          setTitleZh={f.setTitleZh}
          hpMode={f.hpMode}
          setHpMode={f.setHpMode}
          hp={f.hp}
          setHp={f.setHp}
          hpMax={f.hpMax}
          setHpMax={f.setHpMax}
          gender={f.gender}
          setGender={f.setGender}
          factionId={f.factionId}
          initialCardId={initialCard?.id}
          availableCards={availableCards}
          companionIds={f.companionIds}
          setCompanionIds={f.setCompanionIds}
          companionFallbackNames={f.companionFallbackNames}
          setCompanionFallbackNames={f.setCompanionFallbackNames}
        />

        <CardSkillsSection
          skills={f.skills}
          setSkills={f.setSkills}
          dynamicTags={f.dynamicTags}
          dynamicFrequencies={f.dynamicFrequencies}
          skillTaxonomy={skillTaxonomy}
          externalUpdateNonce={f.skillsExternalNonce}
          skillLinks={f.skillLinks}
          setSkillLinks={f.setSkillLinks}
          availableCards={availableCards}
          currentCardId={initialCard?.id}
          currentGameMode={f.gameMode}
        />

        {/* Section 5: FAQ & Change Log / Proposal Reason */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <h2 className="font-serif-title text-lg font-bold text-[var(--accent-gold)]">
            {f.isProposalMode
              ? "5. Ghi chú FAQ & Changelog"
              : "5. Ghi chú FAQ & Changelog"}
          </h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Ghi chú luật chơi / FAQ
            </label>
            <textarea
              rows={3}
              value={f.faqNotes}
              onChange={(e) => f.setFaqNotes(e.target.value)}
              placeholder="Ghi chú thêm về tương tác skill, combo, hoặc giải thích luật..."
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              {f.isProposalMode
                ? "Lý do / mô tả đề xuất chỉnh sửa (hệ thống vẫn tự động tính bảng so sánh Cũ → Mới)"
                : "Ghi chú Change Log (tùy chọn — hệ thống vẫn tự động phát hiện chỗ thay đổi)"}
            </label>
            <input
              type="text"
              value={f.summary}
              onChange={(e) => f.setSummary(e.target.value)}
              placeholder={
                mode === "create"
                  ? "vd: Thêm mới từ ảnh scan bộ Trận"
                  : f.isProposalMode
                  ? "vd: Sửa lỗi chính tả kỹ năng #2 và cập nhật số thứ tự trong pack"
                  : "vd: Sửa lại mô tả kỹ năng Gian Hùng cho đúng bản Việt hóa mới"
              }
              className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>
        </section>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-3">
          <Link
            href={backHref}
            replace={mode === "edit" || mode === "propose"}
            className="rounded-lg border gold-border px-4 py-2.5 text-sm font-medium hover:bg-[var(--bg-elevated)]"
          >
            Hủy
          </Link>
          <button
            type="submit"
            disabled={f.saving || !isLoggedIn}
            className={`inline-flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer ${
              f.isProposalMode
                ? "bg-sky-500 text-neutral-950 hover:bg-sky-400"
                : "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] hover:opacity-90"
            }`}
          >
            {f.saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : f.isProposalMode ? (
              <Send className="h-4 w-4" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {mode === "create"
              ? "Create"
              : f.isProposalMode
              ? "Submit"
              : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
