import { notFound } from "next/navigation";
import { CardDetailClient } from "@/components/CardDetailClient";
import { getCardDetailBySlug, getSkillTaxonomy } from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CardDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [{ card, variants, companionCards, changelogs, comments }, skillTaxonomy, { profile }] =
    await Promise.all([
      getCardDetailBySlug(slug),
      getSkillTaxonomy(),
      getCurrentUserWithProfile(),
    ]);

  if (!card) {
    notFound();
  }

  return (
    <CardDetailClient
      card={card}
      variants={variants}
      companionCards={companionCards}
      changelogs={changelogs}
      initialComments={comments}
      skillTaxonomy={skillTaxonomy}
      profile={profile}
    />
  );
}
