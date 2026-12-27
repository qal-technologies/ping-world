import { canvasToBlob } from "./imageCanvasEngine.js";

export interface ImageEditorOverlay {
  id: string;
  type: "text" | "rectangle" | "circle";
  x: number;
  y: number;
  color: string;
  text?: string;
}

export type ImageEditorFormat = "image/png" | "image/jpeg" | "image/webp";

export interface ImageEditorExportOptions {
  source: HTMLImageElement;
  width: number;
  height: number;
  rotation?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  filter?: string;
  overlays?: readonly ImageEditorOverlay[];
  format?: ImageEditorFormat;
  quality?: number;
  /** Optional canvas fill; omitted keeps alpha transparent for PNG and WebP. */
  backgroundColor?: string | null;
  maxPixels?: number;
  zoom?: number;
  panX?: number;
  panY?: number;
  previewWidth?: number;
  previewHeight?: number;
}

export interface ImageEditorExportDimensions {
  width: number;
  height: number;
  pixels: number;
}

/** Validate and derive output dimensions without allocating a canvas. */
export function resolveImageEditorExportDimensions(
  width: number,
  height: number,
  rotation = 0,
  maxPixels = 16_000_000,
): ImageEditorExportDimensions {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    width > 8192 ||
    height > 8192 ||
    !Number.isInteger(rotation) ||
    ![0, 90, 180, 270].includes(((rotation % 360) + 360) % 360) ||
    !Number.isSafeInteger(maxPixels) ||
    maxPixels < 1
  ) {
    throw new RangeError("The requested image export dimensions are invalid.");
  }

  const safeWidth = Math.round(width);
  const safeHeight = Math.round(height);
  const quarterTurn = Math.abs(rotation % 180) === 90;
  const outputWidth = quarterTurn ? safeHeight : safeWidth;
  const outputHeight = quarterTurn ? safeWidth : safeHeight;
  const pixels = outputWidth * outputHeight;

  if (!Number.isSafeInteger(pixels) || pixels > maxPixels) {
    throw new RangeError(
      "This image export exceeds the safe pixel limit for the current device.",
    );
  }

  return { width: outputWidth, height: outputHeight, pixels };
}

export interface ImageEditorTransformInput {
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
  zoom?: number;
  panX?: number;
  panY?: number;
}

export interface ImageEditorTransform {
  scaleX: number;
  scaleY: number;
  translateX: number;
  translateY: number;
  zoom: number;
  filterScale: number;
}

/** Convert CSS preview transforms into export-resolution canvas coordinates. */
export function resolveImageEditorTransform(
  input: ImageEditorTransformInput,
): ImageEditorTransform {
  const zoom = input.zoom ?? 1;
  const panX = input.panX ?? 0;
  const panY = input.panY ?? 0;
  if (
    !Number.isFinite(input.width) || input.width < 1 ||
    !Number.isFinite(input.height) || input.height < 1 ||
    !Number.isFinite(input.previewWidth) || input.previewWidth < 1 ||
    !Number.isFinite(input.previewHeight) || input.previewHeight < 1 ||
    !Number.isFinite(zoom) || zoom < 0.1 || zoom > 8 ||
    !Number.isFinite(panX) || !Number.isFinite(panY)
  ) {
    throw new RangeError("The image editor transform is invalid.");
  }
  const scaleX = input.width / input.previewWidth;
  const scaleY = input.height / input.previewHeight;
  return {
    scaleX,
    scaleY,
    translateX: panX * scaleX,
    translateY: panY * scaleY,
    zoom,
    filterScale: Math.sqrt(scaleX * scaleY),
  };
}

function scaleCssFilterBlur(filter: string, scale: number): string {
  return filter.replace(/blur\(\s*(-?[0-9]*\.?[0-9]+)px\s*\)/gi, (_match, amount: string) =>
    `blur(${Math.max(0, Number(amount) * scale)}px)`,
  );
}

/**
 * Render an image and its overlays to a downloadable Blob.
 * This engine is independent of React and can be reused by other image tools.
 */
