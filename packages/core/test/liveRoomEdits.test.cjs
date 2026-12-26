const test = require("node:test");
const assert = require("node:assert/strict");
const { applyLiveRoomEdit } = require("../../../.pw-core-tests/core/src/liveRoomEdits.js");

const base = {
  revision: 2,
  sequence: 8,
  phase: "question",
  currentQuestionId: "q1",
  questions: [{ id: "q1", text: "Question one?", type: "input" }],
  settings: {
    questionDurationSeconds: null,
    revealPolicy: "host",
    advancePolicy: "host",
    revealDelaySeconds: 10,
    leaderboardVisibility: "participants",
    showExplanationAfterReveal: true,
  },
  features: { leaderboard: true, chat: false, reactions: true, audio: false, participantRequests: true },
};

test("host can correct a current question and increments the room revision", () => {
  const result = applyLiveRoomEdit(base, {
    type: "question.replace",
    questionId: "q1",
    question: { id: "q1", text: "Corrected question?", type: "input" },
  }, { actorRole: "host", expectedRevision: 2 });
  assert.equal(result.state.questions[0].text, "Corrected question?");
  assert.equal(result.state.revision, 3);
  assert.equal(result.event.sequence, 9);
});

test("host can append questions while live without changing the current question", () => {
  const result = applyLiveRoomEdit(base, {
    type: "question.append",
    questions: [{ id: "q2", text: "Added question?", type: "multiple_choice" }],
  }, { actorRole: "host", expectedRevision: 2 });
  assert.equal(result.state.currentQuestionId, "q1");
  assert.deepEqual(result.event.questionIds, ["q2"]);
});

test("host can change settings and toggle room features", () => {
  const settings = applyLiveRoomEdit(base, {
    type: "settings.update",
    patch: { leaderboardVisibility: "hidden", revealDelaySeconds: 20 },
  }, { actorRole: "host", expectedRevision: 2 });
  assert.equal(settings.state.settings.leaderboardVisibility, "hidden");

  const feature = applyLiveRoomEdit(base, {
    type: "feature.set", feature: "chat", enabled: true,
  }, { actorRole: "host", expectedRevision: 2 });
  assert.equal(feature.state.features.chat, true);
});

test("rejects participants, stale edits, duplicate IDs and invalid settings", () => {
  assert.throws(() => applyLiveRoomEdit(base, {
    type: "feature.set", feature: "audio", enabled: true,
  }, { actorRole: "participant", expectedRevision: 2 }), /only the room host/i);
  assert.throws(() => applyLiveRoomEdit(base, {
    type: "feature.set", feature: "audio", enabled: true,
  }, { actorRole: "host", expectedRevision: 1 }), /changed since/i);
  assert.throws(() => applyLiveRoomEdit(base, {
    type: "question.append", questions: [{ id: "q1", text: "Duplicate", type: "input" }],
  }, { actorRole: "host", expectedRevision: 2 }), /unique IDs/i);
  assert.throws(() => applyLiveRoomEdit(base, {
    type: "settings.update", patch: { questionDurationSeconds: 1 },
  }, { actorRole: "host", expectedRevision: 2 }), /5–600/i);
});

test("rejects edits after room completion", () => {
  assert.throws(() => applyLiveRoomEdit({ ...base, phase: "finished" }, {
    type: "feature.set", feature: "chat", enabled: true,
  }, { actorRole: "host", expectedRevision: 2 }), /finished or cancelled/i);
});
