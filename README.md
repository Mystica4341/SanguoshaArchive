# Sanguosha Archive — Card Archive, Community Wiki & Unlimited Browser OCR

A web archive, community wiki, and client-side OCR workspace for indexing, browsing, comparing, and managing **Sanguosha (Tam Quốc Sát)** general cards across **Guozhan (Quốc Chiến)**, **Standard / Dynasty (Vương Triều)**, and **DIY** formats.

## Key Features

- **Mode-First Classification (`Guozhan` / `Standard` / `DIY`):**
  - Top-level navigation split into **Guozhan** (`/` — default home), **Standard / Dynasty** (`/standard`), and **DIY** (`/diy`).
  - Inside Guozhan and Standard, filter cleanly between **All / Official / DIY**, then by the **5 default factions** (_Wei, Shu, Wu, Qun, Jin_, including Guozhan dual-faction support), and finally by **Pack** (_Standard, Limit Break, Formation/Trận, Momentum/Thế, Authority/Quyền, Change/Biến, Stratagem/Tung Hoành, Jin, DIY packs..._).
  - **Explicit DIY Badges:** Every DIY card displays a prominent `DIY` badge directly on its card image frame for instant visual distinction.
  - **Manual Card Indexing:** Card codes and pack numbers are manually entered by contributors and naturally sorted within each pack.
- **Community Pack Creation:** Any logged-in member can create new Official or DIY packs directly from the filter bar or card editor and edit packs they created (deletion remains Admin-only).
- **Unlimited Client-Side Browser OCR (`/ocr` & Integrated in Card Detail / Editor):**
  - Powered by `tesseract.js` running 100% in the browser — **$0 cost and zero API quota**.
  - Supports **Vietnamese**, **Simplified Chinese**, **Traditional Chinese**, and **vertical Chinese text**.
  - Interactive **Crop box**, **90° rotation**, **Canvas image preprocessing** (grayscale, contrast, background threshold, invert, 2x upscale, plus a 1-click _Sanguosha Skill Box_ preset), **CN → VN translation**, and automatic Sanguosha skill parser.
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
- **Database & Auth:** Supabase, Discord Auth
- **Image Storage:** Cloudinary
- **OCR Engine:** Tesseract.js
- **Deployment:** Vercel

## Getting Started

See the complete step-by-step setup guide in [SETUP.md](./SETUP.md).

## Changelog

### v0.11.1

- **Hybrid 2-Layer Vietnamese Spell-Checking (`dictionary-vi` + `bmd1905/vietnamese-correction-v2`):**
  - **Layer 1 — Official Browser Dictionary (`src/data/vi-syllables.json` + `src/lib/skill-spellcheck.ts`):** Extracted 6,571 clean Vietnamese syllables from `dictionary-vi` (~13 KB gzipped) into an O(1) lookup & accent-stripped suggestion index for instant, zero-lag typo detection while typing.
  - **Layer 2 — Contextual AI Spell Corrector (`ocr-service/ocr_core/spell_corrector.py`):** Added CPU-only `bmd1905/vietnamese-correction-v2` with a numeric placeholder shield that guarantees 100% lossless preservation of Sanguosha tokens (`[Sát]`, `»Kỹ Năng«`, `“Đánh dấu”`, `♥ ♦ ♣ ♠`, and `(-0.5 Âm Dương Ngư)`), exposed via `/api/ocr/spell-correct` and optional auto-run during Vietnamese OCR Auto-Fill.
  - **Card Editor Controls:** Added a quick **`AI Checking`** toggle next to Auto-Fill (default ON, uncheck for maximum scan speed) plus per-skill **`Sửa AI`** and 1-click **`Hoàn tác` (Undo)** buttons in `CardSkillsSection`.

### v0.11.0

