const test = require("node:test");
const assert = require("node:assert/strict");
const {
  recordLiveQuizAnswer,
  acknowledgeLiveQuizAnswerSeen,
  getLiveQuizQuestionProgress,
  gradeLiveQuizAnswer,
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

test("grades live answers with the shared quiz evaluator and weighted checkbox rules", () => {
  const multipleChoice = {
    id: "q1",
    type: "multiple_choice",
    options: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
  };
  assert.deepEqual(gradeLiveQuizAnswer(multipleChoice, "a", "a"), {
    graded: true,
    correct: true,
    pointsEarned: 1,
    pointsPossible: 1,
  });
  assert.equal(gradeLiveQuizAnswer(multipleChoice, "b", "a").correct, false);

  const checkbox = {
    id: "q2",
    type: "checkbox",
    options: [
      { id: "a", text: "A", scoreWeight: 2 },
      { id: "b", text: "B", scoreWeight: 1 },
    ],
  };
  assert.deepEqual(gradeLiveQuizAnswer(checkbox, ["a"], ["a"]), {
    graded: true,
    correct: true,
    pointsEarned: 2,
    pointsPossible: 2,
  });
  assert.equal(gradeLiveQuizAnswer(checkbox, ["b"], ["a"]).correct, false);
});

test("keeps free-response questions ungraded when no answer key exists", () => {
  const input = { id: "q3", type: "input", caseSensitive: false };
  assert.deepEqual(gradeLiveQuizAnswer(input, "hello", null), {
    graded: false,
    correct: null,
    pointsEarned: 0,
    pointsPossible: 0,
  });
  assert.equal(gradeLiveQuizAnswer(input, "HELLO", "hello").correct, true);
});

test("live scoring preserves normal quiz custom option weights and checkbox partial credit", () => {
  const weightedChoice = {
    id: "weighted",
    type: "multiple_choice",
    options: [
      { id: "a", text: "A", scoreWeight: 4 },
      { id: "b", text: "B", scoreWeight: 2 },
    ],
  };
  assert.deepEqual(gradeLiveQuizAnswer(weightedChoice, "a", "a"), {
    graded: true,
    correct: true,
    pointsEarned: 4,
    pointsPossible: 4,
  });

  const checkbox = {
    id: "partial",
    type: "checkbox",
    options: [
      { id: "a", text: "A", scoreWeight: 2 },
      { id: "b", text: "B", scoreWeight: 3 },
    ],
  };
  const partial = gradeLiveQuizAnswer(checkbox, ["a"], ["a", "b"]);
  assert.equal(partial.graded, true);
  assert.equal(partial.correct, false);
  assert.equal(partial.pointsEarned, 2);
  assert.equal(partial.pointsPossible, 5);
});

test("live scoring supports server-resolved piped input and upload questions", () => {
  const input = { id: "input", type: "input", caseSensitive: false };
  const piped = gradeLiveQuizAnswer(input, "Ada", "{{name}}", {
    resolveExpectedText: (expected) => expected === "{{name}}" ? "Ada" : expected,
  });
  assert.equal(piped.correct, true);
  assert.equal(piped.pointsEarned, 1);

  const upload = { id: "upload", type: "upload" };
  assert.deepEqual(gradeLiveQuizAnswer(upload, { fileUrl: "https://files.example/answer.pdf" }, null), {
    graded: true,
    correct: true,
    pointsEarned: 1,
    pointsPossible: 1,
  });
});

test("rejects answers at the exact timer deadline and counts only active members against the room cap", () => {
  assert.equal(recordLiveQuizAnswer(state(), submission(), 10_000).status, "rejected");
  assert.equal(
    recordLiveQuizAnswer(state(), submission(), 5_000, { maxParticipants: 2 }).status,
    "accepted",
  );
  assert.equal(
    recordLiveQuizAnswer(state(), submission(), 5_000, { maxParticipants: 1 }).status,
    "rejected",
  );
});
