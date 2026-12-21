-- ============================================================
-- Sanguosha Archive — Seed Data (5 Factions, Official & DIY Packs, Sample Cards)
-- Run this in Supabase SQL Editor after 001_initial_schema.sql
-- ============================================================

-- 1. Seed 5 Default Factions (shared across Official & DIY)
insert into public.factions (slug, name, name_zh, color_hex, sort_order, is_default)
values
  ('wei', 'Ngụy', '魏', '#2563eb', 1, true),
  ('shu', 'Thục', '蜀', '#dc2626', 2, true),
  ('wu',  'Ngô',  '吴', '#16a34a', 3, true),
  ('qun', 'Quần', '群', '#64748b', 4, true),
  ('jin', 'Tấn',  '晋', '#9333ea', 5, true)
on conflict (slug) do update set
  name = excluded.name,
  name_zh = excluded.name_zh,
  color_hex = excluded.color_hex,
  sort_order = excluded.sort_order;

-- 2. Seed Official Packs & Default DIY Packs
insert into public.packs (slug, name, code_prefix, is_diy, game_mode, description, sort_order)
values
  -- Official Packs
  ('tieu-chuan', 'Tiêu Chuẩn', 'STD', false, 'standard', 'Bộ tướng cơ bản kinh điển của Tam Quốc Sát.', 1),
  ('gioi-han-dot-pha', 'Giới Hạn Đột Phá', 'EX', false, 'standard', 'Phiên bản nâng cấp cân bằng kỹ năng của bộ Tiêu Chuẩn.', 2),
  ('quoc-chien-chuan', 'Quốc Chiến – Tiêu Chuẩn', 'GZ', false, 'guozhan', 'Bộ tướng gốc của chế độ Quốc Chiến.', 3),
  ('tran', 'Trận', 'TRẬN', false, 'guozhan', 'Bản mở rộng Quân Hình – Trận (Quốc Chiến), giới thiệu Trận Pháp Kỹ.', 4),
  ('the', 'Thế', 'THẾ', false, 'guozhan', 'Bản mở rộng Quân Hình – Thế (Quốc Chiến), giới thiệu song thế lực Dã Tâm Gia.', 5),
  ('quyen', 'Quyền', 'QUYỀN', false, 'guozhan', 'Bản mở rộng Quân Hình – Quyền (Quốc Chiến).', 6),
  ('bien', 'Biến', 'BIẾN', false, 'guozhan', 'Bản mở rộng Quân Hình – Biến (Quốc Chiến).', 7),
  ('tung-hoanh', 'Tung Hoành', 'TH', false, 'guozhan', 'Bản mở rộng Tung Hoành Bại Hoại (Quốc Chiến).', 8),
  ('tam-phan-quy-tan', 'Tam Phân Quy Tấn', 'JIN', false, 'standard', 'Bản mở rộng giới thiệu thế lực Tấn.', 9),
  -- DIY Packs (also belong to Vương Triều = standard or Quốc Chiến = guozhan)
  ('diy-cong-dong', 'DIY Cộng Đồng', 'DIY', true, 'standard', 'Các tướng tự thiết kế theo thể thức Vương Triều.', 101),
  ('diy-quoc-chien', 'DIY Quốc Chiến', 'DIY-GZ', true, 'guozhan', 'Các tướng tự chế dành riêng cho thể thức Quốc Chiến.', 102)
on conflict (slug) do nothing;

-- 3. Seed Sample Cards (including Variants of Tào Tháo for Compare demo, Quốc Chiến dual-faction, Tấn, & DIY)
do $$
declare
  f_wei uuid; f_shu uuid; f_wu uuid; f_qun uuid; f_jin uuid;
  p_std uuid; p_ex uuid; p_tran uuid; p_the uuid; p_jin uuid; p_diy uuid;
