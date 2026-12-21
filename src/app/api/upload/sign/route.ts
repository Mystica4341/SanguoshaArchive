import { NextResponse } from "next/server";
import { requireActiveUser } from "@/lib/auth-guard";
import {
  isCloudinaryConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createCloudinarySignedParams } from "@/lib/cloudinary";

export const runtime = "nodejs";

/**
 * Return short-lived Cloudinary signed upload parameters so the browser
 * can upload images directly to Cloudinary CDN (skipping the Vercel proxy hop).
 */
export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase & Cloudinary." },
      { status: 503 }
    );
  }

  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      { error: "Cloudinary chưa được cấu hình." },
      { status: 503 }
    );
  }

  const params = createCloudinarySignedParams();
  if (!params) {
    return NextResponse.json(
      { error: "Không thể tạo chữ ký upload Cloudinary." },
      { status: 500 }
    );
  }

  return NextResponse.json(params, {
    status: 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}
