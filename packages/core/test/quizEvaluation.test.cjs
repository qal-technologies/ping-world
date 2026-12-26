const test = require("node:test");
const assert = require("node:assert/strict");
const {
  evaluateQuizAnswer,
  calculateQuizScore,
} = require("../../../.pw-core-tests/core/src/quizEvaluation.js");

test("a successfully uploaded file is automatically marked correct", () => {
  assert.equal(
    evaluateQuizAnswer(
      { id: "upload-1", type: "upload" },
      { fileUrl: "quiz-id/attempt-id/question-id/file.pdf" },
      undefined,
    ),
    true,
  );
});

test("an upload without a successfully stored file is not marked correct", () => {
  assert.equal(
    evaluateQuizAnswer(
      { id: "upload-1", type: "upload" },
      { fileUrl: "" },
      undefined,
    ),
    undefined,
  );
});

test("upload questions earn their point only when a file reference exists", () => {
  const questions = [{ id: "upload-1", type: "upload" }];
  const correctAnswers = {};

  assert.deepEqual(
    calculateQuizScore(
      questions,
      [{ questionId: "upload-1", fileUrl: "quiz-id/attempt-id/question-id/file.pdf" }],
      correctAnswers,
      ["upload-1"],
    ),
    { earned: 1, possible: 1 },
  );

  assert.deepEqual(
    calculateQuizScore(
      questions,
      [{ questionId: "upload-1", fileUrl: "" }],
      correctAnswers,
      ["upload-1"],
    ),
    { earned: 0, possible: 1 },
  );

  assert.deepEqual(
    calculateQuizScore(
      questions,
      [{ questionId: "upload-1", fileUrl: "quiz-id/attempt-id/question-id/file.pdf", passed: true }],
      correctAnswers,
      ["upload-1"],
    ),
    { earned: 0, possible: 1 },
  );
});
