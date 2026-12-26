export type LiveRoomFeatureKey =
  | "leaderboard"
  | "chat"
  | "reactions"
  | "audio"
  | "participantRequests";

export interface LiveRoomFeatureSettings {
  leaderboard: boolean;
  chat: boolean;
  reactions: boolean;
  audio: boolean;
  participantRequests: boolean;
}

export interface LiveRoomEditableSettings {
  questionDurationSeconds: number | null;
  revealPolicy: "host" | "timer" | "all_answered";
  advancePolicy: "host" | "all_seen" | "after_delay";
  revealDelaySeconds: number;
  leaderboardVisibility: "hidden" | "participants" | "host_only" | "after_finish";
  showExplanationAfterReveal: boolean;
}

export interface LiveRoomQuestionLike {
  id: string;
  text: string;
  type: string;
  options?: readonly unknown[];
  [key: string]: unknown;
}

export interface LiveRoomEditState<TQuestion extends LiveRoomQuestionLike> {
  revision: number;
  sequence: number;
  phase: "lobby" | "question" | "reveal" | "paused" | "finished" | "cancelled";
  currentQuestionId: string | null;
  revealedQuestionIds: readonly string[];
  questions: readonly TQuestion[];
  settings: LiveRoomEditableSettings;
  features: LiveRoomFeatureSettings;
}

export type LiveQuestionImpactPolicy = "reopen" | "regrade" | "preserve_existing_answers";

export type LiveRoomEditCommand<TQuestion extends LiveRoomQuestionLike> =
  | { type: "question.replace"; questionId: string; question: TQuestion; impactPolicy?: LiveQuestionImpactPolicy }
  | { type: "question.append"; questions: readonly TQuestion[] }
  | { type: "question.remove"; questionId: string }
  | { type: "settings.update"; patch: Partial<LiveRoomEditableSettings> }
  | { type: "feature.set"; feature: LiveRoomFeatureKey; enabled: boolean };

export interface LiveRoomEditEvent {
  type: "room.edited";
  revision: number;
  sequence: number;
  operation: LiveRoomEditCommand<LiveRoomQuestionLike>["type"];
  questionIds: string[];
  changedSettings: string[];
  requiresAnswerReset: boolean;
  requiresRegrade: boolean;
  feature?: { key: LiveRoomFeatureKey; enabled: boolean };
}

export interface LiveRoomEditOptions {
  actorRole: "host" | "participant";
  expectedRevision: number;
  /** Persist this key under a unique (room_id, idempotency_key) constraint. */
  idempotencyKey: string;
}

/**
 * Applies a host edit to an in-memory room aggregate. The caller must first
 * authenticate host membership, then persist this result transactionally
 * using expectedRevision and a unique idempotency key.
 */
