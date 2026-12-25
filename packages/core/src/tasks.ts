export interface TaskProgress {
  taskId: string;
  completed: number;
  total: number;
  phase?: string;
}

export interface TaskContext {
  signal: AbortSignal;
  report(progress: Omit<TaskProgress, "taskId">): void;
}

export interface TaskOptions {
  signal?: AbortSignal;
  onProgress?: (progress: TaskProgress) => void;
}

/**
 * Runs independent jobs with bounded concurrency.
 * Stops scheduling after cancellation and propagates the abort signal to active jobs.
 */
export async function mapConcurrent<T, R>(
  items: readonly T[],
  worker: (item: T, index: number, context: TaskContext) => Promise<R>,
  options: TaskOptions & { concurrency?: number; taskId?: string } = {},
): Promise<R[]> {
  const concurrency = Math.max(1, Math.floor(options.concurrency ?? 2));
  const taskId = options.taskId ?? "task";
  const controller = new AbortController();
  const externalSignal = options.signal;

  const abortFromExternal = () => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) abortFromExternal();
  else externalSignal?.addEventListener("abort", abortFromExternal, { once: true });

  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let completed = 0;

  const runOne = async (): Promise<void> => {
    while (!controller.signal.aborted) {
      const index = nextIndex++;
      if (index >= items.length) return;

      try {
        results[index] = await worker(items[index], index, {
          signal: controller.signal,
          report: (progress) => options.onProgress?.({ taskId, ...progress }),
        });
        completed += 1;
        options.onProgress?.({ taskId, completed, total: items.length });
      } catch (error) {
        controller.abort(error);
        throw error;
      }
    }
  };

  try {
    await Promise.all(
      Array.from({ length: Math.min(concurrency, items.length) }, () => runOne()),
    );
    if (externalSignal?.aborted) {
      throw externalSignal.reason ?? Object.assign(new Error("Task cancelled"), { name: "AbortError" });
    }
    return results;
  } finally {
    externalSignal?.removeEventListener("abort", abortFromExternal);
  }
}
