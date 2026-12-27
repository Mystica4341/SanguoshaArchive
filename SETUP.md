# Setup & Deployment Guide — Sanguosha Archive

This project is built with **Next.js (App Router, TypeScript, Tailwind CSS)**, **Supabase** (PostgreSQL + Auth), **Cloudinary** (image storage), and **Browser OCR (`tesseract.js`)** — completely free and unlimited with no external OCR server needed.

---

## 1. Quick Local Preview (Demo Mode)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Without `.env.local` configured, the app automatically runs in **Preview Mode** with sample data (5 default factions, Guozhan / Standard / DIY packs, multi-variant general examples) and fully working **Browser OCR**.

---

## 2. Configure Supabase (Database & Auth)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in the Supabase Dashboard and run the migration files in order:
   - `supabase/migrations/001_initial_schema.sql` — creates all tables, Row Level Security (RLS) policies, table `GRANT` privileges, and the trigger that automatically promotes the **first registered user** to `admin`.
   - `supabase/migrations/002_user_packs_and_modes.sql` — enables community pack creation and game-mode pack filtering.
   - `supabase/migrations/003_admin_ban_and_skill_taxonomy.sql` — adds account ban system and dynamic skill taxonomy tables.
   - `supabase/migrations/004_edit_proposals.sql` — adds the `card_edit_proposals` table, proposer credits on `card_changelogs`, proposal notification types, and updated RLS rules.
   - `supabase/migrations/005_skill_tag_colors.sql` — updates skill tag & frequency colors to match official Sanguosha VN card conventions and adds additional official tags.
   - `supabase/migrations/006_changelog_retention_limit.sql` — adds an automatic trigger keeping only the 3 most recent changelog versions per card.
   - `supabase/migrations/007_skill_taxonomy_descriptions.sql` — adds tooltip rule explanations (`description`) for Skill Tags & Trigger Frequencies editable in `/admin`.
   - `supabase/seed.sql` — seeds the 5 default factions (*Wei, Shu, Wu, Qun, Jin*), Official & DIY packs, and sample cards.
3. Copy your credentials from Supabase Dashboard:
   - **Project URL (`NEXT_PUBLIC_SUPABASE_URL`):** Go to **Settings → Data API** (or click **Connect → App Frameworks → Next.js**) and copy the base Project URL (`https://<project-ref>.supabase.co` — **without** `/rest/v1/`).
   - **Publishable / Anon Key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`):** Go to **Settings → API Keys** and copy the **Publishable key** (`sb_publishable_...`) or legacy `anon` key.
4. Configure **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (update to your production URL when deployed)
   - **Redirect URLs:** add:
     - `http://localhost:3000/auth/callback`
     - `https://your-domain.vercel.app/auth/callback`
5. *(Optional — Local Dev Convenience)* Under **Authentication → Sign In / Providers → Email**, disable **Confirm email** if you want newly registered accounts to sign in immediately without email verification.

### Setting Up Google & Discord OAuth (Optional)

