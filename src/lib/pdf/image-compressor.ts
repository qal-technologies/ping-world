import { processImageWithMetadata } from "@ping-world/core";
import { browserImageCodec } from "@ping-world/platform-web";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("Could not read the processed image."));
    reader.onerror = () => reject(new Error("Could not read the processed image."));
    reader.readAsDataURL(blob);
  });
}

/** Convert an image source to a bounded JPEG using the shared image engine. */
export async function compressImageForPdf(
  src: string,
  maxWidth = 800,
  maxHeight = 800,
  quality = 0.75,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const fallback = { dataUrl: src, width: 400, height: 400 };
  try {
    const response = await fetch(src);
    if (!response.ok) return fallback;
    const source = await response.blob();
    const processed = await processImageWithMetadata(source, browserImageCodec, {
      maxWidth,
      maxHeight,
      quality,
      format: "image/jpeg",
    });
    return {
      dataUrl: await blobToDataUrl(processed.output),
      width: processed.width,
      height: processed.height,
    };
  } catch {
    // Preserve the prior non-blocking behavior if decoding or local encoding is unavailable.
    return fallback;
  }
}
