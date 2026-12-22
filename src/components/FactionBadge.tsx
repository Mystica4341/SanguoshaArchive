import type { Faction } from "@/types/database";

interface FactionBadgeProps {
  faction: Faction;
  secondaryFaction?: Faction | null;
  size?: "xs" | "sm" | "md";
}

export function FactionBadge({
  faction,
  secondaryFaction,
  size = "sm",
}: FactionBadgeProps) {
  const pad =
    size === "xs"
      ? "px-2 py-0.5 text-xs"
      : size === "sm"
      ? "px-2.5 py-0.5 text-xs sm:text-sm"
      : "px-3 py-1 text-sm";

  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={`inline-flex items-center gap-1 rounded-md font-semibold text-white shadow-sm ${pad}`}
        style={{ backgroundColor: faction.color_hex }}
      >
        {faction.name_zh && (
          <span className="opacity-85 font-serif-title">{faction.name_zh}</span>
        )}
        <span>{faction.name}</span>
      </span>
      {secondaryFaction && (
        <span
          className={`inline-flex items-center gap-1 rounded-md font-semibold text-white shadow-sm ${pad}`}
          style={{ backgroundColor: secondaryFaction.color_hex }}
          title="Song thế lực (Quốc Chiến)"
        >
          {secondaryFaction.name_zh && (
            <span className="opacity-85 font-serif-title">
              {secondaryFaction.name_zh}
            </span>
          )}
          <span>{secondaryFaction.name}</span>
        </span>
      )}
    </span>
  );
}
