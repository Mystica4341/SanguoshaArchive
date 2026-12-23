import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { loadArchivePageData } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function GuozhanHomePage() {
  const { factions, packs, cards, profile, cardErrorsMap } =
    await loadArchivePageData("guozhan");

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
