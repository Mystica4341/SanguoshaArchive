import type { Metadata } from "next";
import { Be_Vietnam_Pro, Playfair_Display } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { Navbar } from "@/components/Navbar";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatDateVi, isProfileBanned } from "@/lib/utils";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const playfair = Playfair_Display({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  variable: "--font-serif",
});

export const metadata: Metadata = {
  title: "Tam Quốc Sát Archive — Kho Lưu Trữ & OCR Thẻ Bài",
  description:
    "Thư viện lưu trữ, phân loại thế lực & pack, so sánh biến thể tướng, wiki cộng đồng và OCR miễn phí không quota cho thẻ bài Tam Quốc Sát.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabaseReady = isSupabaseConfigured();
  const { profile } = await getCurrentUserWithProfile();

  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <body
        className={`${beVietnamPro.variable} ${playfair.variable} antialiased`}
      >
        <ThemeProvider>
          <div className="flex min-h-screen flex-col">
            <Navbar profile={profile} supabaseReady={supabaseReady} />

            {!supabaseReady && (
              <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs text-amber-300">
                <span className="font-semibold">Chế độ xem trước (Demo):</span>{" "}
                Đang hiển thị dữ liệu mẫu &amp; OCR chạy trực tiếp trên trình duyệt. Để bật Đăng nhập, Lưu Wiki, Change Log &amp; Cloudinary, hãy cấu hình{" "}
                <code className="rounded bg-black/30 px-1.5 py-0.5">.env.local</code>{" "}
                theo hướng dẫn trong{" "}
                <code className="rounded bg-black/30 px-1.5 py-0.5">SETUP.md</code>.
              </div>
            )}

            {profile && isProfileBanned(profile) && (
              <div className="border-b border-red-500/40 bg-red-500/15 px-4 py-2.5 text-center text-xs text-red-300">
                <span className="font-bold">Tài khoản của bạn đang bị khóa quyền chỉnh sửa</span>
                {profile.banned_until
                  ? ` đến ${formatDateVi(profile.banned_until)}`
                  : " (vĩnh viễn)"}
                {profile.ban_reason ? ` — Lý do: ${profile.ban_reason}` : ""}. Bạn vẫn có thể xem kho bài ở chế độ chỉ đọc.
              </div>
            )}

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
              {children}
            </main>

            <footer className="border-t gold-border py-5 text-center text-xs text-[var(--text-secondary)]">
              <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
                <span>
                  Tam Quốc Sát Archive — Lưu trữ Chính thức &amp; DIY • Browser OCR không quota
                </span>
                <span>
                  Hỗ trợ 5 thế lực mặc định (Ngụy • Thục • Ngô • Quần • Tấn) &amp; Quốc Chiến
                </span>
              </div>
            </footer>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
