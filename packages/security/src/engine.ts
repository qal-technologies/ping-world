import type {
  SecurityAdapter, SecurityContext, SecurityDecision, SecurityEngineOptions,
  SecurityEvent, SecurityEventListener, SecurityRule, SecuritySignal, SecuritySnapshot,
} from "./types.js";

const DEFAULT_DECISION: SecurityDecision = Object.freeze({
  outcome: "observe", reason: "No matching policy rule.",
});

/**
 * Coordinates platform adapters, ordered policy rules and bounded security-event history.
 * This engine is intentionally domain-neutral: applications supply their own adapters and rules.
 */
export class SecurityEngine {
  private readonly sessionId: string;
  private readonly maxEvents: number;
  private readonly maxAdapters: number;
  private readonly maxRules: number;
  private readonly evaluationTimeoutMs: number;
  private readonly now: () => number;
  private readonly createId: () => string;
  private readonly adapters = new Map<string, SecurityAdapter>();
  private readonly rules = new Map<string, SecurityRule>();
  private readonly events: SecurityEvent[] = [];
  private readonly listeners = new Set<SecurityEventListener>();
  private readonly evaluations = new Set<AbortController>();
  private cleanups: Array<() => void> = [];
  private controller: AbortController | null = null;
  private generation = 0;
  private sequence = 0;
  private idSequence = 0;
  private running = false;
  private disposed = false;
  private startTask: Promise<void> | null = null;

  constructor(options: SecurityEngineOptions) {
    if (!options || typeof options.sessionId !== "string" || !options.sessionId.trim() || options.sessionId.length > 256) {
      throw new TypeError("SecurityEngine requires a non-empty sessionId.");
    }
    this.sessionId = options.sessionId;
    this.maxEvents = this.bound(options.maxEvents, 250, 1, 10000);
    this.maxAdapters = this.bound(options.maxAdapters, 32, 1, 256);
    this.maxRules = this.bound(options.maxRules, 128, 1, 2048);
    this.evaluationTimeoutMs = this.bound(options.evaluationTimeoutMs, 5000, 1, 120000);
    this.now = options.now ?? Date.now;
    this.createId = options.createId ?? (() => `sec_${this.now().toString(36)}_${(++this.idSequence).toString(36)}`);
  }

  /** Registers a unique adapter before startup. */
  registerAdapter(adapter: SecurityAdapter): void {
    this.assertMutable();
    if (!adapter || !this.validId(adapter.id) || typeof adapter.connect !== "function" ||
      !Array.isArray(adapter.capabilities) || adapter.capabilities.some(value => typeof value !== "string" || !value.trim())) {
      throw new TypeError("Security adapter requires an id, capabilities and connect function.");
    }
    if (this.adapters.has(adapter.id)) throw new Error(`Security adapter "${adapter.id}" is already registered.`);
    if (this.adapters.size >= this.maxAdapters) throw new RangeError("Security adapter limit reached.");
    this.adapters.set(adapter.id, Object.freeze({
      id: adapter.id,
      capabilities: Object.freeze([...adapter.capabilities]),
      connect: adapter.connect,
    }));
  }

  /** Removes a disconnected adapter so its platform implementation can be replaced. */
  unregisterAdapter(id: string): boolean {
    this.assertActive();
    if (this.running || this.startTask) throw new Error("Stop the engine before removing an adapter.");
    return this.adapters.delete(id);
  }

  /** Registers or replaces a policy rule with deterministic priority ordering. */
  registerRule(rule: SecurityRule): void {
    this.assertActive();
    if (!rule || !this.validId(rule.id) || typeof rule.matches !== "function" ||
      typeof rule.evaluate !== "function" ||
      (rule.priority !== undefined && !Number.isFinite(rule.priority))) {
      throw new TypeError("Security rule requires an id, matcher, evaluator and finite priority.");
    }
    if (!this.rules.has(rule.id) && this.rules.size >= this.maxRules) {
      throw new RangeError("Security rule limit reached.");
    }
    this.rules.set(rule.id, Object.freeze({
      id: rule.id,
      ...(rule.priority !== undefined ? { priority: rule.priority } : {}),
      ...(rule.enabled !== undefined ? { enabled: rule.enabled } : {}),
      matches: rule.matches,
      evaluate: rule.evaluate,
    }));
  }

  /** Removes a policy rule; already-running evaluations keep their captured rule snapshot. */
  unregisterRule(id: string): boolean {
    this.assertActive();
    return this.rules.delete(id);
  }

  /** Removes all policy rules without interrupting evaluations already in progress. */
  clearRules(): void {
    this.assertActive();
    this.rules.clear();
  }

