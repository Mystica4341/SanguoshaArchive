-- ============================================================
-- Sanguosha Archive — Initial Supabase PostgreSQL Schema
-- ============================================================

-- Extensions
create extension if not exists "pgcrypto";

-- ============================================================
-- 1. PROFILES (extends auth.users)
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default 'Người dùng',
  avatar_url text,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper function to check admin role (security definer avoids RLS recursion)
create or replace function public.is_admin(check_user_id uuid default auth.uid())
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = check_user_id and role = 'admin'
  );
$$;

-- Auto-create profile on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  default_display text;
  user_count integer;
begin
  default_display := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    new.raw_user_meta_data ->> 'user_name',
    split_part(coalesce(new.email, 'user'), '@', 1)
  );

  select count(*) into user_count from public.profiles;

  insert into public.profiles (id, display_name, avatar_url, role)
  values (
    new.id,
    default_display,
    new.raw_user_meta_data ->> 'avatar_url',
    -- First user registered automatically becomes admin for convenience
    case when user_count = 0 then 'admin' else 'member' end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- 2. FACTIONS (5 default factions shared across Official & DIY)
-- ============================================================
create table if not exists public.factions (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  name_zh text,
  color_hex text not null default '#64748b',
  sort_order integer not null default 0,
  is_default boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 3. PACKS (Official & DIY versions)
-- ============================================================
create table if not exists public.packs (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  code_prefix text,
  is_diy boolean not null default false,
  game_mode text not null default 'standard' check (game_mode in ('standard', 'guozhan', 'mixed', 'diy')),
  description text,
  release_year integer,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_packs_is_diy on public.packs(is_diy, sort_order);

-- ============================================================
-- 4. CARDS (General cards + extensible for other card types)
-- ============================================================
create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  card_type text not null default 'general' check (card_type in ('general', 'basic', 'scroll', 'equipment', 'command')),
  is_diy boolean not null default false,
  name text not null,
  name_normalized text not null,
  name_zh text,
  title text,
  title_zh text,
  faction_id uuid not null references public.factions(id) on delete restrict,
  secondary_faction_id uuid references public.factions(id) on delete set null,
  pack_id uuid not null references public.packs(id) on delete restrict,
  card_code text,
  pack_number text,
  hp numeric(3,1),
  hp_max numeric(3,1),
  gender text default 'unknown' check (gender in ('male', 'female', 'unknown')),
  companion text,
  skills jsonb not null default '[]'::jsonb,
  images jsonb not null default '[]'::jsonb,
  faq_notes text,
  extra_metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cards_is_diy on public.cards(is_diy);
create index if not exists idx_cards_faction on public.cards(faction_id);
create index if not exists idx_cards_secondary_faction on public.cards(secondary_faction_id);
create index if not exists idx_cards_pack on public.cards(pack_id);
create index if not exists idx_cards_name_normalized on public.cards(name_normalized);
create index if not exists idx_cards_updated_at on public.cards(updated_at desc);

-- ============================================================
-- 5. CARD CHANGELOGS (Auto diff + user summary + snapshots for rollback)
-- ============================================================
create table if not exists public.card_changelogs (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  action text not null check (action in ('create', 'update', 'rollback')),
  editor_id uuid references public.profiles(id) on delete set null,
  editor_name text not null default 'Thành viên',
  summary text,
  diff jsonb not null default '[]'::jsonb,
  snapshot_before jsonb,
  snapshot_after jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_changelogs_card on public.card_changelogs(card_id, created_at desc);

-- ============================================================
-- 6. NOTIFICATIONS & READ RECEIPTS
-- ============================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('card_create', 'card_edit', 'card_rollback', 'comment_new')),
  title text not null,
  message text not null,
  card_id uuid references public.cards(id) on delete cascade,
  card_slug text,
  changelog_id uuid references public.card_changelogs(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_created_at on public.notifications(created_at desc);

create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

-- ============================================================
-- 7. COMMENTS
-- ============================================================
create table if not exists public.card_comments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comments_card on public.card_comments(card_id, created_at desc);

-- ============================================================
-- 8. APP SETTINGS (Discord Webhook, etc.)
-- ============================================================
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================
alter table public.profiles enable row level security;
alter table public.factions enable row level security;
alter table public.packs enable row level security;
alter table public.cards enable row level security;
alter table public.card_changelogs enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
alter table public.card_comments enable row level security;
alter table public.app_settings enable row level security;

-- PROFILES
create policy "Public can read profiles" on public.profiles
  for select using (true);
create policy "Users can update own profile (non-role)" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id and (role = (select p.role from public.profiles p where p.id = auth.uid()) or public.is_admin()));
create policy "Admins can update any profile" on public.profiles
  for update using (public.is_admin());

-- FACTIONS
create policy "Public can read factions" on public.factions
  for select using (true);
create policy "Admins can manage factions" on public.factions
  for all using (public.is_admin()) with check (public.is_admin());

-- PACKS (Members can create packs; Admins can update/delete)
create policy "Public can read packs" on public.packs
  for select using (true);
create policy "Authenticated users can create packs" on public.packs
  for insert with check (auth.role() = 'authenticated');
create policy "Creators and admins can update packs" on public.packs
  for update using (auth.uid() = created_by or public.is_admin())
  with check (auth.uid() = created_by or public.is_admin());
create policy "Admins can delete packs" on public.packs
  for delete using (public.is_admin());

-- CARDS (Open Wiki: Authenticated users can create & update; Only Admins can delete)
create policy "Public can read cards" on public.cards
  for select using (true);
create policy "Authenticated users can create cards" on public.cards
  for insert with check (auth.role() = 'authenticated');
create policy "Authenticated users can update cards" on public.cards
  for update using (auth.role() = 'authenticated');
create policy "Admins can delete cards" on public.cards
  for delete using (public.is_admin());

-- CHANGELOGS
create policy "Public can read changelogs" on public.card_changelogs
  for select using (true);
create policy "Authenticated users can insert changelogs" on public.card_changelogs
  for insert with check (auth.role() = 'authenticated');
create policy "Admins can delete changelogs" on public.card_changelogs
  for delete using (public.is_admin());

-- NOTIFICATIONS
create policy "Authenticated users can read notifications" on public.notifications
  for select using (auth.role() = 'authenticated');
create policy "Authenticated users can insert notifications" on public.notifications
  for insert with check (auth.role() = 'authenticated');
create policy "Admins can delete notifications" on public.notifications
  for delete using (public.is_admin());

-- NOTIFICATION READS
create policy "Users can view own reads" on public.notification_reads
  for select using (auth.uid() = user_id);
create policy "Users can mark own reads" on public.notification_reads
  for insert with check (auth.uid() = user_id);
create policy "Users can delete own reads" on public.notification_reads
  for delete using (auth.uid() = user_id);

-- COMMENTS
create policy "Public can read comments" on public.card_comments
  for select using (true);
create policy "Authenticated users can create comments" on public.card_comments
  for insert with check (auth.uid() = user_id);
create policy "Users can update own comments" on public.card_comments
  for update using (auth.uid() = user_id or public.is_admin());
create policy "Users can delete own comments or admins" on public.card_comments
  for delete using (auth.uid() = user_id or public.is_admin());

-- APP SETTINGS (Admin only)
create policy "Admins can read app settings" on public.app_settings
  for select using (public.is_admin());
create policy "Admins can manage app settings" on public.app_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================
-- TABLE GRANTS (Required by newer Supabase projects alongside RLS)
-- ============================================================
grant usage on schema public to anon, authenticated;

grant select on
  public.profiles,
  public.factions,
  public.packs,
  public.cards,
  public.card_changelogs,
  public.card_comments
to anon, authenticated;

grant select, insert, update, delete on
  public.profiles,
  public.factions,
  public.packs,
  public.cards,
  public.card_changelogs,
  public.notifications,
  public.notification_reads,
  public.card_comments,
  public.app_settings
to authenticated;

grant execute on function public.is_admin(uuid) to anon, authenticated;

