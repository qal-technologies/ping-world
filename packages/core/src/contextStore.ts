/**
 * Framework-neutral, account-scoped application context store.
 *
 * Each authenticated account (and the guest scope) must receive its own
 * instance. The store contains lightweight serializable state only; keep
 * credentials, files and authorization decisions in their owning services.
 */

export type ContextNamespaceMap = Record<string, unknown>;
export type ContextNamespace<T extends ContextNamespaceMap> = Extract<keyof T, string>;
export type ContextSnapshot<T extends ContextNamespaceMap> = Readonly<Partial<T>>;

type Listener = () => void;
type PendingChange = { kind: "set"; value: unknown } | { kind: "clear" };

/** Synchronous transaction surface used to commit several namespaces atomically. */
export interface ContextTransaction<T extends ContextNamespaceMap> {
  /** Read the latest value, including any earlier changes in this transaction. */
  get<K extends ContextNamespace<T>>(namespace: K): T[K] | undefined;
  /** Replace one namespace value in the pending transaction. */
  set<K extends ContextNamespace<T>>(namespace: K, value: T[K]): void;
  /** Derive a namespace value from its current transaction value. */
  update<K extends ContextNamespace<T>>(
    namespace: K,
    updater: (current: T[K] | undefined) => T[K],
  ): void;
  /** Remove one namespace from the context snapshot. */
  clear<K extends ContextNamespace<T>>(namespace: K): void;
}

/**
 * A small observable store with account scope, stable namespace snapshots,
 * selector-friendly subscriptions and synchronous atomic transactions.
 *
 * Create one instance per account/session boundary; never share a mutable
 * instance between server requests or different authenticated users.
 */
export class ScopedContextStore<T extends ContextNamespaceMap> {
  readonly scopeId: string;

  private state: Partial<T>;
  private readonly listeners = new Set<Listener>();
  private readonly namespaceListeners = new Map<ContextNamespace<T>, Set<Listener>>();
  private currentVersion = 0;
  private disposed = false;

  constructor(scopeId: string, initialState: Partial<T> = {}) {
    this.scopeId = validateScopeId(scopeId);
    this.state = { ...initialState };
  }

  /** Current monotonically increasing version, incremented once per commit. */
  get version(): number {
    return this.currentVersion;
  }

  /** Return the stable snapshot for one namespace until that namespace changes. */
  getSnapshot<K extends ContextNamespace<T>>(namespace: K): T[K] | undefined {
    return this.state[namespace] as T[K] | undefined;
  }

  /** Return the current shallow, read-only state snapshot. */
  getStateSnapshot(): ContextSnapshot<T> {
    return this.state;
  }

  /** Subscribe to changes in one namespace; returns an idempotent disposer. */
  subscribe<K extends ContextNamespace<T>>(namespace: K, listener: Listener): () => void {
    this.assertActive();
    let listeners = this.namespaceListeners.get(namespace);
    if (!listeners) {
      listeners = new Set<Listener>();
      this.namespaceListeners.set(namespace, listeners);
    }
    listeners.add(listener);
    return () => {
      listeners?.delete(listener);
      if (listeners?.size === 0) this.namespaceListeners.delete(namespace);
    };
  }

