"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  GitPullRequest,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type { CardEditProposal } from "@/types/database";
import { formatDateVi, formatRelativeTimeVi } from "@/lib/utils";
import { UserAvatar } from "../UserAvatar";
import { RichDiffViewer } from "../RichDiffViewer";

interface AdminProposalsTabProps {
  onFlash: (type: "ok" | "err", text: string) => void;
  onPendingCountChange: (count: number) => void;
}

export function AdminProposalsTab({
  onFlash,
  onPendingCountChange,
}: AdminProposalsTabProps) {
  const [statusFilter, setStatusFilter] = useState<
    "pending" | "approved" | "rejected" | "all"
  >("pending");
  const [proposals, setProposals] = useState<CardEditProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadProposals = useCallback(
    async (status: string) => {
      setLoading(true);
      try {
        const res = await fetch(`/api/proposals?status=${status}`);
        const data = await res.json();
        if (res.ok) {
          setProposals(data.proposals ?? []);
          if (typeof data.pendingCount === "number") {
            onPendingCountChange(data.pendingCount);
          }
        }
      } catch {
        // Ignore network error
      } finally {
        setLoading(false);
      }
    },
    [onPendingCountChange]
  );

  useEffect(() => {
    loadProposals(statusFilter);
  }, [statusFilter, loadProposals]);

  const handleReview = async (
    proposal: CardEditProposal,
    action: "approve" | "reject"
  ) => {
    const label =
      action === "approve"
        ? `DUYỆT đề xuất sửa "${proposal.card?.name || "lá bài"}" của ${proposal.proposer_name}`
        : `TỪ CHỐI đề xuất sửa "${proposal.card?.name || "lá bài"}" của ${proposal.proposer_name}`;
    if (!confirm(`Xác nhận ${label}?`)) return;

    setBusyId(proposal.id);
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          review_note: reviewNotes[proposal.id]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xử lý đề xuất thất bại.");

      onFlash(
        "ok",
        action === "approve"
          ? `Đã duyệt & áp dụng đề xuất của ${proposal.proposer_name}!`
          : `Đã từ chối đề xuất của ${proposal.proposer_name}.`
      );
      await loadProposals(statusFilter);
    } catch (err) {
      onFlash(
        "err",
        err instanceof Error ? err.message : "Xử lý đề xuất thất bại."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-title text-base font-bold text-sky-400 flex items-center gap-2">
            <GitPullRequest className="h-4 w-4" />
            Hàng đợi Đề xuất chỉnh sửa ({proposals.length})
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Xem nhanh diff Cũ → Mới, người đề xuất (Tên &amp; Avatar) và duyệt trực tiếp tại đây.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border gold-border bg-[var(--bg-canvas)] p-0.5 text-xs">
            {(
              [
                { id: "pending", label: "Chờ duyệt" },
                { id: "approved", label: "Đã duyệt" },
                { id: "rejected", label: "Từ chối" },
                { id: "all", label: "Tất cả" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  statusFilter === opt.id
                    ? "bg-sky-500 text-neutral-950"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadProposals(statusFilter)}
            className="inline-flex items-center gap-1 rounded-lg border gold-border px-2.5 py-1.5 text-xs hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Làm mới
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-sky-400" />
          Đang tải danh sách đề xuất...
        </div>
      ) : proposals.length === 0 ? (
        <div className="rounded-xl border border-dashed gold-border py-10 text-center text-xs text-[var(--text-secondary)]">
          {statusFilter === "pending"
            ? "Không có đề xuất chỉnh sửa nào đang chờ duyệt."
            : "Không có đề xuất nào trong mục này."}
        </div>
      ) : (
        <div className="space-y-4">
          {proposals.map((prop) => {
            const proposerName =
              prop.proposer?.display_name || prop.proposer_name || "Thành viên";
            const proposerAvatar =
              prop.proposer?.avatar_url ?? prop.proposer_avatar_url;
            const proposerRole = prop.proposer?.role ?? prop.proposer_role;
            const isBusy = busyId === prop.id;

            return (
              <div
                key={prop.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  prop.status === "pending"
                    ? "border-sky-500/40 bg-sky-500/[0.04]"
                    : "gold-border bg-[var(--bg-canvas)]"
                }`}
              >
                {/* Card + Proposer row */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    {prop.card && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/cards/${prop.card.slug}?tab=proposals`}
                          className="inline-flex items-center gap-1.5 font-serif-title text-base font-bold text-[var(--accent-gold)] hover:underline"
                        >
                          {prop.card.name}
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        {prop.card.faction && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                            style={{
                              backgroundColor: prop.card.faction.color_hex,
                            }}
                          >
                            {prop.card.faction.name}
                          </span>
                        )}
                        {prop.card.pack && (
                          <span className="rounded border gold-border px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                            {prop.card.pack.name}
                          </span>
                        )}
                        {prop.card.is_diy && (
                          <span className="rounded bg-[var(--accent-secondary-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-secondary)]">
                            DIY
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <UserAvatar
                        name={proposerName}
                        avatarUrl={proposerAvatar}
                        size="xs"
                      />
                      <span className="font-semibold">{proposerName}</span>
                      {proposerRole === "admin" && (
                        <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-300">
                          Admin
                        </span>
                      )}
                      <span className="text-[var(--text-secondary)]">
                        • {formatRelativeTimeVi(prop.created_at)} (
                        {formatDateVi(prop.created_at)})
                      </span>
                    </div>
                  </div>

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
                </div>

                {prop.summary && (
                  <p className="text-xs italic text-[var(--text-secondary)]">
                    Lý do: &ldquo;{prop.summary}&rdquo;
                  </p>
                )}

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
                            {prop.status === "pending" && prop.card?.slug && (
                              <Link
                                href={`/cards/${prop.card.slug}/edit`}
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

                {prop.status !== "pending" && prop.reviewer_name && (
                  <p className="border-t gold-border pt-2 text-[11px] text-[var(--text-secondary)]">
                    {prop.status === "approved" ? "Duyệt bởi" : "Từ chối bởi"}{" "}
                    <strong className="text-[var(--text-primary)]">
                      {prop.reviewer?.display_name || prop.reviewer_name}
                    </strong>
                    {prop.review_note ? ` — "${prop.review_note}"` : ""}
                  </p>
                )}

                {prop.status === "pending" && (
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
                      onClick={() => handleReview(prop, "approve")}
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
                      onClick={() => handleReview(prop, "reject")}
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
    </section>
  );
}
