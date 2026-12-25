import type { TaskContext } from "../../core/src/tasks";

export interface FileAsset {
  /** Opaque handle owned by the platform adapter; never assume this is a filesystem path. */
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  modifiedAt?: number;
}

export interface FilePickOptions {
  multiple?: boolean;
  acceptedMimeTypes?: readonly string[];
  maxBytesPerFile?: number;
}

export interface FileWriteOptions {
  suggestedName: string;
  mimeType: string;
}

export interface FileAccessPort {
  pick(options?: FilePickOptions): Promise<readonly FileAsset[]>;
  readChunks(
    assetId: string,
    options: { chunkBytes?: number; signal?: AbortSignal },
  ): AsyncIterable<Uint8Array>;
  writeChunks(
    options: FileWriteOptions,
    chunks: AsyncIterable<Uint8Array>,
    signal?: AbortSignal,
  ): Promise<FileAsset>;
  /** Opens a native share/export sheet when the platform supports it. */
  share?(assetId: string): Promise<void>;
  /** Releases an opaque in-memory handle without deleting the user's file. */
  release?(assetId: string): void | Promise<void>;
}

export interface StoragePort {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface MediaTask {
  operation: string;
  inputAssetIds: readonly string[];
  options: Readonly<Record<string, string | number | boolean | null>>;
}

export interface MediaResult {
  outputs: readonly FileAsset[];
  metadata?: Readonly<Record<string, string | number | boolean | null>>;
}

export interface MediaEnginePort {
  supports(task: MediaTask): Promise<{ supported: boolean; reason?: string }>;
  process(task: MediaTask, context: TaskContext): Promise<MediaResult>;
}
