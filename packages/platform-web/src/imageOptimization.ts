import { processImage } from "../../core/src/imageProcessing.js";
import { browserImageCodec } from "./imageCodec.js";

export interface ImageStorageOptimizationOptions {
  maxDimension?: number;
  quality?: number;
  signal?: AbortSignal;
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

async function encodeCandidate(
  input: Blob,
  format: "image/webp" | "image/jpeg",
  maxDimension: number,
  quality: number,
  signal?: AbortSignal,
): Promise<Blob | null> {
  try {
    const output = await processImage(input, browserImageCodec, {
      maxWidth: maxDimension,
      maxHeight: maxDimension,
      quality,
      format,
    }, signal);
    return output.type === format ? output : null;
  } catch (error) {
    if (isAbort(error)) throw error;
    return null;
  }
}

/**
 * Prepare still images for cloud storage and transfer.
 * WebP is preferred; JPEG is a compatibility fallback only when it cannot
 * discard alpha transparency. Original bytes win whenever they are smaller.
 * Animated and vector formats are preserved.
 */
export async function optimizeImageForStorage(
  input: Blob,
  options: ImageStorageOptimizationOptions = {},
): Promise<Blob> {
  const type = input.type.toLowerCase().split(";")[0];
  if (!type.startsWith("image/") || type === "image/svg+xml" ||
      type === "image/gif" || type === "image/apng" || type === "image/avif" ||
      type === "image/webp") return input;

  const maxDimension = options.maxDimension ?? 2400;
  const quality = options.quality ?? 0.82;
  if (!Number.isInteger(maxDimension) || maxDimension < 1) {
    throw new RangeError("maxDimension must be a positive integer.");
  }
  if (!Number.isFinite(quality) || quality < 0 || quality > 1) {
    throw new RangeError("quality must be between 0 and 1.");
  }
  if (options.signal?.aborted) {
    const error = new Error("Image optimization was cancelled.");
    error.name = "AbortError";
    throw error;
  }

  const webp = await encodeCandidate(input, "image/webp", maxDimension, quality, options.signal);
  let smallest = webp && webp.size < input.size ? webp : input;

  // Compare a JPEG candidate only for JPEG sources, whose pixels are opaque.
  // Other formats may contain alpha; WebP retains it without flattening.
  if (type === "image/jpeg") {
    const jpeg = await encodeCandidate(input, "image/jpeg", maxDimension, quality, options.signal);
    if (jpeg && jpeg.size < smallest.size) smallest = jpeg;
  }

  return smallest;
}

/**
 * Encode a user-selected still image as WebP for local appearance assets.
 * Unlike storage optimization, this guarantees WebP output so preference
 * storage never embeds an unexpectedly large original PNG/JPEG.
 */
export async function encodeImageAsWebP(
  input: Blob,
  options: { maxDimension?: number; quality?: number; signal?: AbortSignal } = {},
): Promise<Blob> {
  const type = input.type.toLowerCase().split(";")[0];
  if (!["image/png", "image/jpeg", "image/webp"].includes(type)) {
    throw new TypeError("Choose a PNG, JPEG or WebP image.");
  }
  if (!input.size) throw new TypeError("The selected image is empty.");

  const maxDimension = options.maxDimension ?? 1440;
  const quality = options.quality ?? 0.72;
  if (!Number.isInteger(maxDimension) || maxDimension < 1 || maxDimension > 4096) {
    throw new RangeError("maxDimension must be between 1 and 4096 pixels.");
  }
  if (!Number.isFinite(quality) || quality < 0.35 || quality > 0.9) {
    throw new RangeError("WebP quality must be between 0.35 and 0.9.");
  }
  if (options.signal?.aborted) {
    const error = new Error("Image processing was cancelled.");
    error.name = "AbortError";
    throw error;
  }

  const output = await processImage(input, browserImageCodec, {
    maxWidth: maxDimension,
    maxHeight: maxDimension,
    quality,
    format: "image/webp",
  }, options.signal);
  if (output.type !== "image/webp") {
    throw new Error("This browser could not encode the background image as WebP.");
  }
  return output;
}
