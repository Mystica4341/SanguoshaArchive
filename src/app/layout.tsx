import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AppShell } from "@/components/AppShell";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatDateVi, isProfileBanned } from "@/lib/utils";
import { getSiteUrl } from "@/lib/og-utils";

const roboto = localFont({
  src: [
    {
      path: "../assets/fonts/Roboto-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../assets/fonts/Roboto-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-sans",
  display: "swap",
});

const uvnButLong2 = localFont({
  src: [
    {
      path: "../assets/fonts/UVN-But-Long-2.ttf",
      weight: "400",
      style: "normal",
    },
  ],
  variable: "--font-card-calligraphy",
  display: "swap",
});

const SITE_TITLE = "Tam Quốc Sát Archive — Kho Lưu Trữ & Wiki Thẻ Bài";
const SITE_DESC =
  "Thư viện lưu trữ, phân loại thế lực & pack, so sánh biến thể tướng, wiki cộng đồng và công cụ OCR cho thẻ bài Tam Quốc Sát.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: SITE_TITLE,
  description: SITE_DESC,
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "Tam Quốc Sát Archive",
    title: SITE_TITLE,
    description: SITE_DESC,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESC,
  },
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
      <body className={`${roboto.variable} ${uvnButLong2.variable} antialiased`}>
        <ThemeProvider>
          <AppShell
            navbar={<Navbar profile={profile} supabaseReady={supabaseReady} />}
            banners={
              <>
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
              </>
            }
            footer={<Footer />}
          >
            {children}
          </AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
