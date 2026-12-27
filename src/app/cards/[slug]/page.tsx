import type { Metadata } from "next";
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
import {
  buildSpecialKeywordLookup,
  normalizeSkillRefKey,
} from "@/lib/skill-link-types";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { formatCardCode, formatHp } from "@/lib/utils";
import type { ImageProposalNote } from "@/types/database";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { card } = await getCardDetailBySlug(slug);
  if (!card) {
    return {
      title: "Không tìm thấy lá bài — Tam Quốc Sát Archive",
    };
  }

  const title = `${card.name}${card.title ? ` (${card.title})` : ""} — Tam Quốc Sát Archive`;
  const parts: string[] = [];
  if (card.faction?.name) parts.push(card.faction.name);
  if (card.pack?.name) parts.push(card.pack.name);
  const code = formatCardCode(card.card_code);
  if (code) parts.push(code);
  if (card.hp !== null) {
    parts.push(
      `${formatHp(
        card.hp,
        card.hp_max,
        card.extra_metadata?.hp_mode ?? "standard",
        true
      )} máu`
    );
  }
  const skillNames = (card.skills ?? [])
    .map((s) => s.name)
    .filter(Boolean)
    .join(", ");
  const description = `${parts.join(" • ")}${
    skillNames ? ` — Kỹ năng: ${skillNames}` : ""
  }`;

  return {
    title,
    description,
    openGraph: {
      type: "article",
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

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

  const { guillemetMap } = buildSpecialKeywordLookup(skillTaxonomy);
  const hasSkillRefs = (card.skills ?? []).some((sk) =>
    extractSkillRefNames(sk.description ?? "").some(
      (n) => !guillemetMap.has(normalizeSkillRefKey(n))
    )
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