- **Self-Hosted Python OCR Microservice (`ocr-service/` — VietOCR `vgg_seq2seq` + PaddleOCR + 4-Suit CV):** Added a standalone, Docker-ready Python FastAPI service (`ocr-service/Dockerfile`, ready for free 16GB RAM Hugging Face Spaces or VPS deployment) delivering ~98–99% Vietnamese diacritic & Chinese recognition accuracy with zero API quota:
  - **Next.js Proxy Routes (`/api/ocr/health`, `/api/ocr/scan`, `/api/ocr/auto-fill`):** Proxies requests cleanly with optional `X-OCR-Secret` authentication and zero browser CORS issues.
  - **Live Admin Configuration & Connection Tester (`/admin → Settings`):** Configure or update the Python OCR Server URL & secret live without redeploying Vercel, with a 1-click **Test Connection** health check.
  - **Seamless Browser Fallback:** Both the **OCR Studio** (`/ocr`) and **Card Form Auto-Fill** prefer **VietOCR Pro** when online and automatically fall back to 0-quota browser `tesseract.js` whenever the Python server is sleeping or unconfigured.

### v0.10.5

- **Direct Zoom Lightbox in Card Uploader (`CardImagesSection`):** Clicking any uploaded, staged (`blob:`), or existing card image in Create / Edit / Propose forms now opens the interactive 1x–4x Zoom & Pan Lightbox immediately so contributors can inspect HP, suits, and small skill text while editing.
- **Image Issue Notes & Live Warning Badges (`ImageReportModal` + Proposal Workflow):** Added per-image issue note fields (with 1-click quick chips like _Wrong HP_, _Skill Typo_, _Blurry Image_, _Wrong Frame/Faction_) inside `/cards/[slug]/propose` AND a quick **"Báo lỗi ảnh"** button directly on the card detail image. Pending image notes automatically display a live warning badge & callout on the affected image until Admin resolves/rejects the proposal (with 1-click shortcut to open `/edit` and replace the image).

### v0.10.4

- **High-Res QR Code Image Export (`CardQrModal`):** Added an **Export QR** (`Xuất QR`) action on every card detail page pointing to the general's canonical URL, featuring live preview, 1-click **Copy Link**, **Styled QR Card PNG (1024×1280)** with faction color bar/name/pack/code, and **Pure QR PNG (1024×1024)** with a **White / Transparent** background toggle for direct print layouts.
- **Admin Verification Check (`Đã kiểm duyệt`):** Added an Admin-only `PATCH /api/cards/[id]/verify` endpoint and toggle button on card detail pages to mark generals as reviewed & error-free (persisted cleanly in `extra_metadata` across edits with zero extra SQL migrations), displaying a public emerald verified badge on Card Detail and Archive Grid/Table views plus an Admin-only `[All | Verified | Unverified]` quick filter in the archive bar.
- **4-Suit Playing Card Icon OCR (`♥ ♦ ♣ ♠`):** Added a dedicated color & 16×16 template vision detector (`src/lib/card-suit-ocr.ts`) inside Auto-Fill OCR that detects Red (`♥`, `♦`) and Black (`♣`, `♠`) suit icons directly from original card pixels before grayscale OCR, wipes their masks so Tesseract never drops them or outputs `®`, and re-injects each suit at its exact `(x, y)` word position (verified 12/12 suits with 0 false positives across all 27 test cards including Đại Kiều, Tiểu Kiều, Thái Văn Cơ, Văn Khâm, Đặng Ngải, and Tào Tính).

### v0.10.3

- **Skill Tag & Frequency Rule Tooltips (`SkillTagBadge` + Admin Editor):** Added viewport-aware Material Dark/Light hover & mobile-tap tooltips explaining Sanguosha rule concepts for every Skill Tag (`Tỏa Định Kỹ`, `Hạn Định Kỹ`, `Trận Pháp Kỹ`, `Chuyển Hoán Kỹ`, `Diễn Sinh Kỹ`...) and Trigger Frequency across Card Detail, Compare, and Card Editor views — with full Admin create/edit support in `/admin` (`007_skill_taxonomy_descriptions.sql`).
- **Card Frame & Route Polish:** Renamed `/vuong-trieu` to `/standard`, removed top accent bars/padding on cards with artwork for clean edge-to-edge presentation, and moved compact faction badges (`size="xs"`) to the top-right corner so HP orbs stay unobstructed.

### v0.10.2

