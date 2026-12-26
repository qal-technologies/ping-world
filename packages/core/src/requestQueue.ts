export interface QueueEntry<TOptions> {
  id: number;
  options: TOptions;
}

interface PendingEntry<TOptions, TResult> extends QueueEntry<TOptions> {
  resolve: (result: TResult) => void;
}

/**
 * Framework-agnostic serial request queue for dialogs and other user decisions.
 * Each request resolves exactly once; disposal settles active and pending requests.
 */
export class RequestQueue<TOptions, TResult> {
  private active: PendingEntry<TOptions, TResult> | null = null;
  private readonly pending: PendingEntry<TOptions, TResult>[] = [];
  private readonly listeners = new Set<() => void>();
  private nextId = 1;
  private closed = false;

  constructor(private readonly fallbackResult: (options: TOptions) => TResult) {}

  enqueue(options: TOptions): Promise<TResult> {
    if (this.closed) return Promise.resolve(this.fallbackResult(options));

    return new Promise<TResult>((resolve) => {
      const entry: PendingEntry<TOptions, TResult> = {
        id: this.nextId++,
        options,
        resolve,
      };

      if (this.active) this.pending.push(entry);
      else this.active = entry;
      this.emit();
    });
  }

  getSnapshot(): QueueEntry<TOptions> | null {
    if (!this.active) return null;
    return { id: this.active.id, options: this.active.options };
  }

  subscribe(listener: () => void): () => void {
    if (this.closed) return () => undefined;
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  settle(result: TResult): boolean {
    const current = this.active;
    if (!current) return false;

    this.active = this.pending.shift() ?? null;
    current.resolve(result);
    this.emit();
    return true;
  }

  cancelAll(): void {
    if (this.closed) return;
    const remaining = [
      ...(this.active ? [this.active] : []),
      ...this.pending,
    ];
    this.active = null;
    this.pending.length = 0;
    for (const entry of remaining) entry.resolve(this.fallbackResult(entry.options));
    this.emit();
  }

  dispose(): void {
    if (this.closed) return;
    this.cancelAll();
    this.closed = true;
    this.listeners.clear();
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try { listener(); } catch {
        // A renderer listener must not interrupt request settlement.
      }
    }
  }
}
