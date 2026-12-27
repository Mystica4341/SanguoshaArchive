export type ChangelogCategory = "feature" | "ocr" | "ui" | "perf" | "fix";

export interface ChangelogItem {
  category: ChangelogCategory;
  title?: string;
  text: string;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  summary: string;
  isLatest?: boolean;
  items: ChangelogItem[];
}

export const LATEST_APP_VERSION = "v0.12.6";

export const APP_CHANGELOG: ChangelogRelease[] = [
  {
    version: "v0.12.6",
    date: "27/12/2026",
    title:
      "OCR dấu chấm phẩy `;` & Song tướng `&`, Châu Liên tự liên kết 2 chiều, Google OAuth & Sửa lỗi font Turbopack",
    summary:
      "Nâng cấp nhận diện dấu chấm phẩy `;`, dấu đầu dòng `•` và tên 2 tướng 1 lá trong Python OCR; tự động liên kết Châu Liên 2 chiều; thêm đăng nhập Google OAuth & Swagger API docs; bổ sung thanh đề xuất chính tả cho `/ocr`, chuẩn ngoặc vuông `[...]` và chuyển sang font Roboto nội bộ.",
    isLatest: true,
    items: [
      {
        category: "ocr",
        title: "Nhận diện CV dấu `;` & dấu đầu dòng `•`",
        text: "Thêm bộ phát hiện hình học độ phân giải cao cho dấu chấm phẩy `;` và dấu chấm đầu dòng `•` ngay trên ảnh trước khi đưa vào VietOCR, bảo toàn chuẩn cấu trúc danh sách nhiều hạng mục (`• ...;`) và dấu `;` giữa câu.",
      },
      {
        category: "ocr",
        title: "Nhận diện tên 2 tướng 1 lá chuẩn dấu `&` & Lọc nền thông minh",
        text: "Mở rộng động vùng crop tên tướng xuống sát khung kỹ năng (`y ≈ 0.705`), tự tách tên 4–6 dòng tại ký tự `&` (`Nhan Lương & Văn Xú`, `Trương Chiêu & Trương Hoành`, `Tưởng Uyển & Phí Y`...), lọc áo choàng trắng/vòng ngọc bạc phe Quần (sửa lỗi trên `Thái Văn Cơ`) và cập nhật đầy đủ danh mục song tướng QC 2026.",
      },
      {
        category: "feature",
        title: "Châu Liên tự động liên kết 2 chiều & Gộp gọn 1 ô tìm kiếm",
        text: "Tự động liên kết tên Châu Liên dự phòng thành chip bấm có ảnh đại diện cả 2 chiều theo thứ tự ưu tiên (Cùng Mode → Chính thức/DIY → Thế lực → Pack chuẩn), tự nâng cấp thành `companion_ids` trong DB khi tạo thẻ mới và gộp ô chọn Châu Liên thành 1 ô duy nhất.",
      },
      {
        category: "feature",
        title: "Đăng nhập Google OAuth, Liên kết tài khoản & Swagger API Docs",
        text: "Bổ sung đăng nhập bằng Google bên cạnh Discord, hỗ trợ liên kết nhiều phương thức đăng nhập trên cùng tài khoản và trang tài liệu Swagger API toàn màn hình.",
      },
      {
        category: "feature",
        title: "Đề xuất chính tả cho `/ocr`, Chuẩn ngoặc vuông `[...]` & Sinh lực",
        text: "Tái sử dụng thanh đề xuất chính tả không độ trễ trên `/ocr`; thêm gợi ý bọc ngoặc vuông `[...]` cho tên lá bài, 3 loại bài (`[Cơ Bản]`, `[Cẩm Nang]`, `[Trang Bị]`), loại phụ và tiêu ký (chặn bắt nhầm `Sát thương`, `khu trang bị`, `(-0.5 Âm Dương Ngư)`); thêm `tát → tất`, `đói với → đối với` và đổi toàn bộ `Thể lực` → `Sinh lực`.",
      },
      {
        category: "fix",
        title: "Chuyển sang font Roboto cục bộ (`next/font/local`)",
        text: "Dùng trực tiếp bộ font Roboto tiếng Việt đã đóng gói sẵn trong repo thay cho `next/font/google`, khắc phục triệt để lỗi build Turbopack trên Next.js 15.5.",
      },
    ],
  },
  {
    version: "v0.12.5",
    date: "27/12/2026",
    title: "Tooltip thuật ngữ cơ chế, Chuẩn chính tả QC 2026 & Trang Changelog",
    summary:
      "Bổ sung hệ thống tooltip cho các thuật ngữ cơ chế đặc biệt, chuẩn hóa bộ kiểm tra chính tả theo bản in Quốc Chiến 2026, thống nhất nhãn Verify / Autofill / AI Fix và ra mắt trang Changelog.",
    items: [
      {
        category: "feature",
        title: "Tooltip thuật ngữ cơ chế đặc biệt",
        text: "Tự động tô màu và hiển thị tooltip giải thích ngay trong mô tả kỹ năng cho [Trọng Chú], »Tung Hoành«, »Bối Thủy« và »Thừa Thế«, đồng thời cho phép Admin thêm/sửa/xóa và đổi màu trực tiếp trong Quản trị → Tag & Tần suất (008_skill_taxonomy_keywords.sql).",
      },
      {
        category: "feature",
        title: "Chuẩn kiểm tra chính tả Quốc Chiến 2026",
        text: "Đối chiếu toàn bộ dữ liệu hiện có và 36 thẻ bản in QC 2026 để nâng cấp bộ từ điển chuẩn: khớp cứng tên lá bài [Thiết Tác Liên Hoàn], [Quyết Đấu]... và tiêu ký [Tiên Khu], [Âm Dương Ngư], [Châu Liên Hợp Bích], [Huyết Chiến]; thêm danh sách từ cấm OCR (mát → mất, hài → bài...), 216 cụm từ chuẩn và miễn kiểm lỗi ngoặc cho Chuyển Hoán Kỹ «1» / «2».",
      },
      {
        category: "feature",
        title: "Tự động thêm dấu chấm sau Tag kỹ năng đầu câu",
        text: "Autofill và ô mô tả kỹ năng tự động chèn dấu chấm sau các tag đầu câu như Tỏa Định Kỹ., Trận Pháp Kỹ., Chủ Tướng Kỹ (-0.5 Âm Dương Ngư). mà không ảnh hưởng đến cụm 'kỹ năng' thông thường trong câu.",
      },
      {
        category: "ui",
        title: "Thống nhất thuật ngữ giao diện & Trang Changelog",
        text: "Chuẩn hóa toàn bộ nhãn thao tác sang Verify / Verified / Unverified, Autofill và AI Fix; đồng thời bổ sung trang /changelog theo dõi toàn bộ lịch sử cập nhật ngay trên web.",
      },
    ],
  },
  {
    version: "v0.12.4",
    date: "24/12/2026",
    title: "Nâng hạn mức lưu Lịch sử chỉnh sửa lên 5 phiên bản",
    summary:
      "Tăng số phiên bản Change Log được lưu giữ mỗi lá bài từ 3 lên 5 để hỗ trợ đối chiếu và khôi phục dữ liệu an toàn hơn.",
    items: [
      {
        category: "feature",
        title: "Lưu 5 phiên bản Change Log mỗi thẻ",
        text: "Cập nhật hằng số lưu trữ tập trung (MAX_CARD_CHANGELOGS = 5), đồng bộ trigger PostgreSQL (007_changelog_retention_5.sql) và nhãn hiển thị trong tab Lịch sử chỉnh sửa.",
      },
    ],
  },
  {
    version: "v0.12.3",
    date: "23/12/2026",
    title: "Ảnh xem trước Open Graph động, Tái cấu trúc Server & Sổ tay Bảo trì",
    summary:
      "Tự động tạo ảnh chia sẻ mạng xã hội 1200×630 sắc nét cho trang chủ và từng lá bài, gom các module xử lý ảnh/dữ liệu dùng chung và bổ sung Sổ tay bảo trì riêng cho Admin.",
    items: [
      {
        category: "feature",
        title: "Dynamic Open Graph (1200×630) cho Trang chủ & Từng lá bài",
        text: "Tích hợp font Roboto đầy đủ dấu tiếng Việt để render ảnh xem trước động khi chia sẻ link lên Discord/Facebook/Messenger, hiển thị 3 lá bài mới nhất có đóng dấu watermark ở trang chủ và thông tin chi tiết tướng/kỹ năng ở trang thẻ bài.",
      },
      {
        category: "feature",
        title: "Sổ tay bảo trì (Maintenance Handbook) trong Admin",
        text: "Cho phép Admin xem, chỉnh sửa, tải lên và xuất file MAINTENANCE.md trực tiếp trong Quản trị → Cài đặt & Sao lưu (lưu an toàn trong DB, tách biệt khỏi Git công khai).",
      },
      {
        category: "perf",
        title: "Tái cấu trúc module dùng chung",
        text: "Tách các hàm xử lý watermark/Cloudinary, component Open Graph và truy vấn trang Archive (loadArchivePageData) thành module độc lập giúp dễ bảo trì và mở rộng.",
      },
    ],
  },
  {
    version: "v0.12.2",
    date: "23/12/2026",
    title: "Đánh số XXX 3 chữ số, Tự chấm cuối kỹ năng & Tăng tốc OCR nền tối gấp 9 lần",
    summary:
      "Chuẩn hóa số thứ tự lá bài theo định dạng 001 / 014, tự động hoàn thiện dấu chấm cuối kỹ năng và khắc phục triệt để độ trễ OCR trên ảnh nền tối/đổ bóng.",
    items: [
      {
        category: "ocr",
        title: "Tăng tốc OCR thẻ nền tối gấp 9 lần",
        text: "Áp dụng chuẩn hóa nền cục bộ (morphological background subtraction) để tách dòng chính xác trên thẻ có giáp tối màu như Tào Hồng, kết hợp gộp batch AI Fix giúp giảm thời gian quét từ ~47 giây xuống ~5.5 giây (~3.9 giây khi tắt AI Fix).",
      },
      {
        category: "feature",
        title: "Chuẩn hóa số thứ tự XXX (001, 014, 015a)",
        text: "Tự động đệm đủ 3 chữ số cho STT và Mã thẻ (vd: G.WU 005) khi nhập tay, Autofill, lưu dữ liệu cũng như khi hiển thị các lá bài cũ trên Grid, Table, Chi tiết, So sánh và QR.",
      },
      {
        category: "feature",
        title: "Tự động thêm dấu chấm cuối mô tả kỹ năng",
        text: "Tự động thêm dấu chấm ở dòng cuối cùng của mô tả kỹ năng khi rời ô nhập hoặc Autofill mà không phá cấu trúc danh sách nhiều dòng hay ghi chú trong ngoặc đơn.",
      },
    ],
  },
  {
    version: "v0.12.1",
    date: "23/12/2026",
    title: "Nhận diện »Tên Kỹ Năng« bằng OCR, Tooltip xem nhanh & Chuyển hướng liên kết",
    summary:
      "Tự động nhận diện tên kỹ năng in đỏ trên lá bài thành cú pháp »Tên Kỹ Năng«, hỗ trợ di chuột xem mô tả và nhấp để chuyển thẳng đến tướng sở hữu.",
    items: [
      {
        category: "ocr",
        title: "Tự động nhận diện chữ đỏ »Tên Kỹ Năng«",
        text: "Bộ phân tích thị giác trong Python OCR phát hiện chính xác các cụm tên kỹ năng in đỏ kèm cặp dấu »« (phân biệt với chữ thế lực màu đỏ như Thục) và tự bọc theo danh sách kỹ năng trong DB.",
      },
      {
        category: "feature",
        title: "Hover xem nhanh & Click chuyển hướng kỹ năng",
        text: "Trong trang chi tiết, »Tên Kỹ Năng« hiển thị dạng liên kết: di chuột để xem mô tả đầy đủ cùng tên tướng sở hữu, nhấp để nhảy sang trang tướng đó (tự cuộn và làm nổi bật kỹ năng) hoặc cuộn tới Diễn Sinh Kỹ ngay trên cùng lá bài.",
      },
      {
        category: "ui",
        title: "Nút chèn nhanh »« & Ghim liên kết thủ công",
        text: "Thêm nút chèn »« trong khung soạn thảo kỹ năng cùng tùy chọn ghim đúng tướng mục tiêu khi có nhiều phiên bản trùng tên kỹ năng.",
      },
    ],
  },
  {
    version: "v0.12.0",
    date: "22/12/2026",
    title: "Cảnh báo lỗi trên Grid, Tắt lỗi thủ công, Font Roboto & Đồng bộ Tag kỹ năng",
    summary:
      "Hiển thị trực tiếp huy hiệu lỗi trên danh sách thẻ bài, cho phép tắt từng cảnh báo thủ công, nâng cấp font chữ Roboto tối ưu tiếng Việt và tự đồng bộ khi đổi tên/xóa Tag kỹ năng.",
    items: [
      {
        category: "feature",
        title: "Huy hiệu báo lỗi trên Archive & Bộ lọc Có lỗi",
        text: "Tự động phát hiện Tag/Tần suất MISSING, báo lỗi ảnh đang chờ xử lý, thiếu thông tin cốt lõi, lệch ngoặc và lỗi chính tả; hiển thị badge trực tiếp trên Grid/Table kèm bộ lọc nhanh Có lỗi.",
      },
      {
        category: "feature",
        title: "Tắt / Khôi phục cảnh báo lỗi thủ công",
        text: "Cho phép Admin và chủ bài DIY bấm tắt từng cảnh báo chính tả cố tình giữ nguyên ngay trên Grid hoặc trong trang Chi tiết (các lỗi MISSING và báo lỗi ảnh được khóa bắt buộc sửa).",
      },
      {
        category: "feature",
        title: "Đồng bộ hàng loạt khi sửa/xóa Tag & Tần suất",
        text: "Khi Admin đổi tên Tag hoặc Tần suất trong trang Quản trị, toàn bộ thẻ bài liên quan tự động cập nhật theo; khi xóa mục đang được dùng, hệ thống tự đánh dấu MISSING để dễ tra cứu sửa.",
      },
      {
        category: "ui",
        title: "Nâng cấp Font Roboto & Tinh gọn giao diện",
        text: "Chuyển sang font Roboto rõ nét dấu tiếng Việt (cân đối kích cỡ toàn trang), tách mục Châu Liên nổi bật ngay dưới phần Kỹ năng, xếp Tần suất theo bảng chữ cái và tối giản thanh điều hướng/OCR.",
      },
      {
        category: "fix",
        title: "Bảo toàn metadata & Bỏ qua ký hiệu toán tử",
        text: "Bỏ qua các ký tự -, =, >, <, <=, => trong bộ kiểm tra chính tả và khắc phục lỗi ghi đè extra_metadata khi cập nhật thẻ hoặc duyệt đề xuất.",
      },
    ],
  },
  {
    version: "v0.11.1",
    date: "21/12/2026",
    title: "Hệ thống kiểm tra chính tả tiếng Việt lai 2 lớp (Từ điển + AI)",
    summary:
      "Kết hợp từ điển âm tiết tiếng Việt siêu nhẹ ngay trên trình duyệt với mô hình AI ngữ cảnh bảo toàn 100% ký hiệu Tam Quốc Sát.",
    items: [
      {
        category: "ocr",
        title: "Lớp 1 — Từ điển âm tiết tiếng Việt trên trình duyệt",
        text: "Trích xuất 6.571 âm tiết tiếng Việt chuẩn (~13 KB gzipped) cho khả năng tra cứu O(1) không độ trễ khi gõ.",
      },
      {
        category: "ocr",
        title: "Lớp 2 — AI Fix ngữ cảnh (vietnamese-correction-v2)",
        text: "Tích hợp mô hình AI chạy CPU kèm lớp khiên bảo vệ token đặc thù ([Sát], »Kỹ Năng«, ♥ ♦ ♣ ♠, (-0.5 Âm Dương Ngư)), kèm nút bật/tắt AI Fix, sửa từng kỹ năng và Hoàn tác 1 chạm.",
      },
    ],
  },
  {
    version: "v0.11.0",
    date: "20/12/2026",
    title: "Microservice Python OCR tự lưu trữ (VietOCR + RapidOCR)",
    summary:
      "Triển khai dịch vụ OCR Python độc lập đạt độ chính xác ~98–99% dấu tiếng Việt, tự động fallback về trình duyệt khi server ngủ.",
    items: [
      {
        category: "ocr",
        title: "Dịch vụ Python OCR tốc độ cao không giới hạn quota",
        text: "Kết hợp VietOCR (vgg_seq2seq), nhận diện chất bài 4-Suit CV và các API proxy Next.js (/api/ocr/health, /api/ocr/scan, /api/ocr/auto-fill).",
      },
      {
        category: "feature",
        title: "Cấu hình trực tiếp trong Admin & Tự động fallback",
        text: "Cho phép đổi URL/Secret máy chủ OCR và kiểm tra kết nối trực tiếp trong /admin → Cài đặt; tự động chuyển về Tesseract.js trên trình duyệt nếu máy chủ ngoại tuyến.",
      },
    ],
  },
  {
    version: "v0.10.5",
    date: "19/12/2026",
    title: "Phóng to ảnh ngay trong Form & Báo lỗi ảnh trực tiếp",
    summary:
      "Bấm vào bất kỳ ảnh nào khi tạo/sửa thẻ để phóng to 1x–4x và hỗ trợ báo lỗi ảnh kèm nhãn cảnh báo trực tiếp.",
    items: [
      {
        category: "ui",
        title: "Zoom Lightbox ngay trong khung tải ảnh",
        text: "Cho phép phóng to/kéo xem ảnh đang tải hoặc ảnh cũ trong biểu mẫu Tạo / Sửa / Đề xuất để soi kỹ máu, chất bài và chữ nhỏ.",
      },
      {
        category: "feature",
        title: "Báo lỗi ảnh & Cảnh báo trạng thái chờ xử lý",
        text: "Thêm nút 'Báo lỗi ảnh' trên trang chi tiết thẻ bài với các gợi ý nhanh (Sai máu, Lỗi chữ kỹ năng, Ảnh mờ, Sai khung) và tự động gắn huy hiệu cảnh báo cho tới khi Admin xử lý.",
      },
    ],
  },
  {
    version: "v0.10.4",
    date: "18/12/2026",
    title: "Xuất ảnh mã QR độ phân giải cao, Verify Admin & OCR 4 chất bài",
    summary:
      "Xuất thẻ QR 1024px để in ấn, đánh dấu Verify cho lá bài đã duyệt chuẩn và nhận diện trực tiếp biểu tượng ♥ ♦ ♣ ♠.",
    items: [
      {
        category: "feature",
        title: "Xuất mã QR độ phân giải cao (CardQrModal)",
        text: "Hỗ trợ tải thẻ QR thiết kế sẵn theo màu thế lực (1024×1280) hoặc QR thuần (1024×1024) nền Trắng / Trong suốt để chèn trực tiếp vào file in.",
      },
      {
        category: "feature",
        title: "Trạng thái Verify của Admin",
        text: "Admin có thể đánh dấu lá bài đã kiểm tra chuẩn chỉnh, hiển thị huy hiệu Verified trên toàn trang kèm bộ lọc nhanh [Tất cả | Verified | Unverified].",
      },
      {
        category: "ocr",
        title: "Nhận diện biểu tượng 4 chất bài (♥ ♦ ♣ ♠)",
        text: "Tách và nhận diện màu sắc + mẫu 16×16 các biểu tượng chất bài ngay trên ảnh gốc trước khi OCR chữ, tránh bị mất chất hoặc đọc nhầm ký tự.",
      },
    ],
  },
  {
    version: "v0.10.3",
    date: "17/12/2026",
    title: "Tooltip giải thích luật Tag & Tần suất kỹ năng",
    summary:
      "Hiển thị chú thích luật chơi cho từng loại kỹ năng (Tỏa Định Kỹ, Hạn Định Kỹ, Trận Pháp Kỹ...) và tinh chỉnh khung thẻ.",
    items: [
      {
        category: "feature",
        title: "Tooltip luật chơi cho Tag & Tần suất",
        text: "Hỗ trợ di chuột trên máy tính và chạm trên điện thoại để xem giải thích luật chi tiết, chỉnh sửa nội dung trực tiếp trong trang Admin.",
      },
      {
        category: "ui",
        title: "Đổi đường dẫn /standard & Tinh gọn khung thẻ",
        text: "Đổi /vuong-trieu thành /standard, hiển thị ảnh tràn viền sạch đẹp và đưa huy hiệu thế lực gọn lên góc trên bên phải.",
      },
    ],
  },
  {
    version: "v0.10.2",
    date: "16/12/2026",
    title: "So sánh Diff theo từng từ & Tối ưu điều hướng Quay lại",
    summary:
      "Nâng cấp giao diện đối chiếu thay đổi theo từng từ/kỹ năng với chế độ xem Gộp hoặc 2 cột.",
    items: [
      {
        category: "ui",
        title: "RichDiffViewer — Highlight từng từ thay đổi",
        text: "Tự động ẩn các kỹ năng không đổi, gạch ngang phần bị xóa và tô xanh phần thêm mới với nút chuyển nhanh [Gộp | 2 cột].",
      },
      {
        category: "fix",
        title: "Điều hướng nút Back mượt mà",
        text: "Nút Back trên trang chi tiết ưu tiên đóng Zoom Lightbox trước, sau đó quay thẳng về kho chế độ chính mà không bị kẹt vòng lặp /edit hoặc /propose.",
      },
    ],
  },
  {
    version: "v0.10.1",
    date: "15/12/2026",
    title: "Giao diện Material Dark/Light mới & Bảng màu Tag chuẩn Tam Quốc Sát",
    summary:
      "Thay đổi toàn bộ bảng màu sang Material Dark/Light dịu mắt và hiệu chỉnh màu Tag kỹ năng chuẩn Việt hóa.",
    items: [
      {
        category: "ui",
        title: "Bảng màu Material Dark (#BB86FC / #03DAC6) & Light",
        text: "Loại bỏ các nút màu cam gắt mắt, tối ưu độ tương phản chữ tự động trên nền tối và nền sáng.",
      },
      {
        category: "ui",
        title: "Bổ sung màu & Tag kỹ năng chuẩn",
        text: "Hiệu chỉnh bảng màu dễ đọc trên nền tối và thêm Ẩn Nặc Kỹ, Quân Chủ Kỹ, Vận Luật Kỹ, Súc Lực Kỹ, Dã Tâm Kỹ, Hoành Trí.",
      },
    ],
  },
  {
    version: "v0.10.0",
    date: "14/12/2026",
    title: "Quy trình Đề xuất chỉnh sửa (Proposals) & Phân tách module giao diện",
    summary:
      "Tách biệt hoàn toàn luồng Đề xuất chỉnh sửa cho cộng đồng và quyền sửa trực tiếp của Admin / Chủ thẻ DIY.",
    items: [
      {
        category: "feature",
        title: "Luồng Đề xuất chỉnh sửa & Hàng đợi duyệt",
        text: "Thành viên gửi đề xuất kèm lý do và bảng so sánh Trước → Sau; khi được duyệt sẽ tự cập nhật thẻ, ghi nhận Avatar/Tên người đề xuất vào Change Log và bắn thông báo Discord.",
      },
      {
        category: "perf",
        title: "Tái cấu trúc 4 nhóm component lớn",
        text: "Chia nhỏ CardForm, CardDetail, AdminPanel và Archive thành các module gọn gàng, dễ bảo trì.",
      },
    ],
  },
  {
    version: "v0.9.0 – v0.9.4",
    date: "12/2026",
    title: "Tối ưu ảnh WebP, Blur-Up LQIP, Zoom Lightbox 4x & Spell-checker siêu tốc",
    summary:
      "Đẩy nhanh tốc độ tải ảnh và xử lý OCR: tải trực tiếp Cloudinary có chữ ký, nén WebP 92%, ảnh mờ giữ chỗ ~1KB, trình xem phóng to 4x và bộ soát lỗi chính tả độ trễ ~1.6ms.",
    items: [
      {
        category: "perf",
        title: "Signed Direct Upload, WebP 92% & Blur-Up LQIP",
        text: "Tải ảnh thẳng từ trình duyệt lên Cloudinary, tự tạo nhiều kích thước ảnh (w=32, w=480, w=1000) và tải dần theo cuộn trang.",
      },
      {
        category: "ui",
        title: "Zoom Lightbox 1x–4x & Footer 3 cột",
        text: "Hỗ trợ cuộn chuột, pinch-to-zoom cảm ứng, phím tắt mũi tên/+/-/ESC và thiết kế lại chân trang 3 cột.",
      },
      {
        category: "ocr",
        title: "OCR Auto-Fill chuẩn hóa 24/24 thẻ & Spellcheck không lag",
        text: "Cải thiện tách khung kỹ năng thường + Diễn Sinh Kỹ, nhận diện tên chữ thư pháp và tăng tốc bộ soát lỗi gấp ~500 lần.",
      },
    ],
  },
  {
    version: "v0.5.0 – v0.8.0",
    date: "11/2026",
    title: "Watermark phía Server, Trang Admin 4 Tab & OCR Tự điền theo vùng",
    summary:
      "Bảo vệ ảnh thẻ bằng watermark ghép trực tiếp trên server, xây dựng trung tâm quản trị 4 tab (Ban tài khoản, Tag/Tần suất, Dọn ảnh thừa Cloudinary) và tự điền form bằng OCR.",
    items: [
      {
        category: "feature",
        title: "Bảo vệ ảnh Watermark & Tải gốc cho Admin",
        text: "Ghép watermark trực tiếp bằng Sharp trên server cho mọi lượt xem/tải công khai; Admin có nút tải ảnh gốc không dấu.",
      },
      {
        category: "feature",
        title: "Quản trị 4 tab & Tải ảnh không tạo rác (Zero-Orphan)",
        text: "Chỉ đẩy ảnh lên Cloudinary khi bấm Lưu, tự xóa ảnh cũ bị thay thế và cung cấp công cụ quét dọn ảnh mồ côi trong /admin.",
      },
      {
        category: "ocr",
        title: "Autofill OCR theo vùng, Diễn Sinh Kỹ & Máu Chủ/Phó",
        text: "Tự nhận diện Chế độ, Thế lực kép, Mã thẻ, Xưng hào, Châu Liên và tự bật chế độ Máu Chủ/Phó khi phát hiện -0.5 Âm Dương Ngư.",
      },
    ],
  },
  {
    version: "v0.1.0 – v0.4.0",
    date: "10/2026",
    title: "Khởi tạo Tam Quốc Sát Archive",
    summary:
      "Ra mắt nền tảng lưu trữ và tra cứu thẻ bài Tam Quốc Sát hỗ trợ Quốc Chiến, Vương Triều, DIY, So sánh biến thể, Châu Liên 2 chiều và công cụ OCR trình duyệt.",
    items: [
      {
        category: "feature",
        title: "Phân loại Quốc Chiến / Vương Triều / DIY & Liên kết Châu Liên",
        text: "Hỗ trợ 5 thế lực mặc định (Ngụy, Thục, Ngô, Quần, Tấn), chọn đa tướng Châu Liên tự liên kết 2 chiều, chế độ máu đôi Chủ/Phó và tạo Pack cộng đồng.",
      },
      {
        category: "feature",
        title: "So sánh biến thể, Lịch sử chỉnh sửa & Hồ sơ người dùng",
        text: "Tự nhóm các phiên bản cùng tên tướng để so sánh trực quan, tích hợp thông báo chuông/Discord Webhook, bình luận và Import/Export JSON.",
      },
    ],
  },
];