  /** Starts all adapters once; failed adapters are isolated and reported without stopping peers. */
  async start(): Promise<void> {
    this.assertActive();
    if (this.running) return;
    if (this.startTask) return this.startTask;
    const generation = ++this.generation;
    const controller = new AbortController();
    this.controller = controller;
    this.startTask = (async () => {
      const cleanupCandidates: Array<() => void> = [];
      for (const adapter of this.adapters.values()) {
        if (controller.signal.aborted || generation !== this.generation) break;
        try {
          const connecting = Promise.resolve(adapter.connect(signal => {
            if (!controller.signal.aborted && generation === this.generation) void this.report(signal).catch(() => undefined);
          }, controller.signal));
          const cleanup = await this.resolveBeforeAbort(connecting, controller.signal);
          if (typeof cleanup === "function") {
            if (controller.signal.aborted || generation !== this.generation) this.safeCleanup(cleanup);
            else cleanupCandidates.push(cleanup);
          }
        } catch (error) {
          if (!controller.signal.aborted && generation === this.generation) {
            void this.report({
              type: "adapter-error", source: adapter.id, severity: "medium",
              details: { message: this.errorMessage(error) },
            }).catch(() => undefined);
          }
        }
      }
      if (controller.signal.aborted || generation !== this.generation || this.disposed) {
        for (const cleanup of cleanupCandidates.reverse()) this.safeCleanup(cleanup);
        return;
      }
      this.cleanups = cleanupCandidates;
      this.running = true;
    })();
    try { await this.startTask; } finally { this.startTask = null; }
  }

  /** Stops signal collection and awaits adapter cleanup; rules and history remain reusable. */
  async stop(): Promise<void> {
    if (this.disposed) return;
    ++this.generation;
    this.controller?.abort("Security engine stopped.");
    this.controller = null;
    for (const evaluation of this.evaluations) evaluation.abort("Security engine stopped.");
    this.running = false;
    const pending = this.startTask;
    if (pending) await pending.catch(() => undefined);
    const cleanups = this.cleanups.splice(0).reverse();
    for (const cleanup of cleanups) this.safeCleanup(cleanup);
  }

  /** Evaluates a signal, stores a bounded immutable event and notifies observers. */
  async report(signal: SecuritySignal): Promise<SecurityDecision> {
    this.assertActive();
    if (!signal || !this.validId(signal.type) || !this.validId(signal.source) ||
      !["info", "low", "medium", "high", "critical"].includes(signal.severity) ||
      (signal.occurredAt !== undefined && !Number.isFinite(signal.occurredAt))) {
      throw new TypeError("Invalid security signal.");
    }
    const normalizedDetails = this.normalizeDetails(signal.details);
    const receivedAt = this.now();
    const event: SecurityEvent = Object.freeze({
      ...signal,
      id: this.createId(),
      sessionId: this.sessionId,
      sequence: ++this.sequence,
      occurredAt: signal.occurredAt ?? receivedAt,
      receivedAt,
      ...(normalizedDetails ? { details: normalizedDetails } : {}),
    });
    this.events.push(event);
    if (this.events.length > this.maxEvents) this.events.splice(0, this.events.length - this.maxEvents);

    const decision = await this.evaluate(event);
    for (const listener of [...this.listeners]) {
      try { listener(event, decision); } catch { /* Observers cannot break the security pipeline. */ }
    }
    return decision;
  }

  /** Subscribes to evaluated events and returns an idempotent cleanup function. */
  subscribe(listener: SecurityEventListener): () => void {
    this.assertActive();
    if (typeof listener !== "function") throw new TypeError("Security listener must be a function.");
    this.listeners.add(listener);
    let active = true;
    return () => { if (active) { active = false; this.listeners.delete(listener); } };
  }

  /** Returns a copy of the bounded event history, newest event last. */
  getEvents(): readonly SecurityEvent[] { this.assertActive(); return this.events.slice(); }

  /** Returns immutable operational metadata without exposing adapters or policy internals. */
  getSnapshot(): SecuritySnapshot {
    return Object.freeze({
      sessionId: this.sessionId, running: this.running, disposed: this.disposed,
      adapterCount: this.adapters.size, ruleCount: this.rules.size,
      eventCount: this.events.length, lastSequence: this.sequence,
    });
  }

  /** Permanently stops collection and releases all registered references. */
  async dispose(): Promise<void> {
    if (this.disposed) return;
    await this.stop();
    this.disposed = true;
    this.adapters.clear();
    this.rules.clear();
    this.listeners.clear();
    this.events.length = 0;
  }

