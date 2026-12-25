import type { FileAccessPort, FileAsset, FilePickOptions, FileWriteOptions } from "../../contracts/src/files";

interface BrowserWritable {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}
interface BrowserSaveHandle {
  createWritable(): Promise<BrowserWritable>;
  getFile(): Promise<File>;
}
type BrowserSavePicker = (options: {
  suggestedName: string;
  types?: Array<{ description: string; accept: Record<string, string[]> }>;
}) => Promise<BrowserSaveHandle>;

const assets = new Map<string, File>();
let nextAssetId = 1;
const CHUNK_BYTES = 256 * 1024;
const MAX_CHUNK_BYTES = 1024 * 1024;
const MAX_FALLBACK_EXPORT_BYTES = 64 * 1024 * 1024;

function abortError(): Error {
  const error = new Error("The file operation was cancelled.");
  error.name = "AbortError";
  return error;
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

function safeName(value: string): string {
  const cleaned = value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 140);
  return cleaned || "ping-world-export.bin";
}

function toAsset(file: File, id: string): FileAsset {
  return {
    id,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    modifiedAt: file.lastModified,
  };
}

function register(file: File): FileAsset {
  const id = `web-file-${nextAssetId++}`;
  assets.set(id, file);
  return toAsset(file, id);
}

function saveTypes(name: string, mimeType: string) {
  const extension = name.includes(".") ? `.${name.split(".").pop()}` : "";
  if (!extension || !mimeType || mimeType === "application/octet-stream") return undefined;
  return [{ description: "Ping World export", accept: { [mimeType]: [extension] } }];
}

/** Browser file adapter. Selection and save dialogs are invoked directly by user actions. */
export function createBrowserFileAccessPort(): FileAccessPort {
  return {
    async pick(options: FilePickOptions = {}) {
      if (typeof document === "undefined") throw new Error("File selection is unavailable in this environment.");

      return new Promise<readonly FileAsset[]>((resolve, reject) => {
        const input = document.createElement("input");
        input.type = "file";
        input.multiple = options.multiple ?? false;
        if (options.acceptedMimeTypes?.length) input.accept = options.acceptedMimeTypes.join(",");
        input.style.position = "fixed";
        input.style.left = "-10000px";
        document.body.appendChild(input);
        let settled = false;
        let focusTimer: number | undefined;

        const cleanup = () => {
          input.removeEventListener("change", onChange);
          input.removeEventListener("cancel", onCancel);
          window.removeEventListener("focus", onFocus);
          if (focusTimer !== undefined) window.clearTimeout(focusTimer);
          input.remove();
        };
        const finish = (files: FileList | null) => {
          if (settled) return;
          settled = true;
          cleanup();
          const selected = files ? Array.from(files) : [];
          const oversized = options.maxBytesPerFile
            ? selected.find((file) => file.size > options.maxBytesPerFile!)
            : undefined;
          if (oversized) {
            reject(new Error(`${oversized.name} exceeds the allowed file size.`));
            return;
          }
          resolve(selected.map(register));
        };
        const onChange = () => finish(input.files);
        const onCancel = () => finish(null);
        const onFocus = () => {
          focusTimer = window.setTimeout(() => {
            if (!settled && (!input.files || input.files.length === 0)) finish(null);
          }, 300);
        };

        input.addEventListener("change", onChange, { once: true });
        input.addEventListener("cancel", onCancel, { once: true });
        window.addEventListener("focus", onFocus, { once: true });
        input.click();
      });
    },

    async *readChunks(assetId, options = {}) {
      const file = assets.get(assetId);
      if (!file) throw new Error("This file handle is no longer available. Select the file again.");
      const requested = options.chunkBytes ?? CHUNK_BYTES;
      const chunkBytes = Math.max(16 * 1024, Math.min(MAX_CHUNK_BYTES, Math.floor(requested)));

      for (let offset = 0; offset < file.size; offset += chunkBytes) {
        assertNotAborted(options.signal);
        const buffer = await file.slice(offset, Math.min(offset + chunkBytes, file.size)).arrayBuffer();
        yield new Uint8Array(buffer);
      }
    },

    async writeChunks(options: FileWriteOptions, chunks: AsyncIterable<Uint8Array>, signal) {
      assertNotAborted(signal);
      const name = safeName(options.suggestedName);
      const picker = typeof window !== "undefined"
        ? (window as Window & { showSaveFilePicker?: BrowserSavePicker }).showSaveFilePicker
        : undefined;

      if (picker) {
        const handle = await picker({ suggestedName: name, types: saveTypes(name, options.mimeType) });
        const writable = await handle.createWritable();
        let sizeBytes = 0;
        let complete = false;
        try {
          for await (const sourceChunk of chunks) {
            assertNotAborted(signal);
            for (let offset = 0; offset < sourceChunk.byteLength; offset += MAX_CHUNK_BYTES) {
              assertNotAborted(signal);
              const chunk = sourceChunk.subarray(offset, Math.min(offset + MAX_CHUNK_BYTES, sourceChunk.byteLength));
              await writable.write(chunk);
              sizeBytes += chunk.byteLength;
            }
          }
          await writable.close();
          complete = true;
        } finally {
          if (!complete && writable.abort) await writable.abort().catch(() => undefined);
        }
        const savedFile = await handle.getFile();
        return register(savedFile);
      }

      if (typeof document === "undefined") throw new Error("File export is unavailable in this environment.");
      const parts: BlobPart[] = [];
      let sizeBytes = 0;
      for await (const sourceChunk of chunks) {
        assertNotAborted(signal);
        sizeBytes += sourceChunk.byteLength;
        if (sizeBytes > MAX_FALLBACK_EXPORT_BYTES) {
          throw new Error("This browser cannot stream a large file to disk. Use a browser with direct file-save support.");
        }
        const copy = sourceChunk.buffer.slice(
          sourceChunk.byteOffset,
          sourceChunk.byteOffset + sourceChunk.byteLength,
        ) as ArrayBuffer;
        parts.push(copy);
      }
      const blob = new Blob(parts, { type: options.mimeType || "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return register(new File([blob], name, { type: blob.type, lastModified: Date.now() }));
    },

    release(assetId) {
      assets.delete(assetId);
    },
  };
}
