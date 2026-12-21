import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { getCards, getFactions, getPacks } from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vương Triều — Tam Quốc Sát Archive",
};

export default async function VuongTrieuPage() {
  const [factions, packs, cards, { profile }] = await Promise.all([
    getFactions(),
    getPacks({ gameMode: "standard" }),
    getCards({ gameMode: "standard" }),
    getCurrentUserWithProfile(),
  ]);

  return (
    <ArchiveBrowser
      mode="vuong-trieu"
      initialCards={cards}
      factions={factions}
      initialPacks={packs}
      profile={profile}
    />
  );
}