  private async evaluate(event: SecurityEvent): Promise<SecurityDecision> {
    const controller = new AbortController();
    this.evaluations.add(controller);
    const ordered = [...this.rules.values()]
      .filter(rule => rule.enabled !== false)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    try {
      for (const rule of ordered) {
        if (controller.signal.aborted) {
          return { outcome: "block", reason: "Security policy evaluation was cancelled; the action was blocked." };
        }
        let matches = false;
        try { matches = rule.matches(event); } catch {
          return { outcome: "block", reason: "A security rule matcher failed; the action was blocked.", ruleId: rule.id };
        }
        if (!matches) continue;
        try {
          const decision = await this.withTimeout(
            Promise.resolve(rule.evaluate({ sessionId: this.sessionId, signal: controller.signal, event })),
            this.evaluationTimeoutMs,
            controller.signal,
            () => controller.abort("Security policy evaluation timed out."),
          );
          if (!decision || !["allow", "observe", "warn", "block", "terminate"].includes(decision.outcome) ||
            typeof decision.reason !== "string") {
            return { outcome: "block", reason: "A security rule returned an invalid decision; the action was blocked.", ruleId: rule.id };
          }
          return Object.freeze({ ...decision, ruleId: decision.ruleId ?? rule.id });
        } catch (error) {
          return { outcome: "block", reason: \`\${this.errorMessage(error)} The action was blocked.\`, ruleId: rule.id };
        }
      }
      return DEFAULT_DECISION;
    } finally {
      this.evaluations.delete(controller);
    }
  }

  private withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    signal: AbortSignal,
    onTimeout: () => void,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const finish = (callback: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        callback();
      };
      const onAbort = () => finish(() => reject(new Error("Security policy evaluation was cancelled.")));
      const timer = setTimeout(() => {
        finish(() => reject(new Error("Security policy evaluation timed out.")));
        onTimeout();
      }, timeoutMs);
      signal.addEventListener("abort", onAbort, { once: true });
      if (signal.aborted) {
        onAbort();
        return;
      }
      promise.then(value => finish(() => resolve(value)), error => finish(() => reject(error)));
    });
  }

  private resolveBeforeAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | undefined> {
    if (signal.aborted) return Promise.resolve(undefined);
    return new Promise<T | undefined>((resolve, reject) => {
      let settled = false;
      const finish = (callback: () => void) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener("abort", onAbort);
        callback();
      };
      const onAbort = () => finish(() => resolve(undefined));
      signal.addEventListener("abort", onAbort, { once: true });
      promise.then(
        value => {
          if (signal.aborted) {
            if (typeof value === "function") {
              try { value(); } catch { /* Late teardown is best-effort. */ }
            }
            return;
          }
          finish(() => resolve(value));
        },
        error => finish(() => reject(error)),
      );
    }).then(value => {
      if (signal.aborted && typeof value === "function") {
        try { value(); } catch { /* Late teardown is best-effort. */ }
        return undefined;
      }
      return value;
    });
  }

  private withTimeout<T>(promise: Promise<T>, timeoutMs: number, onTimeout: () => void): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        onTimeout();
        reject(new Error("Security policy evaluation timed out."));
      }, timeoutMs);
      promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
    });
  }

  private normalizeDetails(
    details: Readonly<Record<string, unknown>> | undefined,
  ): Readonly<Record<string, unknown>> | undefined {
    if (details === undefined) return undefined;
    if (!details || typeof details !== "object" || Array.isArray(details)) {
      throw new TypeError("Security signal details must be a plain object.");
    }
    const prototype = Object.getPrototypeOf(details);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError("Security signal details must be a plain object.");
    }
    const entries = Object.entries(details);
    if (entries.length > 32) throw new RangeError("Security signal details may contain at most 32 fields.");
    const normalized: Record<string, unknown> = Object.create(null);
    for (const [key, value] of entries) {
      if (!key.trim() || key.length > 128) throw new TypeError("Security detail keys must be 1-128 characters.");
      if (value === null || typeof value === "boolean") normalized[key] = value;
      else if (typeof value === "string" && value.length <= 2048) normalized[key] = value;
      else if (typeof value === "number" && Number.isFinite(value)) normalized[key] = value;
      else throw new TypeError("Security details must contain only bounded primitive values.");
    }
    return Object.freeze(normalized);
  }

  private safeCleanup(cleanup: () => void): void {
    try { cleanup(); } catch { /* Adapter teardown is best-effort and isolated. */ }
  }
  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Security adapter or policy failed.";
  }
  private validId(value: unknown): value is string {
    return typeof value === "string" && value.trim().length > 0 && value.length <= 128;
  }
  private bound(value: number | undefined, fallback: number, min: number, max: number): number {
    if (value === undefined) return fallback;
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new RangeError(`SecurityEngine option must be an integer between ${min} and ${max}.`);
    }
    return value;
  }
  private assertActive(): void { if (this.disposed) throw new Error("SecurityEngine has been disposed."); }
  private assertMutable(): void {
    this.assertActive();
    if (this.running || this.startTask) throw new Error("Register adapters and rules before starting the engine.");
  }
}
