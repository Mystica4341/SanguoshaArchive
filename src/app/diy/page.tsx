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
  title: "Kho bài DIY — Tam Quốc Sát Archive",
};

export default async function DiyArchivePage() {
  const [
    factions,
    packs,
    cards,
    skillTaxonomy,
    pendingImageReports,
    { profile },
  ] = await Promise.all([
    getFactions(),
    getPacks({ isDiy: true }),
    getCards({ isDiy: true }),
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
      mode="diy"
      initialCards={cards}
      factions={factions}
      initialPacks={packs}
      profile={profile}
      cardErrorsMap={cardErrorsMap}
    />
  );
}
