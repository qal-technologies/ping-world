const test = require("node:test");
const assert = require("node:assert/strict");
const { buildLiveQuizLeaderboard } = require("../../../.pw-core-tests/core/src/liveQuizLeaderboard.js");

const records = [
  { participantId: "p3", displayName: "Third", score: 6, scorePossible: 10, answeredCount: 8, totalQuestions: 10 },
  { participantId: "p1", displayName: "First", score: 9, scorePossible: 10, answeredCount: 10, totalQuestions: 10 },
  { participantId: "p2", displayName: "Second", score: 9, scorePossible: 10, answeredCount: 9, totalQuestions: 10 },
];

test("builds a descending leaderboard with dense ranks and safe public fields", () => {
  const result = buildLiveQuizLeaderboard(records);
  assert.deepEqual(result.map(({ participantId, rank }) => [participantId, rank]), [
    ["p1", 1], ["p2", 1], ["p3", 2],
  ]);
  assert.equal(result[0].accuracyPercent, 90);
  assert.deepEqual(result.map((row) => row.position), [1, 2, 3]);
  assert.equal(result[0].tieCount, 2);
  assert.equal("answers" in result[0], false);
  assert.equal("email" in result[0], false);
});

test("uses duration only when the room explicitly enables it as a tie-break", () => {
  const tied = [
    { ...records[0], participantId: "slow", score: 9, durationMs: 80_000 },
    { ...records[1], participantId: "fast", durationMs: 40_000 },
  ];
  assert.deepEqual(
    buildLiveQuizLeaderboard(tied, { tieBreak: "score_then_time" }).map((row) => [row.participantId, row.rank]),
    [["fast", 1], ["slow", 2]],
  );
  assert.deepEqual(
    buildLiveQuizLeaderboard(tied, { tieBreak: "score_only" }).map((row) => row.rank),
    [1, 1],
  );
});

test("sanitizes display names and bounds result size", () => {
  const result = buildLiveQuizLeaderboard([
    { ...records[0], displayName: "  A\nB  " },
  ]);
  assert.equal(result[0].displayName, "AB");
  assert.throws(() => buildLiveQuizLeaderboard(records, { limit: 501 }), /between 1 and 500/i);
});

test("rejects duplicate identities and invalid score/progress values", () => {
  assert.throws(() => buildLiveQuizLeaderboard([records[0], records[0]]), /unique/i);
  assert.throws(() => buildLiveQuizLeaderboard([{ ...records[0], score: 12 }]), /invalid/i);
  assert.throws(() => buildLiveQuizLeaderboard([{ ...records[0], answeredCount: 11 }]), /invalid/i);
});

test("does not use speed to rank a score group when any duration is missing", () => {
  const incomplete = [
    { ...records[0], participantId: "timed", score: 9, durationMs: 20_000 },
    { ...records[1], participantId: "unknown-time", durationMs: null },
    { ...records[2], participantId: "other-time", score: 8, durationMs: 10_000 },
  ];
  const result = buildLiveQuizLeaderboard(incomplete, { tieBreak: "score_then_time" });
  assert.deepEqual(result.map((row) => row.rank), [1, 1, 2]);
});

test("allows the room to choose competition or ordinal display ranks", () => {
  assert.deepEqual(
    buildLiveQuizLeaderboard(records, { rankingMode: "competition" }).map((row) => row.rank),
    [1, 1, 3],
  );
  assert.deepEqual(
    buildLiveQuizLeaderboard(records, { rankingMode: "ordinal" }).map((row) => row.rank),
    [1, 2, 3],
  );
});

test("supports optional competition and ordinal tie policies", () => {
  assert.deepEqual(buildLiveQuizLeaderboard(records, { rankingMode: "competition" }).map((row) => row.rank), [1, 1, 3]);
  assert.deepEqual(buildLiveQuizLeaderboard(records, { rankingMode: "ordinal" }).map((row) => row.rank), [1, 2, 3]);
});

test("supports grouped leaderboards and includes ties across page boundaries", () => {
  const grouped = [
    { ...records[0], participantId: "east-1", score: 10 },
    { ...records[1], participantId: "east-2", score: 10 },
    { ...records[2], participantId: "west-1", score: 8 },
    { ...records[2], participantId: "west-2", score: 8 },
  ];
  const result = buildLiveQuizLeaderboard(grouped, {
    groupBy: (record) => record.participantId.startsWith("east") ? "east" : "west",
    limit: 1,
    includeTiesAtLimit: true,
  });
  assert.equal(result.length, 2);
  assert.deepEqual(result.map((row) => row.rank), [1, 1]);
  assert.deepEqual(result.map((row) => row.groupKey), ["east", "east"]);
});

test("keeps speed tie-break completeness independent between groups", () => {
  const grouped = [
    { ...records[0], participantId: "east-fast-known", score: 9, durationMs: 20_000 },
    { ...records[1], participantId: "east-missing", score: 9, durationMs: null },
    { ...records[0], participantId: "west-fast", score: 9, durationMs: 10_000 },
    { ...records[1], participantId: "west-slow", score: 9, durationMs: 20_000 },
  ];
  const result = buildLiveQuizLeaderboard(grouped, {
    tieBreak: "score_then_time",
    groupBy: (record) => record.participantId.startsWith("east") ? "east" : "west",
  });
  const byId = Object.fromEntries(result.map((row) => [row.participantId, row.rank]));
  assert.equal(byId["east-fast-known"], 1);
  assert.equal(byId["east-missing"], 1);
  assert.equal(byId["west-fast"], 1);
  assert.equal(byId["west-slow"], 2);
});
