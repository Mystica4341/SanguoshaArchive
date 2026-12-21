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

export function getCloudinaryFolder(): string {
  return (process.env.CLOUDINARY_UPLOAD_FOLDER || "sanguosha-archive/cards").replace(
    /^\/+|\/+$/g,
    ""
  );
}

/**
 * Extract Cloudinary `public_id` from a `res.cloudinary.com` delivery URL
 * if it belongs to our configured cloud & folder.
 */
export function extractCloudinaryPublicIdFromUrl(
  url?: string | null
): string | null {
  if (!url) return null;
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (!cloudName || !url.includes(`res.cloudinary.com/${cloudName}/`)) {
    return null;
  }
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?(?:\?.*)?$/);
  if (!match?.[1]) return null;
  // Strip any transformation segments before the folder path if present
  const folder = getCloudinaryFolder();
  const folderIdx = match[1].indexOf(folder);
  if (folderIdx >= 0) {
    return match[1].slice(folderIdx);
  }
  return match[1];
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
  const folder = getCloudinaryFolder();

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

  const folder = getCloudinaryFolder();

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
  const uniqueIds = Array.from(new Set(publicIds.filter(Boolean)));
  if (!uniqueIds.length || !initCloudinary()) return;
  try {
    await Promise.allSettled(
      uniqueIds.map((pid) => cloudinary.uploader.destroy(pid))
    );
  } catch {
    // Non-blocking cleanup
  }
}

export interface CloudinaryResourceSummary {
  public_id: string;
  secure_url: string;
  bytes: number;
  created_at: string;
  format: string;
}

export async function listCloudinaryFolderResources(): Promise<
  CloudinaryResourceSummary[]
> {
  if (!initCloudinary()) {
    throw new Error("Cloudinary chưa được cấu hình.");
  }

  const prefix = `${getCloudinaryFolder()}/`;
  const all: CloudinaryResourceSummary[] = [];
  let nextCursor: string | undefined = undefined;

  for (let page = 0; page < 10; page++) {
    const res = (await cloudinary.api.resources({
      type: "upload",
      resource_type: "image",
      prefix,
      max_results: 500,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    })) as {
      resources?: CloudinaryResourceSummary[];
      next_cursor?: string;
    };

    if (res.resources) {
      all.push(
        ...res.resources.map((r) => ({
          public_id: r.public_id,
          secure_url: r.secure_url,
          bytes: r.bytes ?? 0,
          created_at: r.created_at ?? "",
          format: r.format ?? "",
        }))
      );
    }

    if (!res.next_cursor) break;
    nextCursor = res.next_cursor;
  }

  return all;
}
