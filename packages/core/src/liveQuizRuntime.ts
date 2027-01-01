export type LiveQuizPhase = "lobby" | "question" | "reveal" | "paused" | "finished" | "cancelled";

export interface LiveQuizRuntimeState {
  phase: LiveQuizPhase;
  currentQuestionIndex: number;
  /** Stable question identity; numeric index is its current display position. */
  currentQuestionId: string | null;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  answerRevealedAt: number | null;
  sequence: number;
  pausedRemainingMs: number | null;
}

export interface LiveQuizTimingConfig {
  questionCount: number;
  /** Stable IDs in the current grouped display order. */
  questionIds?: readonly string[];
  questionDurationMs?: number | null;
  /** Optional per-question overrides, aligned with the room's question order. */
  questionDurationsMs?: readonly (number | null)[];
}

const MIN_QUESTION_DURATION_MS = 5_000;
const MAX_QUESTION_DURATION_MS = 10 * 60_000;

function validateConfig(config: LiveQuizTimingConfig): void {
  if (!Number.isInteger(config.questionCount) || config.questionCount < 1) {
    throw new RangeError("A live quiz must contain at least one question.");
  }
  if (config.questionIds) {
    if (
      config.questionIds.length !== config.questionCount ||
      config.questionIds.some((id) => typeof id !== "string" || !id.trim()) ||
      new Set(config.questionIds).size !== config.questionIds.length
    ) {
      throw new RangeError("Question IDs must be unique, non-empty and match the question count.");
    }
  }
  const durations = config.questionDurationsMs;
  if (durations && durations.length !== config.questionCount) {
    throw new RangeError("Per-question durations must match the question count.");
  }
  const values = durations ?? [config.questionDurationMs ?? null];
  if (values.some((duration) =>
    duration !== null &&
    (!Number.isFinite(duration) ||
      duration < MIN_QUESTION_DURATION_MS ||
      duration > MAX_QUESTION_DURATION_MS)
  )) {
    throw new RangeError("Question duration must be between 5 seconds and 10 minutes, or null for untimed.");
  }
}

function durationForQuestion(config: LiveQuizTimingConfig, index: number): number | null {
  if (config.questionDurationsMs) return config.questionDurationsMs[index];
  return config.questionDurationMs ?? null;
}

function validateNow(now: number): void {
  if (!Number.isFinite(now) || now < 0) throw new RangeError("A valid timestamp is required.");
}

export function createLiveQuizRuntime(): LiveQuizRuntimeState {
  return {
    phase: "lobby",
    currentQuestionIndex: 0,
    currentQuestionId: null,
    questionStartedAt: null,
    questionEndsAt: null,
    answerRevealedAt: null,
    sequence: 0,
    pausedRemainingMs: null,
  };
}

/** Starts the first question. Further questions must advance from the reveal phase. */
export function startLiveQuizQuestion(
  state: LiveQuizRuntimeState,
  config: LiveQuizTimingConfig,
  now: number,
): LiveQuizRuntimeState {
  validateConfig(config);
  validateNow(now);
  if (state.phase !== "lobby") throw new Error("A live question can only start from the lobby.");
  const duration = durationForQuestion(config, state.currentQuestionIndex);
  return {
    ...state,
    phase: "question",
    currentQuestionId: config.questionIds?.[state.currentQuestionIndex] ?? state.currentQuestionId,
    questionStartedAt: now,
    questionEndsAt: duration === null ? null : now + duration,
    answerRevealedAt: null,
    sequence: state.sequence + 1,
    pausedRemainingMs: null,
  };
}

/** Reveals the answer after timeout, or earlier only when the host explicitly requests it. */
export function revealLiveQuizAnswer(
  state: LiveQuizRuntimeState,
  now: number,
  force = false,
): LiveQuizRuntimeState {
  validateNow(now);
  if (state.phase !== "question") {
    throw new Error("Only an active question can reveal its answer.");
  }
  if (!force && state.questionEndsAt === null) {
    throw new Error("An untimed question requires an explicit reveal.");
  }
  if (!force && state.questionEndsAt !== null && now < state.questionEndsAt) {
    throw new Error("The question timer has not elapsed.");
  }
  return {
    ...state,
    phase: "reveal",
    answerRevealedAt: now,
    sequence: state.sequence + 1,
    pausedRemainingMs: null,
  };
}

/** Advances only after the previous answer has been revealed. */
export function advanceLiveQuizQuestion(
  state: LiveQuizRuntimeState,
  config: LiveQuizTimingConfig,
  now: number,
): LiveQuizRuntimeState {
  validateConfig(config);
  validateNow(now);
  if (state.phase !== "reveal") throw new Error("Reveal the current answer before advancing.");
  const nextIndex = state.currentQuestionIndex + 1;
  if (nextIndex >= config.questionCount) {
    return {
      ...state,
      phase: "finished",
      questionStartedAt: null,
      questionEndsAt: null,
      answerRevealedAt: now,
      sequence: state.sequence + 1,
      pausedRemainingMs: null,
    };
  }
  return {
    ...state,
    phase: "question",
    currentQuestionIndex: nextIndex,
    currentQuestionId: config.questionIds?.[nextIndex] ?? state.currentQuestionId,
    questionStartedAt: now,
    questionEndsAt: durationForQuestion(config, nextIndex) === null
      ? null
      : now + (durationForQuestion(config, nextIndex) as number),
    answerRevealedAt: null,
    sequence: state.sequence + 1,
    pausedRemainingMs: null,
  };
}

