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
  features?: Partial<{ leaderboard: boolean; chat: boolean; reactions: boolean; audio: boolean; participantRequests: boolean }>;
  chatSettings?: { enabled?: boolean; audience?: 'participants' | 'everyone'; slowModeSeconds?: number; maxMessageLength?: number };
  hostControls?: Partial<{ liveEditingEnabled: boolean; questionAdditionEnabled: boolean; questionRemovalEnabled: boolean; settingsEditingEnabled: boolean; participantFeatureRequestsEnabled: boolean }>;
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
  features: { leaderboard: boolean; chat: boolean; reactions: boolean; audio: boolean; participantRequests: boolean };
  chatSettings: { enabled: boolean; audience: 'participants' | 'everyone'; slowModeSeconds: number; maxMessageLength: number };
  hostControls: { liveEditingEnabled: boolean; questionAdditionEnabled: boolean; questionRemovalEnabled: boolean; settingsEditingEnabled: boolean; participantFeatureRequestsEnabled: boolean };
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
    features: {
      leaderboard: input.features?.leaderboard ?? leaderboardVisibility !== "hidden",
      chat: input.features?.chat ?? input.chatSettings?.enabled ?? false,
      reactions: input.features?.reactions ?? (input.allowReactions ?? purpose !== "examination"),
      audio: input.features?.audio ?? false,
      participantRequests: input.features?.participantRequests ?? purpose !== "examination",
    },
    chatSettings: {
      enabled: input.chatSettings?.enabled ?? input.features?.chat ?? false,
      audience: input.chatSettings?.audience ?? "participants",
      slowModeSeconds: Math.max(0, Math.min(60, Math.floor(input.chatSettings?.slowModeSeconds ?? 3))),
      maxMessageLength: Math.max(1, Math.min(2_000, Math.floor(input.chatSettings?.maxMessageLength ?? 1_000))),
    },
    hostControls: {
      liveEditingEnabled: input.hostControls?.liveEditingEnabled ?? true,
      questionAdditionEnabled: input.hostControls?.questionAdditionEnabled ?? true,
      questionRemovalEnabled: input.hostControls?.questionRemovalEnabled ?? true,
      settingsEditingEnabled: input.hostControls?.settingsEditingEnabled ?? true,
      participantFeatureRequestsEnabled: input.hostControls?.participantFeatureRequestsEnabled ?? purpose !== 'examination',
    },
  };
}
