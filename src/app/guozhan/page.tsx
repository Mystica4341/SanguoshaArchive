import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { loadArchivePageData } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Quốc Chiến — Tam Quốc Sát Archive",
};

export default async function GuozhanPage() {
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
