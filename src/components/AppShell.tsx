"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { BackToTopButton } from "@/components/BackToTopButton";

interface AppShellProps {
  navbar: ReactNode;
  banners: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

const STANDALONE_PREFIXES = ["/api-docs", "/play"];

export function AppShell({
  navbar,
  banners,
  footer,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const isStandalone = STANDALONE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isStandalone) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col">
      {navbar}
      {banners}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
      {footer}
      <BackToTopButton />
    </div>
  );
}
