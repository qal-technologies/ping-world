// Keep these unions aligned with @ping-world/contracts/quiz without making
// the framework-agnostic core package depend on the contracts package.
type LiveQuizRevealPolicy = "host" | "timer" | "all_answered";
type LiveQuizAdvancePolicy = "host" | "all_seen" | "after_delay";

export interface LiveQuizRevealDecisionInput {
  policy: LiveQuizRevealPolicy;
  now: number;
  questionEndsAt: number | null;
  answeredCount: number;
  participantCount: number;
}

/** Pure policy check; the server still performs the authoritative transition. */
export function shouldRevealLiveQuizAnswer(input: LiveQuizRevealDecisionInput): boolean {
  if (
    !Number.isFinite(input.now) ||
    !Number.isInteger(input.answeredCount) ||
    !Number.isInteger(input.participantCount) ||
    input.answeredCount < 0 ||
    input.participantCount < 0 ||
    input.answeredCount > input.participantCount
  ) {
    throw new RangeError("Live room reveal counts and timestamp are invalid.");
  }
  switch (input.policy) {
    case "host":
      return false;
    case "timer":
      return input.questionEndsAt !== null &&
        Number.isFinite(input.questionEndsAt) &&
        input.now >= input.questionEndsAt;
    case "all_answered":
      return input.participantCount > 0 &&
        input.answeredCount === input.participantCount;
  }
}

export interface LiveQuizAdvanceDecisionInput {
  policy: LiveQuizAdvancePolicy;
  now: number;
  revealStartedAt: number | null;
  revealDelayMs?: number;
  seenCount: number;
  participantCount: number;
}

/** Determines when a revealed question can advance; never advances on client authority alone. */
export function shouldAdvanceLiveQuizQuestion(input: LiveQuizAdvanceDecisionInput): boolean {
  if (
    !Number.isFinite(input.now) ||
    !Number.isInteger(input.seenCount) ||
    !Number.isInteger(input.participantCount) ||
    input.seenCount < 0 ||
    input.participantCount < 0 ||
    input.seenCount > input.participantCount
  ) {
    throw new RangeError("Live room seen counts and timestamp are invalid.");
  }
  switch (input.policy) {
    case "host":
      return false;
    case "all_seen":
      return input.participantCount > 0 &&
        input.seenCount === input.participantCount;
    case "after_delay":
      if (
        input.revealStartedAt === null ||
        !Number.isFinite(input.revealStartedAt) ||
        !Number.isFinite(input.revealDelayMs) ||
        (input.revealDelayMs ?? 0) < 0
      ) return false;
      return input.now >= input.revealStartedAt + (input.revealDelayMs ?? 0);
  }
}

/** Rate-limit reactions per participant; persist the accepted event server-side. */
export function canSendLiveQuizReaction(
  lastSentAt: number | null,
  now: number,
  cooldownMs = 1_500,
): boolean {
  if (
    !Number.isFinite(now) ||
    !Number.isFinite(cooldownMs) ||
    cooldownMs < 0 ||
    (lastSentAt !== null && (!Number.isFinite(lastSentAt) || lastSentAt > now))
  ) return false;
  return lastSentAt === null || now - lastSentAt >= cooldownMs;
}

export interface LiveQuizAutomationInput {
  phase: "lobby" | "question" | "reveal" | "paused" | "finished" | "cancelled";
  revealPolicy: LiveQuizRevealPolicy;
  advancePolicy: LiveQuizAdvancePolicy;
  now: number;
  questionEndsAt: number | null;
  revealStartedAt: number | null;
  revealDelayMs?: number;
  answeredCount: number;
  seenCount: number;
  participantCount: number;
}

export type LiveQuizAutomationAction = "reveal" | "advance" | null;

/**
 * Select the next automatic server transition for the current phase.
 * The caller must still perform the transition under a room-row lock and
 * expected-sequence check; this function never mutates or authorizes state.
 */
export function getLiveQuizAutomationAction(
  input: LiveQuizAutomationInput,
): LiveQuizAutomationAction {
  if (input.phase === "question") {
    return shouldRevealLiveQuizAnswer({
      policy: input.revealPolicy,
      now: input.now,
      questionEndsAt: input.questionEndsAt,
      answeredCount: input.answeredCount,
      participantCount: input.participantCount,
    }) ? "reveal" : null;
  }
  if (input.phase === "reveal") {
    return shouldAdvanceLiveQuizQuestion({
      policy: input.advancePolicy,
      now: input.now,
      revealStartedAt: input.revealStartedAt,
      revealDelayMs: input.revealDelayMs,
      seenCount: input.seenCount,
      participantCount: input.participantCount,
    }) ? "advance" : null;
  }
  return null;
}
