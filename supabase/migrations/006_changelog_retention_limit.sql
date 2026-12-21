-- ============================================================
-- Migration 006: Auto-Prune Card Changelogs (Keep Latest 3 Versions)
-- Run this in Supabase SQL Editor
-- ============================================================

-- 1. Trigger function: automatically delete older changelogs beyond the latest 3 per card
create or replace function public.trim_card_changelogs()
returns trigger
language plpgsql
security definer
as $$
begin
  delete from public.card_changelogs
  where id in (
    select id
    from public.card_changelogs
    where card_id = new.card_id
    order by created_at desc, id desc
    offset 3
  );
  return new;
end;
$$;

drop trigger if exists trg_trim_card_changelogs on public.card_changelogs;
create trigger trg_trim_card_changelogs
  after insert on public.card_changelogs
  for each row
  execute function public.trim_card_changelogs();

-- 2. One-time cleanup: immediately prune any existing cards with > 3 changelog versions
delete from public.card_changelogs
where id in (
  select id
  from (
    select
      id,
      row_number() over (partition by card_id order by created_at desc, id desc) as rn
    from public.card_changelogs
  ) ranked
  where ranked.rn > 3
);
