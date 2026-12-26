const test = require("node:test");
const assert = require("node:assert/strict");
const { replayQuizBranchPath } = require("../../../.pw-core-tests/core/src/quizRouting.js");

const questions = [
  { id: "q1", type: "multiple", options: [{ id: "a", text: "A", skipTo: "q3" }, { id: "b", text: "B" }] },
  { id: "q2", type: "input" },
  { id: "q3", type: "input" },
  { id: "q4", type: "multiple", options: [] },
];

test("replays the selected branch and excludes answers from an abandoned path", () => {
  const path = replayQuizBranchPath({
    questions,
    questionOrder: ["q1", "q2", "q3", "q4"],
    answers: [
      { questionId: "q1", answer: "a" },
      { questionId: "q2", answer: "stale branch answer" },
      { questionId: "q3", answer: "active branch answer" },
    ],
  });
  assert.deepEqual(path, ["q1", "q3", "q4"]);
});

test("recomputes the path when an earlier answer changes", () => {
  const path = replayQuizBranchPath({
    questions,
    questionOrder: ["q1", "q2", "q3", "q4"],
    answers: [
      { questionId: "q1", answer: "b" },
      { questionId: "q2", answer: "active answer" },
      { questionId: "q3", answer: "stale branch answer" },
    ],
  });
  assert.deepEqual(path, ["q1", "q2"]);
});

test("stops at an unanswered participant question", () => {
  const path = replayQuizBranchPath({
    questions,
    questionOrder: ["q1", "q2", "q3", "q4"],
    answers: [{ questionId: "q1", answer: "b" }],
  });
  assert.deepEqual(path, ["q1", "q2"]);
});

test("prevents loops in configured branch routes", () => {
  const looping = [
    { id: "q1", type: "multiple", options: [{ id: "a", text: "A", skipTo: "q1" }] },
  ];
  assert.deepEqual(
    replayQuizBranchPath({
      questions: looping,
      questionOrder: ["q1"],
      answers: [{ questionId: "q1", answer: "a" }],
    }),
    ["q1"],
  );
});