- **Visual Word-Level & Per-Skill Change Log Diff (`RichDiffViewer`):** Replaced raw full-block red/green boxes with token-level LCS highlighting that automatically isolates modified skills (hiding unchanged skills with a toggle to reveal), highlights only the exact removed/added words (strikethrough rose vs bold emerald), and provides a 1-click **`[Gộp | 2 cột]`** layout switcher across Change Logs, Card Proposals, and Admin Proposals.
- **Auto-Pruned 3-Version Change Log Retention (`006_changelog_retention_limit.sql`):** Automatically keeps only the 3 most recent Change Log versions per card via both API cleanup (`pruneCardChangelogs`) and a `SECURITY DEFINER` PostgreSQL `AFTER INSERT` trigger (plus one-time cleanup of excess legacy logs).
- **Clean Browser Back Navigation on Card Detail:** Pressing the browser Back button on any card detail page first closes the Zoom Lightbox if open, and otherwise jumps directly to the card's primary mode archive (`/` for Guozhan, `/standard` for Standard) — plus `router.replace` after saving/canceling edits or proposals so transient `/edit`, `/propose`, and `/new` routes never trap the back stack.

### v0.10.1

- **Material Dark & Light Theme Overhaul:** Replaced eye-straining bright orange/amber buttons with the calm **Material Dark** palette (`Primary #BB86FC` pastel purple, `Secondary #03DAC6` mint teal, `#121212` / `#1B1B20` neutral dark surfaces, `#CF6679` muted error) and matching **Material Light** palette (`Primary #6200EE` with white text, `Secondary #018786`, `#F6F6FA` canvas), updating all DIY badges, pack popovers, lightbox controls, and primary buttons with automatic contrast (`--accent-on-primary`).
- **Official Sanguosha Skill Tag Colors:** Calibrated dark-mode-readable skill tag & frequency colors (`005_skill_tag_colors.sql`) matching official Vietnamese Sanguosha card conventions and added `Ẩn Nặc Kỹ`, `Quân Chủ Kỹ`, `Vận Luật Kỹ`, `Súc Lực Kỹ`, `Dã Tâm Kỹ`, and `Hoành Trí` across UI, OCR, and the spell-checker.

### v0.10.0

- **Edit Proposal & Approval Workflow (`Đề xuất chỉnh sửa`):** Added a dedicated **Propose Edit** button (`/cards/[slug]/propose`) on every card detail page completely separate from direct Wiki editing (`Sửa`):
  - **Role-Based Permissions:** Admins can directly edit any card and review all proposals; DIY card creators can directly edit and review proposals on their own DIY cards; all logged-in members submit structured Edit Proposals with auto-computed `Old → New` diffs and reasons.
  - **Proposer Identity & Credit:** Every proposal displays the proposer's **Avatar/Logo, Display Name, and Role badge** in the card detail **Proposals** tab and the new **Pending Proposals** queue tab in `/admin`. Approved proposals automatically apply to the card, record a Change Log entry crediting the proposer's Avatar & Name, send in-app bell & Discord Webhook notifications, and clean up any orphaned Cloudinary images on rejection/withdrawal.
- **Modular Component Refactoring:** Split all 4 oversized components (>1,000 lines) into focused, maintainable sub-components under `src/components/card-form/`, `src/components/card-detail/`, `src/components/admin/`, and `src/components/archive/`.

### v0.9.4

- **Zero-Lag Skill Spell-Checker Engine (~500x Faster):** Rewrote `src/lib/skill-spellcheck.ts` with pre-compiled lowercased/accent-stripped JSON indexes, reusable flat `Float32Array` DP rows with O(1) OCR character-pair lookup and early-bailout cutoffs, length/word-overlap pre-filtering, memoized Vietnamese syllable validation, and an 80-entry LRU cache (~1.6ms uncached / ~0.03ms cached per skill), paired with a 320ms typing debounce in `CardForm.tsx` (instant updates on 1-click fixes and OCR apply).
- **Smooth, Faster Auto-Fill OCR + Speed Toggle (`[Chính xác | Nhanh]`):** Added a persistent cached Tesseract worker pool (eliminating 3–5s WASM re-initialization on every subsequent card), separable 1D O(1) sliding-window morphology (~6x faster), direct Canvas recognition (no main-thread `toDataURL` PNG encoding stalls), conditional early-exits for footer/name passes, tighter hi-res crop scaling, `requestAnimationFrame` UI yields to keep the browser responsive, and a 1-click **`Chính xác` (`4.0.0_best`, default) / `Nhanh` (`fast`)** toggle in the card editor.

