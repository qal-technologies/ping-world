const test = require("node:test");
const assert = require("node:assert/strict");
const { applyLiveQuizHostEdit, buildLiveQuizEditQuestionIndex, createLiveQuizEditableState } = require("../../../.pw-core-tests/core/src/liveQuizEditing.js");

const initial = () => ({
  status: "running",
  currentQuestionIndex: 0,
  contentRevision: 4,
  settingsRevision: 2,
  questions: [
    { id: "q1", revision: 1, question: { id: "q1", type: "multiple_choice", text: "Current" }, history: [] },
    { id: "q2", revision: 1, question: { id: "q2", type: "input", text: "Future" }, history: [] },
  ],
  settings: { questionDurationSeconds: null, revealPolicy: "host" },
  features: { leaderboard: true, chat: false, reactions: true, audio: false, participantRequests: true },
  appliedCommandIds: [],
});
const host = { role: "host", capabilities: {
  editQuestions: true, addQuestions: true, removeQuestions: true, editSettings: true, manageFeatures: true,
  availableFeatures: ["leaderboard", "chat", "reactions", "participantRequests"],
  allowedSettingsKeys: ["questionDurationSeconds", "revealPolicy", "leaderboardVisibility", "chatSettings", "hostControls"],
} };
const run = (state, operation, extra = {}) => applyLiveQuizHostEdit(
  state,
  { commandId: "cmd-" + Math.random().toString(36).slice(2), expectedRevision: state.contentRevision, operation, ...extra },
  host,
  "2026-12-26T12:00:00.000Z",
);

test("appends new questions without changing the source quiz or existing order", () => {
  const result = run(initial(), { type: "question.add", question: { id: "q3", type: "true_false", text: "Added live" } });
  assert.equal(result.status, "applied");
  assert.deepEqual(result.state.questions.map((entry) => entry.id), ["q1", "q2", "q3"]);
  assert.equal(result.state.contentRevision, 5);
  assert.equal(result.state.questions[2].revision, 1);
});

test("updates active question only with an explicit answer-impact policy and preserves revisions", () => {
  const state = initial();
  const rejected = run(state, { type: "question.update", question: { id: "q1", type: "multiple_choice", text: "Correction" }, expectedQuestionRevision: 1, impactPolicy: null });
  assert.equal(rejected.status, "rejected");

  const result = run(state, { type: "question.update", question: { id: "q1", type: "multiple_choice", text: "Corrected" }, expectedQuestionRevision: 1, impactPolicy: "regrade" });
  assert.equal(result.status, "applied");
  assert.equal(result.state.questions[0].revision, 2);
  assert.equal(result.state.questions[0].history.length, 2);
  assert.deepEqual(result.rescoreQuestionIds, ["q1"]);
  assert.deepEqual(result.reopenQuestionIds, []);
  assert.equal(result.events[0].rescoreRequired, true);
});

test("removes only future questions and prevents stale question edits", () => {
  const state = initial();
  assert.equal(run(state, { type: "question.remove", questionId: "q1", expectedQuestionRevision: 1 }).status, "rejected");
  assert.equal(run(state, { type: "question.remove", questionId: "q2", expectedQuestionRevision: 9 }).status, "conflict");
  const result = run(state, { type: "question.remove", questionId: "q2", expectedQuestionRevision: 1 });
  assert.deepEqual(result.state.questions.map((entry) => entry.id), ["q1"]);
});

test("uses independent settings revisions and host-controlled feature switches", () => {
  const state = initial();
  const settings = run(state, { type: "settings.update", patch: { questionDurationSeconds: 30 } }, { expectedSettingsRevision: 2 });
  assert.equal(settings.state.settingsRevision, 3);
  assert.equal(settings.state.settings.questionDurationSeconds, 30);
  const feature = run(state, { type: "feature.set", feature: "chat", enabled: true }, { expectedSettingsRevision: 2 });
  assert.equal(feature.state.features.chat, true);
  assert.equal(run(state, { type: "feature.set", feature: "chat", enabled: true }, { expectedSettingsRevision: 1 }).status, "conflict");
});

