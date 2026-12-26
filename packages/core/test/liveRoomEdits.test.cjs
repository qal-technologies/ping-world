const test = require("node:test");
const assert = require("node:assert/strict");
const { applyLiveRoomEdit } = require("../../../.pw-core-tests/core/src/liveRoomEdits.js");

const base = {
  revision: 2, sequence: 8, phase: "question", currentQuestionId: "q1",
  revealedQuestionIds: [],
  questions: [{ id: "q1", text: "Question one?", type: "input" }, { id: "q2", text: "Question two?", type: "input" }],
  settings: { questionDurationSeconds: null, revealPolicy: "host", advancePolicy: "host", revealDelaySeconds: 10, leaderboardVisibility: "participants", showExplanationAfterReveal: true },
  features: { leaderboard: true, chat: false, reactions: true, audio: false, participantRequests: true },
};
const options = { actorRole: "host", expectedRevision: 2, idempotencyKey: "edit-request-0001" };

test("host can correct an active question with an explicit answer impact policy", () => {
  const result = applyLiveRoomEdit(base, {
    type: "question.replace", questionId: "q1",
    question: { id: "q1", text: "Corrected question?", type: "input" }, impactPolicy: "reopen",
  }, options);
  assert.equal(result.state.questions[0].text, "Corrected question?");
  assert.equal(result.state.revision, 3);
  assert.equal(result.event.sequence, 9);
  assert.equal(result.event.requiresAnswerReset, true);
});

test("requires explicit answer handling for active or revealed questions", () => {
  assert.throws(() => applyLiveRoomEdit(base, {
    type: "question.replace", questionId: "q1",
    question: { id: "q1", text: "Correction?", type: "input" },
  }, options), /choose how existing answers/i);
  const revealed = { ...base, revealedQuestionIds: ["q1"] };
  assert.throws(() => applyLiveRoomEdit(revealed, {
    type: "question.replace", questionId: "q1",
    question: { id: "q1", text: "Correction?", type: "input" }, impactPolicy: "reopen",
  }, options), /only the active unrevealed/i);
});

test("host can append and remove only upcoming questions", () => {
  const added = applyLiveRoomEdit(base, {
    type: "question.append", questions: [{ id: "q3", text: "Added?", type: "multiple_choice" }],
  }, options);
  assert.equal(added.state.currentQuestionId, "q1");
  assert.deepEqual(added.event.questionIds, ["q3"]);
  const removed = applyLiveRoomEdit(base, { type: "question.remove", questionId: "q2" }, options);
  assert.deepEqual(removed.state.questions.map((question) => question.id), ["q1"]);
  assert.throws(() => applyLiveRoomEdit(base, { type: "question.remove", questionId: "q1" }, options), /active or revealed/i);
});

test("host can regrade corrected answers and change live features and settings", () => {
  const regraded = applyLiveRoomEdit({ ...base, phase: "reveal", revealedQuestionIds: ["q1"] }, {
    type: "question.replace", questionId: "q1",
    question: { id: "q1", text: "Corrected answer?", type: "input" }, impactPolicy: "regrade",
  }, options);
  assert.equal(regraded.event.requiresRegrade, true);
  const feature = applyLiveRoomEdit(base, { type: "feature.set", feature: "chat", enabled: true }, options);
  assert.equal(feature.state.features.chat, true);
  const settings = applyLiveRoomEdit(base, {
    type: "settings.update", patch: { leaderboardVisibility: "hidden", revealDelaySeconds: 20 },
  }, options);
  assert.equal(settings.state.settings.leaderboardVisibility, "hidden");
});

test("rejects non-hosts, stale edits, invalid idempotency keys and closed rooms", () => {
  assert.throws(() => applyLiveRoomEdit(base, { type: "feature.set", feature: "audio", enabled: true }, {
    ...options, actorRole: "participant",
  }), /only the room host/i);
  assert.throws(() => applyLiveRoomEdit(base, { type: "feature.set", feature: "audio", enabled: true }, {
    ...options, expectedRevision: 1,
  }), /changed since/i);
  assert.throws(() => applyLiveRoomEdit(base, { type: "feature.set", feature: "audio", enabled: true }, {
    ...options, idempotencyKey: "bad",
  }), /idempotency key/i);
  assert.throws(() => applyLiveRoomEdit({ ...base, phase: "finished" }, {
    type: "feature.set", feature: "chat", enabled: true,
  }, options), /finished or cancelled/i);
});
