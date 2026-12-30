/**
 * Resolves game asset URLs cleanly across Local Dev (/game-assets)
 * and Production Supabase Storage (NEXT_PUBLIC_GAME_ASSETS_BASE_URL).
 *
 * Example:
 * - Local default: "/game-assets"
 * - Supabase Storage: "https://<ref>.supabase.co/storage/v1/object/public/game-assets"
 */
export const GAME_ASSETS_BASE_URL = (
  process.env.NEXT_PUBLIC_GAME_ASSETS_BASE_URL || "/game-assets"
).replace(/\/+$/, "");

export function gameAssetUrl(relativePath: string): string {
  const clean = relativePath
    .replace(/^\/?game-assets\/?/, "")
    .replace(/^\/+/, "");
  return `${GAME_ASSETS_BASE_URL}/${clean}`;
}