test("rejects participant edits, stale content revisions and finished rooms", () => {
  const state = initial();
  const command = { commandId: "cmd-00000001", expectedRevision: 4, operation: { type: "question.add", question: { id: "q3", type: "input", text: "x" } } };
  assert.equal(applyLiveQuizHostEdit(state, command, { role: "participant", capabilities: host.capabilities }).status, "rejected");
  assert.equal(applyLiveQuizHostEdit(state, { ...command, expectedRevision: 3 }, host).status, "conflict");
  assert.equal(applyLiveQuizHostEdit({ ...state, status: "finished" }, command, host).status, "rejected");
});

test("makes host commands idempotent", () => {
  const state = initial();
  const command = { commandId: "same-command-001", expectedRevision: 4, operation: { type: "question.add", question: { id: "q3", type: "input", text: "Added" } } };
  const first = applyLiveQuizHostEdit(state, command, host, "2026-12-26T12:00:00.000Z");
  const second = applyLiveQuizHostEdit(first.state, command, host, "2026-12-26T12:00:01.000Z");
  assert.equal(second.status, "duplicate");
  assert.equal(second.state.questions.length, 3);
});

test("honours host capability switches for live additions and settings", () => {
  const state = initial();
  const noAdd = { ...host, capabilities: { ...host.capabilities, addQuestions: false } };
  const add = { commandId: "no-add-command", expectedRevision: 4, operation: { type: "question.add", question: { id: "q3", type: "input", text: "x" } } };
  assert.equal(applyLiveQuizHostEdit(state, add, noAdd).status, "rejected");

  const noSettings = { ...host, capabilities: { ...host.capabilities, editSettings: false } };
  const settings = { commandId: "no-settings-command", expectedRevision: 4, expectedSettingsRevision: 2, operation: { type: "settings.update", patch: { questionDurationSeconds: 30 } } };
  assert.equal(applyLiveQuizHostEdit(state, settings, noSettings).status, "rejected");
});

test("reopening is restricted to the currently active question", () => {
  const state = initial();
  const previous = { ...state, currentQuestionIndex: 1 };
  const result = applyLiveQuizHostEdit(previous, {
    commandId: "reopen-old-question",
    expectedRevision: previous.contentRevision,
    operation: {
      type: "question.update",
      question: { id: "q1", type: "multiple_choice", text: "Reopen old" },
      expectedQuestionRevision: 1,
      impactPolicy: "reopen",
    },
  }, host, "2026-12-26T12:00:00.000Z");
  assert.equal(result.status, "rejected");
});

test("does not remove the final remaining question", () => {
  const state = { ...initial(), questions: [initial().questions[0]] };
  const result = applyLiveQuizHostEdit(state, {
    commandId: "remove-last-question",
    expectedRevision: state.contentRevision,
    operation: { type: "question.remove", questionId: "q1", expectedQuestionRevision: 1 },
  }, host, "2026-12-26T12:00:00.000Z");
  assert.equal(result.status, "rejected");
});

test("does not enable features without an installed adapter or accept unlisted settings", () => {
  const state = initial();
  const audio = { commandId: "unavailable-audio", expectedRevision: 4, expectedSettingsRevision: 2, operation: { type: "feature.set", feature: "audio", enabled: true } };
  assert.equal(applyLiveQuizHostEdit(state, audio, host).status, "rejected");

  const unsafe = { commandId: "unlisted-setting", expectedRevision: 4, expectedSettingsRevision: 2, operation: { type: "settings.update", patch: { features: { audio: true } } } };
  assert.equal(applyLiveQuizHostEdit(state, unsafe, host).status, "rejected");
});

test("live editing exposes stable source/display mappings for interleaved question groups", () => {
  const state = initial();
  state.questions = [
    { id: "q1", revision: 1, question: { id: "q1", type: "input", text: "A1", category: "A" }, history: [] },
    { id: "q2", revision: 1, question: { id: "q2", type: "input", text: "B1", category: "B" }, history: [] },
    { id: "q3", revision: 1, question: { id: "q3", type: "input", text: "A2", category: "A" }, history: [] },
  ];
  const index = buildLiveQuizEditQuestionIndex(state.questions);
  assert.deepEqual(index.orderedQuestionIds, ["q1", "q3", "q2"]);
  assert.equal(index.sourceIndexByQuestionId.q3, 2);
  assert.equal(index.displayIndexByQuestionId.q3, 1);
  assert.equal(index.groupStartIndexById.A, 0);
  assert.equal(index.groupEndIndexById.A, 1);
  assert.equal(index.groupSizeById.A, 2);
});

test("live edits preserve the active question ID when category changes reorder display indices", () => {
  const state = initial();
  state.questions = [
    { id: "q1", revision: 1, question: { id: "q1", type: "input", text: "A1", category: "A" }, history: [] },
    { id: "q2", revision: 1, question: { id: "q2", type: "input", text: "B1", category: "B" }, history: [] },
    { id: "q3", revision: 1, question: { id: "q3", type: "input", text: "A2", category: "A" }, history: [] },
  ];
  state.currentQuestionIndex = 1;
  state.currentQuestionId = "q3";

  const result = run(state, {
    type: "question.update",
    question: { id: "q1", type: "input", text: "A1 corrected", category: "B" },
    expectedQuestionRevision: 1,
    impactPolicy: "regrade",
  });
  assert.equal(result.status, "applied");
  assert.equal(result.state.currentQuestionId, "q3");
  assert.equal(result.state.currentQuestionIndex, 2);
  assert.deepEqual(buildLiveQuizEditQuestionIndex(result.state.questions).orderedQuestionIds, ["q1", "q2", "q3"]);
});

test("adding and removing future grouped questions recalculates indices without moving the active identity", () => {
  const state = initial();
  state.questions = [
    { id: "q1", revision: 1, question: { id: "q1", type: "input", text: "A1", category: "A" }, history: [] },
    { id: "q2", revision: 1, question: { id: "q2", type: "input", text: "B1", category: "B" }, history: [] },
    { id: "q3", revision: 1, question: { id: "q3", type: "input", text: "A2", category: "A" }, history: [] },
  ];
  state.currentQuestionIndex = 1;
  state.currentQuestionId = "q3";

  const added = run(state, {
    type: "question.add",
    question: { id: "q4", type: "input", text: "A3", category: "A" },
  });
  assert.equal(added.state.currentQuestionId, "q3");
  assert.equal(added.state.currentQuestionIndex, 1);
  assert.deepEqual(buildLiveQuizEditQuestionIndex(added.state.questions).orderedQuestionIds, ["q1", "q3", "q4", "q2"]);

  const removed = run(added.state, {
    type: "question.remove",
    questionId: "q2",
    expectedQuestionRevision: 1,
  });
  assert.equal(removed.status, "applied");
  assert.equal(removed.state.currentQuestionId, "q3");
  assert.equal(removed.state.currentQuestionIndex, 1);
  assert.deepEqual(buildLiveQuizEditQuestionIndex(removed.state.questions).orderedQuestionIds, ["q1", "q3", "q4"]);
});

test("initializes a live edit state with a grouped display cursor and question history", () => {
  const created = createLiveQuizEditableState({
    questions: [
      { id: "a1", type: "input", text: "A1", category: "A" },
      { id: "b1", type: "input", text: "B1", category: "B" },
      { id: "a2", type: "input", text: "A2", category: "A" },
    ],
    settings: { revealPolicy: "host" },
    features: { leaderboard: true, chat: false },
    now: "2026-12-26T12:00:00.000Z",
  });
  assert.equal(created.status, "waiting");
  assert.equal(created.currentQuestionIndex, 0);
  assert.equal(created.currentQuestionId, "a1");
  assert.deepEqual(buildLiveQuizEditQuestionIndex(created.questions).orderedQuestionIds, ["a1", "a2", "b1"]);
  assert.equal(created.questions[0].revision, 1);
  assert.equal(created.questions[0].history[0].impactPolicy, "created");
  assert.deepEqual(created.features, { leaderboard: true, chat: false });
});

test("rejects invalid initial live question collections", () => {
  assert.throws(() => createLiveQuizEditableState({
    questions: [],
    settings: {},
    features: {},
  }), /between 1 and 500/i);
  assert.throws(() => createLiveQuizEditableState({
    questions: [{ id: "same", type: "input", text: "A" }, { id: "same", type: "input", text: "B" }],
    settings: {},
    features: {},
  }), /duplicate item key/i);
});
