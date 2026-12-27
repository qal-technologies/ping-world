/** Platform-neutral contracts for security signal collection and policy evaluation. */

export type SecuritySeverity = "info" | "low" | "medium" | "high" | "critical";
export type SecurityOutcome = "allow" | "observe" | "warn" | "block" | "terminate";

export interface SecuritySignal {
  readonly type: string;
  readonly source: string;
  readonly severity: SecuritySeverity;
  readonly occurredAt?: number;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface SecurityEvent extends SecuritySignal {
  readonly id: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly receivedAt: number;
}

export interface SecurityDecision {
  readonly outcome: SecurityOutcome;
  readonly reason: string;
  readonly ruleId?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface SecurityContext {
  readonly sessionId: string;
  readonly signal: AbortSignal;
  readonly event: SecurityEvent;
}

export type SecurityRuleHandler = (context: SecurityContext) =>
  SecurityDecision | Promise<SecurityDecision>;

export interface SecurityRule {
  readonly id: string;
  readonly priority?: number;
  readonly enabled?: boolean;
  readonly matches: (event: SecurityEvent) => boolean;
  readonly evaluate: SecurityRuleHandler;
}

/** An adapter reports facts; it does not decide whether a user is guilty or an action is blocked. */
export interface SecurityAdapter {
  readonly id: string;
  readonly capabilities: readonly string[];
  connect(
    emit: (signal: SecuritySignal) => void,
    signal: AbortSignal,
  ): void | (() => void) | Promise<void | (() => void)>;
}

export interface SecurityEngineOptions {
  readonly sessionId: string;
  readonly maxEvents?: number;
  readonly maxAdapters?: number;
  readonly maxRules?: number;
  readonly evaluationTimeoutMs?: number;
  readonly now?: () => number;
  readonly createId?: () => string;
}

export interface SecuritySnapshot {
  readonly sessionId: string;
  readonly running: boolean;
  readonly disposed: boolean;
  readonly adapterCount: number;
  readonly ruleCount: number;
  readonly eventCount: number;
  readonly lastSequence: number;
}

export type SecurityEventListener = (
  event: SecurityEvent,
  decision: SecurityDecision,
) => void;
