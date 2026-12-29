"use client";

import { useEffect, useState } from "react";

interface LandingBackdrop {
  id: string;
  src: string;
  alt: string;
}

const LANDING_BACKDROPS: LandingBackdrop[] = [
  {
    id: "chung-diem",
    src: "/landing/bg-chung-diem.webp",
    alt: "Tam Quốc Sát Archive — Chung Diễm",
  },
  {
    id: "luc-uc-sinh",
    src: "/landing/bg-luc-uc-sinh.webp",
    alt: "Tam Quốc Sát Archive — Lục Úc Sinh",
  },
  {
    id: "ton-lo-ban",
    src: "/landing/bg-ton-lo-ban.webp",
    alt: "Tam Quốc Sát Archive — Tôn Lỗ Ban",
  },
];

const LAST_BG_STORAGE_KEY = "sgs_landing_last_bg_idx";

function pickNonRepeatingIndex(): number {
  const count = LANDING_BACKDROPS.length;
  if (count <= 1) return 0;

  let prevIdx = -1;
  try {
    const raw = window.sessionStorage.getItem(LAST_BG_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < count) {
        prevIdx = parsed;
      }
    }
  } catch {
    // Ignore storage access errors in restricted modes
  }

  const candidates = LANDING_BACKDROPS.map((_, idx) => idx).filter(
    (idx) => idx !== prevIdx
  );
  const chosen =
    candidates[Math.floor(Math.random() * candidates.length)] ?? 0;

  try {
    window.sessionStorage.setItem(LAST_BG_STORAGE_KEY, String(chosen));
  } catch {
    // Ignore storage write errors
  }

  return chosen;
}

export function LandingHero() {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    setImageLoaded(false);
    setSelectedIdx(pickNonRepeatingIndex());
  }, []);

  const backdrop =
    selectedIdx !== null ? LANDING_BACKDROPS[selectedIdx] : null;

  return (
    <section
      aria-label="Tam Quốc Sát Archive Banner"
      className="relative w-full overflow-hidden bg-[#0c0a0e]"
    >
      <div className="relative mx-auto w-full max-w-[1920px] aspect-[16/9] sm:aspect-[21/10] min-h-[240px] max-h-[68vh]">
        {/* Random Splash Artwork */}
        {backdrop && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={backdrop.id}
            src={backdrop.src}
            alt={backdrop.alt}
            fetchPriority="high"
            decoding="async"
            onLoad={() => setImageLoaded(true)}
            className={`h-full w-full object-cover object-center select-none transition-opacity duration-500 ${
              imageLoaded ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {/* Subtle Top-Left Contrast Vignette so the Calligraphy Logo Pops on Any Artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(0,0,0,0.48)_0%,rgba(0,0,0,0.14)_36%,transparent_65%)]"
        />

        {/* Smooth Bottom Fade Blending into the Changelog Canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 sm:h-36 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/45 to-transparent"
        />

        {/* Top-Left Sanguosha ARCHIVE Calligraphy Logo (Matching Reference Position) */}
        <div className="pointer-events-none absolute inset-x-0 top-0">
          <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-8 sm:pt-6 md:pt-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/landing/logo.webp"
              alt="Sanguosha ARCHIVE"
              width={640}
              height={228}
              fetchPriority="high"
              className="w-[175px] sm:w-[260px] md:w-[330px] lg:w-[390px] h-auto select-none drop-shadow-[0_6px_20px_rgba(0,0,0,0.75)]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
