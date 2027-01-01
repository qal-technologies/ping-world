const test = require("node:test");
const assert = require("node:assert/strict");
const {
  groupQuizQuestions,
  moveQuizQuestion,
  moveQuizQuestionToEdge,
  moveQuizCategory,
  moveQuizGroupOrder,
  resolveQuizGroupOrder,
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

test("category reordering preserves every group's internal question order", () => {
  const questions = [
    { id: "a1", category: "Science" },
    { id: "c1", category: "Arts" },
    { id: "b1", category: "History" },
    { id: "c2", category: "Arts" },
    { id: "a2", category: "Science" },
  ];
  const moved = moveQuizCategory(questions, "History", "up");
  assert.deepEqual(moved.map((question) => question.id), ["a1", "a2", "b1", "c1", "c2"]);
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


const {
  buildQuizQuestionIndex,
  resolveQuizDisplayIndex,
} = require("../../../.pw-core-tests/core/src/quizBuilder.js");

test("index mapping keeps grouped questions contiguous and preserves source indices", () => {
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
    { id: "a2", category: "A" },
    { id: "b2", category: "B" },
  ];
  const index = buildQuizQuestionIndex(questions);
  assert.deepEqual(index.entries.map((entry) => entry.question.id), [
    "a1", "a2", "loose", "b1", "b2",
  ]);
  assert.deepEqual(index.sourceIndexByDisplayIndex, [0, 3, 1, 2, 4]);
  assert.equal(index.displayIndexByQuestionId.a2, 1);
  assert.equal(index.sourceIndexByQuestionId.a2, 3);
  assert.equal(index.entries[1].groupStartIndex, 0);
  assert.equal(index.entries[1].groupEndIndex, 1);
  assert.equal(index.entries[1].indexWithinGroup, 1);
  assert.equal(index.entries[1].groupQuestionCount, 2);
});

test("display index resolution rejects invalid positions and resolves stable IDs", () => {
  const index = buildQuizQuestionIndex([{ id: "q1" }, { id: "q2" }]);
  assert.equal(resolveQuizDisplayIndex(index, 1).questionId, "q2");
  assert.equal(resolveQuizDisplayIndex(index, -1), null);
  assert.equal(resolveQuizDisplayIndex(index, 4), null);
  assert.equal(resolveQuizDisplayIndex(index, 1.5), null);
});

test("moving a group moves the complete group without changing its internal order", () => {
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
    { id: "a2", category: "A" },
    { id: "b2", category: "B" },
  ];
  const moved = moveQuizCategory(questions, "B", "up");
  assert.deepEqual(moved.map((question) => question.id), [
    "b1", "loose", "b2", "a1", "a2",
  ]);
  assert.deepEqual(moved.filter((question) => question.category === "B").map((question) => question.id), ["b1", "b2"]);
  assert.deepEqual(moved.filter((question) => question.category === "A").map((question) => question.id), ["a1", "a2"]);
});

test("group movement is bounded by the ordered group/question units", () => {
  const questions = [{ id: "a", category: "A" }, { id: "b", category: "B" }];
  assert.equal(moveQuizCategory(questions, "A", "up"), null);
  assert.equal(moveQuizCategory(questions, "B", "down"), null);
  assert.equal(moveQuizCategory(questions, "missing", "up"), null);
});

test("rebuilding the question index after group growth or shrink recalculates all mappings", () => {
  const original = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
    { id: "a2", category: "A" },
  ];
  const groupOrder = ["A", "B"];
  const first = buildQuizQuestionIndex(original, groupOrder);
  assert.deepEqual(first.entries.map((entry) => entry.questionId), ["a1", "a2", "loose", "b1"]);
  assert.equal(first.displayIndexByQuestionId.b1, 3);

  const expanded = [...original, { id: "b2", category: "B" }];
  const second = buildQuizQuestionIndex(expanded, groupOrder);
  assert.deepEqual(second.entries.map((entry) => entry.questionId), ["a1", "a2", "loose", "b1", "b2"]);
  assert.equal(second.entries[3].groupQuestionCount, 2);
  assert.equal(second.displayIndexByQuestionId.b2, 4);

  const reduced = expanded.filter((question) => question.id !== "a1");
  const third = buildQuizQuestionIndex(reduced, groupOrder);
  assert.deepEqual(third.entries.map((entry) => entry.questionId), ["loose", "a2", "b1", "b2"]);
  assert.equal(third.entries[1].groupQuestionCount, 1);
  assert.equal(third.displayIndexByQuestionId.b1, 2);
  assert.equal(third.sourceIndexByQuestionId.b1, 1);
});