export function applyLiveRoomEdit<TQuestion extends LiveRoomQuestionLike>(
  state: LiveRoomEditState<TQuestion>,
  command: LiveRoomEditCommand<TQuestion>,
  options: LiveRoomEditOptions,
): { state: LiveRoomEditState<TQuestion>; event: LiveRoomEditEvent } {
  if (options.actorRole !== "host") throw new Error("Only the room host can edit live room content or settings.");
  if (!Number.isSafeInteger(options.expectedRevision) || options.expectedRevision !== state.revision) {
    throw new Error("The room changed since this edit was opened. Refresh and try again.");
  }
  if (!/^[A-Za-z0-9_-]{12,128}$/.test(options.idempotencyKey)) {
    throw new TypeError("A valid edit idempotency key is required.");
  }
  if (state.phase === "finished" || state.phase === "cancelled") {
    throw new Error("A finished or cancelled room cannot be edited.");
  }
  if (!Number.isSafeInteger(state.revision) || state.revision < 0 ||
      !Number.isSafeInteger(state.sequence) || state.sequence < 0) {
    throw new RangeError("Room revision and sequence must be non-negative safe integers.");
  }

  let questions = [...state.questions];
  const revealed = new Set(state.revealedQuestionIds);
  let settings = { ...state.settings };
  let features = { ...state.features };
  let questionIds: string[] = [];
  let changedSettings: string[] = [];
  let feature: LiveRoomEditEvent["feature"];
  let requiresAnswerReset = false;
  let requiresRegrade = false;

  switch (command.type) {
    case "question.replace": {
      const index = questions.findIndex((question) => question.id === command.questionId);
      if (index < 0 || command.question.id !== command.questionId) {
        throw new Error("The question being edited no longer exists or its ID changed.");
      }
      if (typeof command.question.text !== "string" || !command.question.text.trim() || command.question.text.length > 20_000) {
        throw new RangeError("A question must contain between 1 and 20000 characters.");
      }
      const isCurrent = state.phase === "question" && state.currentQuestionId === command.questionId;
      const hasBeenRevealed = revealed.has(command.questionId);
      if ((isCurrent || hasBeenRevealed) && !command.impactPolicy) {
        throw new Error("Choose how existing answers are handled before editing an active or revealed question.");
      }
      if (command.impactPolicy === "reopen") {
        if (!isCurrent) throw new Error("Only the active unrevealed question can be reopened.");
        requiresAnswerReset = true;
        revealed.delete(command.questionId);
      } else if (command.impactPolicy === "regrade") {
        requiresRegrade = true;
      }
      questions[index] = command.question;
      questionIds = [command.questionId];
      break;
    }
    case "question.append": {
      if (!command.questions.length || command.questions.length > 100) {
        throw new RangeError("Append between 1 and 100 questions per live edit.");
      }
      if (questions.length + command.questions.length > 5_000) {
        throw new RangeError("A live room cannot contain more than 5000 questions.");
      }
      const existing = new Set(questions.map((question) => question.id));
      for (const question of command.questions) {
        if (typeof question.id !== "string" || !question.id.trim() || question.id.length > 100 || existing.has(question.id) || typeof question.text !== "string" || !question.text.trim() || question.text.length > 20_000) {
          throw new Error("New questions need unique IDs and valid question text.");
        }
        existing.add(question.id);
      }
      questions.push(...command.questions);
      questionIds = command.questions.map((question) => question.id);
      break;
    }
    case "question.remove": {
      const index = questions.findIndex((question) => question.id === command.questionId);
      if (index < 0) throw new Error("The question does not exist in this room.");
      if (questions.length <= 1) throw new Error("A live room must retain at least one question.");
      if (state.currentQuestionId === command.questionId || revealed.has(command.questionId)) {
        throw new Error("An active or revealed question cannot be removed.");
      }
      questions.splice(index, 1);
      questionIds = [command.questionId];
      break;
    }
    case "settings.update": {
      const patch = command.patch;
      if (!patch || Object.keys(patch).length < 1 || Object.keys(patch).length > 6) throw new RangeError("A settings edit must contain 1 to 6 fields.");
      const allowed = new Set([
        "questionDurationSeconds", "revealPolicy", "advancePolicy",
        "revealDelaySeconds", "leaderboardVisibility", "showExplanationAfterReveal",
      ]);
      for (const key of Object.keys(patch)) {
        if (!allowed.has(key)) throw new Error(`Room setting "${key}" cannot be changed through this operation.`);
      }
      if (patch.questionDurationSeconds !== undefined &&
          patch.questionDurationSeconds !== null &&
          (!Number.isInteger(patch.questionDurationSeconds) ||
            patch.questionDurationSeconds < 5 || patch.questionDurationSeconds > 600)) {
        throw new RangeError("Question duration must be 5–600 seconds or null.");
      }
      if (patch.revealPolicy === "timer" &&
          (patch.questionDurationSeconds === null ||
            (patch.questionDurationSeconds === undefined && settings.questionDurationSeconds === null))) {
        throw new Error("Timer reveal requires a configured question duration.");
      }
      if (patch.advancePolicy === "after_delay" &&
          (!Number.isInteger(patch.revealDelaySeconds ?? settings.revealDelaySeconds) ||
            (patch.revealDelaySeconds ?? settings.revealDelaySeconds) < 1 ||
            (patch.revealDelaySeconds ?? settings.revealDelaySeconds) > 120)) {
        throw new RangeError("Reveal delay must be between 1 and 120 seconds.");
      }
      settings = { ...settings, ...patch };
      changedSettings = Object.keys(patch);
      break;
    }
    case "feature.set": {
      if (!(command.feature in features) || typeof command.enabled !== "boolean") throw new TypeError("Unsupported live room feature update.");
      features = { ...features, [command.feature]: command.enabled };
      feature = { key: command.feature, enabled: command.enabled };
      break;
    }
  }

  const nextState: LiveRoomEditState<TQuestion> = {
    ...state,
    revision: state.revision + 1,
    sequence: state.sequence + 1,
    questions,
    revealedQuestionIds: [...revealed],
    settings,
    features,
  };
  return {
    state: nextState,
    event: {
      type: "room.edited",
      revision: nextState.revision,
      sequence: nextState.sequence,
      operation: command.type,
      questionIds,
      changedSettings,
      requiresAnswerReset,
      requiresRegrade,
      ...(feature ? { feature } : {}),
    },
  };
}
