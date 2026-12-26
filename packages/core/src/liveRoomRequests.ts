export type LiveRoomFeatureKey = "leaderboard" | "chat" | "reactions" | "audio" | "participantRequests";
export interface LiveRoomFeatureSettings {
  leaderboard: boolean;
  chat: boolean;
  reactions: boolean;
  audio: boolean;
  participantRequests: boolean;
}

export type LiveRoomRequestableFeature = Exclude<LiveRoomFeatureKey, "participantRequests">;

export interface LiveQuizParticipantRequestLike {
  id: string;
  participantId: string;
  feature: LiveRoomRequestableFeature;
  status: "pending" | "approved" | "denied" | "withdrawn";
  createdAt: string;
  resolvedAt?: string | null;
}

export type LiveRoomRequestDecision =
  | { type: "host.resolve"; status: "approved" | "denied" }
  | { type: "participant.withdraw"; participantId: string };

export function resolveLiveRoomFeatureRequest(
  request: LiveQuizParticipantRequestLike,
  features: LiveRoomFeatureSettings,
  decision: LiveRoomRequestDecision,
  actorRole: "host" | "participant",
  resolvedAt: string,
): { request: LiveQuizParticipantRequestLike; features: LiveRoomFeatureSettings } {
  if (!request.id || !request.participantId || !request.createdAt || !["leaderboard", "chat", "reactions", "audio"].includes(request.feature)) throw new TypeError("A valid participant feature request is required.");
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
