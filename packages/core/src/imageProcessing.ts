export type ImageOutputFormat = "image/jpeg" | "image/png" | "image/webp";

export interface ImageProcessingOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  format?: ImageOutputFormat;
}

export interface DecodedImage<TImage> {
  image: TImage;
  width: number;
  height: number;
  dispose?: () => void;
}

export interface ImageProcessingCodec<TSource, TImage, TResult> {
  decode(source: TSource, signal?: AbortSignal): Promise<DecodedImage<TImage>>;
  encode(
    image: TImage,
    options: Required<ImageProcessingOptions> & { width: number; height: number },
    signal?: AbortSignal,
  ): Promise<TResult>;
}

/** Calculate bounded output dimensions without distorting the source aspect ratio. */
export function fitImageDimensions(
  width: number,
  height: number,
  maxWidth = width,
  maxHeight = height,
): { width: number; height: number } {
  if (![width, height, maxWidth, maxHeight].every(Number.isFinite) ||
      width <= 0 || height <= 0 || maxWidth <= 0 || maxHeight <= 0) {
    throw new RangeError("Image dimensions and limits must be positive finite numbers.");
  }
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error("Image processing was cancelled.");
    error.name = "AbortError";
    throw error;
  }
}

export interface ProcessedImage<TResult> {
  output: TResult;
  sourceWidth: number;
  sourceHeight: number;
  width: number;
  height: number;
}

/**
 * Codec-independent image processing orchestration.
 * Platform adapters supply decoding/encoding; this layer owns validation,
 * dimension planning, cancellation, progress and decoded-resource cleanup.
 */
export async function processImageWithMetadata<TSource, TImage, TResult>(
  source: TSource,
  codec: ImageProcessingCodec<TSource, TImage, TResult>,
  options: ImageProcessingOptions = {},
  signal?: AbortSignal,
  onProgress?: (progress: number) => void,
): Promise<ProcessedImage<TResult>> {
  const maxWidth = options.maxWidth ?? 4096;
  const maxHeight = options.maxHeight ?? 4096;
  const quality = options.quality ?? 0.86;
  const format = options.format ?? "image/webp";

  if (!Number.isFinite(quality) || quality < 0 || quality > 1) {
    throw new RangeError("Image quality must be between 0 and 1.");
  }
  if (![maxWidth, maxHeight].every((value) => Number.isInteger(value) && value > 0)) {
    throw new RangeError("Maximum image dimensions must be positive integers.");
  }
  throwIfAborted(signal);
  onProgress?.(0);

  const decoded = await codec.decode(source, signal);
  try {
    throwIfAborted(signal);
    if (!Number.isFinite(decoded.width) || !Number.isFinite(decoded.height) ||
        decoded.width <= 0 || decoded.height <= 0) {
      throw new Error("The selected image has invalid dimensions.");
    }
    const dimensions = fitImageDimensions(decoded.width, decoded.height, maxWidth, maxHeight);
    onProgress?.(0.5);
    throwIfAborted(signal);
    const output = await codec.encode(decoded.image, {
      ...dimensions,
      maxWidth,
      maxHeight,
      quality,
      format,
    }, signal);
    throwIfAborted(signal);
    onProgress?.(1);
    return {
      output,
      sourceWidth: decoded.width,
      sourceHeight: decoded.height,
      width: dimensions.width,
      height: dimensions.height,
    };
  } finally {
    decoded.dispose?.();
  }
}

export async function processImage<TSource, TImage, TResult>(
  source: TSource,
  codec: ImageProcessingCodec<TSource, TImage, TResult>,
  options: ImageProcessingOptions = {},
  signal?: AbortSignal,
  onProgress?: (progress: number) => void,
): Promise<TResult> {
  const result = await processImageWithMetadata(source, codec, options, signal, onProgress);
  return result.output;
}
