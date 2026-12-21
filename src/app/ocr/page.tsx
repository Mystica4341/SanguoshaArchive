import { ScanText } from "lucide-react";
import { OcrStudio } from "@/components/OcrStudio";

export const metadata = {
  title: "OCR Thẻ Bài Miễn Phí (Không Quota) — Tam Quốc Sát Archive",
};

export default function OcrPage() {
  return (
    <div className="space-y-6">
      <section className="surface-card rounded-2xl p-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
          <ScanText className="h-3.5 w-3.5" />
          Browser OCR • 100% Miễn phí &amp; Không giới hạn lượt (0 Quota)
        </div>
        <h1 className="font-serif-title mt-2.5 text-2xl sm:text-3xl font-bold">
          Trạm Quét OCR Thẻ Bài
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-[var(--text-secondary)]">
          Upload hoặc nhấn <kbd className="rounded border gold-border px-1.5 py-0.5 font-mono text-xs">Ctrl+V</kbd> để dán ảnh lá bài (tiếng Việt hoặc tiếng Trung). Kéo khung chọn vùng chữ và bật bộ lọc tăng tương phản để quét chính xác, sau đó nhấn 1 nút để chuyển thẳng sang form tạo lá bài mới.
        </p>
      </section>

      <OcrStudio />
    </div>
  );
}
