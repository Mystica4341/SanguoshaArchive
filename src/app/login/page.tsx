import { redirect } from "next/navigation";
import { LoginClient } from "@/components/LoginClient";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import {
  formatAuthErrorMessage,
  sanitizeNextPath,
} from "@/lib/auth-redirect";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Đăng nhập — Tam Quốc Sát Archive",
};

interface LoginPageProps {
  searchParams: Promise<{
    next?: string;
    error?: string;
    error_description?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, "/");

  const { user } = await getCurrentUserWithProfile();
  if (user) {
    redirect(nextPath);
  }

  const initialError = formatAuthErrorMessage(
    params.error,
    params.error_description
  );

  return <LoginClient nextPath={nextPath} initialError={initialError} />;
}
