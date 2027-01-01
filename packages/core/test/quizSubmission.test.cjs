const test = require("node:test");
const assert = require("node:assert/strict");
const {
  mergeAttemptQuestionSnapshots,
  resolveVerifiedQuizPath,
} = require("../../../.pw-core-tests/core/src/quizSubmission.js");

const branchQuestions = [
  {
    id: "q1",
    type: "multiple_choice",
    options: [
      { id: "go", text: "Go to active branch", skipTo: "q3" },
      { id: "stay", text: "Stay on default path" },
    ],
  },
  { id: "q2", type: "input" },
  { id: "q3", type: "input" },
  { id: "q4", type: "input" },
];

test("replays server-stored answers and ignores forged visited IDs and stale branch answers", () => {
  const result = resolveVerifiedQuizPath({
    questions: branchQuestions,
    questionOrder: ["q1", "q2", "q3", "q4"],
    answers: [
      { questionId: "q1", answer: "go" },
      { questionId: "q2", answer: "stale answer from abandoned branch" },
      { questionId: "q3", answer: "active branch answer" },
    ],
    visitedQuestionIds: ["q1", "q2", "q3", "q4", "forged-question"],
  });

  assert.equal(result.source, "replayed");
  assert.deepEqual(result.questionIds, ["q1", "q3", "q4"]);
  assert.deepEqual(result.ignoredVisitedQuestionIds, ["q2", "forged-question"]);
});

test("all-question layouts use the immutable attempt order rather than client visited claims", () => {
  const result = resolveVerifiedQuizPath({
    questions: branchQuestions,
    questionOrder: ["q1", "q2", "q3", "q4"],
    answers: [{ questionId: "q1", answer: "go" }],
    visitedQuestionIds: ["q1"],
    quizScroll: true,
    quizLayout: "scroll",
  });

  assert.equal(result.source, "all");
  assert.deepEqual(result.questionIds, ["q1", "q2", "q3", "q4"]);
});

test("non-branching legacy attempts retain only unique known visited question IDs", () => {
  const result = resolveVerifiedQuizPath({
    questions: [
      { id: "q1", type: "input" },
      { id: "q2", type: "input" },
      { id: "q3", type: "input" },
    ],
    questionOrder: ["q1", "q2", "q3"],
    answers: [],
    visitedQuestionIds: ["q1", "q1", "q3", "tampered"],
  });

  assert.equal(result.source, "visited");
  assert.deepEqual(result.questionIds, ["q1", "q3"]);
  assert.deepEqual(result.ignoredVisitedQuestionIds, ["tampered"]);
});

test("frozen question snapshots override edited quiz content and retain removed questions", () => {
  const merged = mergeAttemptQuestionSnapshots(
    [
      { id: "q1", text: "Edited after the attempt began" },
      { id: "q2", text: "Current second question" },
    ],
    {
      q1: { id: "q1", text: "Original question shown to the participant" },
      qRemoved: { id: "qRemoved", text: "Question removed after attempt start" },
      q2: { id: "different-id", text: "Mismatched snapshot must be ignored" },
      qBad: ["not", "a", "question"],
    },
  );

  assert.equal(merged.get("q1").text, "Original question shown to the participant");
  assert.equal(merged.get("q2").text, "Current second question");
  assert.equal(merged.get("qRemoved").text, "Question removed after attempt start");
  assert.equal(merged.has("qBad"), false);
  assert.equal(merged.size, 3);
});

test("conditional branches resolve piped participant details from the frozen attempt context", () => {
  const questions = [
    {
      id: "q1",
      type: "multiple_choice",
      options: [
        {
          id: "age-gate",
          text: "Continue",
          branchCondition: "@age >= 18",
          skipTo: "q3",
          elseSkipTo: "q2",
        },
      ],
    },
    { id: "q2", type: "input" },
    { id: "q3", type: "input" },
    { id: "q4", type: "input" },
  ];
  const result = resolveVerifiedQuizPath({
    questions,
    questionOrder: ["q1", "q2", "q3", "q4"],
    answers: [
      { questionId: "q1", answer: "age-gate" },
      { questionId: "q3", answer: "continued" },
    ],
    visitedQuestionIds: ["q1", "q2", "q3"],
    context: { userData: { age: "21" } },
  });

  assert.deepEqual(result.questionIds, ["q1", "q3", "q4"]);
  assert.deepEqual(result.ignoredVisitedQuestionIds, ["q2"]);
});
