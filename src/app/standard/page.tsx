import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { loadArchivePageData } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vương Triều — Tam Quốc Sát Archive",
};

export default async function StandardPage() {
  const { factions, packs, cards, profile, cardErrorsMap } =
    await loadArchivePageData("standard");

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
