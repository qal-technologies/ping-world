const test = require("node:test");
const assert = require("node:assert/strict");
const { prepareQuizForLiveRoom } = require("../../../.pw-core-tests/core/src/liveQuizPreparation.js");

test("prepares a grouped, deterministic host snapshot without mutating the source quiz", () => {
  const source = {
    id: "quiz-1",
    title: "Biology",
    description: "Class quiz",
    type: "quiz",
    questions: [
      { id: "a1", category: "A", type: "multiple_choice", text: "A1", correctIndex: "a" },
      { id: "standalone", type: "input", text: "Standalone" },
      { id: "b1", category: "B", type: "true_false", text: "B1", correctIndex: "true" },
      { id: "a2", category: "A", type: "multiple_choice", text: "A2", correctIndex: "b" },
    ],
  };
  const original = structuredClone(source);
  const result = prepareQuizForLiveRoom(source, "2026-12-26T12:00:00.000Z");

  assert.equal(result.ok, true);
  assert.deepEqual(result.snapshot.questionOrder, ["a1", "a2", "standalone", "b1"]);
  assert.equal(result.snapshot.questions[1].correctIndex, "b");
  assert.deepEqual(result.snapshot.groups, [
    { id: "A", index: 0, startIndex: 0, endIndex: 1, questionIds: ["a1", "a2"] },
    { id: "B", index: 1, startIndex: 3, endIndex: 3, questionIds: ["b1"] },
  ]);
  assert.equal(result.snapshot.sourceIndexByQuestionId.a2, 3);
  assert.equal(result.snapshot.displayIndexByQuestionId.a2, 1);
  assert.deepEqual(source, original);
  result.snapshot.questions[0].text = "Mutated host copy";
  assert.equal(source.questions[0].text, original.questions[0].text);
});

test("rejects branched quizzes because a live room needs one shared sequence", () => {
  const result = prepareQuizForLiveRoom({
    id: "quiz-2",
    title: "Branched",
    questions: [{ id: "q1", type: "logic", logicExpression: "true" }],
  });
  assert.deepEqual(result, { ok: false, reason: "branched_quiz_not_supported" });
});

test("rejects missing or duplicate question identities", () => {
  assert.deepEqual(
    prepareQuizForLiveRoom({ id: "q", title: "No questions", questions: [] }),
    { ok: false, reason: "no_questions" },
  );
  assert.deepEqual(
    prepareQuizForLiveRoom({ id: "q", title: "Missing ID", questions: [{ type: "input", text: "Missing ID" }] }),
    { ok: false, reason: "invalid_question_id" },
  );
  assert.deepEqual(
    prepareQuizForLiveRoom({ id: "q", title: "Duplicate", questions: [{ id: "same", type: "input", text: "One" }, { id: "same", type: "input", text: "Two" }] }),
    { ok: false, reason: "duplicate_question_id" },
  );
});

test("prepares live questions using persisted group order after group membership changes", () => {
  const result = prepareQuizForLiveRoom({
    id: "quiz-order",
    title: "Stable sections",
    questionGroupOrder: ["A", "B"],
    questions: [
      { id: "standalone", type: "input", text: "Standalone" },
      { id: "b1", category: "B", type: "input", text: "B1" },
      { id: "a2", category: "A", type: "input", text: "A2" },
      { id: "b2", category: "B", type: "input", text: "B2" },
    ],
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.snapshot.questionOrder, ["standalone", "a2", "b1", "b2"]);
  assert.deepEqual(result.snapshot.groups.map((group) => group.id), ["A", "B"]);
});
