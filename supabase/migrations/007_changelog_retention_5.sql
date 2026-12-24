-- ============================================================
-- Migration 007: Raise Card Changelog Retention Limit to 5 Versions
-- Run this in Supabase SQL Editor
-- ============================================================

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
    offset 5
  );
  return new;
end;
$$;
