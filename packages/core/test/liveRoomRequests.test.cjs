const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createLiveRoomFeatureRequest,
  resolveLiveRoomFeatureRequest,
} = require("../../../.pw-core-tests/core/src/liveRoomRequests.js");

const request = {
  id: "request-001",
  participantId: "participant-1",
  feature: "chat",
  status: "pending",
  createdAt: "2026-12-26T12:00:00.000Z",
  idempotencyKey: "request-key-001",
};
const features = {
  leaderboard: true,
  chat: false,
  reactions: true,
  audio: false,
  participantRequests: true,
};
const available = ["leaderboard", "chat", "reactions", "participantRequests"];
const now = "2026-12-26T12:00:00.000Z";

test("creates an idempotent participant request without enabling the feature", () => {
  const input = { ...request };
  const first = createLiveRoomFeatureRequest([], input, features, available);
  assert.equal(first.request.status, "pending");
  assert.equal(first.requests.length, 1);
  assert.equal(first.features, undefined);
  assert.equal(features.chat, false);

  const retry = createLiveRoomFeatureRequest(first.requests, input, features, available);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.requests.length, 1);
  assert.equal(retry.request.id, first.request.id);
});

test("rejects disabled, unavailable, already enabled and duplicate pending requests", () => {
  assert.throws(
    () => createLiveRoomFeatureRequest([], request, { ...features, participantRequests: false }, available),
    /disabled by the host/i,
  );
  assert.throws(
    () => createLiveRoomFeatureRequest([], { ...request, feature: "audio" }, features, available),
    /not available/i,
  );
  assert.throws(
    () => createLiveRoomFeatureRequest([], { ...request, feature: "leaderboard" }, features, available),
    /already enabled/i,
  );
  assert.throws(
    () => createLiveRoomFeatureRequest([request], { ...request, id: "request-002", idempotencyKey: "request-key-002" }, features, available),
    /pending request/i,
  );
});

test("rate-limits participant requests and bounds the room request collection", () => {
  const requests = Array.from({ length: 5 }, (_, index) => ({
    ...request,
    id: `request-00${index}`,
    idempotencyKey: `request-key-00${index}`,
    feature: index % 2 ? "reactions" : "chat",
    status: "denied",
    createdAt: new Date(Date.parse(now) - index * 1000).toISOString(),
  }));
  assert.throws(
    () => createLiveRoomFeatureRequest(requests, { ...request, id: "request-006", idempotencyKey: "request-key-006" }, features, available),
    /rate limit/i,
  );
  assert.throws(
    () => createLiveRoomFeatureRequest(requests, request, features, available, { maxStoredRequests: 5 }),
    /storage limit/i,
  );
});

test("host approval enables only an installed feature", () => {
  const result = resolveLiveRoomFeatureRequest(request, features, { type: "host.resolve", status: "approved" }, "host", "2026-12-26T12:01:00.000Z", available);
  assert.equal(result.request.status, "approved");
  assert.equal(result.features.chat, true);
  assert.throws(
    () => resolveLiveRoomFeatureRequest({ ...request, feature: "audio" }, features, { type: "host.resolve", status: "approved" }, "host", "2026-12-26T12:01:00.000Z", available),
    /no installed room adapter/i,
  );
});

test("host denial leaves features unchanged", () => {
  const result = resolveLiveRoomFeatureRequest(request, features, { type: "host.resolve", status: "denied" }, "host", "2026-12-26T12:01:00.000Z", available);
  assert.equal(result.request.status, "denied");
  assert.equal(result.features.chat, false);
});

test("participants may withdraw only their own pending request", () => {
  const result = resolveLiveRoomFeatureRequest(request, features, { type: "participant.withdraw", participantId: "participant-1" }, "participant", "2026-12-26T12:01:00.000Z", available);
  assert.equal(result.request.status, "withdrawn");
  assert.throws(
    () => resolveLiveRoomFeatureRequest(request, features, { type: "participant.withdraw", participantId: "participant-2" }, "participant", "2026-12-26T12:01:00.000Z", available),
    /own feature requests/i,
  );
});

test("rejects participant approvals and repeated resolutions", () => {
  assert.throws(
    () => resolveLiveRoomFeatureRequest(request, features, { type: "host.resolve", status: "approved" }, "participant", "2026-12-26T12:01:00.000Z", available),
    /only the host/i,
  );
  assert.throws(
    () => resolveLiveRoomFeatureRequest({ ...request, status: "denied" }, features, { type: "host.resolve", status: "approved" }, "host", "2026-12-26T12:01:00.000Z", available),
    /only pending/i,
  );
});
