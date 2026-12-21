-- ============================================================
-- Migration 003: Account Ban System & Dynamic Skill Taxonomy
-- Run this in Supabase SQL Editor
-- ============================================================

-- 1. Add Ban columns to public.profiles
alter table public.profiles
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_until timestamptz,
  add column if not exists ban_reason text;

-- Helper function: true if current user is NOT actively banned
create or replace function public.is_not_banned(check_user_id uuid default auth.uid())
returns boolean
language sql
security definer
stable
as $$
  select not exists (
    select 1 from public.profiles
    where id = check_user_id
      and is_banned = true
      and (banned_until is null or banned_until > now())
  );
$$;

grant execute on function public.is_not_banned(uuid) to anon, authenticated;

-- 2. Enforce ban check at Database RLS level for all write operations
drop policy if exists "Authenticated users can create cards" on public.cards;
create policy "Authenticated users can create cards" on public.cards
  for insert with check (auth.role() = 'authenticated' and public.is_not_banned());

drop policy if exists "Authenticated users can update cards" on public.cards;
create policy "Authenticated users can update cards" on public.cards
  for update using (auth.role() = 'authenticated' and public.is_not_banned());

drop policy if exists "Authenticated users can create packs" on public.packs;
create policy "Authenticated users can create packs" on public.packs
  for insert with check (auth.role() = 'authenticated' and public.is_not_banned());

drop policy if exists "Creators and admins can update packs" on public.packs;
create policy "Creators and admins can update packs" on public.packs
  for update using ((auth.uid() = created_by and public.is_not_banned()) or public.is_admin())
  with check ((auth.uid() = created_by and public.is_not_banned()) or public.is_admin());

drop policy if exists "Authenticated users can create comments" on public.card_comments;
create policy "Authenticated users can create comments" on public.card_comments
  for insert with check (auth.uid() = user_id and public.is_not_banned());

drop policy if exists "Users can update own comments" on public.card_comments;
create policy "Users can update own comments" on public.card_comments
  for update using ((auth.uid() = user_id and public.is_not_banned()) or public.is_admin());

drop policy if exists "Authenticated users can insert changelogs" on public.card_changelogs;
create policy "Authenticated users can insert changelogs" on public.card_changelogs
  for insert with check (auth.role() = 'authenticated' and public.is_not_banned());

drop policy if exists "Authenticated users can insert notifications" on public.notifications;
create policy "Authenticated users can insert notifications" on public.notifications
  for insert with check (auth.role() = 'authenticated' and public.is_not_banned());

-- Prevent banned users from unbanning themselves when updating their own profile
drop policy if exists "Users can update own profile (non-role)" on public.profiles;
create policy "Users can update own profile (non-role)" on public.profiles
  for update using (auth.uid() = id and public.is_not_banned())
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and is_banned = (select p.is_banned from public.profiles p where p.id = auth.uid())
  );

-- 3. Dynamic Skill Taxonomy table (Skill Type Tags & Trigger Frequencies)
create table if not exists public.skill_taxonomy (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('tag', 'frequency')),
  name text not null,
  color_hex text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (kind, name)
);

alter table public.skill_taxonomy enable row level security;

drop policy if exists "Public can read skill taxonomy" on public.skill_taxonomy;
create policy "Public can read skill taxonomy" on public.skill_taxonomy
  for select using (true);

drop policy if exists "Admins can manage skill taxonomy" on public.skill_taxonomy;
create policy "Admins can manage skill taxonomy" on public.skill_taxonomy
  for all using (public.is_admin()) with check (public.is_admin());

grant select on public.skill_taxonomy to anon, authenticated;
grant insert, update, delete on public.skill_taxonomy to authenticated;

-- Seed default Skill Tags (dark-mode-readable hues matching official Sanguosha VN color guide)
insert into public.skill_taxonomy (kind, name, color_hex, sort_order)
values
  ('tag', 'Chủ Động', null, 1),
  ('tag', 'Bị Động', null, 2),
  ('tag', 'Tỏa Định Kỹ', '#5b8def', 3),
  ('tag', 'Hạn Định Kỹ', '#3b9eff', 4),
  ('tag', 'Giác Tỉnh Kỹ', '#a855f7', 5),
  ('tag', 'Ẩn Nặc Kỹ', '#c084fc', 6),
  ('tag', 'Chủ Công Kỹ', '#f59e0b', 7),
  ('tag', 'Quân Chủ Kỹ', '#f59e0b', 8),
  ('tag', 'Chuyển Hoán Kỹ', '#84cc16', 9),
  ('tag', 'Sứ Mệnh Kỹ', '#5b8def', 10),
  ('tag', 'Trận Pháp Kỹ', '#a855f7', 11),
  ('tag', 'Vận Luật Kỹ', '#38bdf8', 12),
  ('tag', 'Súc Lực Kỹ', '#22c55e', 13),
  ('tag', 'Dã Tâm Kỹ', '#c084fc', 14),
  ('tag', 'Chủ Tướng Kỹ', '#60a5fa', 15),
  ('tag', 'Phó Tướng Kỹ', '#3b9eff', 16),
  ('tag', 'Hoành Trí', '#6c9bd2', 17),
  ('tag', 'Diễn Sinh Kỹ', '#171717', 18),
  ('tag', 'Quốc Chiến', null, 19),
  ('tag', 'DIY', '#d97706', 20)
on conflict (kind, name) do nothing;

-- Seed default Trigger Frequencies (giới hạn phát động — xanh lá chuẩn #01833B -> #10b981)
insert into public.skill_taxonomy (kind, name, color_hex, sort_order)
values
  ('frequency', 'Giai đoạn ra bài 1 lần', '#10b981', 1),
  ('frequency', 'Mỗi lượt 1 lần', '#10b981', 2),
  ('frequency', 'Mỗi lượt 1 hạng mục 1 lần', '#10b981', 3),
  ('frequency', 'Mỗi vòng chơi 1 lần', '#10b981', 4),
  ('frequency', 'Mỗi người chơi 1 lần', '#10b981', 5),
  ('frequency', 'Mỗi giai đoạn 1 lần', '#10b981', 6),
  ('frequency', 'Mỗi ván đấu 1 lần', '#10b981', 7),
  ('frequency', 'Mỗi lượt tối đa 2 lần', '#10b981', 8)
on conflict (kind, name) do nothing;
