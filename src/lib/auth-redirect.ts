/**
 * Shared helpers for OAuth redirect safety, return URLs, OAuth metadata extraction,
 * and user-friendly Vietnamese error formatting.
 */

export function sanitizeNextPath(
  next?: string | null,
  fallback = "/"
): string {
  if (!next) return fallback;
  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  // Block backslash or control characters that some browsers normalize to host separators
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return fallback;
  }
  // Prevent redirect loops back into auth pages
  if (
    trimmed === "/login" ||
    trimmed.startsWith("/login?") ||
    trimmed.startsWith("/auth/")
  ) {
    return fallback;
  }
  return trimmed;
}

export function buildLoginHref(currentPath?: string | null): string {
  const safe = sanitizeNextPath(currentPath, "");
  if (!safe || safe === "/") {
    return "/login";
  }
  return `/login?next=${encodeURIComponent(safe)}`;
}

export function extractOAuthAvatarUrl(
  metadata?: Record<string, unknown> | null
): string | null {
  if (!metadata) return null;
  const candidates = [metadata.avatar_url, metadata.picture];
  for (const val of candidates) {
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
        return trimmed;
      }
    }
  }
  return null;
}

export function extractOAuthDisplayName(
  metadata?: Record<string, unknown> | null,
  email?: string | null
): string {
  if (metadata) {
    const candidates = [
      metadata.full_name,
      metadata.name,
      metadata.user_name,
      metadata.preferred_username,
    ];
    for (const val of candidates) {
      if (typeof val === "string" && val.trim().length > 0) {
        return val.trim();
      }
    }
  }
  if (email && email.includes("@")) {
    return email.split("@")[0];
  }
  return "Thành viên";
}

export function formatAuthErrorMessage(
  errorCode?: string | null,
  errorDescription?: string | null
): string | null {
  const code = (errorCode ?? "").trim().toLowerCase();
  const desc = (errorDescription ?? "").trim();
  const descLower = desc.toLowerCase();

  if (!code && !desc) return null;

  if (code === "access_denied" || descLower.includes("access_denied")) {
    return "Bạn đã hủy đăng nhập bằng tài khoản bên ngoài.";
  }
  if (
    code === "identity_already_exists" ||
    descLower.includes("identity is already linked") ||
    descLower.includes("already linked") ||
    descLower.includes("already exists")
  ) {
    return "Tài khoản này đã được liên kết với một người dùng khác.";
  }
  if (
    code === "manual_linking_disabled" ||
    descLower.includes("manual linking is disabled")
  ) {
    return "Tính năng liên kết tài khoản thủ công chưa được bật trên Supabase (cần bật Enable Manual Linking trong Authentication → Settings).";
  }
  if (
    code === "provider_disabled" ||
    descLower.includes("provider is not enabled") ||
    descLower.includes("unsupported provider")
  ) {
    return "Phương thức đăng nhập này chưa được bật trên Supabase Dashboard. Vui lòng xem hướng dẫn trong SETUP.md.";
  }
  if (code === "supabase_not_configured") {
    return "Supabase chưa được cấu hình trong .env.local.";
  }
  if (code === "auth_callback_failed") {
    return desc
      ? `Xác thực đăng nhập thất bại: ${desc}`
      : "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.";
  }

  return desc || "Đăng nhập thất bại. Vui lòng thử lại.";
}
