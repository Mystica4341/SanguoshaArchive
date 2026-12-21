import Link from "next/link";
import { LogIn } from "lucide-react";
import { ProfileClient } from "@/components/ProfileClient";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Hồ sơ cá nhân — Tam Quốc Sát Archive",
};

export default async function ProfilePage() {
  const { user, profile } = await getCurrentUserWithProfile();

  if (!user || !profile) {
    return (
      <div className="mx-auto max-w-md py-14 text-center surface-card rounded-2xl p-8 space-y-3">
        <h1 className="font-serif-title text-xl font-bold">
          Bạn chưa đăng nhập
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Hãy đăng nhập để xem và tùy chỉnh ảnh đại diện (Avatar) cũng như tên hiển thị của bạn.
        </p>
        <div className="pt-2">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)]"
          >
            <LogIn className="h-3.5 w-3.5" />
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    );
  }

  return <ProfileClient initialProfile={profile} email={user.email} />;
}
