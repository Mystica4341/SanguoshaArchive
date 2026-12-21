import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { isCloudinaryConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import {
  deleteCloudinaryImages,
  uploadBufferToCloudinary,
} from "@/lib/cloudinary";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Chế độ xem trước: Cần cấu hình Supabase & Cloudinary trong .env.local để upload ảnh." },
      { status: 503 }
    );
  }

  const { user } = await getCurrentUserWithProfile();
  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để tải ảnh lên." },
      { status: 401 }
    );
  }

  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      {
        error:
          "Cloudinary chưa được cấu hình. Hãy điền NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET vào .env.local.",
      },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Không tìm thấy tệp hình ảnh tải lên." },
        { status: 400 }
      );
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Chỉ chấp nhận tệp hình ảnh (PNG, JPG, WebP...)." },
        { status: 400 }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Kích thước ảnh tối đa là 10MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const uploaded = await uploadBufferToCloudinary(buffer, file.name);

    return NextResponse.json(uploaded, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Upload ảnh lên Cloudinary thất bại.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const { profile } = await getCurrentUserWithProfile();
  if (!profile) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { public_id?: string };
    if (!body.public_id) {
      return NextResponse.json({ error: "Thiếu public_id." }, { status: 400 });
    }
    await deleteCloudinaryImages([body.public_id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Xóa ảnh thất bại." }, { status: 500 });
  }
}
