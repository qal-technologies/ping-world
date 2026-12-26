const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLiveRoomFeatureRequest } = require("../../../.pw-core-tests/core/src/liveRoomRequests.js");
const request = { id: "r1", participantId: "p1", feature: "chat", status: "pending", createdAt: "2026-12-26T12:00:00.000Z" };
const features = { leaderboard: true, chat: false, reactions: true, audio: false, participantRequests: true };
test("host approval enables the requested feature", () => {
 const result = resolveLiveRoomFeatureRequest(request, features, {type:"host.resolve",status:"approved"}, "host", "2026-12-26T12:01:00.000Z");
 assert.equal(result.request.status,"approved"); assert.equal(result.features.chat,true);
});
test("host denial leaves features unchanged", () => {
 const result = resolveLiveRoomFeatureRequest(request, features, {type:"host.resolve",status:"denied"}, "host", "2026-12-26T12:01:00.000Z");
 assert.equal(result.request.status,"denied"); assert.equal(result.features.chat,false);
});
test("participants may withdraw only their own pending request", () => {
 const result = resolveLiveRoomFeatureRequest(request, features, {type:"participant.withdraw",participantId:"p1"}, "participant", "2026-12-26T12:01:00.000Z");
 assert.equal(result.request.status,"withdrawn");
 assert.throws(()=>resolveLiveRoomFeatureRequest(request,features,{type:"participant.withdraw",participantId:"p2"},"participant","2026-12-26T12:01:00.000Z"),/own feature requests/i);
});
test("rejects participant approvals and repeated resolutions", () => {
 assert.throws(()=>resolveLiveRoomFeatureRequest(request,features,{type:"host.resolve",status:"approved"},"participant","2026-12-26T12:01:00.000Z"),/only the host/i);
 assert.throws(()=>resolveLiveRoomFeatureRequest({...request,status:"denied"},features,{type:"host.resolve",status:"approved"},"host","2026-12-26T12:01:00.000Z"),/only pending/i);
});

test("does not let participants request the participant-request control itself", () => {
  assert.throws(() => resolveLiveRoomFeatureRequest(
    { ...request, feature: "participantRequests" }, features,
    { type: "host.resolve", status: "approved" }, "host", "2026-12-26T12:01:00.000Z",
  ), /valid participant feature request/i);
});
