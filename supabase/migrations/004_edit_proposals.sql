-- ============================================================
-- Migration 004: Card Edit Proposals & Approval Workflow
-- Run this in Supabase SQL Editor
-- ============================================================

-- 0. Safety guard: ensure ban columns & public.is_not_banned() exist
-- (in case migration 003 has not been run yet)
alter table public.profiles
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_until timestamptz,
  add column if not exists ban_reason text;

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

-- 1. Create card_edit_proposals table
create table if not exists public.card_edit_proposals (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  proposer_id uuid references public.profiles(id) on delete set null,
  proposer_name text not null default 'Thành viên',
  proposer_avatar_url text,
  proposer_role text not null default 'member',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  summary text,
  diff jsonb not null default '[]'::jsonb,
  proposed_data jsonb not null,
  reviewer_id uuid references public.profiles(id) on delete set null,
  reviewer_name text,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_proposals_card_status
  on public.card_edit_proposals(card_id, status, created_at desc);

create index if not exists idx_proposals_status_created
  on public.card_edit_proposals(status, created_at desc);

-- 2. Credit proposers (name & avatar) directly on card_changelogs when a proposal is approved
alter table public.card_changelogs
  add column if not exists proposer_id uuid references public.profiles(id) on delete set null,
  add column if not exists proposer_name text,
  add column if not exists proposer_avatar_url text,
  add column if not exists proposal_id uuid references public.card_edit_proposals(id) on delete set null;

-- 3. Expand notifications.type check constraint for proposal events
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (
    type in (
      'card_create',
      'card_edit',
      'card_rollback',
      'comment_new',
      'proposal_new',
      'proposal_approved',
      'proposal_rejected'
    )
  );

-- 4. Update cards UPDATE RLS policy:
-- Only Admins OR the creator of a DIY card can directly edit cards;
-- regular Members submit Edit Proposals instead.
drop policy if exists "Authenticated users can update cards" on public.cards;
drop policy if exists "Admins and DIY creators can update cards" on public.cards;
create policy "Admins and DIY creators can update cards" on public.cards
  for update using (
    public.is_admin()
    or (is_diy = true and created_by = auth.uid() and public.is_not_banned())
  );

-- 5. Enable RLS & policies for card_edit_proposals
alter table public.card_edit_proposals enable row level security;

drop policy if exists "Public can read proposals" on public.card_edit_proposals;
create policy "Public can read proposals" on public.card_edit_proposals
  for select using (true);

drop policy if exists "Active users can submit proposals" on public.card_edit_proposals;
create policy "Active users can submit proposals" on public.card_edit_proposals
  for insert with check (
    auth.uid() = proposer_id
    and public.is_not_banned()
  );

drop policy if exists "Admins and DIY card owners can review proposals" on public.card_edit_proposals;
create policy "Admins and DIY card owners can review proposals" on public.card_edit_proposals
  for update using (
    public.is_admin()
    or (
      public.is_not_banned()
      and exists (
        select 1 from public.cards c
        where c.id = card_id
          and c.is_diy = true
          and c.created_by = auth.uid()
      )
    )
  );

drop policy if exists "Proposers or admins can delete pending proposals" on public.card_edit_proposals;
create policy "Proposers or admins can delete pending proposals" on public.card_edit_proposals
  for delete using (
    public.is_admin()
    or (auth.uid() = proposer_id and status = 'pending')
  );

grant select on public.card_edit_proposals to anon, authenticated;
grant insert, update, delete on public.card_edit_proposals to authenticated;