export function pauseLiveQuizQuestion(
  state: LiveQuizRuntimeState,
  now: number,
): LiveQuizRuntimeState {
  validateNow(now);
  if (state.phase !== "question") {
    throw new Error("Only an active question can be paused.");
  }
  return {
    ...state,
    phase: "paused",
    pausedRemainingMs: state.questionEndsAt === null
      ? null
      : Math.max(0, state.questionEndsAt - now),
    questionEndsAt: null,
    sequence: state.sequence + 1,
  };
}

export function resumeLiveQuizQuestion(
  state: LiveQuizRuntimeState,
  now: number,
): LiveQuizRuntimeState {
  validateNow(now);
  if (state.phase !== "paused") {
    throw new Error("Only a paused question can be resumed.");
  }
  return {
    ...state,
    phase: "question",
    questionStartedAt: now,
    questionEndsAt: state.pausedRemainingMs === null
      ? null
      : now + state.pausedRemainingMs,
    sequence: state.sequence + 1,
    pausedRemainingMs: null,
  };
}

/**
 * Reconcile the runtime cursor after a grouped question-order change.
 * The active question remains the same stable ID even when its display index moves.
 */
export function reconcileLiveQuizQuestionOrder(
  state: LiveQuizRuntimeState,
  questionIds: readonly string[],
): LiveQuizRuntimeState {
  if (
    questionIds.length < 1 ||
    questionIds.length > 500 ||
    questionIds.some((id) => typeof id !== "string" || !id.trim()) ||
    new Set(questionIds).size !== questionIds.length
  ) {
    throw new RangeError("The updated live question order must contain 1–500 unique question IDs.");
  }
  if (state.phase === "finished" || state.phase === "cancelled") {
    throw new Error("A terminal live room cannot change its question order.");
  }
  if (state.phase !== "lobby" && !state.currentQuestionId) {
    throw new Error("An active live room requires a stable current question ID before reordering.");
  }
  const activeQuestionId =
    state.currentQuestionId ?? questionIds[state.currentQuestionIndex];
  if (!activeQuestionId) throw new Error("The active question identity is unavailable.");
  const nextIndex = questionIds.indexOf(activeQuestionId);
  if (nextIndex < 0) {
    throw new Error("The active question cannot be removed or omitted from the updated order.");
  }
  return {
    ...state,
    currentQuestionId: activeQuestionId,
    currentQuestionIndex: nextIndex,
    sequence: state.sequence + 1,
  };
}

export function getLiveQuizRemainingMs(
  state: LiveQuizRuntimeState,
  now: number,
): number | null {
  validateNow(now);
  if (state.phase === "paused") return state.pausedRemainingMs;
  if (state.phase !== "question" || state.questionEndsAt === null) return null;
  return Math.max(0, state.questionEndsAt - now);
}
/** Ignore duplicate and out-of-order room events; reconnects should start from a fresh snapshot. */
export function shouldApplyLiveQuizEvent(
  currentSequence: number,
  incomingSequence: number,
): boolean {
  return (
    Number.isSafeInteger(currentSequence) &&
    currentSequence >= 0 &&
    Number.isSafeInteger(incomingSequence) &&
    incomingSequence > currentSequence
  );
}

/** Host-authorized early finish. Authorization and persistence belong to the API. */
export function finishLiveQuizRoom(
  state: LiveQuizRuntimeState,
  now: number,
): LiveQuizRuntimeState {
  validateNow(now);
  if (state.phase === "finished" || state.phase === "cancelled") {
    throw new Error("This live room is already in a terminal state.");
  }
  return {
    ...state,
    phase: "finished",
    questionStartedAt: null,
    questionEndsAt: null,
    answerRevealedAt: state.phase === "reveal" ? state.answerRevealedAt : null,
    sequence: state.sequence + 1,
    pausedRemainingMs: null,
  };
}

/** Host-authorized cancellation. Cancellation never reveals the active answer. */
export function cancelLiveQuizRoom(
  state: LiveQuizRuntimeState,
  now: number,
): LiveQuizRuntimeState {
  validateNow(now);
  if (state.phase === "finished" || state.phase === "cancelled") {
    throw new Error("This live room is already in a terminal state.");
  }
  return {
    ...state,
    phase: "cancelled",
    questionStartedAt: null,
    questionEndsAt: null,
    answerRevealedAt: null,
    sequence: state.sequence + 1,
    pausedRemainingMs: null,
  };
}
