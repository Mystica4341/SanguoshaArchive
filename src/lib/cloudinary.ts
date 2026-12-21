import { v2 as cloudinary } from "cloudinary";
import { isCloudinaryConfigured } from "./supabase/config";

function initCloudinary() {
  if (!isCloudinaryConfigured()) {
    return false;
  }
  cloudinary.config({
    cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return true;
}

export interface SignedUploadParams {
  signature: string;
  timestamp: number;
  cloudName: string;
  apiKey: string;
  folder: string;
}

export function createCloudinarySignedParams(): SignedUploadParams | null {
  if (!initCloudinary()) return null;

  const timestamp = Math.round(Date.now() / 1000);
  const folder =
    process.env.CLOUDINARY_UPLOAD_FOLDER || "sanguosha-archive/cards";

  const signature = cloudinary.utils.api_sign_request(
    { timestamp, folder },
    process.env.CLOUDINARY_API_SECRET!
  );

  return {
    signature,
    timestamp,
    cloudName: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME!,
    apiKey: process.env.CLOUDINARY_API_KEY!,
    folder,
  };
}

export async function uploadBufferToCloudinary(
  fileBuffer: Buffer,
  filename?: string
): Promise<{ url: string; public_id: string }> {
  if (!initCloudinary()) {
    throw new Error("Cloudinary chưa được cấu hình trong biến môi trường.");
  }

  const folder =
    process.env.CLOUDINARY_UPLOAD_FOLDER || "sanguosha-archive/cards";

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        use_filename: Boolean(filename),
        unique_filename: true,
        transformation: [{ quality: "auto", fetch_format: "auto" }],
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("Upload lên Cloudinary thất bại."));
          return;
        }
        resolve({
          url: result.secure_url,
          public_id: result.public_id,
        });
      }
    );

    stream.end(fileBuffer);
  });
}

export async function deleteCloudinaryImages(publicIds: string[]): Promise<void> {
  if (!publicIds.length || !initCloudinary()) return;
  try {
    await Promise.allSettled(
      publicIds.map((pid) => cloudinary.uploader.destroy(pid))
    );
  } catch {
    // Non-blocking cleanup
  }
}
