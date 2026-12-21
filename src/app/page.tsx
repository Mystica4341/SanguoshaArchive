import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { getCards, getFactions, getPacks } from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function GuozhanHomePage() {
  const [factions, packs, cards, { profile }] = await Promise.all([
    getFactions(),
    getPacks({ gameMode: "guozhan" }),
    getCards({ gameMode: "guozhan" }),
    getCurrentUserWithProfile(),
  ]);

  return (
    <ArchiveBrowser
      mode="guozhan"
      initialCards={cards}
      factions={factions}
      initialPacks={packs}
      profile={profile}
    />
  );
}
