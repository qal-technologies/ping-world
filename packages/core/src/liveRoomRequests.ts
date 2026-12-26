import type { LiveQuizParticipantRequest } from "../../contracts/src/quiz";
import type { LiveRoomFeatureSettings } from "./liveRoomEdits";

export type LiveRoomRequestDecision =
  | { type: "host.resolve"; status: "approved" | "denied" }
  | { type: "participant.withdraw"; participantId: string };

export function resolveLiveRoomFeatureRequest(
  request: LiveQuizParticipantRequest,
  features: LiveRoomFeatureSettings,
  decision: LiveRoomRequestDecision,
  actorRole: "host" | "participant",
  resolvedAt: string,
): { request: LiveQuizParticipantRequest; features: LiveRoomFeatureSettings } {
  if (!request.id || !request.participantId || !request.createdAt) throw new TypeError("A valid participant feature request is required.");
  if (request.status !== "pending") throw new Error("Only pending feature requests can be resolved.");
  if (!Number.isFinite(Date.parse(resolvedAt))) throw new TypeError("A valid request resolution timestamp is required.");
  if (decision.type === "host.resolve") {
    if (actorRole !== "host") throw new Error("Only the host can approve or deny participant requests.");
    return {
      request: { ...request, status: decision.status, resolvedAt },
      features: decision.status === "approved" ? { ...features, [request.feature]: true } : features,
    };
  }
  if (actorRole !== "participant" || decision.participantId !== request.participantId) {
    throw new Error("Participants can only withdraw their own feature requests.");
  }
  return { request: { ...request, status: "withdrawn", resolvedAt }, features };
}
