const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createLiveQuizRuntime,
  startLiveQuizQuestion,
  revealLiveQuizAnswer,
  advanceLiveQuizQuestion,
  pauseLiveQuizQuestion,
  resumeLiveQuizQuestion,
  getLiveQuizRemainingMs,
  shouldApplyLiveQuizEvent,
  finishLiveQuizRoom,
  cancelLiveQuizRoom,
  reconcileLiveQuizQuestionOrder,
} = require("../../../.pw-core-tests/core/src/liveQuizRuntime.js");

const config = { questionCount: 2, questionDurationMs: 30_000 };

test("live quiz starts with a timed question and reveals only after timeout", () => {
  const lobby = createLiveQuizRuntime();
  const active = startLiveQuizQuestion(lobby, config, 1_000);
  assert.equal(active.phase, "question");
  assert.equal(active.questionEndsAt, 31_000);
  assert.equal(getLiveQuizRemainingMs(active, 11_000), 20_000);
  assert.throws(() => revealLiveQuizAnswer(active, 30_999), /timer has not elapsed/i);
  const reveal = revealLiveQuizAnswer(active, 31_000);
  assert.equal(reveal.phase, "reveal");
  assert.equal(reveal.answerRevealedAt, 31_000);
});

test("host can reveal early explicitly, but normal reveal is guarded", () => {
  const active = startLiveQuizQuestion(createLiveQuizRuntime(), config, 0);
  assert.throws(() => revealLiveQuizAnswer(active, 5_000), /timer has not elapsed/i);
  assert.equal(revealLiveQuizAnswer(active, 5_000, true).phase, "reveal");
});

test("next question begins after reveal and final question finishes the room", () => {
  let state = startLiveQuizQuestion(createLiveQuizRuntime(), config, 100);
  state = revealLiveQuizAnswer(state, 30_100);
  state = advanceLiveQuizQuestion(state, config, 31_000);
  assert.equal(state.phase, "question");
  assert.equal(state.currentQuestionIndex, 1);
  state = revealLiveQuizAnswer(state, 61_000);
  state = advanceLiveQuizQuestion(state, config, 62_000);
  assert.equal(state.phase, "finished");
  assert.equal(state.currentQuestionIndex, 1);
});

test("pausing preserves remaining time and resuming restarts the deadline", () => {
  let state = startLiveQuizQuestion(createLiveQuizRuntime(), config, 1_000);
  state = pauseLiveQuizQuestion(state, 11_000);
  assert.equal(state.phase, "paused");
  assert.equal(getLiveQuizRemainingMs(state, 99_000), 20_000);
  state = resumeLiveQuizQuestion(state, 50_000);
  assert.equal(state.questionEndsAt, 70_000);
  assert.equal(getLiveQuizRemainingMs(state, 55_000), 15_000);
});

test("rejects invalid durations and illegal lifecycle transitions", () => {
  assert.throws(() => startLiveQuizQuestion(createLiveQuizRuntime(), { questionCount: 0, questionDurationMs: 10_000 }, 0), /at least one question/i);
  assert.throws(() => startLiveQuizQuestion(createLiveQuizRuntime(), { questionCount: 2, questionDurationMs: 1_000 }, 0), /between 5 seconds/i);
  assert.throws(() => advanceLiveQuizQuestion(createLiveQuizRuntime(), config, 0), /reveal the current answer/i);
});

test("uses individual question timer overrides across the room", () => {
  const varied = {
    questionCount: 2,
    questionDurationMs: 30_000,
    questionDurationsMs: [10_000, 45_000],
  };
  let state = startLiveQuizQuestion(createLiveQuizRuntime(), varied, 0);
  assert.equal(state.questionEndsAt, 10_000);
  state = revealLiveQuizAnswer(state, 10_000);
  state = advanceLiveQuizQuestion(state, varied, 12_000);
  assert.equal(state.questionEndsAt, 57_000);
});

test("rejects a per-question timer list that does not match the question count", () => {
  assert.throws(
    () => startLiveQuizQuestion(createLiveQuizRuntime(), {
      questionCount: 2,
      questionDurationMs: 30_000,
      questionDurationsMs: [10_000],
    }, 0),
    /match the question count/i,
  );
});

test("accepts only newer ordered live room events", () => {
  assert.equal(shouldApplyLiveQuizEvent(4, 5), true);
  assert.equal(shouldApplyLiveQuizEvent(5, 5), false);
  assert.equal(shouldApplyLiveQuizEvent(5, 4), false);
  assert.equal(shouldApplyLiveQuizEvent(-1, 1), false);
  assert.equal(shouldApplyLiveQuizEvent(1, Number.NaN), false);
});

