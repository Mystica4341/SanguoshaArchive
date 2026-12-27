/**
 * Vietnamese Sanguosha (Tam Quốc Sát) general name catalog & calligraphy-aware OCR resolver.
 *
 * Why this exists:
 * Sanguosha card names use a heavily stylized Vietnamese brush-calligraphy font where uppercase
 * letters (H, K, Đ, M, N, B, S, V) are frequently misread by printed-text OCR (e.g.
 * "Tào Hồng" -> "Tào đồng", "Đặng Ngải" -> "2ặng Hạái", "Bành Dạng" -> "Dành Dạng",
 * "Mạnh Đạt" -> "Thạnh Đại", "Văn Khâm" -> "tu Vhâm", "Sĩ Nhiếp" -> "gi Nhiếp").
 *
 * This resolver combines:
 *  1. Word-count matching (2-word vs 3-word names like "Hà Thái Hậu", "Gia Cát Lượng")
 *  2. Calligraphy-aware character distance (low penalty for known brush-font confusions)
 *  3. Optional faction tie-breaker (from the card's footer code e.g. G.WEI / G.SHU&QUN)
 *  4. Strict confidence threshold so custom DIY generals are NEVER wrongly overwritten.
 */

export interface KnownGeneralEntry {
  name: string;
  factions: string[]; // slug(s): wei, shu, wu, qun, jin
}

