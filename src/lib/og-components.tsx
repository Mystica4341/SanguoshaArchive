import type { CSSProperties, ReactNode } from "react";

export const OG_SIZE = { width: 1200, height: 630 } as const;

export const OG_THEME = {
  bg: "#121216",
  surface: "#1c1c24",
  surfaceDeep: "#181820",
  navbarBg: "rgba(22, 22, 28, 0.92)",
  primary: "#bb86fc",
  primarySoft: "rgba(187, 134, 252, 0.16)",
  primaryBorder: "rgba(187, 134, 252, 0.45)",
  secondary: "#03dac6",
  secondarySoft: "rgba(3, 218, 198, 0.14)",
  secondaryBorder: "rgba(3, 218, 198, 0.45)",
  textPrimary: "#f4f4f8",
  textSecondary: "#c2c2d4",
  textMuted: "#9c9cb2",
  borderSubtle: "rgba(255, 255, 255, 0.10)",
  cardSoftBg: "rgba(255, 255, 255, 0.05)",
} as const;

export function OgBadge({
  children,
  variant = "neutral",
  solidColor,
  fontSize = 16,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "neutral" | "solid";
  solidColor?: string;
  fontSize?: number;
}) {
  const palette: Record<string, CSSProperties> = {
    primary: {
      backgroundColor: OG_THEME.primarySoft,
      border: `1px solid ${OG_THEME.primaryBorder}`,
      color: OG_THEME.primary,
    },
    secondary: {
      backgroundColor: OG_THEME.secondarySoft,
      border: `1px solid ${OG_THEME.secondaryBorder}`,
      color: OG_THEME.secondary,
    },
    neutral: {
      backgroundColor: OG_THEME.cardSoftBg,
      border: `1px solid ${OG_THEME.borderSubtle}`,
      color: "#d4d4e4",
    },
    solid: {
      backgroundColor: solidColor ?? OG_THEME.primary,
      border: `1px solid ${solidColor ?? OG_THEME.primary}`,
      color: "#ffffff",
    },
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "7px 14px",
        borderRadius: 10,
        fontSize,
        fontWeight: 700,
        ...palette[variant],
      }}
    >
      {children}
    </div>
  );
}

export function OgPortraitCard({
  dataUri,
  name,
  title,
  factionLabel,
  factionColor,
  width,
  height,
  borderRadius = 18,
  style,
}: {
  dataUri: string | null;
  name: string;
  title?: string | null;
  factionLabel: string;
  factionColor: string;
  width: number;
  height: number;
  borderRadius?: number;
  style?: CSSProperties;
}) {
  const isLarge = width >= 300;
  return (
    <div
      style={{
        width,
        height,
        borderRadius,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        backgroundColor: OG_THEME.surface,
        border: `2px solid ${factionColor}bb`,
        boxShadow: "0 22px 48px rgba(0, 0, 0, 0.66)",
        flexShrink: 0,
        ...style,
      }}
    >
      {dataUri ? (
        <img
          src={dataUri}
          alt={name}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: isLarge ? 24 : 16,
            backgroundColor: OG_THEME.surfaceDeep,
            backgroundImage: `radial-gradient(circle at top, ${factionColor}45, transparent 75%)`,
          }}
        >
          <span
            style={{
              fontSize: isLarge ? 62 : 52,
              fontWeight: 700,
              color: factionColor,
              opacity: 0.45,
            }}
          >
            {factionLabel || name.slice(0, 1)}
          </span>
          <span
            style={{
              marginTop: isLarge ? 18 : 12,
              fontSize: isLarge ? 34 : 22,
              fontWeight: 700,
              color: "#ffffff",
            }}
          >
            {name}
          </span>
          {title && (
            <span
              style={{
                marginTop: isLarge ? 8 : 4,
                fontSize: isLarge ? 18 : 13,
                color: OG_THEME.textSecondary,
              }}
            >
              {title}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function OgBrandFooter({
  leftText,
  rightText = "sanguosha-archive.vercel.app",
}: {
  leftText: string;
  rightText?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderTop: `1px solid ${OG_THEME.borderSubtle}`,
        paddingTop: 14,
        fontSize: 16,
        color: OG_THEME.textMuted,
      }}
    >
      <span style={{ fontWeight: 700, color: "#ffffff" }}>{leftText}</span>
      <span>{rightText}</span>
    </div>
  );
}

export function OgFallbackScreen({
  title = "Tam Quốc Sát Archive",
  subtitle = "Kho Lưu Trữ & Wiki Thẻ Bài",
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: OG_THEME.bg,
        color: OG_THEME.textPrimary,
        fontFamily: "Roboto",
        gap: 12,
      }}
    >
      <span style={{ fontSize: 44, fontWeight: 700, color: OG_THEME.primary }}>
        {title}
      </span>
      <span style={{ fontSize: 22, color: OG_THEME.textMuted }}>{subtitle}</span>
    </div>
  );
}