  /** Subscribe to any committed namespace change; returns a disposer. */
  subscribeAll(listener: Listener): () => void {
    this.assertActive();
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Replace one namespace and notify only its subscribers. */
  set<K extends ContextNamespace<T>>(namespace: K, value: T[K]): void {
    this.transaction((transaction) => transaction.set(namespace, value));
  }

  /** Update one namespace using its latest value. */
  update<K extends ContextNamespace<T>>(
    namespace: K,
    updater: (current: T[K] | undefined) => T[K],
  ): void {
    this.transaction((transaction) => transaction.update(namespace, updater));
  }

  /** Remove one namespace. */
  clear<K extends ContextNamespace<T>>(namespace: K): void {
    this.transaction((transaction) => transaction.clear(namespace));
  }

  /**
   * Apply multiple namespace changes atomically and notify after the complete
   * next snapshot has been installed. Async mutators are intentionally rejected.
   */
  transaction(mutator: (transaction: ContextTransaction<T>) => void): void {
    this.assertActive();
    const changes = new Map<ContextNamespace<T>, PendingChange>();
    let transactionOpen = true;

    const assertTransactionOpen = () => {
      if (!transactionOpen) throw new Error("Context transaction is no longer active.");
    };

    const transaction: ContextTransaction<T> = {
      get: <K extends ContextNamespace<T>>(namespace: K) => {
        assertTransactionOpen();
        const pending = changes.get(namespace);
        if (pending?.kind === "clear") return undefined;
        if (pending?.kind === "set") return pending.value as T[K];
        return this.state[namespace] as T[K] | undefined;
      },
      set: <K extends ContextNamespace<T>>(namespace: K, value: T[K]) => {
        assertTransactionOpen();
        changes.set(namespace, { kind: "set", value });
      },
      update: <K extends ContextNamespace<T>>(
        namespace: K,
        updater: (current: T[K] | undefined) => T[K],
      ) => {
        assertTransactionOpen();
        const pending = changes.get(namespace);
        const current =
          pending?.kind === "clear" ? undefined :
          pending?.kind === "set" ? pending.value as T[K] :
          this.state[namespace] as T[K] | undefined;
        changes.set(namespace, { kind: "set", value: updater(current) });
      },
      clear: <K extends ContextNamespace<T>>(namespace: K) => {
        assertTransactionOpen();
        changes.set(namespace, { kind: "clear" });
      },
    };

    try {
      const result = mutator(transaction) as unknown;
      if (result && typeof (result as { then?: unknown }).then === "function") {
        throw new TypeError("Context transactions must be synchronous.");
      }
    } finally {
      transactionOpen = false;
    }

    if (changes.size === 0) return;

    const nextState: Partial<T> = { ...this.state };
    const changed: ContextNamespace<T>[] = [];
    for (const [namespace, change] of changes) {
      const hadValue = Object.prototype.hasOwnProperty.call(this.state, namespace);
      const previous = this.state[namespace];
      if (change.kind === "clear") {
        if (!hadValue) continue;
        delete nextState[namespace];
        changed.push(namespace);
      } else {
        if (hadValue && Object.is(previous, change.value)) continue;
        nextState[namespace] = change.value as T[typeof namespace];
        changed.push(namespace);
      }
    }

    if (changed.length === 0) return;
    this.state = nextState;
    this.currentVersion += 1;

    for (const namespace of changed) {
      const listeners = this.namespaceListeners.get(namespace);
      if (listeners) for (const listener of [...listeners]) listener();
    }
    for (const listener of [...this.listeners]) listener();
  }

  /** Clear every namespace in one notification cycle. */
  clearAll(): void {
    this.assertActive();
    const namespaces = Object.keys(this.state) as ContextNamespace<T>[];
    if (namespaces.length === 0) return;
    this.transaction((transaction) => {
      for (const namespace of namespaces) transaction.clear(namespace);
    });
  }

  /** Dispose subscriptions and state when an account scope is abandoned. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.state = {};
    this.listeners.clear();
    this.namespaceListeners.clear();
  }

  private assertActive(): void {
    if (this.disposed) throw new Error("Context store has been disposed.");
  }
}

/** Create a fresh context store for a single authenticated or guest scope. */
export function createScopedContextStore<T extends ContextNamespaceMap>(
  scopeId: string,
  initialState: Partial<T> = {},
): ScopedContextStore<T> {
  return new ScopedContextStore<T>(scopeId, initialState);
}

/** Resolve the stable local scope identifier for an account or guest session. */
export function createAccountScopeId(accountId?: string | null): string {
  return accountId && accountId.trim()
    ? `account:${accountId.trim()}`
    : "guest";
}

/** Build a collision-resistant storage key for data owned by one account scope. */
export function createScopedStorageKey(scopeId: string, key: string): string {
  const scope = validateScopeId(scopeId);
  if (typeof key !== "string" || !key.trim() || key.length > 512) {
    throw new TypeError("A non-empty storage key of at most 512 characters is required.");
  }
  return `pw:scope:${encodeURIComponent(scope)}:${encodeURIComponent(key)}`;
}

function validateScopeId(scopeId: string): string {
  if (typeof scopeId !== "string" || !scopeId.trim() || scopeId.length > 256) {
    throw new TypeError("A non-empty context scope ID of at most 256 characters is required.");
  }
  return scopeId.trim();
}
