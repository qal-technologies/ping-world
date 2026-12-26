export type LiveRoomFeature = "leaderboard" | "chat" | "reactions" | "participantRequests" | "audio";
export type LiveRoomStatus = "waiting" | "running" | "paused" | "finished" | "cancelled";
export type LiveQuestionImpactPolicy = "reopen" | "regrade" | "preserve_existing_answers";

export interface LiveRoomEditState {
  revision: number;
  status: LiveRoomStatus;
  questionIds: readonly string[];
  currentQuestionId: string | null;
  revealedQuestionIds: readonly string[];
  features: Readonly<Record<LiveRoomFeature, boolean>>;
  settings: Readonly<Record<string, unknown>>;
}

export type LiveRoomEditOperation =
  | { type: "question.add"; questionId: string }
  | { type: "question.update"; questionId: string; impactPolicy: LiveQuestionImpactPolicy }
  | { type: "question.remove"; questionId: string }
  | { type: "settings.update"; patch: Readonly<Record<string, unknown>> }
  | { type: "feature.set"; feature: LiveRoomFeature; enabled: boolean };

export interface LiveRoomEditCommand {
  expectedRevision: number;
  idempotencyKey: string;
  operation: LiveRoomEditOperation;
}

export interface LiveRoomEditPlan {
  state: LiveRoomEditState;
  revision: number;
  eventType: "question.added" | "question.updated" | "question.removed" | "room.settings.updated" | "room.feature.updated";
  questionId?: string;
  /** The persistence layer must clear the active question's submitted answers before reopening. */
  requiresAnswerReset: boolean;
  /** The scoring layer must recompute affected answers before publishing the new leaderboard. */
  requiresRegrade: boolean;
}

/**
 * Validates and plans one host edit against an optimistic revision.
 * Persistence, host authentication, idempotency and answer cleanup remain server responsibilities.
 */
export function planLiveRoomEdit(
  state: LiveRoomEditState,
  command: LiveRoomEditCommand,
): LiveRoomEditPlan {
  if (!Number.isSafeInteger(state.revision) || state.revision < 0 ||
      !Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) {
    throw new RangeError("Live room revision is invalid.");
  }
  if (command.expectedRevision !== state.revision) {
    throw new Error("This room changed elsewhere. Refresh the room before applying your edit.");
  }
  if (!/^[A-Za-z0-9_-]{12,128}$/.test(command.idempotencyKey)) {
    throw new TypeError("A valid edit idempotency key is required.");
  }
  if (state.status === "finished" || state.status === "cancelled") {
    throw new Error("This room no longer accepts live edits.");
  }

  const operation = command.operation;
  const questionIds = [...state.questionIds];
  const revealed = new Set(state.revealedQuestionIds);
  const features = { ...state.features };
  let settings = { ...state.settings };
  let currentQuestionId = state.currentQuestionId;
  let eventType: LiveRoomEditPlan["eventType"];
  let questionId: string | undefined;
  let requiresAnswerReset = false;
  let requiresRegrade = false;

  switch (operation.type) {
    case "question.add": {
      questionId = operation.questionId.trim();
      if (!questionId || questionId.length > 100 || questionIds.includes(questionId)) {
        throw new TypeError("A new question must have a unique valid ID.");
      }
      // New questions append to preserve active indexes and participant progress.
      questionIds.push(questionId);
      eventType = "question.added";
      break;
    }
    case "question.update": {
      questionId = operation.questionId;
      if (!questionIds.includes(questionId)) throw new Error("The question does not exist in this room.");
      if (!["reopen", "regrade", "preserve_existing_answers"].includes(operation.impactPolicy)) {
        throw new TypeError("A valid question impact policy is required.");
      }
      const isCurrent = currentQuestionId === questionId && state.status === "running";
      const hasBeenRevealed = revealed.has(questionId);
      if (isCurrent && !hasBeenRevealed) {
        if (operation.impactPolicy === "reopen") requiresAnswerReset = true;
        if (operation.impactPolicy === "regrade") requiresRegrade = true;
      } else if (operation.impactPolicy === "reopen") {
        if (!isCurrent) throw new Error("Only the active question can be reopened during a live edit.");
        requiresAnswerReset = true;
      } else if (hasBeenRevealed && operation.impactPolicy === "regrade") {
        requiresRegrade = true;
      }
      if (requiresAnswerReset) revealed.delete(questionId);
      eventType = "question.updated";
      break;
    }
    case "question.remove": {
      questionId = operation.questionId;
      if (!questionIds.includes(questionId)) throw new Error("The question does not exist in this room.");
      if (questionId === currentQuestionId || revealed.has(questionId)) {
        throw new Error("An active or revealed question cannot be removed; edit it with an explicit impact policy instead.");
      }
      if (questionIds.length <= 1) throw new Error("A live room must retain at least one question.");
      questionIds.splice(questionIds.indexOf(questionId), 1);
      eventType = "question.removed";
      break;
    }
    case "settings.update": {
      const entries = Object.entries(operation.patch);
      if (!entries.length || entries.length > 20) throw new RangeError("A settings edit must contain 1 to 20 fields.");
      for (const [key, value] of entries) {
        if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key)) throw new TypeError("Invalid room setting key.");
        if (value === undefined) throw new TypeError("Undefined settings cannot be persisted.");
        settings[key] = value;
      }
      eventType = "room.settings.updated";
      break;
    }
    case "feature.set": {
      if (!(operation.feature in features)) throw new TypeError("Unsupported live room feature.");
      features[operation.feature] = operation.enabled;
      eventType = "room.feature.updated";
      break;
    }
  }

  const revision = state.revision + 1;
  return {
    state: {
      ...state,
      revision,
      questionIds,
      currentQuestionId,
      revealedQuestionIds: [...revealed],
      features,
      settings,
    },
    revision,
    eventType,
    ...(questionId ? { questionId } : {}),
    requiresAnswerReset,
    requiresRegrade,
  };
}