- **Google:**
  1. Open [console.cloud.google.com](https://console.cloud.google.com) and select (or create) a project.
  2. Configure **Google Auth Platform → Branding / Audience** (OAuth consent screen):
     - Choose **External** user type, enter App Name (e.g., `Sanguosha Archive`), support email, and developer contact email.
     - While in **Testing** mode, add your Gmail address under **Test users** (or click **Publish App** so any Google account can sign in).
  3. Go to **Google Auth Platform → Clients** (or **APIs & Services → Credentials**) → **Create OAuth client ID** → Application type: **Web application**.
  4. Under **Authorized JavaScript origins**, add:
     ```text
     http://localhost:3000
     https://your-domain.vercel.app
     ```
  5. Under **Authorized redirect URIs**, add your **Supabase** callback URL (not your Next.js `/auth/callback` route):
     ```text
     https://<your-project-ref>.supabase.co/auth/v1/callback
     ```
  6. Copy the generated **Client ID** and **Client Secret**.
  7. In Supabase Dashboard → **Authentication → Providers → Google**, toggle **Enable Sign in with Google**, paste the **Client ID** & **Client Secret**, and save.
  8. Ensure your Next.js callback URLs are listed in Supabase Dashboard → **Authentication → URL Configuration → Redirect URLs**:
     - `http://localhost:3000/auth/callback`
     - `https://your-domain.vercel.app/auth/callback`
  9. *(Required for Link / Unlink Accounts on `/profile`)* In Supabase Dashboard → **Authentication → Settings** (under **Sign In / Providers** or **User Signups**), turn ON **Enable Manual Linking**.
- **Discord:**
  1. Open [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application** → **OAuth2**.
  2. Copy **Client ID** and generate/copy **Client Secret**.
  3. Under **Redirects**, add your Supabase callback URL:
     ```text
     https://<your-project-ref>.supabase.co/auth/v1/callback
     ```
  4. In Supabase Dashboard → **Authentication → Providers → Discord**, enable Discord and paste the Client ID & Secret.

---

## 3. Configure Cloudinary (Card Image & Avatar Storage)

1. Create a free account at [cloudinary.com](https://cloudinary.com).
2. From the **Dashboard**, copy:
   - `Cloud Name`
   - `API Key`
   - `API Secret`
3. All card artwork (via drag-and-drop / paste) and custom user avatars upload directly to `sanguosha-archive/cards` on Cloudinary with automatic format/quality optimization. Deleting a card as Admin also cleans up its linked Cloudinary images.

---

## 4. Create `.env.local`

Copy `.env.example` to `.env.local` and fill in your values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key

NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-cloudinary-api-key
CLOUDINARY_API_SECRET=your-cloudinary-api-secret
CLOUDINARY_UPLOAD_FOLDER=sanguosha-archive/cards

# Optional: Discord Webhook for Wiki edit notifications (can also be configured in /admin)
DISCORD_WEBHOOK_URL=

NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Restart the dev server after editing `.env.local`:

```bash
npm run dev
# Or clear .next cache if switching between build and dev:
npm run dev:clean
```

> **First Admin Account:** The very first user who registers in your Supabase project is automatically assigned the `admin` role. Admins can promote or demote other members anytime from `/admin`.

---

## 5. Deploy to Vercel

1. Push this repository to GitHub (`.env.local` is gitignored automatically).
2. Import the repository at [vercel.com](https://vercel.com).
3. Add all environment variables from `.env.local` in Vercel Project Settings (update `NEXT_PUBLIC_SITE_URL` to your Vercel domain).
4. Add `https://your-domain.vercel.app/auth/callback` to Supabase **Authentication → URL Configuration → Redirect URLs**.
5. Deploy — works immediately with built-in 0-quota Browser OCR (`tesseract.js`).

## 6. Optional: Upgrade to ~99% Accuracy Python OCR (VietOCR + PaddleOCR — 100% Free on Hugging Face Spaces)

For dramatically higher Vietnamese diacritic & Chinese card accuracy with zero API quota:

1. Open [huggingface.co/spaces](https://huggingface.co/spaces) → **Create new Space** → select **Gradio (Blank)** (free!) and **CPU basic (2 vCPU · 16 GB RAM — Free)**.
2. Upload the contents of [`ocr-service/`](./ocr-service/README.md) (`README.md`, `app.py`, `requirements.txt`, `packages.txt`, and `ocr_core/`) to your Space.
3. *(Optional)* Add a secret `OCR_SERVICE_SECRET` in Space Settings so only your Next.js app can call it.
4. Once the Space shows **Running**, copy its direct URL (`https://<username>-<space-name>.hf.space`) and paste it into **Admin → Settings → Python OCR Server** (or set `OCR_SERVICE_URL` in Vercel environment variables), then click **Test Connection**.
5. If the Python server is sleeping or not configured, Sanguosha Archive automatically falls back to browser `tesseract.js`.
