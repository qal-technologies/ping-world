const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLiveQuizRoomConfiguration } = require("../../../.pw-core-tests/core/src/liveQuizRoomConfiguration.js");

test("defaults competition rooms to participant rankings and optional untimed host reveal", () => {
  assert.deepEqual(resolveLiveQuizRoomConfiguration(), {
    purpose: "competition",
    questionDurationSeconds: null,
    revealPolicy: "host",
    advancePolicy: "host",
    revealDelaySeconds: 10,
    leaderboardVisibility: "participants",
    allowReactions: false,
    rankBySpeedOnTie: false,
    features: { leaderboard: true, chat: false, reactions: false, audio: false, participantRequests: true },
    chatSettings: { enabled: false, audience: "participants", slowModeSeconds: 3, maxMessageLength: 1000 },
    hostControls: { liveEditingEnabled: true, questionAdditionEnabled: true, questionRemovalEnabled: true, settingsEditingEnabled: true, participantFeatureRequestsEnabled: true },
  });
});

test("chooses purpose-sensitive privacy defaults", () => {
  const teaching = resolveLiveQuizRoomConfiguration({ purpose: "teaching" });
  assert.equal(teaching.leaderboardVisibility, "host_only");
  assert.equal(teaching.allowReactions, false);

  const examination = resolveLiveQuizRoomConfiguration({ purpose: "examination" });
  assert.equal(examination.leaderboardVisibility, "hidden");
  assert.equal(examination.allowReactions, false);
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ purpose: "examination", leaderboardVisibility: "participants" }),
    /cannot show live participant rankings/i,
  );
});

test("uses timers when configured but permits untimed all-answered reveal", () => {
  const timed = resolveLiveQuizRoomConfiguration({ questionDurationSeconds: 45 });
  assert.equal(timed.revealPolicy, "timer");
  const untimed = resolveLiveQuizRoomConfiguration({ revealPolicy: "all_answered" });
  assert.equal(untimed.questionDurationSeconds, null);
  assert.equal(untimed.revealPolicy, "all_answered");
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ revealPolicy: "timer" }),
    /requires a question duration/i,
  );
});

test("validates timer and reveal delay boundaries", () => {
  assert.throws(() => resolveLiveQuizRoomConfiguration({ questionDurationSeconds: 4 }), /between 5 seconds/i);
  assert.throws(() => resolveLiveQuizRoomConfiguration({ questionDurationSeconds: 601 }), /between 5 seconds/i);
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ advancePolicy: "after_delay", revealDelaySeconds: 0 }),
    /between 1 and 120 seconds/i,
  );
  assert.equal(
    resolveLiveQuizRoomConfiguration({ advancePolicy: "after_delay", revealDelaySeconds: 30 }).revealDelaySeconds,
    30,
  );
});

test("resolves live feature defaults by room purpose and accepts host overrides", () => {
  const competition = resolveLiveQuizRoomConfiguration();
  assert.deepEqual(competition.features, {
    leaderboard: true, chat: false, reactions: false, audio: false, participantRequests: true,
  });
  const examination = resolveLiveQuizRoomConfiguration({ purpose: "examination" });
  assert.deepEqual(examination.features, {
    leaderboard: false, chat: false, reactions: false, audio: false, participantRequests: false,
  });
  const custom = resolveLiveQuizRoomConfiguration({
    features: { leaderboard: false, chat: true, participantRequests: false },
  }, {
    availableFeatures: ["leaderboard", "chat", "reactions", "participantRequests"],
  });
  assert.equal(custom.features.chat, true);
  assert.equal(custom.features.leaderboard, false);
  assert.equal(custom.features.participantRequests, false);
});

test("keeps chat and reaction feature switches consistent with their settings", () => {
  const config = resolveLiveQuizRoomConfiguration({
    features: { chat: false, reactions: false },
    chatSettings: { enabled: true },
    allowReactions: true,
  });
  assert.equal(config.features.chat, false);
  assert.equal(config.chatSettings.enabled, false);
  assert.equal(config.features.reactions, false);
  assert.equal(config.allowReactions, false);
});

test("rejects invalid host, chat and policy settings instead of silently normalizing them", () => {
  assert.throws(() => resolveLiveQuizRoomConfiguration({ chatSettings: { slowModeSeconds: 61 } }), /slow mode/i);
  assert.throws(() => resolveLiveQuizRoomConfiguration({ chatSettings: { maxMessageLength: 0 } }), /message length/i);
  assert.throws(() => resolveLiveQuizRoomConfiguration({ hostControls: { questionAdditionEnabled: "yes" } }), /host control overrides/i);
  assert.throws(() => resolveLiveQuizRoomConfiguration({ advancePolicy: "unknown" }), /advance policy/i);
});

test("rejects invalid boolean feature overrides and chat audience values", () => {
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ allowReactions: "yes" }),
    /must be booleans/i,
  );
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ rankBySpeedOnTie: 1 }),
    /must be booleans/i,
  );
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ chatSettings: { enabled: "true" } }),
    /must be booleans/i,
  );
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ chatSettings: { audience: "public" } }),
    /chat audience/i,
  );
});

test("does not enable chat or audio until the server confirms an installed adapter", () => {
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ features: { chat: true } }),
    /chat feature has no installed room adapter/i,
  );
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ features: { audio: true } }),
    /audio feature has no installed room adapter/i,
  );
  const chatEnabled = resolveLiveQuizRoomConfiguration(
    { features: { chat: true } },
    { availableFeatures: ["leaderboard", "chat", "reactions", "participantRequests"] },
  );
  assert.equal(chatEnabled.features.chat, true);
});

test("keeps reactions off until the server reports an installed realtime reaction adapter", () => {
  assert.throws(
    () => resolveLiveQuizRoomConfiguration({ allowReactions: true }),
    /reactions feature has no installed room adapter/i,
  );
  const enabled = resolveLiveQuizRoomConfiguration(
    { allowReactions: true },
    { availableFeatures: ["leaderboard", "reactions", "participantRequests"] },
  );
  assert.equal(enabled.allowReactions, true);
  assert.equal(enabled.features.reactions, true);
});