### v0.9.3

- **Live Vietnamese & Sanguosha Skill Spell-Checker (`sanguosha-skill-standards.json`):** Added an editable JSON reference file (`src/data/sanguosha-skill-standards.json`) containing canonical skill tags, card names (`[Sát]`, `[Cẩm Nang]`, `[Trang Bị]`...), standard Sanguosha phrases, and formatting terms, paired with a client-side Vietnamese syllable phonology validator & fuzzy phrase engine (`src/lib/skill-spellcheck.ts`).
- **Interactive Fix Chips & Post-OCR Auto-Correction:** High-precision Vietnamese OCR (`tessdata 4.0.0_best` + smooth `min(R,G,B)` anti-aliased grayscale) automatically applies high-confidence corrections after scanning, while every skill box in the card editor shows live 1-click fix chips, click-to-highlight warnings for invalid words or unbalanced brackets, a **"Quick Fix All"** button, and native Vietnamese browser spellcheck.

### v0.9.2

- **24/24 Calibrated Smart Auto-Fill OCR Engine:** Overhauled card zone detection and verified across 24 real cards (Guozhan, Standard/Vương Triều, Chư Hầu `CHPD`, Thời Không dual-faction, and DIY `G.XXX`):
  - **Edge-Pair Skill Pill & Derivative (`Diễn Sinh Kỹ`) Splitter:** Detects all normal white/cream/gold skill pills via crisp top/bottom border pairs AND jet-black/vivid-yellow Derivative pills down to the bottom margin (`y = 93.5%`, fixing bottom skills like _Phi Ảnh_ on _Tào Ngang_ / _Tào Hồng Mobile_ and _Trấn Nam_ on _Bào Tam Nương_), plus inner-box border trimming for cleaner skill names.
  - **No-Ring Brush Calligraphy Name Extraction & Fuzzy Resolver:** Eliminates the outer 2px white halo ring and vertical frame poles, uses nearest-neighbor Vietnamese diacritic attachment (preventing 3-word names like _Hạ Hầu Bá_ from merging), and resolves brush-font OCR typos via `sanguosha-generals.ts` while protecting custom DIY names.
  - **Visual Mode, DIY, Border Faction & Silver/Empty Magatama HP Detection:** Automatically detects Guozhan vs Standard mode visually, auto-flags DIY cards (`G.XXX`), reads single/dual factions directly from left & right card borders, and accurately counts colored, silver Qun, and empty black max-HP Magatama orbs (e.g. `6/8`, `7`, `8`).
- **Professional 3-Column Footer:** Replaced the minimal footer with a 3-column branded layout featuring quick navigation, GitHub & Wiki contribution links, creator credit (**Mirera**), and community copyright notice.

### v0.9.1

- **Blur-Up Progressive Image Loading (LQIP ~1KB) & Scroll Lazy Load:** Added a dedicated `?w=32` blurred WebP placeholder bucket (~1KB, 30-day cached) on `/api/card-image/[cardId]/[imageId]` and a reusable `ProgressiveCardImage` component using `IntersectionObserver` across Archive Grids, Card Detail, Compare, Card Editor, and the Zoom Lightbox — showing an instant soft blurred preview that smoothly cross-fades into the crisp image once loaded, plus a 1-click **Retry** button on network failure.

### v0.9.0

