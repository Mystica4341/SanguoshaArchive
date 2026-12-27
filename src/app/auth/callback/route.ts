import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  extractOAuthAvatarUrl,
  sanitizeNextPath,
} from "@/lib/auth-redirect";

function getRedirectOrigin(request: Request, fallbackOrigin: string): string {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();

  if (process.env.NODE_ENV !== "development" && forwardedHost) {
    const forwardedProto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      "https";
    return `${forwardedProto}://${forwardedHost}`;
  }

  return fallbackOrigin;
}

function buildErrorRedirectUrl(
  redirectOrigin: string,
  safeNext: string,
  linked: string | null,
  errorCode: string,
  errorDescription?: string | null
): string {
  const isProfileFlow = linked !== null || safeNext === "/profile";
  const basePath = isProfileFlow ? "/profile" : "/login";
  const params = new URLSearchParams();
  params.set("error", errorCode);
  if (errorDescription) {
    params.set("error_description", errorDescription);
  }
  if (!isProfileFlow && safeNext !== "/") {
    params.set("next", safeNext);
  }
  return `${redirectOrigin}${basePath}?${params.toString()}`;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const redirectOrigin = getRedirectOrigin(request, origin);

  const code = searchParams.get("code");
  const safeNext = sanitizeNextPath(searchParams.get("next"), "/");
  const linked = searchParams.get("linked");
  const oauthError =
    searchParams.get("error_code") || searchParams.get("error");
  const oauthErrorDescription = searchParams.get("error_description");

  if (oauthError) {
    return NextResponse.redirect(
      buildErrorRedirectUrl(
        redirectOrigin,
        safeNext,
        linked,
        oauthError,
        oauthErrorDescription
      )
    );
  }

  if (!code) {
    return NextResponse.redirect(
      buildErrorRedirectUrl(
        redirectOrigin,
        safeNext,
        linked,
        "auth_callback_failed"
      )
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.redirect(
      buildErrorRedirectUrl(
        redirectOrigin,
        safeNext,
        linked,
        "supabase_not_configured"
      )
    );
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(
      buildErrorRedirectUrl(
        redirectOrigin,
        safeNext,
        linked,
        error.code || "auth_callback_failed",
        error.message
      )
    );
  }

  // Backfill OAuth avatar (Google/Discord) into profiles ONLY when avatar_url is empty,
  // preserving any custom avatar the user has already uploaded.
  try {
    const user =
      data.user ?? (await supabase.auth.getUser()).data.user ?? null;
    if (user) {
      const oauthAvatar = extractOAuthAvatarUrl(
        user.user_metadata as Record<string, unknown> | undefined
      );
      if (oauthAvatar) {
        const { data: existingProfile } = await supabase
          .from("profiles")
          .select("id, avatar_url")
          .eq("id", user.id)
          .maybeSingle();

        if (existingProfile && !existingProfile.avatar_url) {
          await supabase
            .from("profiles")
            .update({
              avatar_url: oauthAvatar,
              updated_at: new Date().toISOString(),
            })
            .eq("id", user.id);
        }
      }
    }
  } catch {
    // Never block a successful sign-in if optional avatar backfill fails
  }

  const targetUrl = new URL(safeNext, redirectOrigin);
  if (linked && targetUrl.pathname === "/profile") {
    targetUrl.searchParams.set("linked", linked);
  }

  return NextResponse.redirect(targetUrl.toString());
}
