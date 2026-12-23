import { ImageResponse } from "next/og";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_CARDS, DEMO_FACTIONS, DEMO_PACKS } from "@/lib/demo-data";
import {
  fetchWatermarkedCardDataUri,
  getOgRobotoFonts,
} from "@/lib/og-utils";
import {
  OG_SIZE,
  OG_THEME,
  OgBadge,
  OgPortraitCard,
} from "@/lib/og-components";
import type { CardImage } from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "Tam Quốc Sát Archive — Kho Lưu Trữ & Wiki Thẻ Bài";
export const size = OG_SIZE;
export const contentType = "image/png";

interface ShowcaseCard {
  name: string;
  title: string | null;
  factionName: string;
  factionColor: string;
  dataUri: string | null;
}

async function loadArchivePreviewStats(): Promise<{
  totalCards: number;
  totalPacks: number;
  factions: Array<{ name: string; color_hex: string }>;
  showcase: ShowcaseCard[];
}> {
  if (!isSupabaseConfigured()) {
    return {
      totalCards: DEMO_CARDS.length,
      totalPacks: DEMO_PACKS.length,
      factions: DEMO_FACTIONS.slice(0, 5),
      showcase: DEMO_CARDS.slice(0, 3).map((c) => ({
        name: c.name,
        title: c.title,
        factionName: c.faction.name,
        factionColor: c.faction.color_hex,
        dataUri: null,
      })),
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) throw new Error("No supabase");

    const [cardsCountRes, packsCountRes, factionsRes, recentCardsRes] =
      await Promise.all([
        supabase.from("cards").select("id", { count: "exact", head: true }),
        supabase.from("packs").select("id", { count: "exact", head: true }),
        supabase
          .from("factions")
          .select("name, color_hex")
          .order("sort_order", { ascending: true })
          .limit(5),
        supabase
          .from("cards")
          .select(
            "name, title, images, faction:factions!cards_faction_id_fkey(name, color_hex)"
          )
          .order("updated_at", { ascending: false })
          .limit(12),
      ]);

    const rawCards = (recentCardsRes.data ?? []) as unknown as Array<{
      name: string;
      title: string | null;
      images?: CardImage[] | null;
      faction?: { name: string; color_hex: string } | null;
    }>;

    const withImages = rawCards.filter(
      (c) => Array.isArray(c.images) && c.images.length > 0
    );
    const chosen = (withImages.length >= 3 ? withImages : rawCards).slice(0, 3);

    const showcase = await Promise.all(
      chosen.map(async (c) => {
        const primary =
          c.images?.find((img) => img.is_primary) ?? c.images?.[0] ?? null;
        return {
          name: c.name,
          title: c.title,
          factionName: c.faction?.name ?? "",
          factionColor: c.faction?.color_hex ?? OG_THEME.primary,
          dataUri: await fetchWatermarkedCardDataUri(primary?.url, 320),
        };
      })
    );

    return {
      totalCards: cardsCountRes.count ?? rawCards.length,
      totalPacks: packsCountRes.count ?? 0,
      factions:
        (factionsRes.data as Array<{ name: string; color_hex: string }>) ??
        DEMO_FACTIONS.slice(0, 5),
      showcase,
    };
  } catch {
    return {
      totalCards: DEMO_CARDS.length,
      totalPacks: DEMO_PACKS.length,
      factions: DEMO_FACTIONS.slice(0, 5),
      showcase: [],
    };
  }
}