- **Signed Direct Upload & Client-Side WebP Optimization:** Card and avatar uploads now request short-lived signed parameters (`/api/upload/sign`) and upload in parallel directly from the browser to Cloudinary CDN (skipping the server hop). Images are lightly optimized client-side to crisp **WebP 92%** (max 1600px edge, ~5–8x smaller) with an opt-in **"Keep 100% original"** checkbox when uncompressed archival files are needed.
- **Responsive Multi-Size Image Proxy, WebP Delivery & Smart Caching:** Upgraded `/api/card-image/[cardId]/[imageId]` with width buckets (`w=480` for archive grids/thumbnails, `w=1000` for card details, full resolution for zoom/downloads), Cloudinary on-the-fly resize (`f_auto,q_auto:best`), cached pre-resized watermark layers, sharp WebP delivery for web viewing (with high-quality JPEG for downloads), and `private, max-age=3600` browser caching for Admin originals.
- **Interactive Zoom Lightbox (1x–4x):** Added a full-resolution zoom & pan viewer across Card Detail, Compare, and quick-zoom buttons directly on Archive Grid cards, supporting mouse wheel zoom, touch pinch-to-zoom, click/double-click zoom, drag-to-pan, gallery arrows, keyboard shortcuts (`←`, `→`, `+`, `-`, `0`, `ESC`), and direct download buttons.

### v0.8.0

- **Zero-Orphan Deferred Cloudinary Upload:** Card images and profile avatars are now staged locally in the browser (`blob:` preview + instant local OCR) and only uploaded to Cloudinary when the user actually clicks **Save** — cancelling, closing the tab, or removing an image before saving leaves zero orphaned files on Cloudinary. Failed saves automatically roll back any freshly uploaded Cloudinary assets.
- **Automatic Old Image Cleanup:** Removing an existing card image during Wiki edits or replacing/removing a profile avatar automatically deletes the replaced asset from Cloudinary.
- **Admin Cloudinary Orphan Cleaner (`/admin`):** Added a 1-click scanner & cleaner in **Settings & Backup** that compares all assets in the project's Cloudinary folder against active `cards` and `profiles` rows to safely purge legacy orphaned images.

### v0.7.0

- **Tabbed Admin Panel (`/admin`):** Reorganized administration into 4 clean tabs — **Users & Ban**, **Skill Tags & Frequencies**, **Packs & Factions**, and **Settings & Backup**.
- **Account Ban System:** Admins can permanently or temporarily ban accounts (by days + custom reason) and unban anytime. Banned users see a global ban notice banner and are blocked from all write operations (cards, packs, uploads, comments, profile edits) at both API and PostgreSQL RLS layers.
- **Dynamic Skill Taxonomy Management:** Moved skill type tags (with custom badge colors) and trigger frequencies (e.g. _Giai đoạn ra bài 1 lần, Mỗi lượt 1 hạng mục 1 lần, Mỗi vòng chơi 1 lần..._) into Supabase (`skill_taxonomy`), automatically synced to card forms, detail/compare views, and Browser OCR auto-matching.
- **Full Pack & Faction Editing:** Admins can now edit Pack metadata (name, prefix, mode, DIY flag, sort order) and edit/delete Factions directly inside `/admin`.
- **Admin Original View & Logout Auto-Reload:** Admins view clean unwatermarked originals everywhere while non-admins always receive server-baked watermarked images; logging out now reloads the page cleanly; card detail Back buttons always navigate to the primary game mode (**Guozhan** or **Standard**).

### v0.6.0

- **Unremovable Server-Side Watermark Protection:** Added a Sharp-powered server-side image proxy (`/api/card-image/[cardId]/[imageId]`) that permanently bakes `public/watermark.png` into the center of every card image for viewing, right-click _Save Image As_, and public downloads. Raw Cloudinary URLs are completely hidden from non-admin browsers, APIs, changelog snapshots, and JSON exports.
- **Admin Original Download:** Admins receive a dedicated **Download Original (Admin)** button (`?original=1&download=1`) verified server-side against Supabase session roles to download clean unwatermarked originals.
- **Dedicated Searchable DIY Pack Popover:** Separated Official Pack chips from DIY Packs via a dedicated searchable `✦ Pack DIY` popover with card counts, inline edit, and `+ Add DIY Pack` while keeping `[All | Official | ✦ DIY]` filtering.

### v0.5.0

