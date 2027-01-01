import type { ImageProcessingCodec } from "../../core/src/imageProcessing.js";

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error("Image processing was cancelled.");
    error.name = "AbortError";
    throw error;
  }
}

async function decodeWithElement(source: Blob, signal?: AbortSignal) {
  if (typeof Image === "undefined" || typeof URL === "undefined") {
    throw new Error("This browser does not provide an image decoder.");
  }
  const objectUrl = URL.createObjectURL(source);
  const image = new Image();
  image.decoding = "async";
  try {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        image.onload = null;
        image.onerror = null;
        signal?.removeEventListener("abort", onAbort);
      };
      const onAbort = () => {
        cleanup();
        image.src = "";
        const error = new Error("Image processing was cancelled.");
        error.name = "AbortError";
        reject(error);
      };
      image.onload = () => { cleanup(); resolve(); };
      image.onerror = () => { cleanup(); reject(new Error("The selected file could not be decoded as an image.")); };
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) return onAbort();
      image.src = objectUrl;
    });
    throwIfAborted(signal);
    return { image, width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode the processed image."));
    }, type, quality);
  });
}

/** Browser image codec using ImageBitmap and OffscreenCanvas when available, with DOM canvas fallback. */
export const browserImageCodec: ImageProcessingCodec<Blob, CanvasImageSource, Blob> = {
  async decode(source, signal) {
    throwIfAborted(signal);
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(source);
      try {
        throwIfAborted(signal);
        return {
          image: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          dispose: () => bitmap.close(),
        };
      } catch (error) {
        bitmap.close();
        throw error;
      }
    }
    const decoded = await decodeWithElement(source, signal);
    return { ...decoded, dispose: () => { decoded.image.src = ""; } };
  },

  async encode(image, options, signal) {
    throwIfAborted(signal);
    const { width, height, format, quality } = options;

    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(width, height);
      try {
        const context = canvas.getContext("2d", { alpha: format === "image/png" });
        if (!context) throw new Error("A 2D canvas context is unavailable.");
        if (format === "image/jpeg") {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, width, height);
        }
        context.drawImage(image, 0, 0, width, height);
        throwIfAborted(signal);
        const blob = await canvas.convertToBlob({ type: format, quality });
        throwIfAborted(signal);
        if (blob.type !== format) throw new Error(`Requested ${format}, but this browser encoded ${blob.type || "an unknown format"}.`);
        return blob;
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    if (typeof document === "undefined") throw new Error("Canvas image encoding is unavailable.");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    try {
      const context = canvas.getContext("2d", { alpha: format === "image/png" });
      if (!context) throw new Error("A 2D canvas context is unavailable.");
      if (format === "image/jpeg") {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(image, 0, 0, width, height);
      throwIfAborted(signal);
      const blob = await canvasToBlob(canvas, format, quality);
      throwIfAborted(signal);
      if (blob.type !== format) throw new Error(`Requested ${format}, but this browser encoded ${blob.type || "an unknown format"}.`);
      return blob;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  },
};