test("supports untimed questions with explicit host reveal", () => {
  const untimed = { questionCount: 2, questionDurationMs: null };
  let state = startLiveQuizQuestion(createLiveQuizRuntime(), untimed, 100);
  assert.equal(state.phase, "question");
  assert.equal(state.questionEndsAt, null);
  assert.equal(getLiveQuizRemainingMs(state, 10_000), null);
  assert.throws(() => revealLiveQuizAnswer(state, 10_000), /untimed question requires an explicit reveal/i);
  state = revealLiveQuizAnswer(state, 10_000, true);
  assert.equal(state.phase, "reveal");
  state = advanceLiveQuizQuestion(state, untimed, 11_000);
  assert.equal(state.questionEndsAt, null);
});

test("pauses and resumes an untimed question without inventing a deadline", () => {
  const untimed = { questionCount: 1, questionDurationMs: null };
  let state = startLiveQuizQuestion(createLiveQuizRuntime(), untimed, 100);
  state = pauseLiveQuizQuestion(state, 5_000);
  assert.equal(state.phase, "paused");
  assert.equal(state.pausedRemainingMs, null);
  state = resumeLiveQuizQuestion(state, 10_000);
  assert.equal(state.phase, "question");
  assert.equal(state.questionEndsAt, null);
});

test("allows selected questions to be untimed in a mixed room", () => {
  const mixed = {
    questionCount: 2,
    questionDurationMs: 30_000,
    questionDurationsMs: [null, 15_000],
  };
  let state = startLiveQuizQuestion(createLiveQuizRuntime(), mixed, 0);
  assert.equal(state.questionEndsAt, null);
  state = revealLiveQuizAnswer(state, 2_000, true);
  state = advanceLiveQuizQuestion(state, mixed, 3_000);
  assert.equal(state.questionEndsAt, 18_000);
});

test("host can finish a room early without revealing an active answer", () => {
  const active = startLiveQuizQuestion(createLiveQuizRuntime(), config, 1_000);
  const finished = finishLiveQuizRoom(active, 5_000);
  assert.equal(finished.phase, "finished");
  assert.equal(finished.questionEndsAt, null);
  assert.equal(finished.answerRevealedAt, null);
  assert.equal(finished.sequence, active.sequence + 1);
  assert.throws(() => finishLiveQuizRoom(finished, 6_000), /terminal state/i);
});

test("host can cancel a room from lobby or active phase without revealing answers", () => {
  const lobby = createLiveQuizRuntime();
  const cancelledLobby = cancelLiveQuizRoom(lobby, 100);
  assert.equal(cancelledLobby.phase, "cancelled");
  assert.equal(cancelledLobby.sequence, 1);

  const active = startLiveQuizQuestion(lobby, config, 1_000);
  const cancelledActive = cancelLiveQuizRoom(active, 2_000);
  assert.equal(cancelledActive.phase, "cancelled");
  assert.equal(cancelledActive.questionEndsAt, null);
  assert.equal(cancelledActive.answerRevealedAt, null);
  assert.throws(() => cancelLiveQuizRoom(cancelledActive, 3_000), /terminal state/i);
});

test("keeps the active live question stable when grouped display order changes", () => {
  const ordered = { questionCount: 3, questionIds: ["q-a", "q-b", "q-c"], questionDurationMs: 30_000 };
  let state = startLiveQuizQuestion(createLiveQuizRuntime(), ordered, 1_000);
  assert.equal(state.currentQuestionId, "q-a");
  state = revealLiveQuizAnswer(state, 31_000);
  state = advanceLiveQuizQuestion(state, ordered, 32_000);
  assert.equal(state.currentQuestionIndex, 1);
  assert.equal(state.currentQuestionId, "q-b");

  const reordered = reconcileLiveQuizQuestionOrder(state, ["q-b", "q-a", "q-c"]);
  assert.equal(reordered.currentQuestionId, "q-b");
  assert.equal(reordered.currentQuestionIndex, 0);
  assert.equal(reordered.sequence, state.sequence + 1);
  assert.equal(reordered.questionEndsAt, state.questionEndsAt);
});

test("rejects invalid or active-question-removing live order changes", () => {
  const active = startLiveQuizQuestion(
    createLiveQuizRuntime(),
    { questionCount: 2, questionIds: ["q-a", "q-b"] },
    1_000,
  );
  assert.throws(
    () => reconcileLiveQuizQuestionOrder(active, ["q-b"]),
    /active question cannot be removed/i,
  );
  assert.throws(
    () => reconcileLiveQuizQuestionOrder(active, ["q-a", "q-a"]),
    /unique question IDs/i,
  );
  assert.throws(
    () => startLiveQuizQuestion(createLiveQuizRuntime(), { questionCount: 2, questionIds: ["q-a"] }, 0),
    /match the question count/i,
  );
  assert.throws(
    () => reconcileLiveQuizQuestionOrder({ ...active, currentQuestionId: null }, ["q-b", "q-a"]),
    /stable current question ID/i,
  );
});
