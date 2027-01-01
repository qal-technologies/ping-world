const test = require("node:test");
const assert = require("node:assert/strict");
const { createLiveQuizRoomRecord } = require("../../../.pw-core-tests/core/src/liveQuizRoomFactory.js");

const sourceQuiz = () => ({
  id: "quiz-1",
  title: "Science",
  description: "Shared room quiz",
  type: "quiz",
  questions: [
    { id: "a1", type: "multiple_choice", text: "A1", category: "A", correctIndex: "a" },
    { id: "b1", type: "input", text: "B1", category: "B" },
    { id: "a2", type: "multiple_choice", text: "A2", category: "A", correctIndex: "b" },
  ],
});

test("builds a waiting room record with grouped stable IDs and no raw join code", () => {
  const result = createLiveQuizRoomRecord({
    roomId: "room-uuid-1",
    hostId: "host-user-1",
    joinCodeHash: "a".repeat(64),
    sourceQuiz: sourceQuiz(),
    createdAt: "2026-12-26T12:00:00.000Z",
  });
  assert.equal(result.ok, true);
  const { record } = result;
  assert.equal(record.status, "waiting");
  assert.equal(record.hostId, "host-user-1");
  assert.equal(record.sourceQuizId, "quiz-1");
  assert.equal(record.joinCodeHash, "a".repeat(64));
  assert.deepEqual(record.questionOrder, ["a1", "a2", "b1"]);
  assert.equal(record.runtime.phase, "lobby");
  assert.equal(record.runtime.currentQuestionId, "a1");
  assert.equal(record.runtime.currentQuestionIndex, 0);
  assert.equal(record.sequence, 1);
  assert.equal(record.editingState.currentQuestionId, "a1");
  assert.equal(record.contentRevision, 1);
  assert.equal(record.settingsRevision, 1);
  assert.equal("joinCode" in record, false);
});

test("rejects invalid room identity, join hash and branching quizzes", () => {
  assert.deepEqual(createLiveQuizRoomRecord({
    roomId: "",
    hostId: "host",
    joinCodeHash: "a".repeat(64),
    sourceQuiz: sourceQuiz(),
  }), { ok: false, reason: "invalid_room_identity" });
  assert.deepEqual(createLiveQuizRoomRecord({
    roomId: "room",
    hostId: "host",
    joinCodeHash: "short",
    sourceQuiz: sourceQuiz(),
  }), { ok: false, reason: "invalid_join_code_hash" });
  const branched = sourceQuiz();
  branched.questions[0].type = "logic";
  assert.deepEqual(createLiveQuizRoomRecord({
    roomId: "room",
    hostId: "host",
    joinCodeHash: "a".repeat(64),
    sourceQuiz: branched,
  }), { ok: false, reason: "branched_quiz_not_supported" });
});

test("does not allow a room record to enable unavailable chat or reaction adapters", () => {
  assert.throws(() => createLiveQuizRoomRecord({
    roomId: "room",
    hostId: "host",
    joinCodeHash: "a".repeat(64),
    sourceQuiz: sourceQuiz(),
    settings: { features: { chat: true } },
  }), /chat feature has no installed room adapter/i);
  assert.throws(() => createLiveQuizRoomRecord({
    roomId: "room",
    hostId: "host",
    joinCodeHash: "a".repeat(64),
    sourceQuiz: sourceQuiz(),
    settings: { allowReactions: true },
  }), /reactions feature has no installed room adapter/i);
});
