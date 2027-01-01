export type MediaFileKind = "image" | "audio" | "video" | "unsupported";

export interface MediaFileDescriptor {
  name?: string | null;
  type?: string | null;
}

const EXTENSIONS: Record<Exclude<MediaFileKind, "unsupported">, ReadonlySet<string>> = {
  image: new Set(["avif", "bmp", "gif", "heic", "heif", "jpeg", "jpg", "png", "svg", "tif", "tiff", "webp"]),
  audio: new Set(["aac", "aiff", "flac", "m4a", "mid", "midi", "mp3", "oga", "ogg", "opus", "wav", "weba"]),
  video: new Set(["3gp", "avi", "m4v", "mkv", "mov", "mp4", "mpeg", "mpg", "ogv", "webm", "wmv"]),
};

/**
 * Classify media from the browser-reported MIME type first, then a known
 * extension when the MIME type is missing or generic. The target editor must
 * still decode the file; this function never treats a filename as proof that
 * its contents are valid media.
 */
export function classifyMediaFile(file: MediaFileDescriptor): MediaFileKind {
  const mime = (file.type ?? "").trim().toLowerCase().split(";", 1)[0];
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";

  if (mime && mime !== "application/octet-stream" && mime !== "binary/octet-stream") {
    return "unsupported";
  }

  const name = (file.name ?? "").trim().toLowerCase();
  const extension = name.includes(".") ? name.split(".").pop() ?? "" : "";
  for (const kind of ["image", "audio", "video"] as const) {
    if (EXTENSIONS[kind].has(extension)) return kind;
  }
  return "unsupported";
}
