/** Downscales images before sending (spec 8.7): faster upload, fewer tokens. */

export const MAX_EDGE = 1568;
/** Keep well below the 5 MB per-image API limit after base64 encoding. */
const MAX_BYTES = 3_500_000;

export type ImageMediaType = "image/png" | "image/jpeg";

export interface PreparedImage {
  mediaType: ImageMediaType;
  /** Base64 without the data URL prefix. */
  data: string;
  previewUrl: string;
  width: number;
  height: number;
}

export function targetSize(width: number, height: number, maxEdge = MAX_EDGE): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Data URLs (not blob URLs) so previews survive a reload from the database. */
export function dataUrl(mediaType: ImageMediaType, data: string): string {
  return `data:${mediaType};base64,${data}`;
}

/** Image files from a paste or drop. */
export function imageFiles(items: DataTransferItemList | FileList): File[] {
  if (items instanceof FileList) return Array.from(items).filter((f) => f.type.startsWith("image/"));
  return Array.from(items)
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter((f): f is File => f !== null);
}

async function toBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("could not read image"));
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

/**
 * Screenshots stay PNG so text stays sharp. Photos become JPEG when that is smaller.
 */
export async function prepareImage(blob: Blob, preferPng: boolean): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(blob);
  const size = targetSize(bitmap.width, bitmap.height);
  const canvas = new OffscreenCanvas(size.width, size.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas not available");
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();

  const png = await canvas.convertToBlob({ type: "image/png" });
  let out: Blob = png;
  if (!preferPng || png.size > MAX_BYTES) {
    const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
    if (jpeg.size < png.size) out = jpeg;
  }
  if (out.size > MAX_BYTES) throw new Error("Image is too large even after downscaling.");

  const mediaType: ImageMediaType = out.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const data = await toBase64(out);
  return { mediaType, data, previewUrl: dataUrl(mediaType, data), width: size.width, height: size.height };
}
