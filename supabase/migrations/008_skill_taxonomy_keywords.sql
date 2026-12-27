-- ============================================================
-- Migration 008: Special Inline Keyword Tooltips in skill_taxonomy
-- Run this once in Supabase SQL Editor to manage special mechanic
-- tooltips ([Trọng Chú], »Tung Hoành«, »Bối Thủy«, »Thừa Thế«...)
-- directly in Admin -> Tag Kỹ năng & Tần suất.
-- ============================================================

-- 1. Allow kind = 'keyword' alongside 'tag' and 'frequency'
alter table public.skill_taxonomy
  drop constraint if exists skill_taxonomy_kind_check;

alter table public.skill_taxonomy
  add constraint skill_taxonomy_kind_check
  check (kind in ('tag', 'frequency', 'keyword'));

-- 2. Seed the 4 default special mechanic tooltips (idempotent)
insert into public.skill_taxonomy (kind, name, color_hex, description, sort_order)
values
  (
    'keyword',
    '[Trọng Chú]',
    '#22d3ee',
    'Đặt lá bài này vào chồng bài bỏ (không tính là sử dụng hay bỏ bài), sau đó bạn rút 1 lá.',
    1
  ),
  (
    'keyword',
    '»Tung Hoành«',
    '#f59e0b',
    'Cơ chế biến thể của một kỹ năng (được chỉnh sửa hiệu ứng so với bản gốc); hiệu lực kéo dài cho đến hết lượt tiếp theo của người chơi nhận được.',
    2
  ),
  (
    'keyword',
    '»Bối Thủy«',
    '#f59e0b',
    'Cơ chế đặc biệt trong các kỹ năng chọn hạng mục: cho phép bạn thực hiện tất cả các hạng mục cùng lúc bằng cách trả cái giá tương ứng được nêu trong mô tả Bối Thủy.',
    3
  ),
  (
    'keyword',
    '»Thừa Thế«',
    '#f59e0b',
    'Thuật ngữ xuất hiện trong bộ Mobile Đại Lục ở các kỹ năng có nhiều hạng mục: khi thỏa mãn điều kiện của tất cả các hạng mục, bạn bắt buộc phải phát động hiệu ứng Thừa Thế.',
    4
  )
on conflict (kind, name) do nothing;
