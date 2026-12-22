import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CardDetailClient } from "@/components/CardDetailClient";
import {
  buildCardErrorContext,
  detectCardErrors,
} from "@/lib/card-errors";
import {
  getCardDetailBySlug,
  getSkillCandidateCards,
  getSkillTaxonomy,
} from "@/lib/data-service";
import {
  extractSkillRefNames,
  resolveSkillReferencesForCard,
} from "@/lib/skill-links";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import type { ImageProposalNote } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function CardDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [
    { card, variants, companionCards, changelogs, comments, proposals },
    skillTaxonomy,
    { profile },
  ] = await Promise.all([
    getCardDetailBySlug(slug),
    getSkillTaxonomy(),
    getCurrentUserWithProfile(),
  ]);

  if (!card) {
    notFound();
  }

  const hasSkillRefs = (card.skills ?? []).some(
    (sk) => extractSkillRefNames(sk.description ?? "").length > 0
  );
  const skillRefsMap = hasSkillRefs
    ? resolveSkillReferencesForCard(card, await getSkillCandidateCards())
    : {};

  const pendingImgNotes: ImageProposalNote[] = [];
  for (const p of proposals) {
    if (p.status !== "pending") continue;
    const notes = p.proposed_data?.image_notes;
    if (Array.isArray(notes)) {
      pendingImgNotes.push(...notes);
    }
  }
  const initialCardErrors = detectCardErrors(
    card,
    buildCardErrorContext(
      skillTaxonomy,
      pendingImgNotes.length > 0 ? { [card.id]: pendingImgNotes } : {}
    )
  );

  return (
    <Suspense
      fallback={<div className="p-8 text-center text-sm">Đang tải...</div>}
    >
      <CardDetailClient
        card={card}
        variants={variants}
        companionCards={companionCards}
        changelogs={changelogs}
        initialComments={comments}
        initialProposals={proposals}
        initialCardErrors={initialCardErrors}
        skillRefsMap={skillRefsMap}
        skillTaxonomy={skillTaxonomy}
        profile={profile}
      />
    </Suspense>
  );
}
