-- ============================================================
-- Migration 007: Skill Taxonomy Tooltip Descriptions
-- Run this in Supabase SQL Editor
-- ============================================================

alter table public.skill_taxonomy
  add column if not exists description text;

-- Seed concise standard Vietnamese Sanguosha rule explanations
-- (Only fills empty descriptions so any custom Admin edits are preserved!)
insert into public.skill_taxonomy (kind, name, color_hex, description, sort_order)
values
  ('tag', 'Chủ Động', null, 'Kỹ năng người chơi có thể chủ động lựa chọn phát động khi thỏa điều kiện (thường vào giai đoạn ra bài hoặc thời điểm kích hoạt).', 1),
  ('tag', 'Bị Động', null, 'Kỹ năng tự động kích hoạt theo điều kiện sự kiện xảy ra trong ván đấu mà không cần chủ động bấm trong giai đoạn ra bài.', 2),
  ('tag', 'Tỏa Định Kỹ', '#5b8def', 'Kỹ năng bắt buộc phát động mỗi khi thỏa mãn điều kiện, người chơi không thể từ chối và hiệu quả luôn có hiệu lực.', 3),
  ('tag', 'Hạn Định Kỹ', '#3b9eff', 'Kỹ năng phát động tối đa 1 lần trong suốt cả trò chơi.', 4),
  ('tag', 'Giác Tỉnh Kỹ', '#a855f7', 'Kỹ năng bắt buộc phát động và chỉ kích hoạt 1 lần duy nhất trong ván đấu khi thỏa điều kiện, thường giúp nhận thêm kỹ năng mới hoặc thay đổi giới hạn sinh lực.', 5),
  ('tag', 'Ẩn Nặc Kỹ', '#c084fc', 'Người có kỹ năng này sẽ ÚP MẶT TƯỚNG, giới tính là Nam, không có sinh lực, khi thay đổi sinh lực, họ chặn hiệu ứng này và đăng tràng (hoặc đầu lượt của họ, họ đăng tràng).', 6),
  ('tag', 'Thế Lực Kỹ', '#f59e0b', 'Kỹ năng của 1 thế lực tương ứng.', 7),
  ('tag', 'Quân Chủ Kỹ', '#f59e0b', 'Kỹ năng đặc thù của Quân Chủ (Quốc Chiến).', 8),
  ('tag', 'Chủ Công Kỹ', '#f59e0b', 'Kỹ năng đặc thù của Chủ Công (Vương Triều).', 9),
  ('tag', 'Chuyển Hoán Kỹ', '#84cc16', 'Kỹ năng có 2 trạng thái Âm / Dương; mỗi khi phát động xong sẽ tự động chuyển sang trạng thái còn lại.', 10),
  ('tag', 'Sứ Mệnh Kỹ', '#5b8def', 'Kỹ năng đặt ra một mục tiêu hoàn thành (Thành Công) hoặc thất bại (Thất Bại) trong ván đấu để nhận thưởng hoặc chịu hiệu ứng tương ứng.', 11),
  ('tag', 'Trận Pháp Kỹ', '#a855f7', 'Kỹ năng chỉ có hiệu lực khi số người chơi còn sống từ 4 trở lên, tương tác với các người chơi cùng Đội Hình hoặc cùng Vây Công.', 12),
  ('tag', 'Vận Luật Kỹ', '#38bdf8', 'Kỹ năng chuyển đổi qua lại giữa hai nhịp điệu Bình / Trắc theo quy luật riêng để tạo hiệu ứng khác nhau.', 13),
  ('tag', 'Súc Lực Kỹ', '#22c55e', 'Kỹ năng tích lũy điểm/dấu hiệu qua các hành động rồi giải phóng để kích hoạt hiệu quả mạnh hơn.', 14),
  ('tag', 'Dã Tâm Kỹ', '#c084fc', 'Kỹ năng đặc thù dành cho thế lực Dã Tâm Gia trong Quốc Chiến.', 15),
  ('tag', 'Chủ Tướng Kỹ', '#60a5fa', 'Kỹ năng chỉ có hiệu lực khi lá tướng này được đặt ở vị trí Chủ Tướng.', 16),
  ('tag', 'Phó Tướng Kỹ', '#3b9eff', 'Kỹ năng chỉ có hiệu lực khi lá tướng này được đặt ở vị trí Phó Tướng.', 17),
  ('tag', 'Hoành Trí', '#6c9bd2', 'Hiệu ứng đặc biệt cho phép rút bài hoặc xử lý bài theo cơ chế Hoành Trí trên lá tướng.', 18),
  ('tag', 'Diễn Sinh Kỹ', '#171717', 'Kỹ năng thêm (衍生技 — nền đen chữ vàng), không phải kỹ năng gốc trực tiếp mà được sinh ra hoặc cấp thêm thông qua hiệu ứng của kỹ năng khác.', 19),
  ('tag', 'Quốc Chiến', null, 'Kỹ năng hoặc phiên bản hiệu ứng thiết kế riêng cho thể thức Quốc Chiến (2 tướng).', 20),
  ('tag', 'DIY', '#d97706', 'Kỹ năng do cộng đồng tự sáng tạo (Custom / DIY).', 20),

  ('frequency', 'Giai đoạn ra bài 1 lần', '#10b981', 'Chỉ được phát động tối đa 1 lần trong mỗi giai đoạn ra bài của lượt đó.', 1),
  ('frequency', 'Mỗi lượt 1 lần', '#10b981', 'Chỉ được phát động tối đa 1 lần trong suốt 1 lượt của một người chơi (tính từ đầu lượt đến cuối lượt đó).', 2),
  ('frequency', 'Mỗi lượt 1 hạng mục 1 lần', '#10b981', 'Trong mỗi lượt, từng hạng mục lựa chọn của kỹ năng chỉ được chọn phát động tối đa 1 lần.', 3),
  ('frequency', 'Mỗi vòng chơi 1 lần', '#10b981', 'Chỉ được phát động tối đa 1 lần trong cả 1 vòng chơi (tính từ lượt người chơi đầu tiên đến hết lượt người chơi cuối cùng trong vòng).', 4),
  ('frequency', 'Mỗi người chơi 1 lần', '#10b981', 'Mỗi người chơi chỉ có thể là đối tượng hoặc hưởng hiệu ứng của kỹ năng này tối đa 1 lần trong khung thời gian quy định.', 5),
  ('frequency', 'Mỗi giai đoạn 1 lần', '#10b981', 'Chỉ được phát động tối đa 1 lần trong mỗi giai đoạn (Chuẩn bị, Phán xét, Rút bài, Ra bài, Bỏ bài, Kết thúc).', 6),
  ('frequency', 'Mỗi trò chơi 2 lần', '#10b981', 'Chỉ được phát động duy nhất 2 lần trong toàn bộ trò chơi.', 7),
  ('frequency', 'Mỗi lượt 2 lần', '#10b981', 'Được phép phát động tối đa 2 lần trong cùng 1 lượt.', 8)
on conflict (kind, name)
do update set
  description = coalesce(nullif(public.skill_taxonomy.description, ''), excluded.description);
