-- ============================================================
-- Migration 005: Update Skill Tag Colors & Add Official Tags
-- Run this in Supabase SQL Editor if you already ran 003 before
-- ============================================================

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
on conflict (kind, name)
do update set
  color_hex = excluded.color_hex,
  sort_order = excluded.sort_order;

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
on conflict (kind, name)
do update set
  color_hex = excluded.color_hex,
  sort_order = excluded.sort_order;
