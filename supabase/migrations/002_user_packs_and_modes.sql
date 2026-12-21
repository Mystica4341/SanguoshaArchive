-- ============================================================
-- Migration 002: User Pack Management & Game Mode Classification
-- Run this in Supabase SQL Editor if you already ran 001_initial_schema.sql
-- ============================================================

-- 1. Allow pack creators (not just admins) to update their own packs
drop policy if exists "Admins can update packs" on public.packs;
drop policy if exists "Creators and admins can update packs" on public.packs;

create policy "Creators and admins can update packs" on public.packs
  for update using (auth.uid() = created_by or public.is_admin())
  with check (auth.uid() = created_by or public.is_admin());

-- 2. Align seeded DIY packs into the 2 main game modes:
--    'guozhan' = Quốc Chiến, 'standard' = Vương Triều
update public.packs
set game_mode = 'guozhan'
where slug = 'diy-quoc-chien';

update public.packs
set game_mode = 'standard'
where slug = 'diy-cong-dong' and game_mode = 'diy';
