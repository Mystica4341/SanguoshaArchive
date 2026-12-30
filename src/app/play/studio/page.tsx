import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { GameStudioClient } from "@/components/game/studio/GameStudioClient";

export const metadata = {
  title: "Game Studio (Admin) | Tam Quốc Sát Online",
  description:
    "Thêm/sửa nhân vật, code kỹ năng Dual-mode (Visual DSL & JS Sandbox), bài đánh và bộ bài cho Tam Quốc Sát Online.",
};

export const dynamic = "force-dynamic";

export default async function GameStudioPage() {
  const { profile } = await getCurrentUserWithProfile();

  if (!profile || profile.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#100d0b] px-4 text-stone-100">
        <div className="max-w-md rounded-2xl border border-red-500/35 bg-[#19130f] p-7 text-center shadow-2xl">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-400" />
          <h1 className="mt-3 font-serif-title text-lg font-black text-amber-200">
            CHỈ DÀNH CHO QUẢN TRỊ VIÊN (ADMIN)
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-stone-400">
            Trang <strong>Game Studio</strong> (thêm/sửa tướng, code kỹ năng, bài đánh và bộ bài) chỉ dành cho tài khoản có quyền Admin.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              href="/play"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Về Sảnh Game
            </Link>
            <Link
              href="/login?next=/play/studio"
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-black hover:bg-amber-400"
            >
              Đăng nhập
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <GameStudioClient />;
}
