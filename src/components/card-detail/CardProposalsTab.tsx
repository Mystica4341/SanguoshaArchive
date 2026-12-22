"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  GitPullRequest,
  Loader2,
  Trash2,
  XCircle,
} from "lucide-react";
import type { CardEditProposal, Profile } from "@/types/database";
import { formatDateVi, formatRelativeTimeVi } from "@/lib/utils";
import { UserAvatar } from "../UserAvatar";
import { RichDiffViewer } from "../RichDiffViewer";

interface CardProposalsTabProps {
  cardSlug: string;
  proposals: CardEditProposal[];
  canReview: boolean;
  profile: Profile | null;
  onProposalUpdated: () => void;
  onProposalDeleted: (proposalId: string) => void;
}

export function CardProposalsTab({
  cardSlug,
  proposals,
  canReview,
  profile,
  onProposalUpdated,
  onProposalDeleted,
}: CardProposalsTabProps) {
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleReview = async (
    proposalId: string,
    action: "approve" | "reject"
  ) => {
    const confirmMsg =
      action === "approve"
        ? "Xác nhận DUYỆT và áp dụng đề xuất chỉnh sửa này lên lá bài?"
        : "Xác nhận TỪ CHỐI đề xuất chỉnh sửa này?";
    if (!confirm(confirmMsg)) return;

    setBusyId(proposalId);
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${proposalId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          review_note: reviewNotes[proposalId]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xử lý đề xuất thất bại.");
      onProposalUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xử lý đề xuất thất bại.");
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdraw = async (proposalId: string) => {
    if (!confirm("Xác nhận rút/xóa đề xuất chỉnh sửa này?")) return;
    setBusyId(proposalId);
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${proposalId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể rút đề xuất.");
      onProposalDeleted(proposalId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể rút đề xuất.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--text-secondary)]">
          Các đề xuất chỉnh sửa từ cộng đồng. Đề xuất cần được{" "}
          <strong>Admin</strong> (hoặc <strong>chủ lá bài DIY</strong>) duyệt trước khi áp dụng lên bản chính thức.
        </p>
        <Link
          href={`/cards/${cardSlug}/propose`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 transition-colors"
        >
          <GitPullRequest className="h-3.5 w-3.5" />
          + Gửi đề xuất chỉnh sửa
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {proposals.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
          Chưa có đề xuất chỉnh sửa nào cho lá bài này.
        </p>
      ) : (
        <div className="space-y-4">
          {proposals.map((prop) => {
            const displayName =
              prop.proposer?.display_name || prop.proposer_name || "Thành viên";
            const avatarUrl =
              prop.proposer?.avatar_url ?? prop.proposer_avatar_url;
            const role = prop.proposer?.role ?? prop.proposer_role;
            const isOwnerPending =
              prop.status === "pending" &&
              Boolean(profile && profile.id === prop.proposer_id);
            const canDelete =
              isOwnerPending || profile?.role === "admin";
            const isBusy = busyId === prop.id;

            return (
              <div
                key={prop.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  prop.status === "pending"
                    ? "border-sky-500/40 bg-sky-500/[0.04]"
                    : prop.status === "approved"
                    ? "border-emerald-500/30 bg-[var(--bg-canvas)]"
                    : "border-red-500/25 bg-[var(--bg-canvas)] opacity-85"
                }`}
              >
                {/* Proposer Header: Avatar/Logo + Name + Role + Status */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <UserAvatar
                      name={displayName}
                      avatarUrl={avatarUrl}
                      size="sm"
                    />
                    <div className="leading-tight">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-bold text-[var(--text-primary)]">
                          {displayName}
                        </span>
                        {role === "admin" && (
                          <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-300">
                            Admin
                          </span>
                        )}
                        <span className="text-[var(--text-secondary)]">
                          đề xuất chỉnh sửa • {formatRelativeTimeVi(prop.created_at)}
                        </span>
                      </div>
                      <span className="text-[10px] text-[var(--text-secondary)]">
                        {formatDateVi(prop.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {prop.status === "pending" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                        <Clock className="h-3 w-3" />
                        Chờ duyệt
                      </span>
                    ) : prop.status === "approved" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Đã duyệt
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-400/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
                        <XCircle className="h-3 w-3" />
                        Đã từ chối
                      </span>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleWithdraw(prop.id)}
                        className="text-xs text-[var(--text-secondary)] hover:text-red-400 p-1 cursor-pointer"
                        title={
                          isOwnerPending
                            ? "Rút đề xuất của bạn"
                            : "Xóa bản ghi đề xuất (Admin)"
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Proposer Summary / Reason */}
                {prop.summary && (
                  <p className="text-xs italic text-[var(--text-secondary)]">
                    Lý do đề xuất: &ldquo;{prop.summary}&rdquo;
                  </p>
                )}

                {/* Image Issue Notes Callout (if any) */}
                {(() => {
                  const imageNoteItems =
                    prop.proposed_data?.image_notes &&
                    prop.proposed_data.image_notes.length > 0
                      ? prop.proposed_data.image_notes
                      : (prop.diff ?? [])
                          .filter((d) => d.field.startsWith("image_note:"))
                          .map((d) => ({
                            image_id: d.field.slice("image_note:".length),
                            image_label:
                              d.label.replace(/^Báo lỗi ảnh\s*\(?|\)?$/g, "") ||
                              "Ảnh lá bài",
                            note: d.newValue,
                          }));
                  const regularDiffs = (prop.diff ?? []).filter(
                    (d) => !d.field.startsWith("image_note:")
                  );
                  return (
                    <>
                      {imageNoteItems.length > 0 && (
                        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-rose-300">
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                              Ghi chú báo lỗi ảnh ({imageNoteItems.length})
                            </span>
                            {prop.status === "pending" && canReview && (
                              <Link
                                href={`/cards/${cardSlug}/edit`}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                              >
                                <Edit3 className="h-3 w-3" />
                                Mở trang Sửa để thay ảnh
                              </Link>
                            )}
                          </div>
                          <ul className="space-y-1 text-rose-100/95">
                            {imageNoteItems.map((n, idx) => (
                              <li key={`${prop.id}-imgnote-${idx}`}>
                                <span className="font-semibold text-rose-300">
                                  [{n.image_label}]
                                </span>{" "}
                                {n.note}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {regularDiffs.length > 0 && (
                        <RichDiffViewer diffs={regularDiffs} idPrefix={prop.id} />
                      )}
                    </>
                  );
                })()}

                {/* Reviewer info for completed proposals */}
                {prop.status !== "pending" && prop.reviewer_name && (
                  <div className="flex flex-wrap items-center gap-2 border-t gold-border pt-2 text-[11px] text-[var(--text-secondary)]">
                    <span>
                      {prop.status === "approved" ? "Duyệt bởi:" : "Từ chối bởi:"}{" "}
                      <strong className="text-[var(--text-primary)]">
                        {prop.reviewer?.display_name || prop.reviewer_name}
                      </strong>
                    </span>
                    {prop.reviewed_at && (
                      <span>• {formatDateVi(prop.reviewed_at)}</span>
                    )}
                    {prop.review_note && (
                      <span className="italic text-[var(--text-primary)]">
                        — &ldquo;{prop.review_note}&rdquo;
                      </span>
                    )}
                  </div>
                )}

                {/* Approve / Reject Controls for Admin or DIY Owner */}
                {prop.status === "pending" && canReview && (
                  <div className="flex flex-wrap items-center gap-2 border-t gold-border pt-3">
                    <input
                      type="text"
                      value={reviewNotes[prop.id] ?? ""}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({
                          ...prev,
                          [prop.id]: e.target.value,
                        }))
                      }
                      placeholder="Ghi chú duyệt / lý do từ chối (tùy chọn)..."
                      className="flex-1 min-w-[200px] rounded-lg border gold-border bg-[var(--bg-surface)] px-3 py-1.5 text-xs focus:border-[var(--accent-gold)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReview(prop.id, "approve")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-neutral-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {(prop.diff ?? []).every((d) =>
                        d.field.startsWith("image_note:")
                      )
                        ? "Đánh dấu đã xử lý"
                        : "Duyệt & Áp dụng"}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReview(prop.id, "reject")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Từ chối
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
