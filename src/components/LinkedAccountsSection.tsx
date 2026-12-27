"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Link2,
  Loader2,
  Mail,
  Unlink,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatAuthErrorMessage } from "@/lib/auth-redirect";
import { DiscordIcon, GoogleIcon } from "./OAuthProviderIcons";

export interface LinkedIdentitySummary {
  id: string;
  identity_id: string;
  provider: string;
  email?: string | null;
  name?: string | null;
  created_at?: string | null;
}

interface LinkedAccountsSectionProps {
  initialIdentities: LinkedIdentitySummary[];
  initialSuccess?: string | null;
  initialError?: string | null;
}

type OAuthProvider = "google" | "discord";

const OAUTH_PROVIDERS: Array<{
  provider: OAuthProvider;
  label: string;
  description: string;
}> = [
  {
    provider: "google",
    label: "Google",
    description: "Đăng nhập nhanh 1 chạm bằng tài khoản Google",
  },
  {
    provider: "discord",
    label: "Discord",
    description: "Đăng nhập nhanh bằng tài khoản Discord",
  },
];

function toSummary(identity: {
  id: string;
  identity_id: string;
  provider: string;
  identity_data?: Record<string, unknown>;
  created_at?: string;
}): LinkedIdentitySummary {
  const data = identity.identity_data ?? {};
  const email = typeof data.email === "string" ? data.email : null;
  const name =
    (typeof data.full_name === "string" && data.full_name) ||
    (typeof data.name === "string" && data.name) ||
    (typeof data.custom_claims === "object" &&
    data.custom_claims !== null &&
    typeof (data.custom_claims as Record<string, unknown>).global_name === "string"
      ? ((data.custom_claims as Record<string, unknown>).global_name as string)
      : null) ||
    (typeof data.user_name === "string" && data.user_name) ||
    null;

  return {
    id: identity.id,
    identity_id: identity.identity_id,
    provider: identity.provider,
    email,
    name,
    created_at: identity.created_at ?? null,
  };
}

