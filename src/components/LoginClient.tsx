"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  ScrollText,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatAuthErrorMessage } from "@/lib/auth-redirect";
import { DiscordIcon, GoogleIcon } from "./OAuthProviderIcons";

interface LoginClientProps {
  nextPath: string;
  initialError?: string | null;
}

export function LoginClient({ nextPath, initialError }: LoginClientProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "discord" | null>(
    null
  );
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [success, setSuccess] = useState<string | null>(null);

  const buildCallbackUrl = () => {
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    if (nextPath && nextPath !== "/") {
      callbackUrl.searchParams.set("next", nextPath);
    }
    return callbackUrl.toString();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const supabase = createClient();
    if (!supabase) {
      setError(
        "Supabase chưa được cấu hình trong .env.local. Vui lòng xem SETUP.md để kết nối dự án Supabase của bạn."
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInErr) throw signInErr;
        router.replace(nextPath);
        router.refresh();
      } else {
        const { error: signUpErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: displayName.trim() || email.split("@")[0],
            },
            emailRedirectTo: buildCallbackUrl(),
          },
        });
        if (signUpErr) throw signUpErr;
        setSuccess(
          "Đăng ký thành công! Nếu Supabase bật xác thực Email, hãy kiểm tra hộp thư để xác nhận; nếu không bạn có thể đăng nhập ngay."
        );
        setMode("login");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: "google" | "discord") => {
    setError(null);
    setSuccess(null);

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase chưa được cấu hình trong .env.local.");
      return;
    }

    setOauthLoading(provider);
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: buildCallbackUrl(),
          ...(provider === "google"
            ? { queryParams: { prompt: "select_account" } }
            : {}),
        },
      });
      if (oauthErr) {
        setError(
          formatAuthErrorMessage(oauthErr.code, oauthErr.message) ??
            oauthErr.message
        );
        setOauthLoading(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập OAuth thất bại.");
      setOauthLoading(null);
    }
  };

  const isBusy = loading || oauthLoading !== null;

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="surface-card rounded-2xl p-6 sm:p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]">
            <ScrollText className="h-6 w-6" />
          </div>
          <h1 className="font-serif-title text-2xl font-bold text-[var(--accent-gold)]">
            {mode === "login" ? "Đăng nhập tài khoản" : "Tạo tài khoản mới"}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Đăng nhập để thêm/sửa lá bài Wiki, tạo Pack, bình luận &amp; nhận thông báo.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="mb-5 grid grid-cols-2 rounded-lg surface-elevated p-1 text-xs font-medium">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-md py-2 transition-colors cursor-pointer disabled:opacity-60 ${
              mode === "login"
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`rounded-md py-2 transition-colors cursor-pointer disabled:opacity-60 ${
              mode === "register"
                ? "bg-[var(--accent-gold)] text-[var(--accent-on-primary)] font-semibold"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Đăng ký
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Tên hiển thị
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  required
                  disabled={isBusy}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="vd: Gia Cát Khổng Minh"
                  className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-sm focus:border-[var(--accent-gold)] focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
              <input
                type="email"
                required
                disabled={isBusy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-sm focus:border-[var(--accent-gold)] focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
              <input
                type="password"
                required
                minLength={6}
                disabled={isBusy}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="w-full rounded-lg border gold-border bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-sm focus:border-[var(--accent-gold)] focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className="w-full rounded-lg bg-[var(--accent-gold)] py-2.5 text-sm font-semibold text-[var(--accent-on-primary)] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            {loading
              ? "Đang xử lý..."
              : mode === "login"
              ? "Đăng nhập"
              : "Tạo tài khoản"}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
          <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          <span>Hoặc đăng nhập nhanh</span>
          <div className="h-px flex-1 bg-[var(--border-subtle)]" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleOAuth("google")}
            className="flex items-center justify-center gap-2 rounded-lg border gold-border bg-[var(--bg-canvas)]/60 py-2.5 px-3 text-xs font-medium hover:bg-[var(--bg-elevated)] hover:border-[var(--accent-gold)]/50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {oauthLoading === "google" ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-gold)]" />
            ) : (
              <GoogleIcon className="h-4 w-4 shrink-0" />
            )}
            <span>
              {oauthLoading === "google" ? "Đang chuyển..." : "Google"}
            </span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleOAuth("discord")}
            className="flex items-center justify-center gap-2 rounded-lg border gold-border bg-[var(--bg-canvas)]/60 py-2.5 px-3 text-xs font-medium hover:bg-[var(--bg-elevated)] hover:border-[var(--accent-gold)]/50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {oauthLoading === "discord" ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-gold)]" />
            ) : (
              <DiscordIcon className="h-4 w-4 shrink-0" />
            )}
            <span>
              {oauthLoading === "discord" ? "Đang chuyển..." : "Discord"}
            </span>
          </button>
        </div>

        <p className="mt-5 text-center text-[11px] text-[var(--text-secondary)]">
          <Link href="/" className="underline hover:text-[var(--accent-gold)]">
            Quay về Trang Chủ
          </Link>
        </p>
      </div>
    </div>
  );
}
