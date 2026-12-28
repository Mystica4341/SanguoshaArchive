import { ScanText } from "lucide-react";
import { OcrStudio } from "@/components/OcrStudio";
import { getSkillTaxonomy } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "OCR — Tam Quốc Sát Archive",
};

export default async function OcrPage() {
  const skillTaxonomy = await getSkillTaxonomy();

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl surface-card px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ScanText className="h-5 w-5 text-[var(--accent-gold)] shrink-0" />
          <h1 className="font-serif-title text-xl sm:text-2xl font-bold tracking-tight">
            OCR
          </h1>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Tải ảnh hoặc dán{" "}
          <kbd className="rounded border gold-border px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
            Ctrl+V
          </kbd>{" "}
          để quét chữ Việt / Trung.
        </p>
      </section>

      <OcrStudio skillTaxonomy={skillTaxonomy} />
    </div>
  );
}
