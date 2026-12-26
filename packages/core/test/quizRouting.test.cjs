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
    ],
  });
  assert.deepEqual(path, ["q1", "q2", "q3"]);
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

test("replays conditional option branches and their false fallback", () => {
  const conditional = [
    {
      id: "q1",
      type: "multiple",
      options: [
        { id: "a", text: "A", branchCondition: "yes == yes", skipTo: "q3", elseSkipTo: "q4" },
      ],
    },
    { id: "q2", type: "input" },
    { id: "q3", type: "input" },
    { id: "q4", type: "input" },
  ];
  assert.deepEqual(
    replayQuizBranchPath({
      questions: conditional,
      questionOrder: ["q1", "q2", "q3", "q4"],
      answers: [{ questionId: "q1", answer: "a" }, { questionId: "q3", answer: "done" }],
    }),
    ["q1", "q3"],
  );
  const falseCondition = conditional.map((question) =>
    question.id === "q1"
      ? { ...question, options: [{ ...question.options[0], branchCondition: "yes == no" }] }
      : question,
  );
  assert.deepEqual(
    replayQuizBranchPath({
      questions: falseCondition,
      questionOrder: ["q1", "q2", "q3", "q4"],
      answers: [{ questionId: "q1", answer: "a" }, { questionId: "q4", answer: "done" }],
    }),
    ["q1", "q4"],
  );
});

test("replays logic questions from previously reached answers", () => {
  const logicQuestions = [
    { id: "q1", type: "input" },
    { id: "logic1", type: "logic", logicExpression: "yes == yes", logicTrueRoute: "q3", logicFalseRoute: "q2" },
    { id: "q2", type: "input" },
    { id: "q3", type: "input" },
  ];
  assert.deepEqual(
    replayQuizBranchPath({
      questions: logicQuestions,
      questionOrder: ["q1", "logic1", "q2", "q3"],
      answers: [{ questionId: "q1", answer: "ready" }, { questionId: "q3", answer: "complete" }],
    }),
    ["q1", "logic1", "q3"],
  );
});

test("replays input keyword routes and category routes without entering abandoned groups", () => {
  const inputQuestions = [
    { id: "q1", type: "input", inputBranchRules: [{ keyword: "alpha", skipToCat: "Chosen" }] },
    { id: "a1", type: "input", category: "Abandoned" },
    { id: "b1", type: "input", category: "Chosen" },
    { id: "b2", type: "input", category: "Chosen" },
  ];
  assert.deepEqual(
    replayQuizBranchPath({
      questions: inputQuestions,
      questionOrder: ["q1", "a1", "b1", "b2"],
      answers: [{ questionId: "q1", answer: "alpha response" }, { questionId: "b1", answer: "next" }],
    }),
    ["q1", "b1", "b2"],
  );
});

test("stops immediately when a branch explicitly ends the assessment", () => {
  const ending = [
    { id: "q1", type: "multiple", options: [{ id: "end", text: "Finish", skipTo: "end" }] },
    { id: "q2", type: "input" },
  ];
  assert.deepEqual(
    replayQuizBranchPath({
      questions: ending,
      questionOrder: ["q1", "q2"],
      answers: [{ questionId: "q1", answer: "end" }],
    }),
    ["q1"],
  );
});
