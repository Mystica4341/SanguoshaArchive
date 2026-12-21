import { NextResponse } from "next/server";
import { getCards, getFactions, getPacks } from "@/lib/data-service";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  const [{ profile }, factions, packs, cards] = await Promise.all([
    getCurrentUserWithProfile(),
    getFactions(),
    getPacks(),
    getCards(),
  ]);

  // Only Admin exports receive raw unwatermarked Cloudinary URLs;
  // non-admins only receive watermarked proxy paths.
  let exportCards = cards.map(
    ({
      faction: _f,
      secondary_faction: _sf,
      pack: _p,
      creator: _c,
      updater: _u,
      ...rest
    }) => rest
  );

  if (profile?.role === "admin" && isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data: rawRows } = await supabase.from("cards").select("*");
      if (rawRows) {
        exportCards = rawRows;
      }
    }
  }

  const payload = {
    version: "1.0",
    exported_at: new Date().toISOString(),
    factions,
    packs,
    cards: exportCards,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="sanguosha-archive-${new Date()
        .toISOString()
        .slice(0, 10)}.json"`,
    },
  });
}
