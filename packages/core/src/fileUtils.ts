export const DEFAULT_FILE_CHUNK_BYTES = 256 * 1024;
export const MAX_FILE_CHUNK_BYTES = 1024 * 1024;
export const MAX_BROWSER_BLOB_EXPORT_BYTES = 64 * 1024 * 1024;

export function createFileAbortError(): Error {
  const error = new Error("The file operation was cancelled.");
  error.name = "AbortError";
  return error;
}

export function throwIfFileOperationAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createFileAbortError();
}

export function sanitizeExportFileName(value: string): string {
  const cleaned = value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 140);
  return cleaned || "ping-world-export.bin";
}
