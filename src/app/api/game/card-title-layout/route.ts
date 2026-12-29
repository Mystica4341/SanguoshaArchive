import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Local-dev-only helper so the user can save hand-tuned UVN But Long 2 card
 * title coordinates directly into src/data/card-title-layout.json in 1 click.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      {
        error:
          "Chỉ cho phép ghi trực tiếp vào file khi chạy local dev. Hãy dùng nút Copy JSON.",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      enabled?: unknown;
      cards?: Record<string, unknown>;
    };
    if (
      typeof body?.enabled !== "boolean" ||
      !body.cards ||
      typeof body.cards !== "object"
    ) {
      return NextResponse.json(
        { error: "Dữ liệu cấu hình card-title-layout không hợp lệ." },
        { status: 400 }
      );
    }

    const filePath = path.join(
      process.cwd(),
      "src",
      "data",
      "card-title-layout.json"
    );
    await fs.writeFile(filePath, JSON.stringify(body, null, 2) + "\n", "utf8");
    return NextResponse.json({
      ok: true,
      message: "Đã lưu vào src/data/card-title-layout.json!",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Ghi file card-title-layout.json thất bại.",
      },
      { status: 500 }
    );
  }
}
