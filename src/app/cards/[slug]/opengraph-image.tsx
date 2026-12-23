import { ImageResponse } from "next/og";
import { getRawCardBySlugForOg } from "@/lib/data-service";
import {
  fetchWatermarkedCardDataUri,
  getOgRobotoFonts,
} from "@/lib/og-utils";
import {
  OG_SIZE,
  OG_THEME,
  OgBadge,
  OgBrandFooter,
  OgFallbackScreen,
  OgPortraitCard,
} from "@/lib/og-components";
import {
  formatCardCode,
  formatHp,
  formatPackNumber,
  GAME_MODE_LABELS,
  getEffectiveGameMode,
} from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "Thẻ tướng Tam Quốc Sát Archive";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function CardOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [fonts, card] = await Promise.all([
    getOgRobotoFonts(),
    getRawCardBySlugForOg(slug),
  ]);

  if (!card) {
    return new ImageResponse(<OgFallbackScreen />, { ...size, fonts });
  }

  const primaryImg =
    card.images?.find((img) => img.is_primary) ?? card.images?.[0] ?? null;
  const artworkDataUri = await fetchWatermarkedCardDataUri(
    primaryImg?.url,
    460
  );

  const primaryColor = card.faction?.color_hex ?? OG_THEME.primary;
  const secondaryColor = card.secondary_faction?.color_hex ?? null;
  const factionLabel = card.secondary_faction
    ? `${card.faction?.name ?? ""} / ${card.secondary_faction.name}`
    : card.faction?.name ?? "";
  const codeText =
    formatCardCode(card.card_code) ||
    (card.pack_number ? `#${formatPackNumber(card.pack_number)}` : "");
  const modeLabel = GAME_MODE_LABELS[getEffectiveGameMode(card.pack?.game_mode)];
  const hpText =
    card.hp !== null
      ? formatHp(
          card.hp,
          card.hp_max,
          card.extra_metadata?.hp_mode ?? "standard",
          true
        )
      : null;

  const previewSkills = (card.skills ?? []).slice(0, 2);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: OG_THEME.bg,
          backgroundImage: `radial-gradient(circle at 20% 50%, ${primaryColor}33, transparent 54%)`,
          color: OG_THEME.textPrimary,
          fontFamily: "Roboto",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Top Faction Accent Bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 8,
            display: "flex",
            backgroundColor: primaryColor,
            ...(secondaryColor
              ? {
                  backgroundImage: `linear-gradient(90deg, ${primaryColor} 0%, ${primaryColor} 50%, ${secondaryColor} 50%, ${secondaryColor} 100%)`,
                }
              : {}),
          }}
        />

        <div
          style={{
            display: "flex",
            width: "100%",
            height: "100%",
            padding: "42px 50px",
            gap: 44,
            alignItems: "center",
          }}
        >
          <OgPortraitCard
            dataUri={artworkDataUri}
            name={card.name}
            title={card.title}
            factionLabel={factionLabel}
            factionColor={primaryColor}
            width={375}
            height={525}
            borderRadius={20}
          />

          <div
            style={{
              flex: 1,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              paddingTop: 8,
              paddingBottom: 8,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <OgBadge variant="solid" solidColor={primaryColor} fontSize={18}>
                  {factionLabel}
                </OgBadge>
                {card.pack?.name && (
                  <OgBadge variant="primary" fontSize={17}>
                    {card.pack.name}
                  </OgBadge>
                )}
                {card.is_diy && (
                  <OgBadge variant="secondary" fontSize={16}>
                    DIY
                  </OgBadge>
                )}
                {codeText && (
                  <OgBadge variant="neutral" fontSize={17}>
                    {codeText}
                  </OgBadge>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                  <span
                    style={{
                      fontSize: 58,
                      fontWeight: 700,
                      lineHeight: 1.08,
                      color: "#ffffff",
                    }}
                  >
                    {card.name}
                  </span>
                  {hpText && (
                    <span
                      style={{
                        padding: "6px 16px",
                        borderRadius: 999,
                        backgroundColor: "rgba(244,63,94,0.18)",
                        border: "1px solid rgba(244,63,94,0.45)",
                        color: "#fb7185",
                        fontSize: 22,
                        fontWeight: 700,
                      }}
                    >
                      ♥ {hpText}
                    </span>
                  )}
                </div>
                {card.title && (
                  <span
                    style={{
                      fontSize: 24,
                      fontWeight: 700,
                      color: OG_THEME.primary,
                    }}
                  >
                    {card.title}
                  </span>
                )}
              </div>

              {previewSkills.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    marginTop: 6,
                  }}
                >
                  {previewSkills.map((sk) => {
                    const desc = (sk.description ?? "")
                      .replace(/\s+/g, " ")
                      .trim();
                    const shortDesc =
                      desc.length > 145 ? `${desc.slice(0, 145)}…` : desc;
                    return (
                      <div
                        key={sk.id}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                          padding: "12px 16px",
                          borderRadius: 12,
                          backgroundColor: OG_THEME.cardSoftBg,
                          border: `1px solid ${OG_THEME.borderSubtle}`,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 19,
                            fontWeight: 700,
                            color: OG_THEME.primary,
                          }}
                        >
                          [{sk.name}]
                        </span>
                        <span
                          style={{
                            fontSize: 16,
                            lineHeight: 1.4,
                            color: "#d4d4e4",
                          }}
                        >
                          {shortDesc}
                        </span>
                      </div>
                    );
                  })}
                  {(card.skills?.length ?? 0) > 2 && (
                    <span style={{ fontSize: 15, color: OG_THEME.textMuted }}>
                      +{(card.skills?.length ?? 0) - 2} kỹ năng khác...
                    </span>
                  )}
                </div>
              )}
            </div>

            <OgBrandFooter leftText={`Tam Quốc Sát Archive • ${modeLabel}`} />
          </div>
        </div>
      </div>
    ),
    { ...size, fonts }
  );
}
