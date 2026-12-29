import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { PortraitCropperStudio } from "@/components/game/PortraitCropperStudio";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cắt Ảnh Chân Dung Tướng (Admin) — Tam Quốc Sát Online",
};

export default async function PortraitCropperPage() {
  const { profile } = await getCurrentUserWithProfile();

  if (!profile || profile.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0d1414] p-6 text-stone-100">
        <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[#1a1312] p-6 text-center shadow-2xl space-y-4">
          <ShieldAlert className="mx-auto h-11 w-11 text-red-400" />
          <h1 className="font-serif-title text-xl font-black text-amber-200">
            Khu vực chỉ dành cho Quản trị viên (Admin)
          </h1>
          <p className="text-xs leading-relaxed text-stone-300">
            Công cụ cắt ảnh chân dung tướng sử dụng hình gốc không watermark nên
            chỉ tài khoản có quyền <strong>Admin</strong> mới được phép truy cập.
          </p>
          <div className="pt-2">
            <Link
              href="/play"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay về Sảnh Game
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <PortraitCropperStudio />;
}
