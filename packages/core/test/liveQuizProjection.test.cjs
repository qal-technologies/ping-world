const test = require("node:test");
const assert = require("node:assert/strict");
const {
  projectLiveQuizQuestion,
  projectLiveQuizAnswerReveal,
} = require("../../../.pw-core-tests/core/src/liveQuizProjection.js");

test("participant question projection strips answer keys, branch logic and hidden scoring fields", () => {
  const source = {
    id: "q1",
    type: "multiple_choice",
    text: "Question?",
    category: "Section A",
    correctIndex: "secret-option",
    correctExplanation: "Private explanation",
    skipTo: "q9",
    logicExpression: "true",
    options: [
      { id: "visible", text: "Visible", scoreWeight: 10, branchCondition: "true" },
      { id: "hidden", text: "Hidden", hidden: true, text: "Hidden option" },
    ],
  };
  const projected = projectLiveQuizQuestion(source, 2);
  assert.deepEqual(projected, {
    id: "q1",
    revision: 2,
    type: "multiple_choice",
    text: "Question?",
    category: "Section A",
    options: [{ id: "visible", text: "Visible" }],
  });
  assert.equal("correctIndex" in projected, false);
  assert.equal("correctExplanation" in projected, false);
  assert.equal("skipTo" in projected, false);
  assert.equal("scoreWeight" in projected.options[0], false);
});

test("answer key and explanation are projected only after reveal", () => {
  const question = {
    id: "q1",
    type: "multiple_choice",
    text: "Question?",
    correctExplanation: "Because the evidence supports it.",
  };
  assert.throws(
    () => projectLiveQuizAnswerReveal(question, 1, "option-a", "question"),
    /after the room enters reveal/i,
  );
  assert.deepEqual(projectLiveQuizAnswerReveal(question, 1, "option-a", "reveal"), {
    questionId: "q1",
    questionRevision: 1,
    correctAnswer: "option-a",
    explanation: "Because the evidence supports it.",
  });
});

test("rejects invalid question revisions and duplicate visible option IDs", () => {
  assert.throws(() => projectLiveQuizQuestion({ id: "q1", type: "input", text: "" }, 0), /revision/i);
  assert.throws(
    () => projectLiveQuizQuestion({
      id: "q1",
      type: "multiple_choice",
      text: "",
      options: [{ id: "same", text: "A" }, { id: "same", text: "B" }],
    }, 1),
    /unique/i,
  );
});