test("moving between groups resolves stable question IDs rather than reusing stale display indices", () => {
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
    { id: "a2", category: "A" },
    { id: "b2", category: "B" },
  ];
  const before = buildQuizQuestionIndex(questions);
  const selectedQuestionId = "b2";
  const moved = moveQuizCategory(questions, "B", "up");
  const after = buildQuizQuestionIndex(moved);
  assert.equal(before.displayIndexByQuestionId[selectedQuestionId], 4);
  assert.equal(after.displayIndexByQuestionId[selectedQuestionId], 1);
  assert.equal(after.entries[1].questionId, selectedQuestionId);
  assert.equal(after.sourceIndexByQuestionId[selectedQuestionId], 2);
});

test("explicit group order survives deletion of a group's first question without moving standalone slots", () => {
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
    { id: "a2", category: "A" },
    { id: "b2", category: "B" },
  ];
  const order = ["A", "B"];
  const reduced = questions.filter((question) => question.id !== "a1");
  const index = buildQuizQuestionIndex(reduced, order);
  assert.deepEqual(index.entries.map((entry) => entry.questionId), ["loose", "a2", "b1", "b2"]);
  assert.deepEqual(groupQuizQuestions(reduced, order).categories.map((group) => group.name), ["A", "B"]);
});

test("explicit group order is retained after deleting a group's first question", () => {
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
    { id: "a2", category: "A" },
    { id: "b2", category: "B" },
  ];
  const order = resolveQuizGroupOrder(questions);
  assert.deepEqual(order, ["A", "B"]);
  const reduced = questions.filter((question) => question.id !== "a1");
  assert.deepEqual(resolveQuizGroupOrder(reduced, order), ["A", "B"]);
  const index = buildQuizQuestionIndex(reduced, order);
  assert.deepEqual(index.entries.map((entry) => entry.questionId), ["loose", "a2", "b1", "b2"]);
});

test("moving a group uses the persisted order, not whichever group first appears in source", () => {
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
    { id: "c1", category: "C" },
    { id: "a2", category: "A" },
  ];
  const order = ["C", "A", "B"];
  const nextOrder = moveQuizGroupOrder(questions, "A", "up", order);
  assert.deepEqual(nextOrder, ["A", "C", "B"]);
  const moved = moveQuizCategory(questions, "A", "up", order);
  assert.deepEqual(moved.map((question) => question.id), ["a1", "loose", "a2", "c1", "b1"]);
  const mapping = buildQuizQuestionIndex(moved, nextOrder);
  assert.deepEqual(mapping.entries.map((entry) => entry.questionId), ["a1", "a2", "loose", "c1", "b1"]);
});

test("normalizes whitespace consistently when moving and disbanding group questions", () => {
  const questions = [
    { id: "a1", category: " Science " },
    { id: "b1", category: "History" },
    { id: "a2", category: "Science" },
  ];
  const moved = moveQuizQuestion(questions, 2, "up", "Science");
  assert.deepEqual(moved.questions.map((question) => question.id), ["a2", "b1", "a1"]);
  const disbanded = disbandQuizCategory(questions, "Science");
  assert.equal(disbanded[0].category, undefined);
  assert.equal(disbanded[2].category, undefined);
});