export async function exportEditedImage(
  options: ImageEditorExportOptions,
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Image export requires a browser canvas.");
  }

  const {
    source,
    rotation = 0,
    flipHorizontal = false,
    flipVertical = false,
    filter = "none",
    overlays = [],
    format = "image/png",
    quality = 0.92,
    backgroundColor,
    maxPixels = 16_000_000,
    zoom = 1,
    panX = 0,
    panY = 0,
  } = options;

  if (
    !source ||
    !source.complete ||
    !source.naturalWidth ||
    !source.naturalHeight
  ) {
    throw new Error("Wait for the image to finish loading before exporting.");
  }

  if (!["image/png", "image/jpeg", "image/webp"].includes(format)) {
    throw new TypeError("Choose PNG, JPEG or WebP for image export.");
  }

  if (!Number.isFinite(quality) || quality < 0 || quality > 1) {
    throw new RangeError("Image export quality must be between 0 and 1.");
  }

  const sourceWidth = Math.round(options.width);
  const sourceHeight = Math.round(options.height);
  const dimensions = resolveImageEditorExportDimensions(
    sourceWidth,
    sourceHeight,
    rotation,
    maxPixels,
  );
  const transform = resolveImageEditorTransform({
    width: sourceWidth,
    height: sourceHeight,
    previewWidth: options.previewWidth ?? sourceWidth,
    previewHeight: options.previewHeight ?? sourceHeight,
    zoom,
    panX,
    panY,
  });
  const exportFilter = scaleCssFilterBlur(filter, transform.filterScale);
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;

  try {
    const context = canvas.getContext("2d", { alpha: format !== "image/jpeg" });
    if (!context) throw new Error("The browser could not create an image canvas.");

    if (backgroundColor) {
      context.fillStyle = backgroundColor;
      context.fillRect(0, 0, canvas.width, canvas.height);
    } else if (format === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.save();
    try {
      context.translate(canvas.width / 2, canvas.height / 2);
      context.translate(transform.translateX, transform.translateY);
      context.rotate((rotation * Math.PI) / 180);
      context.scale(transform.zoom, transform.zoom);
      if (flipHorizontal) context.scale(-1, 1);
      if (flipVertical) context.scale(1, -1);

      if (exportFilter !== "none" && !("filter" in context)) {
        throw new Error("This browser does not support the selected image filters.");
      }
      context.filter = exportFilter;
      context.drawImage(
        source,
        -sourceWidth / 2,
        -sourceHeight / 2,
        sourceWidth,
        sourceHeight,
      );

      // Effects belong to the photo layer; text and shape overlays stay crisp.
      context.filter = "none";
      for (const overlay of overlays) {
        if (
          !Number.isFinite(overlay.x) ||
          !Number.isFinite(overlay.y) ||
          !overlay.color
        ) {
          continue;
        }

        const x = (Math.max(0, Math.min(100, overlay.x)) / 100) * sourceWidth -
          sourceWidth / 2;
        const y = (Math.max(0, Math.min(100, overlay.y)) / 100) * sourceHeight -
          sourceHeight / 2;
        context.fillStyle = overlay.color;

        if (overlay.type === "rectangle") {
          context.fillRect(
            x - sourceWidth * 0.08,
            y - sourceHeight * 0.06,
            sourceWidth * 0.16,
            sourceHeight * 0.12,
          );
        } else if (overlay.type === "circle") {
          context.beginPath();
          context.arc(
            x,
            y,
            Math.min(sourceWidth, sourceHeight) * 0.07,
            0,
            Math.PI * 2,
          );
          context.fill();
        } else {
          context.font = `bold ${Math.max(16, sourceWidth * 0.045)}px sans-serif`;
          context.textBaseline = "alphabetic";
          context.fillText(
            overlay.text || "Text",
            x,
            y,
            sourceWidth * 0.8,
          );
        }
      }
    } finally {
      context.restore();
    }

    return await canvasToBlob(canvas, format, quality);
  } finally {
    // Release the potentially large backing store after the Blob is created.
    canvas.width = 0;
    canvas.height = 0;
  }
}
