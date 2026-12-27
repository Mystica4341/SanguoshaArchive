import Link from "next/link";
import { LogIn } from "lucide-react";
import { ProfileClient } from "@/components/ProfileClient";
import type { LinkedIdentitySummary } from "@/components/LinkedAccountsSection";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { formatAuthErrorMessage } from "@/lib/auth-redirect";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Hồ sơ cá nhân — Tam Quốc Sát Archive",
};

interface ProfilePageProps {
  searchParams: Promise<{
    linked?: string;
    error?: string;
    error_description?: string;
  }>;
}

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const [{ user, profile }, params] = await Promise.all([
    getCurrentUserWithProfile(),
    searchParams,
  ]);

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
            href="/login?next=%2Fprofile"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)]"
          >
            <LogIn className="h-3.5 w-3.5" />
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    );
  }

  let initialIdentities: LinkedIdentitySummary[] = [];
  const supabase = await createServerSupabaseClient();
  if (supabase) {
    const { data } = await supabase.auth.getUserIdentities();
    if (data?.identities) {
      initialIdentities = data.identities.map((identity) => {
        const meta = (identity.identity_data ?? {}) as Record<string, unknown>;
        const customClaims =
          typeof meta.custom_claims === "object" && meta.custom_claims !== null
            ? (meta.custom_claims as Record<string, unknown>)
            : null;
        return {
          id: identity.id,
          identity_id: identity.identity_id,
          provider: identity.provider,
          email: typeof meta.email === "string" ? meta.email : null,
          name:
            (typeof meta.full_name === "string" && meta.full_name) ||
            (typeof meta.name === "string" && meta.name) ||
            (typeof customClaims?.global_name === "string" &&
              customClaims.global_name) ||
            (typeof meta.user_name === "string" && meta.user_name) ||
            null,
          created_at: identity.created_at ?? null,
        };
      });
    }
  }

  const linkedProvider = params.linked?.toLowerCase();
  const initialLinkSuccess =
    linkedProvider === "google"
      ? "Đã liên kết tài khoản Google thành công!"
      : linkedProvider === "discord"
      ? "Đã liên kết tài khoản Discord thành công!"
      : null;

  const initialLinkError = formatAuthErrorMessage(
    params.error,
    params.error_description
  );

  return (
    <ProfileClient
      initialProfile={profile}
      email={user.email}
      initialIdentities={initialIdentities}
      initialLinkSuccess={initialLinkSuccess}
      initialLinkError={initialLinkError}
    />
  );
}
