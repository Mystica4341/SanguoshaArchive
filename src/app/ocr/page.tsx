import { ScanText } from "lucide-react";
import { OcrStudio } from "@/components/OcrStudio";

export const metadata = {
  title: "OCR — Tam Quốc Sát Archive",
};

export default function OcrPage() {
  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl surface-card px-6 py-5">
        <div className="flex items-center gap-3">
          <ScanText className="h-6 w-6 text-[var(--accent-gold)] shrink-0" />
          <h1 className="font-serif-title text-2xl sm:text-3xl font-bold tracking-tight">
            OCR
          </h1>
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          Tải ảnh hoặc dán{" "}
          <kbd className="rounded border gold-border px-2 py-0.5 font-mono text-xs text-[var(--text-primary)]">
            Ctrl+V
          </kbd>{" "}
          để quét chữ Việt / Trung.
        </p>
      </section>

      <OcrStudio />
    </div>
  );
}
