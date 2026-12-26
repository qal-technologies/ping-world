const test = require("node:test");
const assert = require("node:assert/strict");
const {
  shouldRevealLiveQuizAnswer,
  shouldAdvanceLiveQuizQuestion,
  canSendLiveQuizReaction,
  getLiveQuizAutomationAction,
} = require("../../../.pw-core-tests/core/src/liveQuizPolicies.js");

test("supports host, timer and all-answered reveal policies", () => {
  assert.equal(shouldRevealLiveQuizAnswer({ policy: "host", now: 50, questionEndsAt: 10, answeredCount: 2, participantCount: 2 }), false);
  assert.equal(shouldRevealLiveQuizAnswer({ policy: "timer", now: 9, questionEndsAt: 10, answeredCount: 0, participantCount: 2 }), false);
  assert.equal(shouldRevealLiveQuizAnswer({ policy: "timer", now: 10, questionEndsAt: 10, answeredCount: 0, participantCount: 2 }), true);
  assert.equal(shouldRevealLiveQuizAnswer({ policy: "all_answered", now: 0, questionEndsAt: null, answeredCount: 2, participantCount: 2 }), true);
  assert.equal(shouldRevealLiveQuizAnswer({ policy: "all_answered", now: 0, questionEndsAt: null, answeredCount: 1, participantCount: 2 }), false);
});

test("supports host, all-seen and delayed advance policies", () => {
  assert.equal(shouldAdvanceLiveQuizQuestion({ policy: "host", now: 10, revealStartedAt: 0, seenCount: 2, participantCount: 2 }), false);
  assert.equal(shouldAdvanceLiveQuizQuestion({ policy: "all_seen", now: 10, revealStartedAt: 0, seenCount: 1, participantCount: 2 }), false);
  assert.equal(shouldAdvanceLiveQuizQuestion({ policy: "all_seen", now: 10, revealStartedAt: 0, seenCount: 2, participantCount: 2 }), true);
  assert.equal(shouldAdvanceLiveQuizQuestion({ policy: "after_delay", now: 9, revealStartedAt: 0, revealDelayMs: 10, seenCount: 0, participantCount: 2 }), false);
  assert.equal(shouldAdvanceLiveQuizQuestion({ policy: "after_delay", now: 10, revealStartedAt: 0, revealDelayMs: 10, seenCount: 0, participantCount: 2 }), true);
});

test("rate limits reactions without relying on client-side trust", () => {
  assert.equal(canSendLiveQuizReaction(null, 10_000), true);
  assert.equal(canSendLiveQuizReaction(8_000, 9_499), false);
  assert.equal(canSendLiveQuizReaction(8_000, 9_500), true);
  assert.equal(canSendLiveQuizReaction(10_000, 9_000), false);
});

test("selects only the automatic transition valid for the current room phase", () => {
  const base = {
    revealPolicy: "all_answered",
    advancePolicy: "all_seen",
    now: 10_000,
    questionEndsAt: null,
    revealStartedAt: null,
    revealDelayMs: 5_000,
    answeredCount: 2,
    seenCount: 0,
    participantCount: 2,
  };
  assert.equal(getLiveQuizAutomationAction({ ...base, phase: "lobby" }), null);
  assert.equal(getLiveQuizAutomationAction({ ...base, phase: "question" }), "reveal");
  assert.equal(getLiveQuizAutomationAction({ ...base, phase: "reveal" }), null);
  assert.equal(getLiveQuizAutomationAction({ ...base, phase: "reveal", seenCount: 2 }), "advance");
  assert.equal(getLiveQuizAutomationAction({ ...base, phase: "paused", seenCount: 2 }), null);
  assert.equal(getLiveQuizAutomationAction({ ...base, phase: "finished", seenCount: 2 }), null);
});
