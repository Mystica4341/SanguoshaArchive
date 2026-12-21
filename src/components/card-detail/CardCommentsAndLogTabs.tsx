"use client";

import { useState } from "react";
import Link from "next/link";
import {
  GitPullRequest,
  History,
  MessageSquare,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import type {
  CardChangelog,
  CardComment,
  CardEditProposal,
  CardWithRelations,
  Profile,
} from "@/types/database";
import { formatDateVi, formatRelativeTimeVi } from "@/lib/utils";
import { UserAvatar } from "../UserAvatar";
import { CardProposalsTab } from "./CardProposalsTab";

interface CardCommentsAndLogTabsProps {
  card: CardWithRelations;
  activeTab: "proposals" | "comments" | "changelog";
  setActiveTab: (tab: "proposals" | "comments" | "changelog") => void;
  proposals: CardEditProposal[];
  comments: CardComment[];
  changelogs: CardChangelog[];
  profile: Profile | null;
  isAdmin: boolean;
  canReviewProposals: boolean;
  onCommentCreated: (cmt: CardComment) => void;
  onCommentDeleted: (commentId: string) => void;
  onProposalUpdated: () => void;
  onProposalDeleted: (proposalId: string) => void;
  onRollback: (changelogId: string, target: "before" | "after") => void;
  rollingBackId: string | null;
}

export function CardCommentsAndLogTabs({
  card,
  activeTab,
  setActiveTab,
  proposals,
  comments,
  changelogs,
  profile,
  isAdmin,
  canReviewProposals,
  onCommentCreated,
  onCommentDeleted,
  onProposalUpdated,
  onProposalDeleted,
  onRollback,
  rollingBackId,
}: CardCommentsAndLogTabsProps) {
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const pendingCount = proposals.filter((p) => p.status === "pending").length;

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
      onCommentCreated(data.comment as CardComment);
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
      onCommentDeleted(commentId);
    }
  };

  return (
    <section className="surface-card rounded-2xl overflow-hidden">
      <div className="flex flex-wrap border-b gold-border bg-[var(--bg-elevated)]/60">
        <button
          type="button"
          onClick={() => setActiveTab("proposals")}
          className={`flex items-center gap-2 px-5 py-3.5 text-sm font-semibold transition-colors cursor-pointer border-b-2 ${
            activeTab === "proposals"
              ? "border-sky-400 text-sky-400"
              : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <GitPullRequest className="h-4 w-4" />
          Đề xuất chỉnh sửa ({proposals.length})
          {pendingCount > 0 && (
            <span className="rounded-full bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold text-neutral-950">
              {pendingCount} chờ duyệt
            </span>
          )}
        </button>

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
        {activeTab === "proposals" ? (
          <CardProposalsTab
            cardSlug={card.slug}
            proposals={proposals}
            canReview={canReviewProposals}
            profile={profile}
            onProposalUpdated={onProposalUpdated}
            onProposalDeleted={onProposalDeleted}
          />
        ) : activeTab === "comments" ? (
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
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
                            : log.proposer_name
                            ? "bg-sky-500/20 text-sky-300"
                            : "bg-amber-500/20 text-amber-400"
                        }`}
                      >
                        {log.action === "create"
                          ? "Tạo mới"
                          : log.action === "rollback"
                          ? "Rollback"
                          : log.proposer_name
                          ? "Đề xuất đã duyệt"
                          : "Chỉnh sửa"}
                      </span>

                      {log.proposer_name ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 pl-1 pr-2 py-0.5 text-[11px]">
                          <UserAvatar
                            name={log.proposer_name}
                            avatarUrl={log.proposer_avatar_url}
                            size="xs"
                          />
                          <span className="font-semibold text-sky-200">
                            {log.proposer_name}
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            (duyệt bởi {log.editor_name})
                          </span>
                        </span>
                      ) : (
                        <span className="font-semibold">{log.editor_name}</span>
                      )}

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
                            onClick={() => onRollback(log.id, "before")}
                            className="inline-flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-400 hover:bg-purple-500/20 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Khôi phục bản TRƯỚC sửa này
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={rollingBackId === log.id}
                          onClick={() => onRollback(log.id, "after")}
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
  );
}
