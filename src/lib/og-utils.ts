import fs from "node:fs/promises";
import path from "node:path";

export { fetchWatermarkedCardDataUri } from "./server-image-watermark";

let cachedFonts:
  | Array<{
      name: string;
      data: Buffer;
      weight: 400 | 700;
      style: "normal";
    }>
  | null = null;

export function getSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "https://sanguosha-archive.vercel.app";
}

export async function getOgRobotoFonts() {
  if (cachedFonts) return cachedFonts;
  const fontsDir = path.join(process.cwd(), "src", "assets", "fonts");
  const [regular, bold] = await Promise.all([
    fs.readFile(path.join(fontsDir, "Roboto-Regular.ttf")),
    fs.readFile(path.join(fontsDir, "Roboto-Bold.ttf")),
  ]);
  cachedFonts = [
    { name: "Roboto", data: regular, weight: 400, style: "normal" },
    { name: "Roboto", data: bold, weight: 700, style: "normal" },
  ];
  return cachedFonts;
}
