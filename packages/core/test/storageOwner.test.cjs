const test = require("node:test");
const assert = require("node:assert/strict");
const {
  transitionStorageOwner,
  isStorageOwnerScopeCurrent,
  createStorageOwnerController,
  createStorageQueueKeys,
  createStorageTemplateResponseKey,
} = require("../../../.pw-core-tests/core/src/storageOwner.js");

test("selecting the same owner does not invalidate current work", () => {
  const first = transitionStorageOwner("account-a", 4, "account-a");
  assert.deepEqual(first, { ownerId: "account-a", revision: 4 });
  assert.equal(isStorageOwnerScopeCurrent("account-a", 4, first), true);
});

test("switching accounts invalidates work captured for the previous owner", () => {
  const captured = { ownerId: "account-a", revision: 4 };
  const switched = transitionStorageOwner("account-a", 4, "account-b");
  assert.deepEqual(switched, { ownerId: "account-b", revision: 5 });
  assert.equal(
    isStorageOwnerScopeCurrent(switched.ownerId, switched.revision, captured),
    false,
  );
});

test("A-to-B-to-A does not revive a stale A operation", () => {
  const staleA = { ownerId: "account-a", revision: 7 };
  const toB = transitionStorageOwner("account-a", 7, "account-b");
  const backToA = transitionStorageOwner(toB.ownerId, toB.revision, "account-a");
  assert.deepEqual(backToA, { ownerId: "account-a", revision: 9 });
  assert.equal(
    isStorageOwnerScopeCurrent(backToA.ownerId, backToA.revision, staleA),
    false,
  );
});

test("owner identity and generation must both match", () => {
  const scope = { ownerId: "account-a", revision: 9 };
  assert.equal(isStorageOwnerScopeCurrent("account-b", 9, scope), false);
  assert.equal(isStorageOwnerScopeCurrent("account-a", 10, scope), false);
  assert.equal(isStorageOwnerScopeCurrent("account-a", 9, scope), true);
});

test("offline queue keys are isolated by account owner", () => {
  const accountA = createStorageQueueKeys("account-a");
  const accountB = createStorageQueueKeys("account-b");
  assert.notEqual(accountA.responses, accountB.responses);
  assert.notEqual(accountA.attemptQuits, accountB.attemptQuits);
  assert.notEqual(accountA.quizDeletes, accountB.quizDeletes);
  assert.match(accountA.responses, /^queue:/);
  assert.match(accountA.attemptQuits, /^quiz_attempt_quits:/);
  assert.match(accountA.quizDeletes, /^quiz_deletes:/);
});

test("offline queue keys safely encode owner identifiers", () => {
  const keys = createStorageQueueKeys("tenant/user:42");
  assert.equal(keys.responses, "queue:tenant%2Fuser%3A42");
  assert.equal(keys.attemptQuits, "quiz_attempt_quits:tenant%2Fuser%3A42");
  assert.equal(keys.quizDeletes, "quiz_deletes:tenant%2Fuser%3A42");
});

test("owner controllers isolate independent runtime contexts", () => {
  const tabA = createStorageOwnerController("account-a");
  const tabB = createStorageOwnerController("account-b");
  const capturedA = tabA.capture();
  assert.equal(tabA.isCurrent(capturedA), true);
  assert.equal(tabB.isCurrent(capturedA), false);
  tabA.activate("account-c");
  assert.equal(tabA.isCurrent(capturedA), false);
  assert.equal(tabB.ownerId, "account-b");
});

test("template preview response keys are isolated by owner and quiz", () => {
  const ownerA = createStorageTemplateResponseKey("account-a", "quiz/one");
  const ownerB = createStorageTemplateResponseKey("account-b", "quiz/one");
  const otherQuiz = createStorageTemplateResponseKey("account-a", "quiz/two");
  assert.equal(ownerA, "template_responses:account-a:quiz%2Fone");
  assert.notEqual(ownerA, ownerB);
  assert.notEqual(ownerA, otherQuiz);
});
