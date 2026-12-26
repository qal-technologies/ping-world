const test = require("node:test");
const assert = require("node:assert/strict");
const {
  groupQuizQuestions,
  moveQuizQuestion,
  moveQuizQuestionToEdge,
  moveQuizCategory,
  disbandQuizCategory,
  setQuizQuestionCategory,
} = require("../../../.pw-core-tests/core/src/quizBuilder.js");

const sample = () => [
  { id: "a1", category: "Science" },
  { id: "b1", category: "History" },
  { id: "a2", category: "Science" },
  { id: "u1" },
];

test("quiz builder grouping retains original positions and category order", () => {
  const grouped = groupQuizQuestions(sample());
  assert.deepEqual(grouped.uncategorized.map(({ question, index }) => [question.id, index]), [["u1", 3]]);
  assert.deepEqual(
    grouped.categories.map((group) => [
      group.name,
      group.questions.map(({ question, index }) => [question.id, index]),
    ]),
    [
      ["Science", [["a1", 0], ["a2", 2]]],
      ["History", [["b1", 1]]],
    ],
  );
});

test("moving a question only reorders its own category slots", () => {
  const result = moveQuizQuestion(sample(), 2, "up", "Science");
  assert.ok(result);
  assert.deepEqual(result.questions.map((question) => question.id), ["a2", "b1", "a1", "u1"]);
  assert.equal(result.activeIndex, 0);
});

test("moving a question to an edge preserves unrelated question positions", () => {
  const result = moveQuizQuestionToEdge(sample(), 0, "bottom", "Science");
  assert.ok(result);
  assert.deepEqual(result.questions.map((question) => question.id), ["a2", "b1", "a1", "u1"]);
  assert.equal(result.activeIndex, 2);
});

test("category reordering preserves unrelated category slots", () => {
  const questions = [
    { id: "a1", category: "Science" },
    { id: "c1", category: "Arts" },
    { id: "b1", category: "History" },
    { id: "c2", category: "Arts" },
    { id: "a2", category: "Science" },
  ];
  const moved = moveQuizCategory(questions, "History", "up");
  assert.deepEqual(moved.map((question) => question.id), ["a1", "b1", "c1", "c2", "a2"]);
  assert.equal(moveQuizCategory(questions, "Science", "up"), null);
});

test("category assignment moves a question to the end of its target group", () => {
  const result = setQuizQuestionCategory(sample(), "u1", "Science");
  assert.ok(result);
  assert.deepEqual(result.questions.map((question) => question.id), ["a1", "b1", "a2", "u1"]);
  assert.equal(result.activeIndex, 3);
});

test("disbanding a category preserves question order and content", () => {
  const result = disbandQuizCategory(sample(), "Science");
  assert.deepEqual(result.map((question) => question.id), ["a1", "b1", "a2", "u1"]);
  assert.equal(result[0].category, undefined);
  assert.equal(result[1].category, "History");
  assert.equal(result[2].category, undefined);
});
