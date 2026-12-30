export type ChangelogCategory = "feature" | "ui" | "fix";

export interface ChangelogItem {
  category: ChangelogCategory;
  text: string;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  isLatest?: boolean;
  items: ChangelogItem[];
}

export const LATEST_APP_VERSION = "v0.15.0-alpha";

export const APP_CHANGELOG: ChangelogRelease[] = [
  {
    version: "v0.15.0-alpha",
    date: "30/12/2026",
    title: "Đồng bộ 2 chiều Archive ↔ Game, Chuẩn hóa Luật & Hạ tầng Cloudflare Workers",
    isLatest: true,
    items: [
      {
        category: "feature",
        text: "Chuyển Game Server sang Cloudflare Workers + Durable Objects (tỉnh <10ms, không ngủ sau 15 phút) kèm lưu ảnh cắt chân dung/bài đánh trực tiếp lên Supabase Storage sẵn sàng chạy trên Vercel.",
      },
      {
        category: "feature",
        text: "Liên kết 2 chiều Kho Tướng giữa Archive và Game (Archive làm chuẩn hiển thị xưng hào, tag, tooltip; hỗ trợ đồng bộ ngược từ Game Studio lên Archive và cảnh báo kỹ năng chưa code).",
      },
      {
        category: "feature",
        text: "Bổ sung thưởng/phạt hạ gục Quốc Chiến, giao diện chọn bài + mục tiêu 2 bước cho [Tam Tiêm Lưỡng Nhận Đao] và tùy chọn kích hoạt 1 lần/cú đánh hay mỗi 1 điểm Sát thương trong Game Studio.",
      },
      {
        category: "fix",
        text: "Sửa Khổng Minh [Bát Trận] tự kích hoạt đúng cả khi đang úp tướng (kể cả [Vạn Tiễn] và [Vô Song]) và sửa Hoàng Nguyệt Anh [Tập Trí] kích hoạt đúng khi dùng [Vô Giải Khả Kích].",
      },
    ],
  },
  {
    version: "v0.14.0-alpha",
    date: "30/12/2026",
    title: "Game Studio v2, Đủ 60 Tướng Quốc Chiến & Nâng cấp Bàn chơi",
    items: [
      {
        category: "feature",
        text: "Ra mắt Game Studio v2 (/play/studio) cho phép Admin thêm/sửa tướng, bài đánh và ghép kỹ năng No-Code/JS Sandbox hot-reload trực tiếp với đầy đủ 12 timing lượt và 11 nhóm điều kiện gộp.",
      },
      {
        category: "feature",
        text: "Bổ sung đủ 60 tướng Quốc Chiến – Tiêu Chuẩn (15 tướng/thế lực + Từ Vinh), bộ bài chuẩn Quốc Chiến 109 lá, cơ chế Dã Tâm Gia, Hoành Trí, Trọng Chú, xáo ghế ngẫu nhiên và AI Bot phối hợp phe.",
      },
      {
        category: "ui",
        text: "Tối ưu bố cục bàn chơi tự co giãn, phóng to icon thế lực góc khung, nâng cấp Studio Cắt Ảnh lưu riêng 3:4 / 2:5 kèm chế độ Song Tướng, hiệu ứng sét Thiểm Điện và tương tác Ngũ Cốc / Tá Đao / Hỏa Công.",
      },
      {
        category: "fix",
        text: "Chuẩn hóa cơ chế Châu Liên, Âm Dương Ngư, sửa Mã Siêu [Thiết Kỵ] khóa đúng kỹ năng phi Tỏa Định Kỹ của mục tiêu và hỗ trợ kết nối phòng chơi qua Dev Tunnels.",
      },
    ],
  },
  {
    version: "v0.13.0-alpha",
    date: "29/12/2026",
    title: "Tam Quốc Sát Online (Thử nghiệm) — Bàn chơi Quốc Chiến, Trang bị & Cẩm nang",
    items: [
      {
        category: "feature",
        text: "Ra mắt sảnh và bàn chơi Tam Quốc Sát Online thử nghiệm (/play) hỗ trợ Quốc Chiến & Vương Triều 2–8 người cùng AI Bot, kho 24 tướng Chính thức độc nhất (6 tướng mỗi thế lực, chia không trùng lặp), đồng bộ tài khoản đang đăng nhập và hệ thống âm thanh/lồng tiếng đầy đủ.",
      },
      {
        category: "feature",
        text: "Mở rộng bộ bài 110 lá với 100% ảnh bài thật (31/31 loại), 5 ô Trang bị & Bảo vật (5 Vũ khí, 3 Phòng cụ, trọn bộ 8 Chiến mã -1/+1: Xích Thố, Đại Uyển, Tử Tuynh, Kinh Phàm, Đích Lô, Tuyệt Ảnh, Trảo Hoàng Phi Điện, Hoa Lư và Bảo vật Mộc Ngưu Lưu Mã), 8 Cẩm nang và 3 tiêu ký Quốc Chiến tương tác.",
      },
      {
        category: "ui",
        text: "Bổ sung Kho Tướng & Bài (24 tướng có nút nghe thử giọng kỹ năng + 106 lá bài đánh kiêm Đếm bài trực tiếp), nhúng font thư pháp UVN Bút Lông 2 tự căn chữ trên bài kèm trình chỉnh tay trực quan, cửa sổ Xem Chồng Bài Bỏ, hộp chứa bài Mộc Ngưu Lưu Mã, khung tướng to hơn không footer kèm chân dung cắt sạch không watermark và hoạt ảnh thu lấy bài từ hàng giữa/tay người chơi.",
      },
    ],
  },
  {
    version: "v0.12.9",
    date: "29/12/2026",
    title: "Trang chủ Landing Page mới với ảnh nền ngẫu nhiên & Changelog nổi bật",
    items: [
      {
        category: "ui",
        text: "Ra mắt Trang chủ mới (/) với banner ảnh nền Tam Quốc Sát full-width đổi ngẫu nhiên không lặp mỗi lần truy cập cùng logo Sanguosha ARCHIVE ở góc trên trái.",
      },
      {
        category: "ui",
        text: "Hiển thị trực tiếp các bản cập nhật Changelog mới nhất ngay dưới banner trang chủ kèm nút xem toàn bộ lịch sử thay đổi.",
      },
      {
        category: "feature",
        text: "Tách riêng kho bài Quốc Chiến sang đường dẫn /guozhan và đồng bộ lại toàn bộ liên kết điều hướng.",
      },
    ],
  },
  {
    version: "v0.12.8",
    date: "29/12/2026",
    title: "Nút chèn nhanh ký tự đặc biệt (≤, ≥, •) & Nâng cấp soát chính tả",
    items: [
      {
        category: "feature",
        text: "Thêm các nút chèn nhanh ký tự đặc biệt ≤, ≥ và dấu đầu dòng • ngay cạnh nút »« trong khung soạn mô tả kỹ năng.",
      },
      {
        category: "feature",
        text: "Tự động nhận diện tần suất kỹ năng ngay khi nhập mô tả và đồng bộ gợi ý sửa tần suất theo cấu hình mới nhất.",
      },
      {
        category: "fix",
        text: "Cải thiện bắt lỗi chính tả không dấu và gợi ý bọc ngoặc vuông [...] cho các tên bài, loại bài và tiêu ký nhiều từ (vd: Phòng Cụ, Bát Quái Trận...) mà vẫn giữ an toàn ngữ cảnh tiếng Việt.",
      },
    ],
  },
  {
    version: "v0.12.7",
    date: "28/12/2026",
    title: "Đồng bộ soát chính tả theo thuật ngữ mới & Cải thiện chú thích",
    items: [
      {
        category: "feature",
        text: "Hỗ trợ chú thích nổi cho cả thuật ngữ viết thường không ngoặc (như Trọng Chú) và khớp chính xác theo đúng định dạng đã thiết lập.",
      },
      {
        category: "feature",
        text: "Tự động đồng bộ gợi ý sửa chính tả, hoa/thường và kiểu ngoặc theo các thuật ngữ và nhãn kỹ năng mới thêm.",
      },
      {
        category: "fix",
        text: "Cải thiện độ chính xác bộ kiểm tra chính tả cho các cụm có dấu gạch chéo (sử dụng/đả xuất, nhận/gây Sát thương) và các lỗi dấu dễ nhầm (Tướng, tương đương, gây...).",
      },
    ],
  },
  {
    version: "v0.12.6",
    date: "27/12/2026",
    title: "Cải thiện Quét OCR, Châu Liên tự động & Đăng nhập Google",
    items: [
      {
        category: "feature",
        text: "Hỗ trợ đăng nhập bằng tài khoản Google và liên kết nhiều tài khoản đăng nhập.",
      },
      {
        category: "feature",
        text: "Châu Liên tự động liên kết 2 chiều ngay khi có tướng cùng tên trong kho (ưu tiên cùng chế độ chơi) và gộp gọn vào một ô tìm kiếm duy nhất.",
      },
      {
        category: "feature",
        text: "Bổ sung gợi ý sửa chính tả trực tiếp trên trang OCR và tự gợi ý ngoặc vuông [...] cho tên lá bài, loại bài và tiêu ký.",
      },
      {
        category: "fix",
        text: "Cải thiện độ chính xác khi quét dấu chấm phẩy (;), danh sách hạng mục và tên thẻ 2 tướng chung 1 lá.",
      },
      {
        category: "ui",
        text: "Đồng bộ thuật ngữ hiển thị sang \"Sinh lực\" và thêm nút quay lên đầu trang nhanh ở góc phải.",
      },
    ],
  },
  {
    version: "v0.12.5",
    date: "27/12/2026",
    title: "Chú thích thuật ngữ cơ chế & Ra mắt trang Changelog",
    items: [
      {
        category: "feature",
        text: "Thêm chú thích nổi khi di chuột/chạm cho các thuật ngữ cơ chế đặc biệt như Trọng Chú, »Tung Hoành«, »Bối Thủy« và »Thừa Thế«.",
      },
      {
        category: "feature",
        text: "Mở rộng bộ kiểm tra chính tả và tự động thêm dấu chấm sau các nhãn kỹ năng đầu câu.",
      },
      {
        category: "ui",
        text: "Ra mắt trang Changelog và chuẩn hóa tên các nút thao tác Verify, Autofill, AI Fix.",
      },
    ],
  },
  {
    version: "v0.12.4",
    date: "24/12/2026",
    title: "Mở rộng lịch sử chỉnh sửa thẻ bài",
    items: [
      {
        category: "feature",
        text: "Tăng số phiên bản lịch sử chỉnh sửa được lưu giữ cho mỗi lá bài lên 5 phiên bản gần nhất.",
      },
    ],
  },
  {
    version: "v0.12.3",
    date: "23/12/2026",
    title: "Ảnh xem trước khi chia sẻ liên kết",
    items: [
      {
        category: "feature",
        text: "Tự động tạo ảnh xem trước sắc nét khi chia sẻ liên kết trang chủ hoặc từng lá bài lên mạng xã hội và ứng dụng nhắn tin.",
      },
    ],
  },
  {
    version: "v0.12.2",
    date: "23/12/2026",
    title: "Đánh số 3 chữ số & Tăng tốc quét thẻ nền tối",
    items: [
      {
        category: "feature",
        text: "Tự động định dạng số thứ tự và mã thẻ theo chuẩn 3 chữ số (vd: 001, 014) và tự thêm dấu chấm cuối mô tả kỹ năng.",
      },
      {
        category: "fix",
        text: "Tăng tốc độ và độ ổn định khi quét OCR các lá bài có nền tối hoặc hiệu ứng đổ bóng.",
      },
    ],
  },
  {
    version: "v0.12.1",
    date: "23/12/2026",
    title: "Xem nhanh & Chuyển hướng kỹ năng liên kết",
    items: [
      {
        category: "feature",
        text: "Hỗ trợ di chuột vào tên kỹ năng dạng »Tên Kỹ Năng« để xem nhanh mô tả và nhấp để chuyển thẳng đến tướng sở hữu.",
      },
      {
        category: "feature",
        text: "Tự động nhận diện các kỹ năng tham chiếu khi quét ảnh và thêm nút chèn nhanh »« trong khung soạn thảo.",
      },
    ],
  },
  {
    version: "v0.12.0",
    date: "22/12/2026",
    title: "Cảnh báo lỗi trên kho bài & Nâng cấp kiểu chữ",
    items: [
      {
        category: "feature",
        text: "Hiển thị trực tiếp huy hiệu cảnh báo lỗi trên danh sách thẻ bài kèm bộ lọc nhanh các thẻ cần sửa và tùy chọn ẩn từng cảnh báo thủ công.",
      },
      {
        category: "ui",
        text: "Chuyển sang kiểu chữ mới rõ dấu tiếng Việt hơn, đặt mục Châu Liên nổi bật ngay dưới phần kỹ năng và tinh gọn thanh điều hướng.",
      },
    ],
  },
  {
    version: "v0.11.0 – v0.11.1",
    date: "20–21/12/2026",
    title: "Nâng cấp Quét OCR tiếng Việt & Sửa chính tả thông minh",
    items: [
      {
        category: "feature",
        text: "Nâng cao đáng kể độ chính xác khi nhận diện chữ tiếng Việt có dấu từ ảnh lá bài.",
      },
      {
        category: "feature",
        text: "Bổ sung tính năng AI Fix hỗ trợ sửa lỗi chính tả ngữ cảnh và nút hoàn tác 1 chạm ngay trong khung kỹ năng.",
      },
    ],
  },
  {
    version: "v0.10.0 – v0.10.5",
    date: "14–19/12/2026",
    title: "Đề xuất chỉnh sửa, Xuất mã QR, Báo lỗi ảnh & Giao diện mới",
    items: [
      {
        category: "feature",
        text: "Thêm quy trình Đề xuất chỉnh sửa cho cộng đồng kèm khung so sánh thay đổi chi tiết theo từng từ.",
      },
      {
        category: "feature",
        text: "Hỗ trợ xuất ảnh mã QR độ phân giải cao cho từng lá bài, báo lỗi ảnh trực tiếp và huy hiệu Verify cho lá bài đã duyệt chuẩn.",
      },
      {
        category: "feature",
        text: "Thêm chú thích giải thích luật chơi cho từng loại nhãn và tần suất kỹ năng, cùng khả năng nhận diện 4 chất bài ♥ ♦ ♣ ♠.",
      },
      {
        category: "ui",
        text: "Làm mới toàn bộ bảng màu Sáng/Tối dịu mắt hơn và cho phép phóng to ảnh trực tiếp ngay trong trang chỉnh sửa.",
      },
    ],
  },
  {
    version: "v0.9.0 – v0.9.4",
    date: "12/2026",
    title: "Trình xem phóng to 4x, Tải ảnh mượt & Soát chính tả tức thì",
    items: [
      {
        category: "ui",
        text: "Thêm trình xem ảnh phóng to 1x–4x hỗ trợ cuộn chuột, thao tác cảm ứng và phím tắt trên toàn bộ kho bài.",
      },
      {
        category: "feature",
        text: "Bổ sung bộ kiểm tra chính tả theo thuật ngữ Tam Quốc Sát và tối ưu tốc độ tải hình ảnh.",
      },
    ],
  },
  {
    version: "v0.5.0 – v0.8.0",
    date: "11/2026",
    title: "Tự điền thông tin từ ảnh & Quản lý danh mục linh hoạt",
    items: [
      {
        category: "feature",
        text: "Hỗ trợ kéo thả hoặc dán ảnh thẻ bài để tự động điền thông tin tướng, thế lực, sinh lực, Châu Liên và kỹ năng.",
      },
      {
        category: "feature",
        text: "Bổ sung hiển thị Diễn Sinh Kỹ, tần suất phát động kỹ năng và chế độ sinh lực Chủ / Phó tướng.",
      },
    ],
  },
  {
    version: "v0.1.0 – v0.4.0",
    date: "10/2026",
    title: "Ra mắt Tam Quốc Sát Archive",
    items: [
      {
        category: "feature",
        text: "Khởi chạy thư viện lưu trữ thẻ bài hỗ trợ Quốc Chiến, Vương Triều và DIY với 5 thế lực Ngụy, Thục, Ngô, Quần, Tấn.",
      },
      {
        category: "feature",
        text: "Hỗ trợ so sánh biến thể cùng tướng, liên kết Châu Liên, tạo Pack cộng đồng, bình luận và công cụ quét chữ OCR.",
      },
    ],
  },
];
