import { canvasToBlob } from "./imageCanvasEngine.js";

export type DomCaptureImageType = "image/png" | "image/jpeg" | "image/webp";

export interface DomCaptureOptions {
  scale?: number;
  backgroundColor?: string | null;
  imageTimeoutMs?: number;
  maxPixels?: number;
  type?: DomCaptureImageType;
  quality?: number;
  omitSelectors?: readonly string[];
  disableBackdropFilter?: boolean;
  crossOriginImages?: boolean;
  signal?: AbortSignal;
  onClone?: (document: Document) => void;
}

export interface DomCaptureDimensions {
  width: number;
  height: number;
  pixels: number;
}

/** Validate capture size before allocating a potentially large canvas. */
export function resolveDomCaptureDimensions(
  width: number,
  height: number,
  scale = 1,
  maxPixels = 16_000_000,
): DomCaptureDimensions {
  if (
    !Number.isFinite(width) || !Number.isFinite(height) ||
    width <= 0 || height <= 0 ||
    !Number.isFinite(scale) || scale <= 0 || scale > 8 ||
    !Number.isSafeInteger(maxPixels) || maxPixels <= 0
  ) {
    throw new RangeError("The requested DOM capture dimensions are invalid.");
  }

  const outputWidth = Math.ceil(width * scale);
  const outputHeight = Math.ceil(height * scale);
  const pixels = outputWidth * outputHeight;
  if (!Number.isSafeInteger(pixels) || pixels > maxPixels) {
    throw new RangeError("This export is too large for the current device. Reduce the export scale or content size.");
  }
  return { width: outputWidth, height: outputHeight, pixels };
}

/**
 * Reduce an oversized requested scale to the largest safe scale for the
 * current pixel budget. This keeps high-DPI card/avatar exports usable on
 * smaller devices instead of failing after the user presses Export.
 */
export function resolveDomCaptureScale(
  width: number,
  height: number,
  requestedScale = 1,
  maxPixels = 16_000_000,
): number {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    !Number.isFinite(requestedScale) ||
    requestedScale <= 0 ||
    requestedScale > 8 ||
    !Number.isSafeInteger(maxPixels) ||
    maxPixels <= 0
  ) {
    throw new RangeError("The requested DOM capture scale is invalid.");
  }

  const basePixels = Math.ceil(width) * Math.ceil(height);
  if (!Number.isSafeInteger(basePixels) || basePixels > maxPixels) {
    throw new RangeError("This content is too large to export safely on the current device.");
  }

  const maxScale = Math.sqrt(maxPixels / (width * height));
  // Keep a small margin for rounding and renderer-specific fractional bounds.
  const safeScale = Math.min(requestedScale, maxScale * 0.995);
  return Math.max(0.5, Math.floor(safeScale * 100) / 100);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error("Image export was cancelled.");
    error.name = "AbortError";
    throw error;
  }
}

/**
 * Give fonts and image elements already present in the preview a chance to
 * finish decoding before the renderer snapshots the DOM. A bounded wait keeps
 * a broken remote asset from hanging an export indefinitely.
 */
async function waitForCaptureAssets(
  element: HTMLElement,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<void> {
  throwIfAborted(signal);
  const images = Array.from(element.querySelectorAll("img"));
  const imageReady = Promise.all(
    images.map(async (image) => {
      if (typeof image.decode === "function") {
        await image.decode().catch(() => undefined);
        return;
      }
      if (image.complete) return;
      await new Promise<void>((resolve) => {
        const finish = () => {
          image.removeEventListener("load", finish);
          image.removeEventListener("error", finish);
          resolve();
        };
        image.addEventListener("load", finish, { once: true });
        image.addEventListener("error", finish, { once: true });
      });
    }),
  );
  const fontsReady = document.fonts?.ready ?? Promise.resolve();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let abortHandler: (() => void) | undefined;
  try {
    await Promise.race([
      Promise.all([imageReady, fontsReady]).then(() => undefined),
      new Promise<void>((resolve) => {
        timeout = setTimeout(resolve, timeoutMs);
      }),
      signal
        ? new Promise<void>((_, reject) => {
            abortHandler = () => {
              const error = new Error("Image export was cancelled.");
              error.name = "AbortError";
              reject(error);
            };
            signal.addEventListener("abort", abortHandler, { once: true });
          })
        : new Promise<void>(() => undefined),
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
    if (abortHandler) signal?.removeEventListener("abort", abortHandler);
  }
  throwIfAborted(signal);
}

/**
 * Shared DOM-to-canvas renderer for profile pictures, business cards,
 * composer previews and other visual exports. CSS Color 4 values are handled
 * by html2canvas-pro; no grey fallback or lossy style rewriting is applied.
 */
export async function renderElementToCanvas(
  element: HTMLElement,
  options: DomCaptureOptions = {},
): Promise<HTMLCanvasElement> {
  if (typeof document === "undefined" || !element?.isConnected) {
    throw new Error("The element to export is not available in the document.");
  }

  const requestedScale = options.scale ?? 1;
  const maxPixels = options.maxPixels ?? 16_000_000;
  const bounds = element.getBoundingClientRect();
  const scale = resolveDomCaptureScale(
    bounds.width,
    bounds.height,
    requestedScale,
    maxPixels,
  );
  const dimensions = resolveDomCaptureDimensions(
    bounds.width,
    bounds.height,
    scale,
    maxPixels,
  );
  await waitForCaptureAssets(
    element,
    options.imageTimeoutMs ?? 10_000,
    options.signal,
  );

  // Load the DOM renderer only when a capture is requested. This keeps the
  // framework-independent helpers importable in Node and avoids loading the
  // browser renderer into tools that only need image codecs or file routing.
  const { default: html2canvas } = await import("html2canvas-pro");
  const canvas = await html2canvas(element, {
    scale,
    backgroundColor: options.backgroundColor ?? null,
    logging: false,
    useCORS: true,
    allowTaint: false,
    imageTimeout: options.imageTimeoutMs ?? 10_000,
    signal: options.signal,
    onclone: (clonedDocument) => {
      if (options.crossOriginImages !== false) {
        clonedDocument.querySelectorAll("img").forEach((image) => {
          image.crossOrigin = "anonymous";
        });
      }

      if (options.disableBackdropFilter) {
        clonedDocument.querySelectorAll<HTMLElement>("*").forEach((node) => {
          node.style.backdropFilter = "none";
          node.style.setProperty("-webkit-backdrop-filter", "none");
        });
      }

      for (const selector of options.omitSelectors ?? []) {
        try {
          clonedDocument.querySelectorAll(selector).forEach((node) => node.remove());
        } catch {
          throw new TypeError(`Invalid DOM capture omission selector: ${selector}`);
        }
      }
      options.onClone?.(clonedDocument);
    },
  });

  throwIfAborted(options.signal);
  if (canvas.width !== dimensions.width || canvas.height !== dimensions.height) {
    // The renderer can round fractional layout dimensions differently. Enforce
    // the actual output bound before returning the canvas to callers.
    if (canvas.width * canvas.height > maxPixels) {
      canvas.width = 0;
      canvas.height = 0;
      throw new RangeError("The browser produced an export canvas above the configured pixel limit.");
    }
  }
  return canvas;
}

export async function captureElementToBlob(
  element: HTMLElement,
  options: DomCaptureOptions = {},
): Promise<Blob> {
  const canvas = await renderElementToCanvas(element, options);
  try {
    return await canvasToBlob(
      canvas,
      options.type ?? "image/png",
      options.quality ?? 0.92,
    );
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
