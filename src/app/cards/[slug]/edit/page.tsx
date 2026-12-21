import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GitPullRequest, ShieldAlert } from "lucide-react";
import { CardForm } from "@/components/CardForm";
import {
  getCardDetailBySlug,
  getCards,
  getFactions,
  getPacks,
  getSkillTaxonomy,
} from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function EditCardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [
    { card },
    factions,
    packs,
    availableCards,
    skillTaxonomy,
    { user, profile },
  ] = await Promise.all([
    getCardDetailBySlug(slug),
    getFactions(),
    getPacks(),
    getCards(),
    getSkillTaxonomy(),
    getCurrentUserWithProfile(),
  ]);

  if (!card) {
    notFound();
  }

  const canDirectEdit =
    profile?.role === "admin" ||
    Boolean(user && card.is_diy && card.created_by === user.id);

  if (user && !canDirectEdit) {
    return (
      <div className="mx-auto max-w-lg py-12 text-center surface-card rounded-2xl p-8 space-y-4">
        <ShieldAlert className="mx-auto h-10 w-10 text-sky-400" />
        <h1 className="font-serif-title text-xl font-bold">
          Cần quyền duyệt để sửa lá bài này
        </h1>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Chỉ <strong>Admin</strong> (hoặc người tạo lá bài DIY) mới có quyền chỉnh sửa trực tiếp. Bạn có thể gửi{" "}
          <strong>Đề xuất chỉnh sửa</strong> — hệ thống sẽ hiển thị tên &amp; avatar của bạn cùng bảng so sánh thay đổi để duyệt nhanh!
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <Link
            href={`/cards/${card.slug}`}
            className="rounded-lg border gold-border px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
          >
            Quay lại lá bài
          </Link>
          <Link
            href={`/cards/${card.slug}/propose`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-neutral-950 hover:bg-sky-400"
          >
            <GitPullRequest className="h-3.5 w-3.5" />
            Gửi đề xuất chỉnh sửa ngay
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Suspense
      fallback={<div className="p-8 text-center text-sm">Đang tải...</div>}
    >
      <CardForm
        mode="edit"
        initialCard={card}
        factions={factions}
        initialPacks={packs}
        availableCards={availableCards}
        skillTaxonomy={skillTaxonomy}
        isLoggedIn={Boolean(user)}
      />
    </Suspense>
  );
}
