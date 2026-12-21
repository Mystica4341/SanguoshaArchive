import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CardForm } from "@/components/CardForm";
import {
  getCardDetailBySlug,
  getCards,
  getFactions,
  getPacks,
  getSkillTaxonomy,
} from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProposeCardEditPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [{ card }, factions, packs, availableCards, skillTaxonomy, { user }] =
    await Promise.all([
      getCardDetailBySlug(slug),
      getFactions(),
      getPacks(),
      getCards(),
      getSkillTaxonomy(),
      getCurrentUserWithProfile(),
    ]);

  if (!card) {
    notFound();
  }

  return (
    <Suspense
      fallback={<div className="p-8 text-center text-sm">Đang tải...</div>}
    >
      <CardForm
        mode="propose"
        initialCard={card}
        factions={factions}
        initialPacks={packs}
        availableCards={availableCards}
        skillTaxonomy={skillTaxonomy}
        isLoggedIn={Boolean(user)}
      />
    </Suspense>
  );
}
