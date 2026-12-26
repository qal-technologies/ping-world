export interface SerializedWriteQueue {
  /** Queue a write. A newer queued write supersedes older writes not yet started. */
  enqueue(task: () => void | Promise<void>): Promise<boolean>;
  /** Invalidate queued work when the owning draft changes or is disposed. */
  invalidate(): void;
  /** Wait for all currently queued work to settle. */
  flush(): Promise<void>;
}

/**
 * Serialize asynchronous draft persistence while coalescing stale queued writes.
 * A task already in progress is allowed to finish; the newest queued task then
 * runs after it, preventing older slow writes from overwriting newer state.
 */
export function createSerializedWriteQueue(): SerializedWriteQueue {
  let revision = 0;
  let tail: Promise<void> = Promise.resolve();

  return {
    enqueue(task) {
      const currentRevision = ++revision;
      const result = tail.then(async () => {
        if (currentRevision !== revision) return false;
        await task();
        return true;
      });
      tail = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
    invalidate() {
      revision += 1;
    },
    flush() {
      return tail;
    },
  };
}