export default async function OpenGraphImage() {
  const [fonts, stats] = await Promise.all([
    getOgRobotoFonts(),
    loadArchivePreviewStats(),
  ]);

  const navTabs = ["Quốc Chiến", "Vương Triều", "DIY", "OCR", "So sánh"];
  const cardLayout = [
    { left: 10, top: 44, rotate: "-7deg", zIndex: 1, scale: 0.92 },
    { left: 145, top: 14, rotate: "0deg", zIndex: 3, scale: 1 },
    { left: 280, top: 52, rotate: "7deg", zIndex: 2, scale: 0.92 },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: OG_THEME.bg,
          backgroundImage:
            "radial-gradient(circle at 82% 28%, rgba(187,134,252,0.22), transparent 52%), radial-gradient(circle at 18% 85%, rgba(3,218,198,0.14), transparent 45%)",
          color: OG_THEME.textPrimary,
          fontFamily: "Roboto",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Top Mock Web Navbar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "20px 48px",
            borderBottom: `1px solid ${OG_THEME.borderSubtle}`,
            backgroundColor: OG_THEME.navbarBg,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                backgroundColor: OG_THEME.primarySoft,
                border: `1px solid ${OG_THEME.primaryBorder}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 18,
                fontWeight: 700,
                color: OG_THEME.primary,
              }}
            >
              SGS
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 20, fontWeight: 700, color: "#ffffff" }}>
                Tam Quốc Sát Archive
              </span>
              <span
                style={{
                  fontSize: 11,
                  color: OG_THEME.textMuted,
                  letterSpacing: 1.5,
                }}
              >
                CARD ARCHIVE &amp; OCR WIKI
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {navTabs.map((tab, idx) => (
              <div
                key={tab}
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "7px 14px",
                  borderRadius: 8,
                  fontSize: 14,
                  fontWeight: idx === 0 ? 700 : 400,
                  backgroundColor:
                    idx === 0 ? OG_THEME.primarySoft : "transparent",
                  color: idx === 0 ? OG_THEME.primary : "#b8b8ca",
                  border:
                    idx === 0
                      ? `1px solid ${OG_THEME.primaryBorder}`
                      : `1px solid ${OG_THEME.borderSubtle}`,
                }}
              >
                {tab}
              </div>
            ))}
          </div>
        </div>

        {/* Main Split: Brand/Stats Left + Live Watermarked Showcase Cards Right */}
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "36px 52px 44px 52px",
            gap: 36,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "54%",
              gap: 18,
            }}
          >
            <div style={{ display: "flex", alignSelf: "flex-start" }}>
              <OgBadge variant="secondary" fontSize={14}>
                <span>Quốc Chiến • Vương Triều • DIY • VietOCR</span>
              </OgBadge>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontSize: 50,
                fontWeight: 700,
                lineHeight: 1.12,
                letterSpacing: -0.5,
                color: "#ffffff",
              }}
            >
              <span>Kho Lưu Trữ &amp;</span>
              <span style={{ color: OG_THEME.primary }}>
                Wiki Tam Quốc Sát
              </span>
            </div>

            <div
              style={{
                display: "flex",
                fontSize: 20,
                lineHeight: 1.48,
                color: OG_THEME.textSecondary,
              }}
            >
              Tra cứu thẻ tướng theo Thế lực &amp; Pack, so sánh biến thể kỹ
              năng, liên kết »Kỹ Năng« trực quan và quét OCR tự động.
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                marginTop: 6,
                flexWrap: "wrap",
              }}
            >
              <OgBadge variant="neutral" fontSize={16}>
                <span style={{ color: OG_THEME.primary }}>
                  {stats.totalCards}+
                </span>
                <span style={{ fontWeight: 400, color: "#b8b8ca" }}>
                  Lá bài
                </span>
              </OgBadge>

              {stats.totalPacks > 0 && (
                <OgBadge variant="neutral" fontSize={16}>
                  <span style={{ color: OG_THEME.secondary }}>
                    {stats.totalPacks}
                  </span>
                  <span style={{ fontWeight: 400, color: "#b8b8ca" }}>
                    Pack
                  </span>
                </OgBadge>
              )}

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {stats.factions.map((fac) => (
                  <div
                    key={fac.name}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "6px 10px",
                      borderRadius: 8,
                      backgroundColor: `${fac.color_hex}28`,
                      border: `1px solid ${fac.color_hex}88`,
                      fontSize: 14,
                      fontWeight: 700,
                      color: "#ffffff",
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: fac.color_hex,
                      }}
                    />
                    <span>{fac.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "44%",
              height: "100%",
              position: "relative",
            }}
          >
            {stats.showcase.slice(0, 3).map((item, idx) => {
              const pos = cardLayout[idx] ?? cardLayout[1];
              return (
                <OgPortraitCard
                  key={`${item.name}-${idx}`}
                  dataUri={item.dataUri}
                  name={item.name}
                  title={item.title}
                  factionLabel={item.factionName}
                  factionColor={item.factionColor}
                  width={215}
                  height={310}
                  borderRadius={16}
                  style={{
                    position: "absolute",
                    left: pos.left,
                    top: pos.top,
                    transform: `rotate(${pos.rotate}) scale(${pos.scale})`,
                    zIndex: pos.zIndex,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts }
  );
}
