export type LiveQuizRoomPurpose = "competition" | "teaching" | "examination";
export type LiveQuizRevealPolicy = "host" | "timer" | "all_answered";
export type LiveQuizAdvancePolicy = "host" | "all_seen" | "after_delay";
export type LiveQuizLeaderboardVisibility = "hidden" | "participants" | "host_only" | "after_finish";

export interface LiveQuizRoomConfigurationInput {
  purpose?: LiveQuizRoomPurpose;
  questionDurationSeconds?: number | null;
  revealPolicy?: LiveQuizRevealPolicy;
  advancePolicy?: LiveQuizAdvancePolicy;
  revealDelaySeconds?: number;
  leaderboardVisibility?: LiveQuizLeaderboardVisibility;
  allowReactions?: boolean;
  rankBySpeedOnTie?: boolean;
}

export interface ResolvedLiveQuizRoomConfiguration {
  purpose: LiveQuizRoomPurpose;
  questionDurationSeconds: number | null;
  revealPolicy: LiveQuizRevealPolicy;
  advancePolicy: LiveQuizAdvancePolicy;
  revealDelaySeconds: number;
  leaderboardVisibility: LiveQuizLeaderboardVisibility;
  allowReactions: boolean;
  rankBySpeedOnTie: boolean;
}

/**
 * Resolves setter options into safe room defaults. A timer is recommended but
 * never required; examination rooms default to hidden rankings and no reactions.
 */
export function resolveLiveQuizRoomConfiguration(
  input: LiveQuizRoomConfigurationInput = {},
): ResolvedLiveQuizRoomConfiguration {
  const purpose = input.purpose ?? "competition";
  const questionDurationSeconds = input.questionDurationSeconds ?? null;
  if (
    questionDurationSeconds !== null &&
    (!Number.isInteger(questionDurationSeconds) ||
      questionDurationSeconds < 5 ||
      questionDurationSeconds > 600)
  ) {
    throw new RangeError("Question duration must be between 5 seconds and 10 minutes, or null for untimed.");
  }

  const revealPolicy = input.revealPolicy ??
    (questionDurationSeconds === null ? "host" : "timer");
  if (revealPolicy === "timer" && questionDurationSeconds === null) {
    throw new RangeError("Timer reveal requires a question duration.");
  }

  const advancePolicy = input.advancePolicy ?? "host";
  const revealDelaySeconds = input.revealDelaySeconds ?? 10;
  if (
    advancePolicy === "after_delay" &&
    (!Number.isInteger(revealDelaySeconds) ||
      revealDelaySeconds < 1 ||
      revealDelaySeconds > 120)
  ) {
    throw new RangeError("Reveal delay must be between 1 and 120 seconds.");
  }

  const leaderboardVisibility = input.leaderboardVisibility ??
    (purpose === "competition"
      ? "participants"
      : purpose === "teaching"
        ? "host_only"
        : "hidden");
  if (purpose === "examination" && leaderboardVisibility === "participants") {
    throw new RangeError("Examination rooms cannot show live participant rankings.");
  }

  return {
    purpose,
    questionDurationSeconds,
    revealPolicy,
    advancePolicy,
    revealDelaySeconds,
    leaderboardVisibility,
    allowReactions: input.allowReactions ?? purpose !== "examination",
    rankBySpeedOnTie: input.rankBySpeedOnTie ?? false,
  };
}
