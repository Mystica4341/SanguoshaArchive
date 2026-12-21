import { NextResponse } from "next/server";
import { getCards, getFactions, getPacks } from "@/lib/data-service";

export async function GET() {
  const [factions, packs, cards] = await Promise.all([
    getFactions(),
    getPacks(),
    getCards(),
  ]);

  const payload = {
    version: "1.0",
    exported_at: new Date().toISOString(),
    factions,
    packs,
    cards: cards.map(({ faction: _f, secondary_faction: _sf, pack: _p, creator: _c, updater: _u, ...rest }) => rest),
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
