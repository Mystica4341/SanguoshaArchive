import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { getFactions, getPacks } from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Quản trị Admin — Tam Quốc Sát Archive",
};

export default async function AdminPage() {
  const [{ user, profile }, factions, packs] = await Promise.all([
    getCurrentUserWithProfile(),
    getFactions(),
    getPacks(),
  ]);

  if (!user || !profile || profile.role !== "admin") {
    return (
      <div className="mx-auto max-w-md py-12 text-center surface-card rounded-2xl p-8 space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
        <h1 className="font-serif-title text-xl font-bold">
          Yêu cầu quyền Admin
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Chỉ tài khoản có vai trò Admin mới có thể truy cập trang quản trị Pack, Thế lực, Discord Webhook và phân quyền.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-neutral-950"
          >
            Quay về Kho bài
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AdminDashboard
      initialFactions={factions}
      initialPacks={packs}
      currentUserId={user.id}
    />
  );
}
