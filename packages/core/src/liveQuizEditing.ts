import { createIndexMapping } from "./indexMapping.js";

export type LiveQuizEditRoomStatus = "waiting" | "running" | "paused" | "finished" | "cancelled";
export type LiveQuizQuestionImpact = "reopen" | "regrade" | "preserve_existing_answers";

export interface LiveQuizEditableQuestion {
  id: string;
  type: string;
  text: string;
  category?: string;
}

export interface LiveQuizQuestionVersion<T extends LiveQuizEditableQuestion> {
  revision: number;
  changedAt: string;
  question: T;
  impactPolicy: LiveQuizQuestionImpact | "created";
}

export interface LiveQuizEditableQuestionRecord<T extends LiveQuizEditableQuestion> {
  id: string;
  revision: number;
  question: T;
  history: readonly LiveQuizQuestionVersion<T>[];
}

export interface LiveQuizEditableState<
  T extends LiveQuizEditableQuestion,
  S extends object,
  F extends Record<string, boolean>,
> {
  status: LiveQuizEditRoomStatus;
  currentQuestionIndex: number;
  /** Stable cursor identity; numeric index is only its current display position. */
  currentQuestionId?: string;
  contentRevision: number;
  settingsRevision: number;
  questions: readonly LiveQuizEditableQuestionRecord<T>[];
  settings: S;
  features: F;
  appliedCommandIds: readonly string[];
}

export type LiveQuizEditOperation<T, S, F extends Record<string, boolean>> =
  | { type: "question.add"; question: T }
  | { type: "question.update"; question: T; expectedQuestionRevision: number; impactPolicy: LiveQuizQuestionImpact }
  | { type: "question.remove"; questionId: string; expectedQuestionRevision: number }
  | { type: "settings.update"; patch: Partial<S> }
  | { type: "feature.set"; feature: keyof F & string; enabled: boolean };

export interface LiveQuizEditCommand<T, S, F extends Record<string, boolean>> {
  commandId: string;
  expectedRevision: number;
  expectedSettingsRevision?: number;
  operation: LiveQuizEditOperation<T, S, F>;
}

export type LiveQuizEditEvent =
  | { type: "question.added"; questionId: string; revision: number; contentRevision: number }
  | { type: "question.updated"; questionId: string; revision: number; contentRevision: number; impactPolicy: LiveQuizQuestionImpact; rescoreRequired: boolean }
  | { type: "question.removed"; questionId: string; contentRevision: number }
  | { type: "settings.updated"; settingsRevision: number; changedKeys: string[] }
  | { type: "feature.updated"; feature: string; enabled: boolean; settingsRevision: number };

export type LiveQuizEditResult<T extends LiveQuizEditableQuestion, S extends object, F extends Record<string, boolean>> =
  | { status: "applied"; state: LiveQuizEditableState<T, S, F>; events: readonly LiveQuizEditEvent[]; rescoreQuestionIds: readonly string[]; reopenQuestionIds: readonly string[] }
  | { status: "duplicate" | "conflict" | "rejected"; state: LiveQuizEditableState<T, S, F>; events: readonly []; reason: string };


export interface LiveQuizEditQuestionIndex {
  orderedQuestionIds: string[];
  sourceIndexByQuestionId: Record<string, number>;
  displayIndexByQuestionId: Record<string, number>;
  groupStartIndexById: Record<string, number>;
  groupEndIndexById: Record<string, number>;
  groupSizeById: Record<string, number>;
}

/** Build the current grouped display order without mutating persisted records. */
export function buildLiveQuizEditQuestionIndex<T extends LiveQuizEditableQuestion>(
  questions: readonly LiveQuizEditableQuestionRecord<T>[],
): LiveQuizEditQuestionIndex {
  const mapping = createIndexMapping(questions, {
    getItemKey: (record) => record.id,
    getGroupKey: (record) => String(record.question.category ?? "").trim() || null,
  });
  const sourceIndexByQuestionId: Record<string, number> = Object.create(null);
  const displayIndexByQuestionId: Record<string, number> = Object.create(null);
  const groupStartIndexById: Record<string, number> = Object.create(null);
  const groupEndIndexById: Record<string, number> = Object.create(null);
  const groupSizeById: Record<string, number> = Object.create(null);
  for (const [key, value] of mapping.sourceIndexByItemKey) sourceIndexByQuestionId[key] = value;
  for (const [key, value] of mapping.displayIndexByItemKey) displayIndexByQuestionId[key] = value;
  for (const [key, value] of mapping.groupStartIndexByKey) groupStartIndexById[key] = value;
  for (const [key, value] of mapping.groupEndIndexByKey) groupEndIndexById[key] = value;
  for (const [key, value] of mapping.groupSizeByKey) groupSizeById[key] = value;
  return {
    orderedQuestionIds: mapping.entries.map((entry) => entry.item.id),
    sourceIndexByQuestionId,
    displayIndexByQuestionId,
    groupStartIndexById,
    groupEndIndexById,
    groupSizeById,
  };
}


