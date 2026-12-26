export interface ImageCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Find the smallest rectangle containing non-transparent pixels. */
export function getAlphaBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 1,
): PixelBounds | null {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    pixels.length !== width * height * 4
  ) {
    throw new RangeError("Pixel dimensions do not match the RGBA buffer.");
  }
  if (!Number.isInteger(alphaThreshold) || alphaThreshold < 0 || alphaThreshold > 255) {
    throw new RangeError("Alpha threshold must be an integer between 0 and 255.");
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] < alphaThreshold) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function parseHexColor(value: string): RgbColor {
  const normalized = value.trim().replace(/^#/, "");
  const expanded = normalized.length === 3
    ? normalized.split("").map((part) => part + part).join("")
    : normalized;
  if (!/^[0-9a-f]{6}$/i.test(expanded)) {
    throw new TypeError("Choose a valid six-digit hexadecimal color.");
  }
  return {
    r: Number.parseInt(expanded.slice(0, 2), 16),
    g: Number.parseInt(expanded.slice(2, 4), 16),
    b: Number.parseInt(expanded.slice(4, 6), 16),
  };
}

/** Applies a Euclidean RGB color key to pixel data without changing non-matching pixels. */
export function applyColorKeyToPixels(
  pixels: Uint8ClampedArray,
  target: RgbColor,
  tolerance: number,
  feather = 0,
): void {
  if (pixels.length % 4 !== 0) throw new RangeError("Pixel data must contain complete RGBA values.");
  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 442) {
    throw new RangeError("Color tolerance must be between 0 and 442.");
  }
  if (!Number.isFinite(feather) || feather < 0 || feather > 255) {
    throw new RangeError("Edge feather must be between 0 and 255.");
  }

  const toleranceSquared = tolerance * tolerance;
  const featherEdge = tolerance + feather;
  const featherEdgeSquared = featherEdge * featherEdge;
  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index] - target.r;
    const green = pixels[index + 1] - target.g;
    const blue = pixels[index + 2] - target.b;
    const distanceSquared = red * red + green * green + blue * blue;
    if (distanceSquared <= toleranceSquared) {
      pixels[index + 3] = 0;
    } else if (feather > 0 && distanceSquared < featherEdgeSquared) {
      const distance = Math.sqrt(distanceSquared);
      const remainingAlpha = Math.max(0, Math.min(1, (distance - tolerance) / feather));
      pixels[index + 3] = Math.round(pixels[index + 3] * remainingAlpha);
    }
  }
}

function getImageDimensions(image: HTMLImageElement): { width: number; height: number } {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!image.complete || !width || !height) {
    throw new Error("Wait for the image to finish loading before editing.");
  }
  return { width, height };
}

function createCanvas(width: number, height: number, maxPixels: number): {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
} {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width < 1 || height < 1 || width * height > maxPixels) {
    throw new RangeError("The requested image operation exceeds the pixel limit.");
  }
  if (typeof document === "undefined") throw new Error("Image editing requires a browser canvas.");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("The browser could not create an image canvas.");
  return { canvas, context };
}

export function removeColorBackground(
  image: HTMLImageElement,
  color: string,
  tolerance: number,
  maxPixels = 40_000_000,
  feather = 0,
): HTMLCanvasElement {
  const { width, height } = getImageDimensions(image);
  const { canvas, context } = createCanvas(width, height, maxPixels);
  context.drawImage(image, 0, 0, width, height);

  let pixels: ImageData;
  try {
    pixels = context.getImageData(0, 0, width, height);
  } catch {
    throw new Error("This image cannot be processed by the browser canvas.");
  }
  applyColorKeyToPixels(pixels.data, parseHexColor(color), tolerance, feather);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

export function trimTransparentCanvas(
  image: HTMLImageElement,
  alphaThreshold = 1,
  maxPixels = 40_000_000,
): HTMLCanvasElement {
  const { width, height } = getImageDimensions(image);
  const source = createCanvas(width, height, maxPixels);
  source.context.drawImage(image, 0, 0, width, height);

  let imageData: ImageData;
  try {
    imageData = source.context.getImageData(0, 0, width, height);
  } catch {
    throw new Error("This image cannot be inspected for transparent pixels.");
  }
  const bounds = getAlphaBounds(imageData.data, width, height, alphaThreshold);
  if (!bounds) throw new Error("There are no visible pixels to trim.");

  const output = createCanvas(bounds.width, bounds.height, maxPixels);
  output.context.drawImage(
    source.canvas,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    0,
    0,
    bounds.width,
    bounds.height,
  );
  return output.canvas;
}

export function cropImageToCanvas(
  image: HTMLImageElement,
  crop: ImageCropRect,
  filter = "none",
  maxPixels = 40_000_000,
): HTMLCanvasElement {
  const { width, height } = getImageDimensions(image);
  const x = Math.max(0, Math.min(width, crop.x));
  const y = Math.max(0, Math.min(height, crop.y));
  const cropWidth = Math.min(width - x, crop.width);
  const cropHeight = Math.min(height - y, crop.height);
  const outputWidth = Math.round(cropWidth);
  const outputHeight = Math.round(cropHeight);
  const { canvas, context } = createCanvas(outputWidth, outputHeight, maxPixels);

  context.filter = filter || "none";
  context.drawImage(
    image,
    x,
    y,
    cropWidth,
    cropHeight,
    0,
    0,
    outputWidth,
    outputHeight,
  );
  return canvas;
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: "image/png" | "image/jpeg" | "image/webp",
  quality = 0.92,
): Promise<Blob> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(type)) {
    throw new TypeError("Choose PNG, JPEG or WebP for image export.");
  }
  if (!Number.isFinite(quality) || quality <= 0 || quality > 1) {
    throw new RangeError("Image export quality must be greater than 0 and at most 1.");
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error("The browser could not encode this image.")),
        type,
        quality,
      );
    } catch {
      reject(new Error("The browser could not encode this image format."));
    }
  });
  if (blob.type !== type) {
    throw new Error(`This browser cannot export ${type.replace("image/", "").toUpperCase()} in this session.`);
  }
  return blob;
}
