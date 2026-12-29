import Link from "next/link";
import { ScrollText } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center surface-card rounded-2xl p-8 space-y-4">
      <ScrollText className="mx-auto h-10 w-10 text-[var(--accent-gold)] opacity-80" />
      <h1 className="font-serif-title text-2xl font-bold">
        Không tìm thấy trang hoặc lá bài
      </h1>
      <p className="text-sm text-[var(--text-secondary)]">
        Lá bài bạn tìm kiếm có thể đã bị đổi đường dẫn hoặc bị xóa bởi quản trị viên.
      </p>
      <div className="flex flex-wrap justify-center gap-2 pt-2">
        <Link
          href="/guozhan"
          className="rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--accent-on-primary)]"
        >
          Về Quốc Chiến
        </Link>
        <Link
          href="/standard"
          className="rounded-lg border gold-border px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
        >
          Về Vương Triều
        </Link>
        <Link
          href="/diy"
          className="rounded-lg border gold-border px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
        >
          Về DIY
        </Link>
      </div>
    </div>
  );
}
