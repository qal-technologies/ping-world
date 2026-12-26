export type LiveQuizRoomPurpose = "competition" | "teaching" | "examination";
export type LiveQuizRevealPolicy = "host" | "timer" | "all_answered";
export type LiveQuizAdvancePolicy = "host" | "all_seen" | "after_delay";
export type LiveQuizLeaderboardVisibility = "hidden" | "participants" | "host_only" | "after_finish";
export type LiveQuizFeatureKey = "leaderboard" | "chat" | "reactions" | "audio" | "participantRequests";

export interface LiveQuizRoomConfigurationOptions {
  /** Server-supplied capabilities; never accept this list from the room host request. */
  availableFeatures?: readonly LiveQuizFeatureKey[];
}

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
  options: LiveQuizRoomConfigurationOptions = {},
): ResolvedLiveQuizRoomConfiguration {
  const purpose = input.purpose ?? "competition";
  if (!["competition", "teaching", "examination"].includes(purpose)) {
    throw new TypeError("Unsupported live room purpose.");
  }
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
  if (!["host", "timer", "all_answered"].includes(revealPolicy)) {
    throw new TypeError("Unsupported live answer reveal policy.");
  }
  if (revealPolicy === "timer" && questionDurationSeconds === null) {
    throw new RangeError("Timer reveal requires a question duration.");
  }

  const advancePolicy = input.advancePolicy ?? "host";
  if (!["host", "all_seen", "after_delay"].includes(advancePolicy)) {
    throw new TypeError("Unsupported live question advance policy.");
  }
  const revealDelaySeconds = input.revealDelaySeconds ?? 10;
  if (!Number.isInteger(revealDelaySeconds) || revealDelaySeconds < 1 || revealDelaySeconds > 120) {
    throw new RangeError("Reveal delay must be between 1 and 120 seconds.");
  }
  for (const [key, value] of Object.entries(input.features ?? {})) {
    if (!["leaderboard", "chat", "reactions", "audio", "participantRequests"].includes(key) ||
      typeof value !== "boolean") {
      throw new TypeError("Live room feature overrides must contain supported boolean flags.");
    }
  }

  const leaderboardVisibility = input.leaderboardVisibility ??
    (purpose === "competition"
      ? "participants"
      : purpose === "teaching"
        ? "host_only"
        : "hidden");
  if (!["hidden", "participants", "host_only", "after_finish"].includes(leaderboardVisibility)) {
    throw new TypeError("Unsupported leaderboard visibility policy.");
  }
  if (purpose === "examination" && leaderboardVisibility === "participants") {
    throw new RangeError("Examination rooms cannot show live participant rankings.");
  }

  if (
    (input.allowReactions !== undefined && typeof input.allowReactions !== "boolean") ||
    (input.rankBySpeedOnTie !== undefined && typeof input.rankBySpeedOnTie !== "boolean") ||
    (input.chatSettings?.enabled !== undefined && typeof input.chatSettings.enabled !== "boolean")
  ) {
    throw new TypeError("Live room reaction, ranking and chat enabled overrides must be booleans.");
  }
  const chatAudience = input.chatSettings?.audience ?? "participants";
  if (chatAudience !== "participants" && chatAudience !== "everyone") {
    throw new TypeError("Chat audience must be participants or everyone.");
  }

  const reactionsEnabled = input.features?.reactions ?? input.allowReactions ?? purpose !== "examination";
  const chatEnabled = input.features?.chat ?? input.chatSettings?.enabled ?? false;
  const audioEnabled = input.features?.audio ?? false;
  const availableFeatures = new Set<LiveQuizFeatureKey>(
    options.availableFeatures ?? ["leaderboard", "reactions", "participantRequests"],
  );
  const requestedFeatures: Record<LiveQuizFeatureKey, boolean> = {
    leaderboard: input.features?.leaderboard ?? leaderboardVisibility !== "hidden",
    chat: chatEnabled,
    reactions: reactionsEnabled,
    audio: audioEnabled,
    participantRequests: input.features?.participantRequests ?? purpose !== "examination",
  };
  for (const feature of Object.keys(requestedFeatures) as LiveQuizFeatureKey[]) {
    if (requestedFeatures[feature] && !availableFeatures.has(feature)) {
      throw new Error(`The ${feature} feature has no installed room adapter.`);
    }
  }
  const slowModeSeconds = input.chatSettings?.slowModeSeconds ?? 3;
  const maxMessageLength = input.chatSettings?.maxMessageLength ?? 1_000;
  if (!Number.isInteger(slowModeSeconds) || slowModeSeconds < 0 || slowModeSeconds > 60) {
    throw new RangeError("Chat slow mode must be between 0 and 60 seconds.");
  }
  if (!Number.isInteger(maxMessageLength) || maxMessageLength < 1 || maxMessageLength > 2_000) {
    throw new RangeError("Chat message length must be between 1 and 2000 characters.");
  }
  for (const [key, value] of Object.entries(input.hostControls ?? {})) {
    if (!["liveEditingEnabled", "questionAdditionEnabled", "questionRemovalEnabled", "settingsEditingEnabled", "participantFeatureRequestsEnabled"].includes(key) ||
      typeof value !== "boolean") {
      throw new TypeError("Host control overrides must contain supported boolean flags.");
    }
  }

  return {
    purpose,
    questionDurationSeconds,
    revealPolicy,
    advancePolicy,
    revealDelaySeconds,
    leaderboardVisibility,
    allowReactions: reactionsEnabled,
    rankBySpeedOnTie: input.rankBySpeedOnTie ?? false,
    features: {
      leaderboard: input.features?.leaderboard ?? leaderboardVisibility !== "hidden",
      chat: chatEnabled,
      reactions: reactionsEnabled,
      audio: audioEnabled,
      participantRequests: input.features?.participantRequests ?? purpose !== "examination",
    },
    chatSettings: {
      enabled: chatEnabled,
      audience: chatAudience,
      slowModeSeconds,
      maxMessageLength,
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
