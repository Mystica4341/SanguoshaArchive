import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isSupabaseConfigured } from "./config";
import type { Profile } from "@/types/database";

export async function createServerSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Safe to ignore in Server Components where cookies are read-only
          }
        },
      },
    }
  );
}

export async function getCurrentUserWithProfile(): Promise<{
  user: { id: string; email?: string | null } | null;
  profile: Profile | null;
}> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { user: null, profile: null };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  return {
    user: { id: user.id, email: user.email },
    profile: (profile as Profile | null) ?? {
      id: user.id,
      username: null,
      display_name:
        (user.user_metadata?.full_name as string) ||
        user.email?.split("@")[0] ||
        "Thành viên",
      avatar_url: (user.user_metadata?.avatar_url as string) || null,
      role: "member",
      created_at: new Date().toISOString(),
    },
  };
}
