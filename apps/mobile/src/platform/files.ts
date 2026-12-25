import { File, FileMode, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { FileAccessPort, FileAsset, FilePickOptions, FileWriteOptions } from "../../../../packages/contracts/src/files";

const assets = new Map<string, File>();
let nextAssetId = 1;
const DEFAULT_CHUNK_BYTES = DEFAULT_FILE_CHUNK_BYTES;
const MAX_CHUNK_BYTES = MAX_FILE_CHUNK_BYTES;

import { createFileAbortError, throwIfFileOperationAborted, sanitizeExportFileName, DEFAULT_FILE_CHUNK_BYTES, MAX_FILE_CHUNK_BYTES } from "../../../../packages/core/src/fileUtils";

function toAsset(file: File, id: string): FileAsset {
  return {
    id,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: Number.isFinite(file.size) ? file.size : 0,
    ...(typeof file.modificationTime === "number" ? { modifiedAt: file.modificationTime } : {}),
  };
}

function register(file: File): FileAsset {
  const id = `mobile-file-${nextAssetId++}`;
  assets.set(id, file);
  return toAsset(file, id);
}

/** Native local-first file adapter. Opaque IDs prevent path leakage into domain logic. */
export const mobileFiles: FileAccessPort = {
  async pick(options: FilePickOptions = {}) {
    const mimeTypes = options.acceptedMimeTypes?.length ? [...options.acceptedMimeTypes] : undefined;
    const result = options.multiple
      ? await File.pickFileAsync({ multipleFiles: true, ...(mimeTypes ? { mimeTypes } : {}) })
      : await File.pickFileAsync(mimeTypes ? { mimeTypes } : {});

    if (result.canceled || !result.result) return [];
    const selected = Array.isArray(result.result) ? result.result : [result.result];

    if (options.maxBytesPerFile && options.maxBytesPerFile > 0) {
      const oversized = selected.find((file) => Number.isFinite(file.size) && file.size > options.maxBytesPerFile!);
      if (oversized) {
        throw new Error(`${oversized.name} exceeds the allowed file size.`);
      }
    }

    return selected.map(register);
  },

  async *readChunks(assetId, options = {}) {
    const file = assets.get(assetId);
    if (!file) throw new Error("This file handle is no longer available. Select the file again.");
    const requested = options.chunkBytes ?? DEFAULT_CHUNK_BYTES;
    const chunkBytes = Math.max(16 * 1024, Math.min(MAX_CHUNK_BYTES, Math.floor(requested)));
    const handle = file.open(FileMode.ReadOnly);

    try {
      while (true) {
        throwIfFileOperationAborted(options.signal);
        if (handle.size !== null && handle.offset !== null && handle.offset >= handle.size) break;
        const chunk = await handle.readBytes(chunkBytes);
        if (chunk.byteLength === 0) break;
        yield chunk;
      }
    } finally {
      handle.close();
    }
  },

  async writeChunks(options: FileWriteOptions, chunks: AsyncIterable<Uint8Array>, signal) {
    throwIfFileOperationAborted(signal);
    const name = sanitizeExportFileName(options.suggestedName);
    const file = new File(Paths.document, `${Date.now()}-${nextAssetId}-${name}`);
    file.create();
    const handle = file.open(FileMode.WriteOnly);
    let sizeBytes = 0;
    let completed = false;

    try {
      for await (const sourceChunk of chunks) {
        throwIfFileOperationAborted(signal);
        for (let offset = 0; offset < sourceChunk.byteLength; offset += MAX_CHUNK_BYTES) {
          throwIfFileOperationAborted(signal);
          const chunk = sourceChunk.subarray(offset, Math.min(offset + MAX_CHUNK_BYTES, sourceChunk.byteLength));
          await handle.writeBytes(chunk);
          sizeBytes += chunk.byteLength;
        }
      }
      completed = true;
    } finally {
      handle.close();
      if (!completed) {
        try { file.delete(); } catch {
          // Best-effort cleanup; preserve the original processing error.
        }
      }
    }

    const asset = register(file);
    return { ...asset, sizeBytes, mimeType: options.mimeType || asset.mimeType };
  },

  async share(assetId) {
    const file = assets.get(assetId);
    if (!file) throw new Error("This file is no longer available to share.");
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error("The native share sheet is not available on this device.");
    }
    await Sharing.shareAsync(file.uri, {
      dialogTitle: `Share ${file.name}`,
      mimeType: file.type || "application/octet-stream",
    });
  },

  release(assetId) {
    assets.delete(assetId);
  },
};