export interface CreateLiveQuizEditableStateInput<
  T extends LiveQuizEditableQuestion,
  S extends object,
  F extends Record<string, boolean>,
> {
  questions: readonly T[];
  settings: S;
  features: F;
  status?: LiveQuizEditRoomStatus;
  now?: string;
}

/** Initialize versioned live question records and a stable grouped cursor. */
export function createLiveQuizEditableState<
  T extends LiveQuizEditableQuestion,
  S extends object,
  F extends Record<string, boolean>,
>(
  input: CreateLiveQuizEditableStateInput<T, S, F>,
): LiveQuizEditableState<T, S, F> {
  const now = input.now ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(now))) throw new TypeError("A valid initialization timestamp is required.");
  if (!Array.isArray(input.questions) || input.questions.length < 1 || input.questions.length > 500) {
    throw new RangeError("A live room must contain between 1 and 500 questions.");
  }
  const mapping = createIndexMapping(input.questions, {
    getItemKey: (question) => question.id,
    getGroupKey: (question) => String(question.category ?? "").trim() || null,
  });
  for (const question of input.questions) {
    if (!question.id?.trim() || question.id.length > 128 || !question.type || question.type.length > 64 || !question.text?.trim() || question.text.length > 20_000) {
      throw new TypeError("Every live question must have a valid ID, type and text.");
    }
  }
  const questions = input.questions.map((question) => ({
    id: question.id,
    revision: 1,
    question,
    history: [{ revision: 1, changedAt: now, question, impactPolicy: "created" as const }],
  }));
  return {
    status: input.status ?? "waiting",
    currentQuestionIndex: 0,
    currentQuestionId: mapping.entries[0]?.item.id,
    contentRevision: 1,
    settingsRevision: 1,
    questions,
    settings: { ...input.settings },
    features: { ...input.features },
    appliedCommandIds: [],
  };
}

function resolveActiveQuestionId<
  T extends LiveQuizEditableQuestion,
  S extends object,
  F extends Record<string, boolean>,
>(state: LiveQuizEditableState<T, S, F>): string | undefined {
  if (state.currentQuestionId && state.questions.some((entry) => entry.id === state.currentQuestionId)) {
    return state.currentQuestionId;
  }
  return buildLiveQuizEditQuestionIndex(state.questions).orderedQuestionIds[state.currentQuestionIndex];
}

function reconcileQuestionCursor<
  T extends LiveQuizEditableQuestion,
  S extends object,
  F extends Record<string, boolean>,
>(
  state: LiveQuizEditableState<T, S, F>,
  activeQuestionId: string | undefined,
): LiveQuizEditableState<T, S, F> {
  const index = buildLiveQuizEditQuestionIndex(state.questions);
  const mappedIndex = activeQuestionId
    ? index.displayIndexByQuestionId[activeQuestionId]
    : undefined;
  return {
    ...state,
    currentQuestionId: activeQuestionId,
    currentQuestionIndex:
      typeof mappedIndex === "number"
        ? mappedIndex
        : Math.min(Math.max(0, state.currentQuestionIndex), Math.max(0, index.orderedQuestionIds.length - 1)),
  };
}

/**
 * Pure host-edit reducer. The server must derive role from the authenticated
 * session, persist the new state transactionally, and publish events only after
 * the database commit. Never accept the actor role from an untrusted client.
 */
export function applyLiveQuizHostEdit<
  T extends LiveQuizEditableQuestion,
  S extends object,
  F extends Record<string, boolean>,
