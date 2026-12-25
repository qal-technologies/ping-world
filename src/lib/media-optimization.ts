import { processImage } from "@ping-world/core";
import { browserImageCodec } from "@ping-world/platform-web";

/** Reusable local image optimization shared by media, uploads and document workflows. */
export async function optimizeImageForStorage(
  input: Blob,
  maxDimension = 2400,
  quality = 0.82,
  signal?: AbortSignal,
): Promise<Blob> {
  if (!input.type.startsWith("image/") || input.type === "image/svg+xml" || input.type === "image/gif") {
    return input;
  }
  try {
    const optimized = await processImage(input, browserImageCodec, {
      maxWidth: maxDimension,
      maxHeight: maxDimension,
      quality,
      format: "image/webp",
    }, signal);
    return optimized.size < input.size ? optimized : input;
  } catch (error) {
    if (signal?.aborted) throw error;
    // Optimization is progressive enhancement; preserve the original on unsupported formats.
    return input;
  }
}
