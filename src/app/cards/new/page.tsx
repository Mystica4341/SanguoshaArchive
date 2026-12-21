import { Suspense } from "react";
import { CardForm } from "@/components/CardForm";
import { getCards, getFactions, getPacks } from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Thêm lá bài mới — Tam Quốc Sát Archive",
};

export default async function NewCardPage({
  searchParams,
}: {
  searchParams: Promise<{ diy?: string; mode?: string }>;
}) {
  const sp = await searchParams;
  const [factions, packs, availableCards, { user }] = await Promise.all([
    getFactions(),
    getPacks(),
    getCards(),
    getCurrentUserWithProfile(),
  ]);

  const defaultGameMode =
    sp.mode === "standard" ? "standard" : "guozhan";

  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Đang tải...</div>}>
      <CardForm
        mode="create"
        factions={factions}
        initialPacks={packs}
        availableCards={availableCards}
        defaultIsDiy={sp.diy === "1"}
        defaultGameMode={defaultGameMode}
        isLoggedIn={Boolean(user)}
      />
    </Suspense>
  );
}
