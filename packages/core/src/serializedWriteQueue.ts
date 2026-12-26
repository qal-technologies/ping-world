export interface SerializedWriteQueue {
  /** Queue a write. A newer queued write supersedes older writes not yet started. */
  enqueue(task: () => void | Promise<void>): Promise<boolean>;
  /** Invalidate queued work when the owning draft changes or is disposed. */
  invalidate(): void;
  /** Wait for all currently queued work to settle. */
  flush(): Promise<void>;
}

interface WriteJob {
  revision: number;
  task: () => void | Promise<void>;
  resolve: (written: boolean) => void;
  reject: (error: unknown) => void;
}

/**
 * Serialize asynchronous draft persistence while coalescing stale queued writes.
 * The first write starts synchronously; once a write has started it is allowed
 * to finish, while only the newest not-yet-started write is retained.
 */
export function createSerializedWriteQueue(): SerializedWriteQueue {
  let revision = 0;
  let active = false;
  let pending: WriteJob | null = null;
  let idlePromise: Promise<void> = Promise.resolve();
  let resolveIdle: (() => void) | null = null;

  const markBusy = () => {
    if (resolveIdle) return;
    idlePromise = new Promise<void>((resolve) => {
      resolveIdle = resolve;
    });
  };

  const settleIdle = () => {
    if (active || pending) return;
    resolveIdle?.();
    resolveIdle = null;
  };

  const run = (job: WriteJob) => {
    active = true;
    let execution: Promise<void>;
    try {
      execution = Promise.resolve(job.task());
    } catch (error) {
      execution = Promise.reject(error);
    }

    void execution
      .then(
        () => job.resolve(true),
        (error: unknown) => job.reject(error),
      )
      .finally(() => {
        active = false;
        const next = pending;
        pending = null;
        if (next) {
          if (next.revision !== revision) {
            next.resolve(false);
          } else {
            run(next);
            return;
          }
        }
        settleIdle();
      });
  };

  return {
    enqueue(task) {
      const jobRevision = ++revision;
      markBusy();
      const result = new Promise<boolean>((resolve, reject) => {
        const job: WriteJob = {
          revision: jobRevision,
          task,
          resolve,
          reject,
        };
        if (!active) {
          run(job);
        } else {
          pending?.resolve(false);
          pending = job;
        }
      });
      return result;
    },
    invalidate() {
      revision += 1;
      pending?.resolve(false);
      pending = null;
      settleIdle();
    },
    flush() {
      return idlePromise;
    },
  };
}
