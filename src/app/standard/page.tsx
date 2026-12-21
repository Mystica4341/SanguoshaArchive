import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { getCards, getFactions, getPacks } from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vương Triều — Tam Quốc Sát Archive",
};

export default async function StandardPage() {
  const [factions, packs, cards, { profile }] = await Promise.all([
    getFactions(),
    getPacks({ gameMode: "standard" }),
    getCards({ gameMode: "standard" }),
    getCurrentUserWithProfile(),
  ]);

  return (
    <ArchiveBrowser
      mode="standard"
      initialCards={cards}
      factions={factions}
      initialPacks={packs}
      profile={profile}
    />
  );
}
