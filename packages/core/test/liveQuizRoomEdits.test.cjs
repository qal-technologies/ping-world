const test = require("node:test");
const assert = require("node:assert/strict");
const { planLiveRoomEdit } = require("../../../.pw-core-tests/core/src/liveQuizRoomEdits.js");

const base = () => ({
  revision: 4,
  status: "running",
  questionIds: ["q1", "q2", "q3"],
  currentQuestionId: "q2",
  revealedQuestionIds: ["q1"],
  features: { leaderboard: true, chat: false, reactions: true, participantRequests: true, audio: false },
  settings: { revealPolicy: "host", advancePolicy: "host" },
});
const command = (operation, expectedRevision = 4) => ({
  expectedRevision,
  idempotencyKey: "edit-request-0001",
  operation,
});

test("appends new questions without changing existing IDs or active question", () => {
  const result = planLiveRoomEdit(base(), command({ type: "question.add", questionId: "q4" }));
  assert.deepEqual(result.state.questionIds, ["q1", "q2", "q3", "q4"]);
  assert.equal(result.state.currentQuestionId, "q2");
  assert.equal(result.revision, 5);
  assert.equal(result.eventType, "question.added");
});

test("requires explicit impact policy for editing the active question", () => {
  assert.throws(() => planLiveRoomEdit(base(), command({ type: "question.update", questionId: "q2" })), /impactPolicy|undefined/i);
});

test("can reopen active question and signal answer reset", () => {
  const result = planLiveRoomEdit(base(), command({
    type: "question.update", questionId: "q2", impactPolicy: "reopen",
  }));
  assert.equal(result.requiresAnswerReset, true);
  assert.equal(result.requiresRegrade, false);
});

test("can regrade an active or revealed question without resetting answers", () => {
  const active = planLiveRoomEdit(base(), command({
    type: "question.update", questionId: "q2", impactPolicy: "regrade",
  }));
  const previous = planLiveRoomEdit(base(), command({
    type: "question.update", questionId: "q1", impactPolicy: "regrade",
  }));
  assert.equal(active.requiresRegrade, true);
  assert.equal(previous.requiresRegrade, true);
});

test("only permits removing upcoming questions", () => {
  assert.throws(() => planLiveRoomEdit(base(), command({ type: "question.remove", questionId: "q2" })), /active or revealed/i);
  const result = planLiveRoomEdit(base(), command({ type: "question.remove", questionId: "q3" }));
  assert.deepEqual(result.state.questionIds, ["q1", "q2"]);
});

test("toggles optional features and updates room settings live", () => {
  const feature = planLiveRoomEdit(base(), command({ type: "feature.set", feature: "chat", enabled: true }));
  assert.equal(feature.state.features.chat, true);
  const settings = planLiveRoomEdit(base(), command({
    type: "settings.update", patch: { leaderboardVisibility: "host_only", revealDelaySeconds: 15 },
  }));
  assert.equal(settings.state.settings.leaderboardVisibility, "host_only");
  assert.equal(settings.state.settings.revealDelaySeconds, 15);
});

test("rejects stale revisions, invalid idempotency keys and closed rooms", () => {
  assert.throws(() => planLiveRoomEdit(base(), command({ type: "feature.set", feature: "chat", enabled: true }, 3)), /changed elsewhere/i);
  assert.throws(() => planLiveRoomEdit(base(), { ...command({ type: "feature.set", feature: "chat", enabled: true }), idempotencyKey: "bad" }), /idempotency/i);
  assert.throws(() => planLiveRoomEdit({ ...base(), status: "finished" }, command({ type: "feature.set", feature: "chat", enabled: true })), /no longer accepts/i);
});
