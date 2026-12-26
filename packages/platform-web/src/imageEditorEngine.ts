import { canvasToBlob } from "./imageCanvasEngine";

export type ImageEditorOverlay =
  | {
      id: string;
      type: "text";
      x: number;
      y: number;
      color: string;
      text?: string;
    }
  | {
      id: string;
      type: "rectangle" | "circle";
      x: number;
      y: number;
      color: string;
      text?: never;
    };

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
  maxPixels?: number;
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
    maxPixels = 16_000_000,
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

  const dimensions = resolveImageEditorExportDimensions(
    options.width,
    options.height,
    rotation,
    maxPixels,
  );
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;

  try {
    const context = canvas.getContext("2d", { alpha: format !== "image/jpeg" });
    if (!context) throw new Error("The browser could not create an image canvas.");

    if (format === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.save();
    try {
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate((rotation * Math.PI) / 180);
      if (flipHorizontal) context.scale(-1, 1);
      if (flipVertical) context.scale(1, -1);

      if (filter !== "none" && !("filter" in context)) {
        throw new Error("This browser does not support the selected image filters.");
      }
      context.filter = filter;
      context.drawImage(
        source,
        -options.width / 2,
        -options.height / 2,
        options.width,
        options.height,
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

        const x = (Math.max(0, Math.min(100, overlay.x)) / 100) * options.width -
          options.width / 2;
        const y = (Math.max(0, Math.min(100, overlay.y)) / 100) * options.height -
          options.height / 2;
        context.fillStyle = overlay.color;

        if (overlay.type === "rectangle") {
          context.fillRect(
            x - options.width * 0.08,
            y - options.height * 0.06,
            options.width * 0.16,
            options.height * 0.12,
          );
        } else if (overlay.type === "circle") {
          context.beginPath();
          context.arc(
            x,
            y,
            Math.min(options.width, options.height) * 0.07,
            0,
            Math.PI * 2,
          );
          context.fill();
        } else {
          context.font = `bold ${Math.max(16, options.width * 0.045)}px sans-serif`;
          context.textBaseline = "alphabetic";
          context.fillText(
            overlay.text || "Text",
            x,
            y,
            options.width * 0.8,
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