- **Smart Zone Auto-Fill OCR on Image Upload:** Moved the Cloudinary drag-and-drop uploader to the top of the card creation form. Dropping or pasting a Sanguosha card image automatically runs 0-quota browser OCR across card zones to auto-fill Game Mode (`G.` → Guozhan vs Standard), Faction / Dual-Faction (`G.WEI&WU 002`, `G.WU&QUN 001`, `G.SHU 017`, `SHU 001`), Pack Number, Card Code, General Title & Name (outline-verified white calligraphy filter), Companion banner (`Châu Liên`), Yin-Yang / Magatama HP count, and dynamically split structured Skills.
- **Derivative Skills (`Diễn Sinh Kỹ / 衍生技`) & Skill Frequency Selector:** Added auto-detection and dedicated black-and-gold styling for Derivative Skills (black pill with yellow text on cards) plus a compact per-skill **Trigger Frequency** dropdown (_Giai đoạn ra bài 1 lần, Mỗi lượt 1 lần, Mỗi vòng chơi 1 lần, Mỗi người chơi 1 lần, Mỗi giai đoạn 1 lần, Mỗi ván đấu 1 lần..._) with OCR auto-detection.
- **Auto Position-HP Detection (`-½` Yin-Yang):** Automatically activates 2-mode Position HP (`Main / Deputy`) and adjusts HP by `±0.5` when a card's _Chủ Tướng Kỹ_ or _Phó Tướng Kỹ_ includes the half Yin-Yang modifier.
- **Official Auto Card Code Format:** Auto-syncs Card Code as `G.WEI 017` / `G.WEI&WU 002` in Guozhan mode and `SHU 001` / `WEI&WU 001` in Standard mode.
- **Custom Sanguosha Favicon:** Added the official Sanguosha icon (`src/app/icon.jpg` & `src/app/apple-icon.jpg`) for browser tabs.

### v0.4.0

- **Dual HP Modes (Position-Based HP):** Added a 2-mode HP selector in the card editor supporting both **Standard / Max HP** (`4`, `3/4`) and **Guozhan Position HP (Main / Deputy)** (`Chủ 2 / Phó 1.5` on detail & compare views, `2 | 1.5` on grid/table cards) with quick `±0.5` offset buttons.
- **Multi-Select Companion Picker (2-Way Auto-Link):** Replaced the plain-text Companion field with a searchable multi-select card picker (prioritizing same-faction & Guozhan generals) plus fallback names for unindexed generals. Linked companions automatically appear bidirectionally on both generals' detail pages as clickable chips.
- **Drag-and-Drop Cloudinary Upload:** Upgraded the card image uploader to a drag-and-drop / multi-file / clipboard-paste (`Ctrl+V`) dropzone with quick preset labels.

### v0.3.0

- **Mode-First Navigation (`Guozhan` / `Standard` / `DIY`):** Set **Guozhan** (`/`) as default home alongside **Standard / Dynasty** (`/standard`) and **DIY** (`/diy`), with Official/DIY sub-filters and prominent `DIY` tags directly on DIY card images.
- **User Pack Creation & Editing:** Added inline `+ Add Pack` and pack-owner editing directly on archive pages (Admin retains deletion control).
- **Navbar Refresh & User Profiles (`/profile`):** Added soft-refresh button on the navbar, real OAuth/custom avatars with initials fallback across navbar & comments, and a profile page with Cloudinary avatar uploads.

### v0.2.0

- **Chinese OCR Enhancements & CN → VN Translation:** Upgraded Browser OCR Studio with prominent language pills, CJK spacing cleanup, `PSM.SINGLE_BLOCK` crop mode, 1-click _Sanguosha Skill Box_ Canvas preset, and free Chinese-to-Vietnamese translation.
- **Supabase Table Grants:** Added explicit `GRANT` statements in `001_initial_schema.sql` for compatibility with newer Supabase PostgreSQL projects.

### v0.1.0

- Initial release of **Sanguosha Archive**: Next.js + Supabase + Cloudinary + Unlimited Browser OCR (`tesseract.js`), 5 default factions, structured skills, general variant linking & side-by-side comparison, open-wiki auto-diff changelogs with Admin rollback, in-app notifications + Discord webhook, comments, and JSON Import/Export.
