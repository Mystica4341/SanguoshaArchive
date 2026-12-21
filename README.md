# Sanguosha Archive — Card Archive, Community Wiki & Unlimited Browser OCR

A web archive, community wiki, and client-side OCR workspace for indexing, browsing, comparing, and managing **Sanguosha (Tam Quốc Sát)** general cards across **Guozhan (Quốc Chiến)**, **Standard / Dynasty (Vương Triều)**, and **DIY** formats.

## Key Features

- **Mode-First Classification (`Guozhan` / `Standard` / `DIY`):**
  - Top-level navigation split into **Guozhan** (`/` — default home), **Standard / Dynasty** (`/vuong-trieu`), and **DIY** (`/diy`).
  - Inside Guozhan and Standard, filter cleanly between **All / Official / DIY**, then by the **5 default factions** (*Wei, Shu, Wu, Qun, Jin*, including Guozhan dual-faction support), and finally by **Pack** (*Standard, Limit Break, Formation/Trận, Momentum/Thế, Authority/Quyền, Change/Biến, Stratagem/Tung Hoành, Jin, DIY packs...*).
  - **Explicit DIY Badges:** Every DIY card displays a prominent `DIY` badge directly on its card image frame for instant visual distinction.
  - **Manual Card Indexing:** Card codes and pack numbers are manually entered by contributors and naturally sorted within each pack.
- **Community Pack Creation:** Any logged-in member can create new Official or DIY packs directly from the filter bar or card editor and edit packs they created (deletion remains Admin-only).
- **Unlimited Client-Side Browser OCR (`/ocr` & Integrated in Card Detail / Editor):**
  - Powered by `tesseract.js` running 100% in the browser — **$0 cost and zero API quota**.
  - Supports **Vietnamese**, **Simplified Chinese**, **Traditional Chinese**, and **vertical Chinese text**.
  - Interactive **Crop box**, **90° rotation**, **Canvas image preprocessing** (grayscale, contrast, background threshold, invert, 2x upscale, plus a 1-click *Sanguosha Skill Box* preset), **CN → VN translation**, and automatic Sanguosha skill parser.
- **Cloudinary Multi-Image Gallery & Drag-and-Drop Upload:**
  - Drag & drop, browse multiple files, or paste (`Ctrl+V`) card artwork straight to Cloudinary (Vietnamese editions, Chinese originals, skins, backs) with automatic cleanup on Admin deletion.
- **General Variants & Side-by-Side Comparison (`/compare`):**
  - Automatically links all variants sharing the same general name on the card detail page for instant switching and side-by-side stat/skill diff comparison.
- **Open Wiki Editing, Auto-Diff Change Logs & Admin Rollback:**
  - Logged-in members can add and edit cards directly; every edit automatically computes a field-by-field diff (`Old → New`) with optional editor notes.
  - In-app **Notification Bell** + optional **Discord Webhook** embeds on every create/edit/rollback.
  - Admins can **Rollback** any card to any previous revision snapshot, manage factions/packs/roles, and **Import/Export JSON** backups.
- **User Profiles & Avatars (`/profile`):**
  - Displays Discord/Google OAuth avatars (or colored initials fallback) across the navbar and card comments, with custom display name and Cloudinary avatar uploads.
- **Modern Ancient-Themed UI:** Default dark mode with light mode toggle, soft-refresh button on the navbar, and Grid / Table archive views.

## Tech Stack

- **Framework:** Next.js (App Router, TypeScript, Tailwind CSS)
- **Database & Auth:** Supabase (PostgreSQL, Row Level Security, Email/Password + Google & Discord OAuth)
- **Image Storage:** Cloudinary
- **OCR Engine:** Tesseract.js (Browser WebAssembly — unlimited, no server required)
- **Deployment:** Vercel

## Getting Started

See the complete step-by-step setup guide in [SETUP.md](./SETUP.md).
