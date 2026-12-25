import { createFileAbortError, throwIfFileOperationAborted, sanitizeExportFileName, DEFAULT_FILE_CHUNK_BYTES as DEFAULT_CHUNK_BYTES, MAX_FILE_CHUNK_BYTES as MAX_CHUNK_BYTES } from "../../../../packages/core/src/fileUtils";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { BaseDirectory, copyFile, open as openFile, remove, stat } from "@tauri-apps/plugin-fs";
import type { FileAccessPort, FileAsset, FilePickOptions, FileWriteOptions } from "../../../../packages/contracts/src/files";

interface StoredAsset {
  path: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  modifiedAt?: number;
}

const assets = new Map<string, StoredAsset>();
let nextAssetId = 1;

const MIME_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  "application/pdf": ["pdf"],
  "application/json": ["json"],
  "text/plain": ["txt", "md"],
  "text/csv": ["csv"],
  "application/msword": ["doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "application/vnd.ms-excel": ["xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
  "application/vnd.ms-powerpoint": ["ppt"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ["pptx"],
  "application/epub+zip": ["epub"],
  "image/*": ["png", "jpg", "jpeg", "webp", "gif", "svg"],
  "audio/*": ["mp3", "wav", "ogg", "m4a", "flac"],
  "video/*": ["mp4", "mov", "webm", "mkv"],
};

function fileName(path: string): string {
  return path.split(/[\\\\/]/).pop() || "untitled";
}

const EXTENSION_MIME: Readonly<Record<string, string>> = {
  pdf: "application/pdf", json: "application/json", txt: "text/plain", md: "text/markdown",
  csv: "text/csv", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  epub: "application/epub+zip", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", mp3: "audio/mpeg",
  wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", mp4: "video/mp4",
  mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska",
};


function mimeForName(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_MIME[extension] ?? "application/octet-stream";
}

function dialogFilters(mimeTypes?: readonly string[]) {
  if (!mimeTypes?.length) return undefined;
  const extensions = [...new Set(mimeTypes.flatMap((mime) => MIME_EXTENSIONS[mime] ?? []))];
  return extensions.length ? [{ name: "Supported files", extensions }] : undefined;
}

function createAssetId(): string {
  return `desktop-file-${nextAssetId++}`;
}

function toFileAsset(asset: StoredAsset, id: string): FileAsset {
  return {
    id,
    name: asset.name,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    ...(asset.modifiedAt === undefined ? {} : { modifiedAt: asset.modifiedAt }),
  };
}

/** Tauri file adapter: native dialogs grant access only to paths explicitly selected by the user. */
export const desktopFiles: FileAccessPort = {
  async pick(options: FilePickOptions = {}) {
    const selected = await openDialog({
      multiple: options.multiple ?? false,
      filters: dialogFilters(options.acceptedMimeTypes),
    });
    const paths = selected === null ? [] : Array.isArray(selected) ? selected : [selected];
    const result: FileAsset[] = [];

    for (const path of paths) {
      const info = await stat(path);
      if (options.maxBytesPerFile && options.maxBytesPerFile > 0 && info.size > options.maxBytesPerFile) {
        throw new Error(`${fileName(path)} exceeds the allowed file size.`);
      }
      const name = fileName(path);
      const id = createAssetId();
      const asset: StoredAsset = {
        path,
        name,
        mimeType: mimeForName(name),
        sizeBytes: info.size,
        ...(info.mtime instanceof Date ? { modifiedAt: info.mtime.getTime() } : {}),
      };
      assets.set(id, asset);
      result.push(toFileAsset(asset, id));
    }
    return result;
  },

  async *readChunks(assetId, options = {}) {
    const asset = assets.get(assetId);
    if (!asset) throw new Error("This file handle is no longer available. Select the file again.");
    const requested = options.chunkBytes ?? DEFAULT_CHUNK_BYTES;
    const chunkBytes = Math.max(16 * 1024, Math.min(MAX_CHUNK_BYTES, Math.floor(requested)));
    const handle = await openFile(asset.path, { read: true });

    try {
      const info = await handle.stat();
      let offset = 0;
      while (offset < info.size) {
        throwIfFileOperationAborted(options.signal);
        const buffer = new Uint8Array(Math.min(chunkBytes, info.size - offset));
        const bytesRead = await handle.read(buffer);
        if (bytesRead === null || bytesRead <= 0) break;
        offset += bytesRead;
        yield buffer.subarray(0, bytesRead);
      }
    } finally {
      await handle.close();
    }
  },

  async writeChunks(options: FileWriteOptions, chunks: AsyncIterable<Uint8Array>, signal) {
    throwIfFileOperationAborted(signal);
    const destination = await saveDialog({
      defaultPath: sanitizeExportFileName(options.suggestedName),
      filters: dialogFilters([options.mimeType]),
    });
    if (!destination) throw createFileAbortError();

    const sequence = nextAssetId++;
    const tempName = `ping-world-export-${Date.now()}-${sequence}.tmp`;
    const handle = await openFile(tempName, {
      write: true,
      createNew: true,
      baseDir: BaseDirectory.AppCache,
    });
    let sizeBytes = 0;
    let completed = false;

    try {
      for await (const sourceChunk of chunks) {
        throwIfFileOperationAborted(signal);
        for (let offset = 0; offset < sourceChunk.byteLength; offset += MAX_CHUNK_BYTES) {
          throwIfFileOperationAborted(signal);
          const chunk = sourceChunk.subarray(offset, Math.min(offset + MAX_CHUNK_BYTES, sourceChunk.byteLength));
          const bytesWritten = await handle.write(chunk);
          if (bytesWritten !== chunk.byteLength) throw new Error("The file could not be written completely.");
          sizeBytes += bytesWritten;
        }
      }
      completed = true;
    } finally {
      await handle.close();
      if (!completed) {
        try { await remove(tempName, { baseDir: BaseDirectory.AppCache }); } catch {
          // Best-effort cleanup; preserve the original write error.
        }
      }
    }

    try {
      throwIfFileOperationAborted(signal);
      await copyFile(tempName, destination, { fromPathBaseDir: BaseDirectory.AppCache });
    } finally {
      try { await remove(tempName, { baseDir: BaseDirectory.AppCache }); } catch {
        // Best-effort cleanup after the destination copy.
      }
    }

    const name = fileName(destination);
    const id = createAssetId();
    const asset: StoredAsset = {
      path: destination,
      name,
      mimeType: options.mimeType || mimeForName(name),
      sizeBytes,
      modifiedAt: Date.now(),
    };
    assets.set(id, asset);
    return toFileAsset(asset, id);
  },

  release(assetId) {
    assets.delete(assetId);
  },
};
