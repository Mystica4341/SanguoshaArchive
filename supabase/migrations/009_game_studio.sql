-- ============================================================================
-- Migration 009: Admin Game Studio (Generals, Skills, Playing Cards & Deck)
-- ============================================================================
-- Run this in Supabase SQL Editor to persist Game Studio edits in PostgreSQL.
-- Until applied, the app automatically falls back to local JSON storage.

CREATE TABLE IF NOT EXISTS public.game_studio_skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  frequency TEXT,
  compulsory BOOLEAN NOT NULL DEFAULT false,
  author_mode TEXT NOT NULL DEFAULT 'dsl' CHECK (author_mode IN ('dsl', 'code')),
  dsl_spec JSONB,
  code_source TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_studio_generals (
  id TEXT PRIMARY KEY,
  archive_card_id UUID REFERENCES public.cards(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  title TEXT,
  pack_name TEXT,
  faction TEXT NOT NULL CHECK (faction IN ('wei', 'shu', 'wu', 'qun')),
  secondary_faction TEXT CHECK (secondary_faction IS NULL OR secondary_faction IN ('wei', 'shu', 'wu', 'qun')),
  hp NUMERIC(3, 1) NOT NULL DEFAULT 2.0,
  gender TEXT NOT NULL DEFAULT 'male' CHECK (gender IN ('male', 'female', 'unknown')),
  image_url TEXT,
  skill_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  companion_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_studio_cards (
  kind TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_sub_title TEXT,
  category TEXT NOT NULL CHECK (category IN ('basic', 'scroll', 'equipment')),
  is_delayed_scroll BOOLEAN NOT NULL DEFAULT false,
  pack_label TEXT NOT NULL DEFAULT 'Tùy chỉnh · Studio',
  timing_label TEXT NOT NULL DEFAULT 'Giai đoạn hành động',
  target_label TEXT NOT NULL DEFAULT '1 người chơi khác',
  effect_label TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  element TEXT CHECK (element IS NULL OR element IN ('normal', 'fire', 'thunder')),
  equip_slot TEXT CHECK (equip_slot IS NULL OR equip_slot IN ('weapon', 'armor', 'horse_plus', 'horse_minus', 'treasure')),
  weapon_range INTEGER,
  image_path TEXT,
  is_slash BOOLEAN NOT NULL DEFAULT false,
  is_aoe_scroll BOOLEAN NOT NULL DEFAULT false,
  effect_mode TEXT NOT NULL DEFAULT 'builtin' CHECK (effect_mode IN ('builtin', 'dsl', 'code')),
  effect_dsl JSONB,
  effect_code TEXT,
  deck_copies JSONB,
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.game_studio_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_studio_generals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_studio_cards ENABLE ROW LEVEL SECURITY;

-- Public read access for game server & compendium
DROP POLICY IF EXISTS "Public read game_studio_skills" ON public.game_studio_skills;
CREATE POLICY "Public read game_studio_skills"
  ON public.game_studio_skills FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read game_studio_generals" ON public.game_studio_generals;
CREATE POLICY "Public read game_studio_generals"
  ON public.game_studio_generals FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read game_studio_cards" ON public.game_studio_cards;
CREATE POLICY "Public read game_studio_cards"
  ON public.game_studio_cards FOR SELECT
  USING (true);

-- Admin-only writes
DROP POLICY IF EXISTS "Admin write game_studio_skills" ON public.game_studio_skills;
CREATE POLICY "Admin write game_studio_skills"
  ON public.game_studio_skills FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admin write game_studio_generals" ON public.game_studio_generals;
CREATE POLICY "Admin write game_studio_generals"
  ON public.game_studio_generals FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admin write game_studio_cards" ON public.game_studio_cards;
CREATE POLICY "Admin write game_studio_cards"
  ON public.game_studio_cards FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );
