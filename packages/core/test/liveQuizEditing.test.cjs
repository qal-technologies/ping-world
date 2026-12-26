const test = require("node:test");
const assert = require("node:assert/strict");
const { applyLiveQuizHostEdit } = require("../../../.pw-core-tests/core/src/liveQuizEditing.js");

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