>(
  state: LiveQuizEditableState<T, S, F>,
  command: LiveQuizEditCommand<T, S, F>,
  actor: {
    role: "host" | "participant";
    capabilities: {
      editQuestions: boolean;
      addQuestions: boolean;
      removeQuestions: boolean;
      editSettings: boolean;
      manageFeatures: boolean;
      availableFeatures: readonly (keyof F & string)[];
      allowedSettingsKeys: readonly (keyof S & string)[];
    };
  },
  now = new Date().toISOString(),
): LiveQuizEditResult<T, S, F> {
  const reject = (status: "conflict" | "rejected", reason: string) => ({
    status, state, events: [] as const, reason,
  });
  if (actor.role !== "host") return reject("rejected", "Only the room host can edit live room content or settings.");
  if (!/^[A-Za-z0-9_-]{12,128}$/.test(command.commandId)) {
    return reject("rejected", "A valid bounded command ID is required.");
  }
  if (state.appliedCommandIds.includes(command.commandId)) {
    return { status: "duplicate", state, events: [], reason: "This host command has already been applied." };
  }
  if (!Number.isInteger(command.expectedRevision) || command.expectedRevision !== state.contentRevision) {
    return reject("conflict", "Room content changed. Refresh the host workspace before retrying.");
  }
  if (!Number.isFinite(Date.parse(now))) return reject("rejected", "Invalid edit timestamp.");
  if (state.status === "finished" || state.status === "cancelled") {
    return reject("rejected", "Finished or cancelled rooms cannot be edited.");
  }

  const remember = (next: LiveQuizEditableState<T, S, F>) => ({
    ...next,
    appliedCommandIds: [...state.appliedCommandIds, command.commandId].slice(-500),
  });
  const operation = command.operation;

  if (operation.type === "question.add") {
    if (!actor.capabilities.editQuestions || !actor.capabilities.addQuestions) return reject("rejected", "Live question addition is disabled for this host session.");
    if (state.questions.length >= 500) return reject("rejected", "A live room cannot contain more than 500 questions.");
    const question = operation.question;
    if (!question?.id || question.id.length > 128 || !question.type || question.type.length > 64 || !question.text?.trim() || question.text.length > 20_000) {
      return reject("rejected", "The new question is incomplete or invalid.");
    }
    if (state.questions.some((entry) => entry.id === question.id)) {
      return reject("conflict", "A question with this ID already exists in the room.");
    }
    const record: LiveQuizEditableQuestionRecord<T> = {
      id: question.id,
      revision: 1,
      question,
      history: [{ revision: 1, changedAt: now, question, impactPolicy: "created" }],
    };
    const contentRevision = state.contentRevision + 1;
    const activeQuestionId = resolveActiveQuestionId(state);
    const next = remember(reconcileQuestionCursor(
      { ...state, contentRevision, questions: [...state.questions, record] },
      activeQuestionId,
    ));
    return {
      status: "applied",
      state: next,
      events: [{ type: "question.added", questionId: question.id, revision: 1, contentRevision }],
      rescoreQuestionIds: [], reopenQuestionIds: [],
    };
  }

  if (operation.type === "question.update") {
    if (!actor.capabilities.editQuestions) return reject("rejected", "Live question editing is disabled for this host session.");
    const index = state.questions.findIndex((entry) => entry.id === operation.question.id);
    if (index < 0) return reject("rejected", "The question does not exist in this room.");
    const questionIndex = buildLiveQuizEditQuestionIndex(state.questions);
    const displayIndex = questionIndex.displayIndexByQuestionId[operation.question.id];
    if (displayIndex === undefined) return reject("rejected", "The question is not in the current display order.");
    const activeQuestionId = resolveActiveQuestionId(state);
    const existing = state.questions[index];
    if (existing.revision !== operation.expectedQuestionRevision) {
      return reject("conflict", "This question has a newer revision. Refresh before editing it again.");
    }
    if (operation.question.id !== existing.id || !operation.question.text?.trim() || operation.question.text.length > 20_000) {
      return reject("rejected", "Question identity cannot change and question text must contain 1 to 20000 characters.");
    }
    if (!Number.isSafeInteger(operation.expectedQuestionRevision) || operation.expectedQuestionRevision < 1) {
      return reject("rejected", "A valid expected question revision is required.");
    }
    if (operation.impactPolicy === "reopen" && displayIndex !== state.currentQuestionIndex) {
      return reject("rejected", "Only the active question can be reopened; use regrade for a completed question.");
    }
    if (displayIndex <= state.currentQuestionIndex && !operation.impactPolicy) {
      return reject("rejected", "Editing an active or completed question requires an explicit answer-impact policy.");
    }
    const revision = existing.revision + 1;
    const updated: LiveQuizEditableQuestionRecord<T> = {
      id: existing.id,
      revision,
      question: operation.question,
      history: [
        ...(existing.history.length ? existing.history : [{
          revision: existing.revision,
          changedAt: now,
          question: existing.question,
          impactPolicy: "created" as const,
        }]),
        { revision, changedAt: now, question: operation.question, impactPolicy: operation.impactPolicy },
      ].slice(-20),
    };
    const questions = state.questions.map((entry, entryIndex) => entryIndex === index ? updated : entry);
    const contentRevision = state.contentRevision + 1;
    const next = remember(reconcileQuestionCursor(
      { ...state, contentRevision, questions },
      activeQuestionId,
    ));
    return {
      status: "applied",
      state: next,
      events: [{
        type: "question.updated",
        questionId: existing.id,
        revision,
        contentRevision,
        impactPolicy: operation.impactPolicy,
        rescoreRequired: operation.impactPolicy === "regrade",
      }],
      rescoreQuestionIds: operation.impactPolicy === "regrade" ? [existing.id] : [],
      reopenQuestionIds: operation.impactPolicy === "reopen" ? [existing.id] : [],
    };
  }

  if (operation.type === "question.remove") {
    if (!actor.capabilities.editQuestions || !actor.capabilities.removeQuestions) return reject("rejected", "Live question removal is disabled for this host session.");
    const index = state.questions.findIndex((entry) => entry.id === operation.questionId);
    if (index < 0) return reject("rejected", "The question does not exist in this room.");
    const questionIndex = buildLiveQuizEditQuestionIndex(state.questions);
    const displayIndex = questionIndex.displayIndexByQuestionId[operation.questionId];
    if (displayIndex === undefined) return reject("rejected", "The question is not in the current display order.");
    if (displayIndex <= state.currentQuestionIndex) {
      return reject("rejected", "Active or completed questions cannot be removed; use an explicit skip or correction instead.");
    }
    if (state.questions.length <= 1) {
      return reject("rejected", "A live room must retain at least one question.");
    }
    if (!Number.isSafeInteger(operation.expectedQuestionRevision) || operation.expectedQuestionRevision < 1 || state.questions[index].revision !== operation.expectedQuestionRevision) {
      return reject("conflict", "This question has a newer revision. Refresh before removing it.");
    }
    const contentRevision = state.contentRevision + 1;
    const activeQuestionId = resolveActiveQuestionId(state);
    const next = remember(reconcileQuestionCursor({
      ...state,
      contentRevision,
      questions: state.questions.filter((entry) => entry.id !== operation.questionId),
    }, activeQuestionId));
    return {
      status: "applied",
      state: next,
      events: [{ type: "question.removed", questionId: operation.questionId, contentRevision }],
      rescoreQuestionIds: [],
      reopenQuestionIds: [],
    };
  }

  if (operation.type === "settings.update" && !actor.capabilities.editSettings) return reject("rejected", "Live settings editing is disabled for this host session.");
  if (operation.type === "feature.set" && !actor.capabilities.manageFeatures) return reject("rejected", "Live feature management is disabled for this host session.");
  if (command.expectedSettingsRevision !== state.settingsRevision) {
    return reject("conflict", "Room settings changed. Refresh the host workspace before retrying.");
  }
  const settingsRevision = state.settingsRevision + 1;
  if (operation.type === "settings.update") {
    const safePatch = Object.fromEntries(
      Object.entries(operation.patch).filter(([key]) =>
        key !== "__proto__" &&
        key !== "prototype" &&
        key !== "constructor" &&
        key !== "features" &&
        actor.capabilities.allowedSettingsKeys.includes(key as keyof S & string)
      ),
    ) as Partial<S>;
    const changedKeys = Object.keys(safePatch);
    if (!changedKeys.length) return reject("rejected", "No valid settings were supplied.");
    const next = remember({
      ...state,
      settingsRevision,
      settings: { ...state.settings, ...safePatch },
    });
    return {
      status: "applied",
      state: next,
      events: [{ type: "settings.updated", settingsRevision, changedKeys }],
      rescoreQuestionIds: [],
      reopenQuestionIds: [],
    };
  }

  if (!Object.prototype.hasOwnProperty.call(state.features, operation.feature) || typeof operation.enabled !== "boolean") {
    return reject("rejected", "This room feature is not supported.");
  }
  if (operation.enabled && !actor.capabilities.availableFeatures.includes(operation.feature)) {
    return reject("rejected", "This feature is not available in the current room deployment.");
  }
  const next = remember({
    ...state,
    settingsRevision,
    features: { ...state.features, [operation.feature]: operation.enabled },
  });
  return {
    status: "applied",
    state: next,
    events: [{
      type: "feature.updated",
      feature: operation.feature,
      enabled: operation.enabled,
      settingsRevision,
    }],
    rescoreQuestionIds: [],
    reopenQuestionIds: [],
  };
}
