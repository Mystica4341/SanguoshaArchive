import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { buildCardErrorsMap } from "@/lib/card-errors";
import {
  getCards,
  getFactions,
  getPacks,
  getPendingImageReportsByCard,
  getSkillTaxonomy,
} from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vương Triều — Tam Quốc Sát Archive",
};

export default async function StandardPage() {
  const [
    factions,
    packs,
    cards,
    skillTaxonomy,
    pendingImageReports,
    { profile },
  ] = await Promise.all([
    getFactions(),
    getPacks({ gameMode: "standard" }),
    getCards({ gameMode: "standard" }),
    getSkillTaxonomy(),
    getPendingImageReportsByCard(),
    getCurrentUserWithProfile(),
  ]);

  const cardErrorsMap = buildCardErrorsMap(
    cards,
    skillTaxonomy,
    pendingImageReports
  );

  return (
    <ArchiveBrowser
      mode="standard"
      initialCards={cards}
      factions={factions}
      initialPacks={packs}
      profile={profile}
      cardErrorsMap={cardErrorsMap}
    />
  );
}
