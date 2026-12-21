/**
 * Client-side image optimization, direct Cloudinary upload, and proxy size URL helpers.
 */

export interface SignedUploadResponse {
  signature: string;
  timestamp: number;
  cloudName: string;
  apiKey: string;
  folder: string;
}

export interface OptimizeImageOptions {
  /** Max length of longest edge in pixels (default 1600 — sharp for card text & Retina displays) */
  maxEdge?: number;
  /** WebP quality 0..1 (default 0.92 — visually indistinguishable from lossless) */
  quality?: number;
  /** Skip optimization and upload original bytes untouched */
  keepOriginal?: boolean;
}

export interface OptimizeImageResult {
  file: File;
  wasOptimized: boolean;
  originalBytes: number;
  finalBytes: number;
}

/**
 * Lightly compress & resize an oversized image to crisp WebP (92% quality, max 1600px)
 * directly in the browser before upload. Skips animated GIFs or when original is already smaller.
 */
export async function optimizeImageFileForUpload(
  file: File,
  options: OptimizeImageOptions = {}
): Promise<OptimizeImageResult> {
  const { maxEdge = 1600, quality = 0.92, keepOriginal = false } = options;

  if (
    keepOriginal ||
    typeof window === "undefined" ||
    file.type === "image/gif" ||
    file.type === "image/svg+xml"
  ) {
    return {
      file,
      wasOptimized: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }

  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;

    let targetW = width;
    let targetH = height;
    const longest = Math.max(width, height);
    if (longest > maxEdge) {
      const scale = maxEdge / longest;
      targetW = Math.max(1, Math.round(width * scale));
      targetH = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return {
        file,
        wasOptimized: false,
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality)
    );

    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return {
        file,
        wasOptimized: false,
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "card-image";
    const optimizedFile = new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      wasOptimized: true,
      originalBytes: file.size,
      finalBytes: optimizedFile.size,
    };
  } catch {
    return {
      file,
      wasOptimized: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }
}

/**
 * Fetch Cloudinary signed params once per batch (can be reused across parallel uploads).
 */
export async function fetchCloudinarySignParams(): Promise<SignedUploadResponse | null> {
  try {
    const res = await fetch("/api/upload/sign", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as SignedUploadResponse;
  } catch {
    return null;
  }
}

/**
 * Upload an image directly to Cloudinary using signed params (skipping the Next.js server hop),
 * falling back cleanly to `/api/upload` if direct upload is unavailable.
 */
export async function uploadImageFast(
  rawFile: File,
  options: OptimizeImageOptions & {
    signedParams?: SignedUploadResponse | null;
  } = {}
): Promise<{ url: string; public_id: string }> {
  const { file } = await optimizeImageFileForUpload(rawFile, options);

  const signed =
    options.signedParams !== undefined
      ? options.signedParams
      : await fetchCloudinarySignParams();

  if (signed?.signature && signed.cloudName && signed.apiKey) {
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("api_key", signed.apiKey);
      fd.append("timestamp", String(signed.timestamp));
      fd.append("signature", signed.signature);
      fd.append("folder", signed.folder);

      const directRes = await fetch(
        `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
        {
          method: "POST",
          body: fd,
        }
      );

      if (directRes.ok) {
        const directData = (await directRes.json()) as {
          secure_url?: string;
          public_id?: string;
        };
        if (directData.secure_url && directData.public_id) {
          return {
            url: directData.secure_url,
            public_id: directData.public_id,
          };
        }
      }
    } catch {
      // Fall through to server proxy upload below
    }
  }

  // Fallback: standard server upload route
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Upload ảnh lên Cloudinary thất bại.");
  }
  return {
    url: data.url as string,
    public_id: data.public_id as string,
  };
}

/**
 * Append a target width (`w=480` for grids, `w=1000` for detail views) to our
 * `/api/card-image/...` proxy URL so images load 5-10x faster while staying crisp.
 */
export function withCardImageWidth(
  url: string | null | undefined,
  width: number
): string {
  if (!url) return "";
  if (!url.startsWith("/api/card-image/")) return url;
  const [base, query = ""] = url.split("?");
  const params = new URLSearchParams(query);
  params.set("w", String(width));
  return `${base}?${params.toString()}`;
}

/**
 * Strip `w=` from a `/api/card-image/...` URL so Zoom Lightbox and Download
 * always fetch full native resolution.
 */
export function getFullResCardImageUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (!url.startsWith("/api/card-image/")) return url;
  const [base, query = ""] = url.split("?");
  const params = new URLSearchParams(query);
  params.delete("w");
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * Build the ultra-tiny (~1KB) blurred LQIP placeholder URL (`?w=32`) for a card image.
 * Always strips `original=1` so the 32px blur loads instantaneously from public cache
 * even for Admin accounts, while the crisp target image still respects `original=1`.
 */
export function getCardImageLqipUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("blob:") || url.startsWith("data:")) return null;
  if (url.startsWith("/api/card-image/")) {
    const [base] = url.split("?");
    return `${base}?w=32`;
  }
  if (url.includes("res.cloudinary.com/") && url.includes("/image/upload/")) {
    return url.replace(
      "/image/upload/",
      "/image/upload/f_auto,q_auto:low,w_32,e_blur:200,c_limit/"
    );
  }
  return null;
}

