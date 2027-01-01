import { optimizeImageForStorage as optimizeBrowserImageForStorage } from "@ping-world/platform-web";

/** App-level compatibility wrapper; the reusable implementation lives in platform-web. */
export function optimizeImageForStorage(
  input: Blob,
  maxDimension = 2400,
  quality = 0.82,
  signal?: AbortSignal,
): Promise<Blob> {
  return optimizeBrowserImageForStorage(input, { maxDimension, quality, signal });
}
