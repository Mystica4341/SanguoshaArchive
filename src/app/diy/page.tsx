import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { loadArchivePageData } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Kho bài DIY — Tam Quốc Sát Archive",
};

export default async function DiyArchivePage() {
  const { factions, packs, cards, profile, cardErrorsMap } =
    await loadArchivePageData("diy");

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