export function LinkedAccountsSection({
  initialIdentities,
  initialSuccess,
  initialError,
}: LinkedAccountsSectionProps) {
  const router = useRouter();
  const [identities, setIdentities] =
    useState<LinkedIdentitySummary[]>(initialIdentities);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [success, setSuccess] = useState<string | null>(initialSuccess ?? null);

  const canUnlink = identities.length >= 2;
  const emailIdentity = identities.find((i) => i.provider === "email") ?? null;

  const refreshIdentities = async () => {
    const supabase = createClient();
    if (!supabase) return;
    const { data, error: fetchErr } = await supabase.auth.getUserIdentities();
    if (!fetchErr && data?.identities) {
      setIdentities(data.identities.map(toSummary));
    }
  };

  const handleLink = async (provider: OAuthProvider) => {
    setError(null);
    setSuccess(null);

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase chưa được cấu hình trong .env.local.");
      return;
    }

    setBusyKey(`link:${provider}`);
    try {
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", "/profile");
      callbackUrl.searchParams.set("linked", provider);

      const { error: linkErr } = await supabase.auth.linkIdentity({
        provider,
        options: {
          redirectTo: callbackUrl.toString(),
          ...(provider === "google"
            ? { queryParams: { prompt: "select_account" } }
            : {}),
        },
      });

      if (linkErr) {
        setError(
          formatAuthErrorMessage(linkErr.code, linkErr.message) ??
            linkErr.message
        );
        setBusyKey(null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Liên kết tài khoản thất bại."
      );
      setBusyKey(null);
    }
  };

  const handleUnlink = async (target: LinkedIdentitySummary) => {
    if (!canUnlink) return;
    setError(null);
    setSuccess(null);

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase chưa được cấu hình trong .env.local.");
      return;
    }

    const providerLabel =
      target.provider === "google"
        ? "Google"
        : target.provider === "discord"
        ? "Discord"
        : target.provider;

    if (
      !window.confirm(
        `Bạn có chắc muốn hủy liên kết tài khoản ${providerLabel} khỏi hồ sơ này không?`
      )
    ) {
      return;
    }

    setBusyKey(`unlink:${target.identity_id}`);
    try {
      const { data, error: listErr } = await supabase.auth.getUserIdentities();
      if (listErr || !data?.identities) {
        throw listErr ?? new Error("Không tải được danh sách tài khoản liên kết.");
      }
      if (data.identities.length < 2) {
        setError(
          "Không thể hủy phương thức đăng nhập duy nhất của tài khoản."
        );
        return;
      }

      const fullIdentity = data.identities.find(
        (item) =>
          item.identity_id === target.identity_id || item.id === target.id
      );
      if (!fullIdentity) {
        await refreshIdentities();
        return;
      }

      const { error: unlinkErr } = await supabase.auth.unlinkIdentity(
        fullIdentity
      );
      if (unlinkErr) {
        setError(
          formatAuthErrorMessage(unlinkErr.code, unlinkErr.message) ??
            unlinkErr.message
        );
        return;
      }

      await refreshIdentities();
      setSuccess(`Đã hủy liên kết tài khoản ${providerLabel}.`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hủy liên kết thất bại."
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="surface-card rounded-2xl p-6 space-y-4">
      <div>
        <h2 className="font-serif-title text-lg font-bold flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[var(--accent-gold)]" />
          Tài khoản liên kết
        </h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Quản lý các phương thức đăng nhập gắn với tài khoản của bạn.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <div className="space-y-2.5">
        {/* Email/Password Identity */}
        {emailIdentity && (
          <div className="flex items-center justify-between gap-3 rounded-xl border gold-border bg-[var(--bg-canvas)]/60 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border gold-border bg-[var(--bg-elevated)] text-[var(--accent-gold)]">
                <Mail className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">Email &amp; Mật khẩu</span>
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                    Đã liên kết
                  </span>
                </div>
                {emailIdentity.email && (
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {emailIdentity.email}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* OAuth Providers (Google & Discord) */}
        {OAUTH_PROVIDERS.map(({ provider, label, description }) => {
          const linked =
            identities.find((i) => i.provider === provider) ?? null;
          const isLinking = busyKey === `link:${provider}`;
          const isUnlinking =
            linked !== null && busyKey === `unlink:${linked.identity_id}`;
          const isAnyBusy = busyKey !== null;

          return (
            <div
              key={provider}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border gold-border bg-[var(--bg-canvas)]/60 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border gold-border bg-[var(--bg-elevated)]">
                  {provider === "google" ? (
                    <GoogleIcon className="h-4 w-4" />
                  ) : (
                    <DiscordIcon className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{label}</span>
                    {linked ? (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                        Đã liên kết
                      </span>
                    ) : (
                      <span className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        Chưa liên kết
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {linked
                      ? linked.email || linked.name || `Đã kết nối ${label}`
                      : description}
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex justify-end">
                {linked ? (
                  <button
                    type="button"
                    disabled={isAnyBusy || !canUnlink}
                    onClick={() => handleUnlink(linked)}
                    title={
                      canUnlink
                        ? `Hủy liên kết ${label}`
                        : "Cần có ít nhất 2 phương thức đăng nhập mới có thể hủy liên kết"
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/10 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {isUnlinking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Unlink className="h-3.5 w-3.5" />
                    )}
                    Hủy liên kết
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isAnyBusy}
                    onClick={() => handleLink(provider)}
                    className="inline-flex items-center gap-1.5 rounded-lg border gold-border bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent-gold)]/60 hover:text-[var(--accent-gold)] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {isLinking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    {isLinking ? "Đang chuyển..." : `Liên kết ${label}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!canUnlink && identities.length > 0 && (
        <p className="text-[11px] text-[var(--text-secondary)]">
          Bạn đang dùng 1 phương thức đăng nhập duy nhất — hãy liên kết thêm một phương thức khác trước khi hủy liên kết để tránh mất quyền truy cập tài khoản.
        </p>
      )}
    </section>
  );
}