export const KNOWN_SANGUOSHA_GENERALS: KnownGeneralEntry[] = [
  // ===================== NGỤY (WEI) =====================
  { name: "Tào Tháo", factions: ["wei"] },
  { name: "Tư Mã Ý", factions: ["wei", "jin"] },
  { name: "Hạ Hầu Đôn", factions: ["wei"] },
  { name: "Trương Liêu", factions: ["wei"] },
  { name: "Hứa Chử", factions: ["wei"] },
  { name: "Quách Gia", factions: ["wei"] },
  { name: "Chân Cơ", factions: ["wei"] },
  { name: "Hạ Hầu Uyên", factions: ["wei"] },
  { name: "Tào Nhân", factions: ["wei"] },
  { name: "Điển Vi", factions: ["wei"] },
  { name: "Tuân Úc", factions: ["wei"] },
  { name: "Tào Phi", factions: ["wei"] },
  { name: "Trương Cáp", factions: ["wei"] },
  { name: "Đặng Ngải", factions: ["wei"] },
  { name: "Từ Hoảng", factions: ["wei"] },
  { name: "Tào Hồng", factions: ["wei"] },
  { name: "Tào Thực", factions: ["wei"] },
  { name: "Tào Chương", factions: ["wei"] },
  { name: "Tào Xung", factions: ["wei"] },
  { name: "Tào Chân", factions: ["wei"] },
  { name: "Tào Hưu", factions: ["wei"] },
  { name: "Tào Duệ", factions: ["wei"] },
  { name: "Tào Tiết", factions: ["wei"] },
  { name: "Tào Mao", factions: ["wei"] },
  { name: "Tào Thuần", factions: ["wei"] },
  { name: "Tào Tuấn", factions: ["wei"] },
  { name: "Tào Sảng", factions: ["wei"] },
  { name: "Tào Phương", factions: ["wei"] },
  { name: "Vu Cấm", factions: ["wei"] },
  { name: "Nhạc Tiến", factions: ["wei"] },
  { name: "Lý Điển", factions: ["wei"] },
  { name: "Giả Hủ", factions: ["wei", "qun"] },
  { name: "Tuân Du", factions: ["wei"] },
  { name: "Trình Dục", factions: ["wei"] },
  { name: "Quách Hoài", factions: ["wei"] },
  { name: "Chung Hội", factions: ["wei"] },
  { name: "Chung Do", factions: ["wei"] },
  { name: "Vương Dị", factions: ["wei"] },
  { name: "Mãn Sủng", factions: ["wei"] },
  { name: "Trần Quần", factions: ["wei"] },
  { name: "Trần Thái", factions: ["wei"] },
  { name: "Bàng Đức", factions: ["wei", "qun"] },
  { name: "Thôi Diễm", factions: ["wei"] },
  { name: "Mao Giới", factions: ["wei"] },
  { name: "Thôi Diễm & Mao Giới", factions: ["wei"] },
  { name: "Hí Chí Tài", factions: ["wei"] },
  { name: "Tàng Bá", factions: ["wei"] },
  { name: "Lý Thông", factions: ["wei"] },
  { name: "Dương Tu", factions: ["wei"] },
  { name: "Hạ Hầu Bá", factions: ["wei", "shu"] },
  { name: "Hạ Hầu Huyền", factions: ["wei"] },
  { name: "Hạ Hầu Thượng", factions: ["wei"] },
  { name: "Hạ Hầu Mậu", factions: ["wei"] },
  { name: "Văn Sính", factions: ["wei"] },
  { name: "Văn Ương", factions: ["wei", "wu", "jin"] },
  { name: "Văn Khâm", factions: ["wei", "wu"] },
  { name: "Vô Khâu Kiệm", factions: ["wei"] },
  { name: "Gia Cát Đản", factions: ["wei"] },
  { name: "Lưu Diệp", factions: ["wei"] },
  { name: "Lưu Phức", factions: ["wei"] },
  { name: "Vương Cơ", factions: ["wei"] },
  { name: "Vương Lãng", factions: ["wei"] },
  { name: "Vương Song", factions: ["wei"] },
  { name: "Vương Túc", factions: ["wei"] },
  { name: "Hác Chiêu", factions: ["wei"] },
  { name: "Biện Phu Nhân", factions: ["wei"] },
  { name: "Tân Hiến Anh", factions: ["wei", "jin"] },
  { name: "Quách Hoàng Hậu", factions: ["wei"] },
  { name: "Quách Chiếu", factions: ["wei"] },
  { name: "Tư Mã Lãng", factions: ["wei"] },
  { name: "Tư Mã Chiêu", factions: ["wei", "jin"] },
  { name: "Tư Mã Sư", factions: ["wei", "jin"] },
  { name: "Trương Xuân Hoa", factions: ["wei", "jin"] },
  { name: "Đỗ Kì", factions: ["wei"] },
  { name: "Từ Chất", factions: ["wei"] },
  { name: "Từ Tuyên", factions: ["wei"] },
  { name: "Lữ Kiền", factions: ["wei"] },
  { name: "Tang Bá", factions: ["wei"] },
  { name: "Mạnh Đạt", factions: ["wei", "shu"] },
  { name: "Hứa Du", factions: ["wei", "qun"] },
  { name: "Tần Lãng", factions: ["wei"] },
  { name: "Tưởng Tế", factions: ["wei"] },
  { name: "Đổng Chiêu", factions: ["wei"] },
  { name: "Hoa Hâm", factions: ["wei"] },
  { name: "Điền Trù", factions: ["wei"] },
  { name: "Trương Tế", factions: ["wei", "qun"] },
  { name: "Ngưu Kim", factions: ["wei"] },
  { name: "Tào Ngang", factions: ["wei"] },
  { name: "Bào Tam Nương", factions: ["shu"] },
  { name: "Thái Văn Cơ", factions: ["qun", "wei"] },

  // ===================== THỤC (SHU) =====================
  { name: "Lưu Bị", factions: ["shu"] },
  { name: "Quan Vũ", factions: ["shu"] },
  { name: "Trương Phi", factions: ["shu"] },
  { name: "Gia Cát Lượng", factions: ["shu"] },
  { name: "Triệu Vân", factions: ["shu"] },
  { name: "Mã Siêu", factions: ["shu"] },
  { name: "Hoàng Nguyệt Anh", factions: ["shu"] },
  { name: "Hoàng Trung", factions: ["shu"] },
  { name: "Ngụy Diên", factions: ["shu"] },
  { name: "Bàng Thống", factions: ["shu"] },
  { name: "Ngọa Long Gia Cát Lượng", factions: ["shu"] },
  { name: "Khương Duy", factions: ["shu"] },
  { name: "Lưu Thiện", factions: ["shu"] },
  { name: "Mạnh Hoạch", factions: ["shu"] },
  { name: "Chúc Dung", factions: ["shu"] },
  { name: "Cam Phu Nhân", factions: ["shu"] },
  { name: "My Phu Nhân", factions: ["shu"] },
  { name: "My Trúc", factions: ["shu"] },
  { name: "Mã Tốc", factions: ["shu"] },
  { name: "Mã Đại", factions: ["shu"] },
  { name: "Mã Vân Lục", factions: ["shu"] },
  { name: "Mã Lương", factions: ["shu"] },
  { name: "Pháp Chính", factions: ["shu"] },
  { name: "Từ Thứ", factions: ["shu", "wei"] },
  { name: "Quan Bình", factions: ["shu"] },
  { name: "Quan Hưng", factions: ["shu"] },
  { name: "Trương Bào", factions: ["shu"] },
  { name: "Quan Hưng & Trương Bào", factions: ["shu"] },
  { name: "Quan Ngân Bình", factions: ["shu"] },
  { name: "Quan Sách", factions: ["shu"] },
  { name: "Trương Tinh Thái", factions: ["shu"] },
  { name: "Trương Nghi", factions: ["shu"] },
  { name: "Trương Dực", factions: ["shu"] },
  { name: "Trương Tùng", factions: ["shu"] },
  { name: "Liêu Hóa", factions: ["shu"] },
  { name: "Chu Thương", factions: ["shu"] },
  { name: "Giản Ung", factions: ["shu"] },
  { name: "Tôn Càn", factions: ["shu"] },
  { name: "Lưu Phong", factions: ["shu"] },
  { name: "Lưu Kham", factions: ["shu"] },
  { name: "Tưởng Uyển", factions: ["shu"] },
  { name: "Phí Y", factions: ["shu"] },
  { name: "Tưởng Uyển & Phí Y", factions: ["shu"] },
  { name: "Sa Ma Kha", factions: ["shu"] },
  { name: "Ngô Ý", factions: ["shu"] },
  { name: "Ngô Hiện", factions: ["shu"] },
  { name: "Vương Bình", factions: ["shu"] },
  { name: "Nghiêm Nhan", factions: ["shu"] },
  { name: "Lý Nghiêm", factions: ["shu"] },
  { name: "Hoàng Quyền", factions: ["shu", "wei"] },
  { name: "Hạ Hầu Thị", factions: ["shu"] },
  { name: "Trần Đáo", factions: ["shu"] },
  { name: "Đổng Doãn", factions: ["shu"] },
  { name: "Gia Cát Chiêm", factions: ["shu"] },
  { name: "Gia Cát Quả", factions: ["shu"] },
  { name: "Dương Nghi", factions: ["shu"] },
  { name: "Tần Mật", factions: ["shu"] },
  { name: "Hứa Tĩnh", factions: ["shu"] },
  { name: "Bành Dạng", factions: ["shu", "qun"] },
  { name: "Tông Dự", factions: ["shu"] },
  { name: "Đặng Chi", factions: ["shu"] },
  { name: "Hướng Lãng", factions: ["shu"] },
  { name: "Hướng Sủng", factions: ["shu"] },
  { name: "Hoắc Tuấn", factions: ["shu"] },
  { name: "Triệu Thống & Triệu Quảng", factions: ["shu"] },
  { name: "My Phương & Phó Sĩ Nhân", factions: ["shu", "wu"] },
  { name: "Lý Khôi", factions: ["shu"] },

  // ===================== NGÔ (WU) =====================
  { name: "Tôn Quyền", factions: ["wu"] },
  { name: "Cam Ninh", factions: ["wu", "qun"] },
  { name: "Lữ Mông", factions: ["wu"] },
  { name: "Hoàng Cái", factions: ["wu"] },
  { name: "Chu Du", factions: ["wu"] },
  { name: "Đại Kiều", factions: ["wu"] },
  { name: "Lục Tốn", factions: ["wu"] },
  { name: "Tôn Thượng Hương", factions: ["wu", "shu"] },
  { name: "Tôn Kiên", factions: ["wu", "qun"] },
  { name: "Tôn Sách", factions: ["wu"] },
  { name: "Tiểu Kiều", factions: ["wu"] },
  { name: "Chu Thái", factions: ["wu"] },
  { name: "Thái Sử Từ", factions: ["wu"] },
  { name: "Lỗ Túc", factions: ["wu"] },
  { name: "Trương Chiêu", factions: ["wu"] },
  { name: "Trương Hoành", factions: ["wu"] },
  { name: "Trương Chiêu & Trương Hoành", factions: ["wu"] },
  { name: "Ngô Quốc Thái", factions: ["wu"] },
  { name: "Từ Thịnh", factions: ["wu"] },
  { name: "Lăng Thống", factions: ["wu"] },
  { name: "Đinh Phụng", factions: ["wu"] },
  { name: "Hàn Đương", factions: ["wu"] },
  { name: "Trình Phổ", factions: ["wu"] },
  { name: "Bộ Luyện Sư", factions: ["wu"] },
  { name: "Ngu Phiên", factions: ["wu"] },
  { name: "Chu Nhiên", factions: ["wu"] },
  { name: "Phan Chương", factions: ["wu"] },
  { name: "Mã Trung", factions: ["wu"] },
  { name: "Phan Chương & Mã Trung", factions: ["wu"] },
  { name: "Tôn Lỗ Ban", factions: ["wu"] },
  { name: "Tôn Lỗ Dục", factions: ["wu"] },
  { name: "Tôn Đăng", factions: ["wu"] },
  { name: "Tôn Hạo", factions: ["wu"] },
  { name: "Tôn Hưu", factions: ["wu"] },
  { name: "Tôn Lượng", factions: ["wu"] },
  { name: "Tôn Lâm", factions: ["wu"] },
  { name: "Tôn Hàn Hoa", factions: ["wu"] },
  { name: "Gia Cát Cẩn", factions: ["wu"] },
  { name: "Gia Cát Khác", factions: ["wu"] },
  { name: "Lục Kháng", factions: ["wu"] },
  { name: "Lục Tích", factions: ["wu"] },
  { name: "Lục Úc Sinh", factions: ["wu"] },
  { name: "Cố Ung", factions: ["wu"] },
  { name: "Chu Trị", factions: ["wu"] },
  { name: "Chu Hoàn", factions: ["wu"] },
  { name: "Chu Phương", factions: ["wu"] },
  { name: "Lữ Đại", factions: ["wu"] },
  { name: "Lữ Phạm", factions: ["wu"] },
  { name: "Tưởng Khâm", factions: ["wu"] },
  { name: "Trần Vũ", factions: ["wu"] },
  { name: "Đổng Tập", factions: ["wu"] },
  { name: "Trần Vũ & Đổng Tập", factions: ["wu"] },
  { name: "Từ Thị", factions: ["wu"] },
  { name: "Hạ Tề", factions: ["wu"] },
  { name: "Toàn Tông", factions: ["wu"] },
  { name: "Bộc Dương Hưng", factions: ["wu"] },
  { name: "Lưu Tán", factions: ["wu"] },
  { name: "Lưu Diêu", factions: ["wu", "qun"] },
  { name: "Phan Tuấn", factions: ["wu", "shu"] },
  { name: "Lạc Thống", factions: ["wu"] },
  { name: "Đằng Dận", factions: ["wu"] },
  { name: "Đằng Phương Lan", factions: ["wu", "jin"] },
  { name: "Ngô Cảnh", factions: ["wu"] },
  { name: "Tạ Phu Nhân", factions: ["wu"] },
  { name: "Viên Phu Nhân", factions: ["wu"] },
  { name: "Sầm Hôn", factions: ["wu"] },
  { name: "Hám Trạch", factions: ["wu"] },
  { name: "Tiết Tống", factions: ["wu"] },
  { name: "Trương Ôn", factions: ["wu"] },

  // ===================== QUẦN (QUN) =====================
  { name: "Hoa Đà", factions: ["qun"] },
  { name: "Lữ Bố", factions: ["qun"] },
  { name: "Điêu Thuyền", factions: ["qun"] },
  { name: "Trương Giác", factions: ["qun"] },
  { name: "Vu Cát", factions: ["qun"] },
  { name: "Viên Thiệu", factions: ["qun"] },
  { name: "Nhan Lương", factions: ["qun"] },
  { name: "Văn Xú", factions: ["qun"] },
  { name: "Nhan Lương & Văn Xú", factions: ["qun"] },
  { name: "Đổng Trác", factions: ["qun"] },
  { name: "Viên Thuật", factions: ["qun"] },
  { name: "Tả Từ", factions: ["qun"] },
  { name: "Lưu Biểu", factions: ["qun"] },
  { name: "Công Tôn Toản", factions: ["qun"] },
  { name: "Khổng Dung", factions: ["qun"] },
  { name: "Kỷ Linh", factions: ["qun"] },
  { name: "Điền Phong", factions: ["qun"] },
  { name: "Phan Phượng", factions: ["qun"] },
  { name: "Phan Phụng", factions: ["qun"] },
  { name: "Trâu Thị", factions: ["qun"] },
  { name: "Trương Nhiệm", factions: ["qun"] },
  { name: "Mã Đằng", factions: ["qun"] },
  { name: "Mã Hưu & Mã Thiết", factions: ["qun", "shu"] },
  { name: "Hòa Hợp", factions: ["qun"] },
  { name: "Hà Thái Hậu", factions: ["qun"] },
  { name: "Hà Tiến", factions: ["qun"] },
  { name: "Trần Cung", factions: ["qun"] },
  { name: "Cao Thuận", factions: ["qun"] },
  { name: "Lý Nho", factions: ["qun"] },
  { name: "Phục Hoàng Hậu", factions: ["qun"] },
  { name: "Lưu Hiệp", factions: ["qun"] },
  { name: "Lưu Ngu", factions: ["qun"] },
  { name: "Lưu Yên", factions: ["qun"] },
  { name: "Lưu Chương", factions: ["qun"] },
  { name: "Hoa Hùng", factions: ["qun"] },
  { name: "Trương Lỗ", factions: ["qun"] },
  { name: "Trương Bảo", factions: ["qun"] },
  { name: "Trương Lương", factions: ["qun"] },
  { name: "Trương Tú", factions: ["qun"] },
  { name: "Trương Ninh", factions: ["qun"] },
  { name: "Lữ Linh Khởi", factions: ["qun"] },
  { name: "Đổng Bạch", factions: ["qun"] },
  { name: "Thái Ung", factions: ["qun"] },
  { name: "Thái Phu Nhân", factions: ["qun"] },
  { name: "Hoàng Tổ", factions: ["qun"] },
  { name: "Hứa Thiệu", factions: ["qun"] },
  { name: "Nam Hoa Lão Tiên", factions: ["qun"] },
  { name: "Thủy Kính", factions: ["qun"] },
  { name: "Tư Mã Huy", factions: ["qun"] },
  { name: "Bàng Đức Công", factions: ["qun"] },
  { name: "Sĩ Nhiếp", factions: ["qun", "wu"] },
  { name: "Đào Khiêm", factions: ["qun"] },
  { name: "Lưu Biện", factions: ["qun"] },
  { name: "Đường Cơ", factions: ["qun"] },
  { name: "Hoàng Phủ Tung", factions: ["qun"] },
  { name: "Chu Tuấn", factions: ["qun"] },
  { name: "Lư Thực", factions: ["qun"] },
  { name: "Vương Doãn", factions: ["qun"] },
  { name: "Thẩm Phối", factions: ["qun"] },
  { name: "Thư Thụ", factions: ["qun"] },
  { name: "Quách Đồ & Phùng Kỷ", factions: ["qun"] },
  { name: "Trương Nhượng", factions: ["qun"] },
  { name: "Lý Thôi", factions: ["qun"] },
  { name: "Quách Dĩ", factions: ["qun"] },
  { name: "Lý Giác & Quách Tỷ", factions: ["qun"] },
  { name: "Lý Giác & Quách Dĩ", factions: ["qun"] },
  { name: "Phàn Trù", factions: ["qun"] },
  { name: "Lý Giác", factions: ["qun"] },
  { name: "Hàn Toại", factions: ["qun"] },
  { name: "Diêm Phố", factions: ["qun"] },
  { name: "Ngô Cự", factions: ["qun"] },
  { name: "Công Tôn Uyên", factions: ["qun"] },
  { name: "Công Tôn Khang", factions: ["qun"] },
  { name: "Tô Phi", factions: ["qun", "wu"] },
  { name: "Đổng Thừa", factions: ["qun"] },
  { name: "Mị Phu Nhân", factions: ["qun"] },
  { name: "Tưởng Cán", factions: ["wei", "qun"] },
  { name: "Lưu Do", factions: ["qun"] },
  { name: "Từ Vinh", factions: ["qun"] },
  { name: "Tào Tính", factions: ["qun"] },
  { name: "Đổng Hiệt", factions: ["qun"] },
  { name: "Hồ Diên Thị", factions: ["qun", "jin"] },
  { name: "Lưu Thị", factions: ["shu", "jin"] },

  // ===================== TẤN (JIN) =====================
  { name: "Tư Mã Viêm", factions: ["jin"] },
  { name: "Tư Mã Du", factions: ["jin"] },
  { name: "Tư Mã Vọng", factions: ["jin"] },
  { name: "Tư Mã Luân", factions: ["jin"] },
  { name: "Vương Nguyên Cơ", factions: ["jin"] },
  { name: "Dương Hộ", factions: ["jin", "wei"] },
  { name: "Dương Hỗ", factions: ["jin", "wei"] },
  { name: "Đỗ Dự", factions: ["jin", "wei"] },
  { name: "Giả Sung", factions: ["jin"] },
  { name: "Trương Hổ", factions: ["jin"] },
  { name: "Nhạc Lâm", factions: ["jin"] },
  { name: "Trương Hổ & Nhạc Lâm", factions: ["jin", "wei"] },
  { name: "Hạ Hầu Huy", factions: ["jin"] },
  { name: "Dương Huy Du", factions: ["jin"] },
  { name: "Dương Diễm", factions: ["jin"] },
  { name: "Dương Chỉ", factions: ["jin"] },
  { name: "Vệ Quán", factions: ["jin"] },
  { name: "Thạch Bao", factions: ["jin"] },
  { name: "Trần Khiên", factions: ["jin"] },
  { name: "Hồ Liệt", factions: ["jin"] },
  { name: "Hồ Phấn", factions: ["jin"] },
  { name: "Hồ Uyên", factions: ["jin"] },
  { name: "Vương Tuấn", factions: ["jin"] },
  { name: "Vương Hồn", factions: ["jin"] },
  { name: "Vương Nhung", factions: ["jin"] },
  { name: "Sơn Đào", factions: ["jin"] },
  { name: "Nguyễn Tịch", factions: ["jin"] },
  { name: "Kê Khang", factions: ["jin"] },
  { name: "Thạch Sùng", factions: ["jin"] },
  { name: "Lục Châu", factions: ["jin"] },
  { name: "Tả Phân", factions: ["jin"] },
  { name: "Vương Tường", factions: ["jin"] },
  { name: "Bùi Tú", factions: ["jin"] },
  { name: "Quách Hòe", factions: ["jin"] },
  { name: "Hạ Hầu Hòa", factions: ["jin"] },
  { name: "Trương Hoa", factions: ["jin"] },
];

function stripVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Known Vietnamese brush-calligraphy OCR confusion pairs (low substitution cost).
 */
const BRUSH_CONFUSION_PAIRS = new Set([
  "hd", "dh",
  "kv", "vk", "kh", "hk", "kt", "tk",
  "bd", "db", "bq", "qb", "bp", "pb",
  "nh", "hn", "nm", "mn", "gh", "hg",
  "sg", "gs", "st", "ts", "sc", "cs",
  "vt", "tv", "vb", "bv",
  "dt", "td", "dq", "qd",
  "li", "il", "lj", "jl",
  "uo", "ou", "au", "ua", "ae", "ea", "ei", "ie", "ai", "ia",
  "gy", "yg", "gp", "pg", "py", "yp",
  "cl", "lc", "rn", "nr",
]);

function calligraphyCharCost(a: string, b: string): number {
  if (a === b) return 0;
  if (BRUSH_CONFUSION_PAIRS.has(a + b)) return 0.38;
  // Distinct Vietnamese core vowels (e.g. 'a' in Ngang vs 'o' in Hồng) rarely morph into each other
  const isVowelA = "aeiouy".includes(a);
  const isVowelB = "aeiouy".includes(b);
  if (isVowelA && isVowelB) return 1.25;
  return 1.0;
}

function calligraphyEditDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const subCost = calligraphyCharCost(a[i - 1], b[j - 1]);
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + subCost
      );
    }
  }
  return dp[m][n];
}

function normalizeOcrNoise(raw: string): string {
  return raw
    // Strip standalone '&' or misread middle '&' (8, single lowercase letter like 'ả') between dual-general halves
    .replace(/\s+(?:&|8)\s+/g, " ")
    .replace(
      /^([A-Za-zÀ-Ỹà-ỹ]{2,}\s+[A-Za-zÀ-Ỹà-ỹ]{2,})\s+[a-zà-ỹ]\s+([A-Za-zÀ-Ỹà-ỹ]{2,}(?:\s+[A-Za-zÀ-Ỹà-ỹ]+)+)$/,
      "$1 $2"
    )
    .replace(/[|!]/g, "l")
    .replace(/2/g, "d")
    .replace(/5/g, "s")
    .replace(/0/g, "o")
    .replace(/\)/g, "d")
    .replace(/[^A-Za-zÀ-Ỹà-ỹ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Checks whether an OCR string already looks like clean, properly-capitalized Vietnamese
 * (zero digits, zero weird symbols except '&', every word >= 2 letters and title-cased).
 * Used to protect brand-new DIY names (like "Vương Liên", "Tân Hiểu Liên") from
 * being overwritten by a loosely similar official general name.
 */
function isCleanTitleCaseVietnamese(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/[^A-Za-zÀ-Ỹà-ỹ\s&]/.test(trimmed)) return false;
  const words = trimmed
    .replace(/&/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length < 2) return false;
  return words.every((w) => {
    if (w.length < 2) return false;
    const first = w[0];
    const rest = w.slice(1);
    return first === first.toUpperCase() && first !== first.toLowerCase() && rest === rest.toLowerCase();
  });
}

export interface ResolveNameOptions {
  /** All OCR candidate strings (e.g. shear=0, shear=+0.2, per-word OCR) */
  candidates: string[];
  /** Detected stacked word count from image segmentation (e.g. 2 or 3) */
  detectedWordCount?: number;
  /** Primary & secondary faction slugs detected from footer code */
  factionSlugs?: string[];
  /** Extra custom general names already in the user's archive DB */
  extraKnownNames?: Array<{ name: string; factions?: string[] }>;
}

/**
 * Matches noisy brush-calligraphy OCR outputs against known Sanguosha generals
 * (and optional existing DB cards). Returns the matched canonical name if
 * confidence is high; otherwise returns `null` so custom DIY names are preserved.
 */
export function resolveGeneralNameFromOcr(
  options: ResolveNameOptions
): { name: string; score: number } | null {
  const cleanedCandidates = options.candidates
    .map((c) => c.trim())
    .filter((c) => c.length >= 2);
  if (cleanedCandidates.length === 0) return null;

  const pool: KnownGeneralEntry[] = [
    ...KNOWN_SANGUOSHA_GENERALS,
    ...(options.extraKnownNames ?? []).map((e) => ({
      name: e.name,
      factions: e.factions ?? [],
    })),
  ];

  // Deduplicate by normalized name
  const seen = new Set<string>();
  const uniquePool: KnownGeneralEntry[] = [];
  for (const item of pool) {
    const key = stripVietnamese(item.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniquePool.push(item);
  }

  const targetFactions = (options.factionSlugs ?? []).filter(Boolean);
  let best: { name: string; score: number } | null = null;
  let secondBestScore = 0;

  for (const entry of uniquePool) {
    const entryNoAccent = stripVietnamese(entry.name);
    const entryLower = entry.name.replace(/\s*&\s*/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    const entryWords = entryNoAccent.split(" ").filter(Boolean);

    let entryBestScore = 0;
    let entrySecondScore = 0;

    for (const rawCand of cleanedCandidates) {
      const cleanLooksValid = isCleanTitleCaseVietnamese(rawCand);
      const candFixed = normalizeOcrNoise(rawCand);
      const candNoAccent = stripVietnamese(candFixed);
      const candLower = candFixed.toLowerCase();
      if (candNoAccent.length < 2) continue;

      const candWords = candNoAccent.split(" ").filter(Boolean);

      // DIY Safety Guard:
      // If OCR already produced clean Title Case Vietnamese (e.g. "Vương Liên", "Tân Hiểu Liên"),
      // refuse to overwrite it with a candidate that has any completely different word!
      if (cleanLooksValid) {
        if (candWords.length !== entryWords.length) continue;
        let maxWordDist = 0;
        let totalWordDist = 0;
        for (let i = 0; i < entryWords.length; i++) {
          let d = calligraphyEditDistance(candWords[i], entryWords[i]);
          if (entryWords[i].startsWith("ng") && candWords[i].startsWith("h")) {
            const dDigraph =
              0.5 +
              calligraphyEditDistance(
                candWords[i].slice(1),
                entryWords[i].slice(2)
              );
            if (dDigraph < d) d = dDigraph;
          }
          if (d > maxWordDist) maxWordDist = d;
          totalWordDist += d;
        }
        // Allow at most 1 brush-letter typo per word (proportional budget for 4+ word dual generals;
        // slightly relaxed for 3+ word names when every word matches the exact initial letter + faction)
        const allInitialsMatch =
          entryWords.length >= 3 &&
          entryWords.every((ew, i) => candWords[i]?.[0] === ew[0]);
        const factionMatches =
          targetFactions.length > 0 &&
          entry.factions.some((f) => targetFactions.includes(f));
        const maxWordLimit = allInitialsMatch && factionMatches ? 1.65 : 1.05;
        const maxTotalBudget =
          entryWords.length >= 4
            ? 2.1
            : allInitialsMatch && factionMatches
            ? 2.9
            : 1.4;
        if (maxWordDist > maxWordLimit || totalWordDist > maxTotalBudget) {
          continue;
        }
      }

      // 1. Character-level similarity (both full string and diacritic-stripped)
      let distNoAccent = calligraphyEditDistance(candNoAccent, entryNoAccent);
      // Also account for brush-font leading "ng" -> "h" digraph merge at full-name level (e.g. "Tào Hang" -> "Tào Ngang")
      if (candWords.length === entryWords.length && entryWords.length >= 2) {
        const adaptedWords = candWords.map((wA, idx) =>
          entryWords[idx].startsWith("ng") && wA.startsWith("h")
            ? "ng" + wA.slice(1)
            : wA
        );
        const adaptedStr = adaptedWords.join(" ");
        if (adaptedStr !== candNoAccent) {
          const dAdapted = 0.5 + calligraphyEditDistance(adaptedStr, entryNoAccent);
          if (dAdapted < distNoAccent) distNoAccent = dAdapted;
        }
      }
      const maxLen = Math.max(candNoAccent.length, entryNoAccent.length);
      const simNoAccent = Math.max(0, 1 - distNoAccent / maxLen);

      const distAccented = calligraphyEditDistance(candLower, entryLower);
      const maxAccLen = Math.max(candLower.length, entryLower.length);
      const simAccented = Math.max(0, 1 - distAccented / maxAccLen);

      // 2. Word-by-word aligned similarity when word counts match
      let wordScore = 0;
      if (candWords.length === entryWords.length && entryWords.length >= 2) {
        let sumW = 0;
        for (let i = 0; i < entryWords.length; i++) {
          const wA = candWords[i];
          const wB = entryWords[i];
          let dFull = calligraphyEditDistance(wA, wB);
          // Classic Vietnamese brush-font digraph merge: leading "ng" often OCR'd as "h" (e.g. "Ngang" -> "Hang", "Ngải" -> "Hải")
          if (wB.startsWith("ng") && wA.startsWith("h")) {
            const dDigraph = 0.5 + calligraphyEditDistance(wA.slice(1), wB.slice(2));
            if (dDigraph < dFull) dFull = dDigraph;
          }
          let wSim = Math.max(0, 1 - dFull / Math.max(wA.length, wB.length));
          // Calligraphy mostly corrupts the 1st uppercase letter — reward matching word rhyme/tail!
          if (wB.length >= 3 && wA.length >= 2) {
            const tailB = wB.slice(1);
            const tailA =
              wA.length >= tailB.length
                ? wA.slice(wA.length - tailB.length)
                : wA;
            const dTail = calligraphyEditDistance(tailA, tailB);
            const tailSim = Math.max(
              0,
              1 - dTail / Math.max(tailA.length, tailB.length)
            );
            wSim = Math.max(wSim, tailSim * 0.92);
          }
          // Reward matching initial consonant (e.g. "Hệ" -> "Hiệt" over "Thừa")
          if (wA.length >= 2 && wB.length >= 2 && wA[0] === wB[0]) {
            wSim = Math.min(1, wSim + 0.08);
          }
          sumW += wSim;
        }
        wordScore = sumW / entryWords.length;
      } else if (
        candWords.length === 1 &&
        entryWords.length === 2 &&
        options.detectedWordCount === 2 &&
        candWords[0].length >= 4 &&
        entryWords[0].length <= 3
      ) {
        // Short 2-letter surname (e.g. "Sĩ", "Lữ", "Từ", "Hà") occasionally OCR'd as symbol
        const wA = candWords[0];
        const wB = entryWords[1];
        const dLast = calligraphyEditDistance(wA, wB);
        const lastSim = Math.max(0, 1 - dLast / Math.max(wA.length, wB.length));
        if (lastSim >= 0.68) {
          wordScore = lastSim * 0.72;
        }
      }

      let score =
        simNoAccent * 0.48 + simAccented * 0.22 + wordScore * 0.3;

      // 3. Stacked word-count consistency check (from visual segmentation!)
      if (options.detectedWordCount && options.detectedWordCount >= 2) {
        if (entryWords.length === options.detectedWordCount) {
          score += 0.06;
        } else {
          score -= 0.14;
        }
      }

      // 4. Faction bonus (from footer code G.WEI / G.SHU / G.WU&QUN ...)
      if (targetFactions.length > 0 && entry.factions.length > 0) {
        const matchedAll = targetFactions.every((f) =>
          entry.factions.includes(f)
        );
        const matchedAny = targetFactions.some((f) =>
          entry.factions.includes(f)
        );
        if (matchedAll && targetFactions.length >= 2) {
          score += 0.22; // Dual-faction match is extremely specific!
        } else if (matchedAny && targetFactions.length >= 2) {
          score += 0.01;
        } else if (matchedAny) {
          score += 0.07;
        } else {
          score -= 0.08;
        }
      }

      if (score > entryBestScore) {
        entrySecondScore = entryBestScore;
        entryBestScore = score;
      } else if (score > entrySecondScore) {
        entrySecondScore = score;
      }
    }

    // Small multi-pass consistency bonus when both shear passes support the same general
    const combinedScore =
      entrySecondScore > 0.45
        ? entryBestScore + entrySecondScore * 0.12
        : entryBestScore;

    if (!best || combinedScore > best.score) {
      secondBestScore = best ? best.score : 0;
      best = { name: entry.name, score: combinedScore };
    } else if (combinedScore > secondBestScore) {
      secondBestScore = combinedScore;
    }
  }

  if (!best) return null;
  if (best.score >= 0.68) return best;
  if (best.score >= 0.58 && best.score - secondBestScore >= 0.05) return best;
  return null;
}