begin
  select id into f_wei from public.factions where slug = 'wei';
  select id into f_shu from public.factions where slug = 'shu';
  select id into f_wu  from public.factions where slug = 'wu';
  select id into f_qun from public.factions where slug = 'qun';
  select id into f_jin from public.factions where slug = 'jin';

  select id into p_std  from public.packs where slug = 'tieu-chuan';
  select id into p_ex   from public.packs where slug = 'gioi-han-dot-pha';
  select id into p_tran from public.packs where slug = 'tran';
  select id into p_the  from public.packs where slug = 'the';
  select id into p_jin  from public.packs where slug = 'tam-phan-quy-tan';
  select id into p_diy  from public.packs where slug = 'diy-cong-dong';

  -- Tào Tháo (Tiêu Chuẩn)
  insert into public.cards (
    slug, card_type, is_diy, name, name_normalized, name_zh, title, title_zh,
    faction_id, pack_id, card_code, pack_number, hp, gender, skills, faq_notes
  ) values (
    'tao-thao-tieu-chuan', 'general', false, 'Tào Tháo', 'tao thao', '曹操', 'Ngụy Vũ Đế', '魏武帝',
    f_wei, p_std, 'WEI 001', '1', 4.0, 'male',
    '[
      {"id":"s1","name":"Gian Hùng","name_zh":"奸雄","tags":["Bị Động"],"description":"Sau khi bạn nhận sát thương, bạn có thể thu lấy lá bài đã gây sát thương cho bạn."},
      {"id":"s2","name":"Hộ Giá","name_zh":"护驾","tags":["Chủ Công Kỹ"],"description":"Khi bạn cần sử dụng hoặc đánh ra [Thiểm], bạn có thể lệnh cho các nhân vật thế lực Ngụy khác lần lượt lựa chọn có đánh ra một lá [Thiểm] (xem như do bạn sử dụng hoặc đánh ra) hay không."}
    ]'::jsonb,
    'Nếu sát thương không có lá bài thực thể (vd: sát thương từ kỹ năng Lôi Kích), không thể phát động Gian Hùng.'
  ) on conflict (slug) do nothing;

  -- Tào Tháo (Giới Hạn Đột Phá - Variant 2!)
  insert into public.cards (
    slug, card_type, is_diy, name, name_normalized, name_zh, title, title_zh,
    faction_id, pack_id, card_code, pack_number, hp, gender, skills, faq_notes
  ) values (
    'tao-thao-gioi-han-dot-pha', 'general', false, 'Tào Tháo', 'tao thao', '曹操', 'Ngụy Vũ Đế', '魏武帝',
    f_wei, p_ex, 'EX-WEI 001', '1', 4.0, 'male',
    '[
      {"id":"s1","name":"Gian Hùng","name_zh":"奸雄","tags":["Bị Động"],"description":"Sau khi bạn nhận sát thương, bạn có thể thu lấy lá bài đã gây sát thương cho bạn và rút 1 lá bài."},
      {"id":"s2","name":"Hộ Giá","name_zh":"护驾","tags":["Chủ Công Kỹ"],"description":"Khi bạn cần sử dụng hoặc đánh ra [Thiểm], bạn có thể lệnh cho các nhân vật thế lực Ngụy khác lần lượt lựa chọn có đánh ra một lá [Thiểm] hay không."}
    ]'::jsonb,
    'Bản Giới Hạn Đột Phá bổ sung hiệu ứng rút thêm 1 lá bài cho kỹ năng Gian Hùng, giúp giữ nhịp ngay cả khi dính sát thương không có bài.'
  ) on conflict (slug) do nothing;

  -- Tào Hồng (Trận - Quốc Chiến)
  insert into public.cards (
    slug, card_type, is_diy, name, name_normalized, name_zh, title, title_zh,
    faction_id, pack_id, card_code, pack_number, hp, gender, companion, skills, faq_notes
  ) values (
    'tao-hong-tran', 'general', false, 'Tào Hồng', 'tao hong', '曹洪', 'Phúc Tướng Quân', '福禄将军',
    f_wei, p_tran, 'TRẬN-01', '1', 2.0, 'male', 'Tào Nhân',
    '[
      {"id":"s1","name":"Hộ Viện","name_zh":"护援","tags":["Quốc Chiến"],"description":"Giai đoạn kết thúc, bạn có thể đặt một lá trang bị trên tay vào vùng trang bị của một nhân vật, sau đó bạn có thể bỏ một lá bài trên bàn của nhân vật cách người đó cự ly 1."},
      {"id":"s2","name":"Hạc Dực","name_zh":"鹤翼","tags":["Trận Pháp Kỹ","Quốc Chiến"],"description":"Trận Pháp Kỹ: Các nhân vật đồng minh trong cùng đội ngũ với bạn xem như sở hữu kỹ năng [Phi Ảnh]."}
    ]'::jsonb,
    'Châu Liên với Tào Nhân trong chế độ Quốc Chiến.'
  ) on conflict (slug) do nothing;

  -- Lưu Bị (Thế - Song thế lực demo: Thục / Quần ví dụ hoặc Khương Duy / Tả Từ)
  -- Đổng Trác / Lý Thôi hoặc Tôn Sách (Thế - Quốc Chiến)
  insert into public.cards (
    slug, card_type, is_diy, name, name_normalized, name_zh, title, title_zh,
    faction_id, secondary_faction_id, pack_id, card_code, pack_number, hp, gender, companion, skills, faq_notes
  ) values (
    'luu-ba-the-song-the-luc', 'general', false, 'Tôn Sách', 'ton sach', '孙策', 'Giang Đông Tiểu Bá Vương', '江东的小霸王',
    f_wu, null, p_the, 'THẾ-03', '3', 2.0, 'male', 'Chu Du, Đại Kiều',
    '[
      {"id":"s1","name":"Kích Ngang","name_zh":"激昂","tags":["Quốc Chiến"],"description":"Khi bạn sử dụng [Quyết Đấu] hoặc [Sát] đỏ chỉ định mục tiêu, hoặc trở thành mục tiêu của [Quyết Đấu] hoặc [Sát] đỏ, bạn có thể rút 1 lá bài."},
      {"id":"s2","name":"Ưng Dương","name_zh":"鹰扬","tags":["Quốc Chiến"],"description":"Khi điểm số bài đấu điểm của bạn được lật ra, bạn có thể tăng hoặc giảm điểm số đó đi 3 điểm."},
      {"id":"s3","name":"Hồn Tư","name_zh":"魂姿","tags":["Phó Tướng Kỹ","Hạn Định Kỹ"],"description":"Giai đoạn chuẩn bị, nếu bạn là Phó tướng và máu hiện tại bằng 1, bạn có thể giảm 1 giới hạn máu để nhận kỹ năng [Anh Tư] và [Anh Hồn]."}
    ]'::jsonb,
    'Châu Liên với Chu Du hoặc Đại Kiều.'
  ) on conflict (slug) do nothing;

  -- Tư Mã Ý (Tấn)
  insert into public.cards (
    slug, card_type, is_diy, name, name_normalized, name_zh, title, title_zh,
    faction_id, pack_id, card_code, pack_number, hp, gender, skills, faq_notes
  ) values (
    'tu-ma-y-tan', 'general', false, 'Tư Mã Ý', 'tu ma y', '司马懿', 'Tuyên Hoàng Đế', '宣皇帝',
    f_jin, p_jin, 'JIN 001', '1', 3.0, 'male',
    '[
      {"id":"s1","name":"Ưng Thị","name_zh":"鹰视","tags":["Tỏa Định Kỹ"],"description":"X là số máu đã mất của bạn. Bạn luôn có thể xem X lá trên cùng chồng bài rút."},
      {"id":"s2","name":"Xuẩn Động","name_zh":"蠢动","tags":["Chủ Động"],"description":"Giai đoạn ra bài mỗi lượt một lần, bạn có thể chọn một nhân vật khác, người đó chọn một: rút 1 lá bài rồi đưa bạn 2 lá, hoặc mất 1 máu."}
    ]'::jsonb,
    'Phiên bản thuộc thế lực Tấn trong bản mở rộng Tam Phân Quy Tấn.'
  ) on conflict (slug) do nothing;

  -- Quan Vũ (Thục - Tiêu Chuẩn)
  insert into public.cards (
    slug, card_type, is_diy, name, name_normalized, name_zh, title, title_zh,
    faction_id, pack_id, card_code, pack_number, hp, gender, skills, faq_notes
  ) values (
    'quan-vu-tieu-chuan', 'general', false, 'Quan Vũ', 'quan vu', '关羽', 'Mỹ Nhiêm Công', '美髯公',
    f_shu, p_std, 'SHU 002', '2', 4.0, 'male',
    '[
      {"id":"s1","name":"Vũ Thánh","name_zh":"武圣","tags":["Chuyển Hoán Kỹ"],"description":"Bạn có thể xem một lá bài đỏ như [Sát] để sử dụng hoặc đánh ra."}
    ]'::jsonb,
    'Có thể sử dụng cả bài trang bị màu đỏ trên bàn làm [Sát].'
  ) on conflict (slug) do nothing;

  -- Tào Tháo (DIY Variant!)
  insert into public.cards (
    slug, card_type, is_diy, name, name_normalized, name_zh, title, title_zh,
    faction_id, pack_id, card_code, pack_number, hp, gender, skills, faq_notes
  ) values (
    'tao-thao-diy-cong-dong', 'general', true, 'Tào Tháo', 'tao thao', '曹操', 'Loạn Thế Gian Hùng (DIY)', '乱世奸雄',
    f_wei, p_diy, 'DIY-WEI 01', '1', 4.0, 'male',
    '[
      {"id":"s1","name":"Bá Nghiệp","name_zh":"霸业","tags":["Tỏa Định Kỹ","DIY"],"description":"Sau khi bạn nhận sát thương, bạn rút 1 lá bài và có thể thu lấy lá bài gây sát thương; nếu lá đó là Cẩm Nang, bạn hồi 1 máu."},
      {"id":"s2","name":"Cầu Hiền","name_zh":"求贤","tags":["Hạn Định Kỹ","DIY"],"description":"Giai đoạn ra bài, bạn có thể bỏ 2 lá bài khác chất để chiêu mộ 1 đồng minh cùng thế lực rút 3 lá bài."}
    ]'::jsonb,
    'Phiên bản DIY cộng đồng dùng để thử nghiệm cân bằng và so sánh trực tiếp với bản Tiêu Chuẩn / Giới Hạn.'
  ) on conflict (slug) do nothing;
end $$;
