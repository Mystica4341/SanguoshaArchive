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

export default async function GuozhanHomePage() {
  const [
    factions,
    packs,
    cards,
    skillTaxonomy,
    pendingImageReports,
    { profile },
  ] = await Promise.all([
    getFactions(),
    getPacks({ gameMode: "guozhan" }),
    getCards({ gameMode: "guozhan" }),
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
      mode="guozhan"
      initialCards={cards}
      factions={factions}
      initialPacks={packs}
      profile={profile}
      cardErrorsMap={cardErrorsMap}
    />
  );
}
