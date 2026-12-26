const test = require("node:test");
const assert = require("node:assert/strict");
const {
  recordLiveQuizAnswer,
  acknowledgeLiveQuizAnswerSeen,
  getLiveQuizQuestionProgress,
} = require("../../../.pw-core-tests/core/src/liveQuizParticipation.js");

function state(overrides = {}) {
  return {
    phase: "question",
    currentQuestionId: "q1",
    questionEndsAt: 10_000,
    participants: [
      { id: "p1", status: "active" },
      { id: "p2", status: "active" },
      { id: "p3", status: "left" },
    ],
    answers: [],
    seen: [],
    ...overrides,
  };
}

const submission = (overrides = {}) => ({
  participantId: "p1",
  questionId: "q1",
  answer: "option-a",
  idempotencyKey: "submission_key_001",
  ...overrides,
});

test("accepts an answer using server time and computes progress from active members", () => {
  const result = recordLiveQuizAnswer(state(), submission(), 5_000);
  assert.equal(result.status, "accepted");
  assert.equal(result.answer.submittedAt, 5_000);
  assert.equal(result.answeredCount, 1);
  assert.equal(result.participantCount, 2);
  assert.deepEqual(getLiveQuizQuestionProgress(result.state), {
    participantCount: 2,
    answeredCount: 1,
    seenCount: 0,
  });
});

test("answer submission is idempotent and does not append duplicate rows", () => {
  const first = recordLiveQuizAnswer(state(), submission(), 5_000);
  const retry = recordLiveQuizAnswer(first.state, submission(), 5_500);
  assert.equal(retry.status, "duplicate");
  assert.equal(retry.answer.submittedAt, 5_000);
  assert.equal(retry.state.answers.length, 1);
});

test("rejects stale, late, inactive and repeated answer submissions", () => {
  assert.equal(recordLiveQuizAnswer(state(), submission({ questionId: "old" }), 5_000).status, "rejected");
  assert.equal(recordLiveQuizAnswer(state(), submission({ participantId: "p3" }), 5_000).status, "rejected");
  assert.equal(recordLiveQuizAnswer(state(), submission(), 10_001).status, "rejected");
  const first = recordLiveQuizAnswer(state(), submission(), 5_000);
  assert.equal(recordLiveQuizAnswer(first.state, submission({ idempotencyKey: "submission_key_002", answer: "option-b" }), 6_000).status, "rejected");
});

test("supports explicit answer revision without changing stable participant/question identity", () => {
  const first = recordLiveQuizAnswer(state(), submission(), 5_000);
  const revised = recordLiveQuizAnswer(
    first.state,
    submission({ idempotencyKey: "submission_key_002", answer: "option-b" }),
    6_000,
    { allowAnswerChanges: true },
  );
  assert.equal(revised.status, "accepted");
  assert.equal(revised.answer.revision, 2);
  assert.equal(revised.state.answers.length, 1);
  assert.equal(revised.state.answers[0].answer, "option-b");
});

test("seen acknowledgements are reveal-gated, unique and counted against active members", () => {
  assert.throws(() => acknowledgeLiveQuizAnswerSeen(state(), "p1", "q1", 5_000), /after its reveal/i);
  const revealState = state({ phase: "reveal" });
  const first = acknowledgeLiveQuizAnswerSeen(revealState, "p1", "q1", 5_000);
  assert.equal(first.accepted, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.seenCount, 1);
  const retry = acknowledgeLiveQuizAnswerSeen(first.state, "p1", "q1", 6_000);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.state.seen.length, 1);
  assert.equal(getLiveQuizQuestionProgress(retry.state).seenCount, 1);
});

test("rejects oversized or non-serializable answer payloads", () => {
  assert.equal(recordLiveQuizAnswer(state(), submission({ answer: "x".repeat(200) }), 5_000, { maxAnswerJsonCharacters: 128 }).status, "rejected");
  const circular = {};
  circular.self = circular;
  assert.equal(recordLiveQuizAnswer(state(), submission({ answer: circular }), 5_000).status, "rejected");
});
