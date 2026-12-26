export type LiveRoomFeatureKey = "leaderboard" | "chat" | "reactions" | "audio" | "participantRequests";
export interface LiveRoomFeatureSettings {
  leaderboard: boolean;
  chat: boolean;
  reactions: boolean;
  audio: boolean;
  participantRequests: boolean;
}

export interface LiveQuizParticipantRequestLike {
  id: string;
  participantId: string;
  feature: LiveRoomFeatureKey;
  status: "pending" | "approved" | "denied" | "withdrawn";
  createdAt: string;
  resolvedAt?: string | null;
  /** Internal idempotency key; never expose it in participant display projections. */
  idempotencyKey?: string;
}

export interface LiveRoomFeatureRequestInput {
  id: string;
  participantId: string;
  feature: LiveRoomFeatureKey;
  idempotencyKey: string;
  createdAt: string;
}

export interface LiveRoomFeatureRequestOptions {
  maxRequestsPerMinute?: number;
  maxStoredRequests?: number;
}

export type LiveRoomRequestDecision =
  | { type: "host.resolve"; status: "approved" | "denied" }
  | { type: "participant.withdraw"; participantId: string };

function validOpaqueId(value: string): boolean {
  return /^[A-Za-z0-9_-]{8,128}$/.test(value);
}

/** Creates bounded, rate-limited participant requests without granting features. */
export function createLiveRoomFeatureRequest(
  requests: readonly LiveQuizParticipantRequestLike[],
  input: LiveRoomFeatureRequestInput,
  features: LiveRoomFeatureSettings,
  availableFeatures: readonly LiveRoomFeatureKey[],
  options: LiveRoomFeatureRequestOptions = {},
): { request: LiveQuizParticipantRequestLike; requests: LiveQuizParticipantRequestLike[]; duplicate: boolean } {
  const maxRequestsPerMinute = options.maxRequestsPerMinute ?? 5;
  const maxStoredRequests = options.maxStoredRequests ?? 10_000;
  if (!Number.isInteger(maxRequestsPerMinute) || maxRequestsPerMinute < 1 || maxRequestsPerMinute > 20) {
    throw new RangeError("Feature request rate limit must be between 1 and 20 per minute.");
  }
  if (!Number.isInteger(maxStoredRequests) || maxStoredRequests < 1 || maxStoredRequests > 100_000) {
    throw new RangeError("Stored feature request limit must be between 1 and 100000.");
  }
  if (requests.length >= maxStoredRequests) throw new RangeError("This room has reached its feature request storage limit.");
  if (!features.participantRequests) throw new Error("Participant feature requests are disabled by the host.");
  if (!validOpaqueId(input.id) || !validOpaqueId(input.idempotencyKey) || !input.participantId.trim()) {
    throw new TypeError("A valid participant, request ID and idempotency key are required.");
  }
  if (!Number.isFinite(Date.parse(input.createdAt))) throw new TypeError("A valid feature request timestamp is required.");
  if (input.feature === "participantRequests") throw new TypeError("Participants cannot request the request system itself.");
  if (!availableFeatures.includes(input.feature)) throw new Error("This feature is not available in the current room deployment.");
  if (features[input.feature]) throw new Error("This feature is already enabled.");

  const duplicate = requests.find((request) =>
    request.participantId === input.participantId &&
    request.idempotencyKey === input.idempotencyKey
  );
  if (duplicate) return { request: duplicate, requests: [...requests], duplicate: true };

  if (requests.some((request) =>
    request.participantId === input.participantId &&
    request.feature === input.feature &&
    request.status === "pending"
  )) {
    throw new Error("A pending request for this feature already exists.");
  }

  const createdAt = Date.parse(input.createdAt);
  const recentCount = requests.filter((request) =>
    request.participantId === input.participantId &&
    Number.isFinite(Date.parse(request.createdAt)) &&
    createdAt - Date.parse(request.createdAt) >= 0 &&
    createdAt - Date.parse(request.createdAt) < 60_000
  ).length;
  if (recentCount >= maxRequestsPerMinute) throw new Error("Feature request rate limit exceeded.");

  const request: LiveQuizParticipantRequestLike = {
    id: input.id,
    participantId: input.participantId,
    feature: input.feature,
    status: "pending",
    createdAt: new Date(createdAt).toISOString(),
    idempotencyKey: input.idempotencyKey,
  };
  return { request, requests: [...requests, request], duplicate: false };
}

/** Only the host can approve/deny; participants can withdraw only their own pending request. */
export function resolveLiveRoomFeatureRequest(
  request: LiveQuizParticipantRequestLike,
  features: LiveRoomFeatureSettings,
  decision: LiveRoomRequestDecision,
  actorRole: "host" | "participant",
  resolvedAt: string,
  availableFeatures: readonly LiveRoomFeatureKey[],
): { request: LiveQuizParticipantRequestLike; features: LiveRoomFeatureSettings } {
  if (!request.id || !request.participantId || !request.createdAt) {
    throw new TypeError("A valid participant feature request is required.");
  }
  if (request.status !== "pending") throw new Error("Only pending feature requests can be resolved.");
  if (!Number.isFinite(Date.parse(resolvedAt))) throw new TypeError("A valid request resolution timestamp is required.");

  if (decision.type === "host.resolve") {
    if (actorRole !== "host") throw new Error("Only the host can approve or deny participant requests.");
    if (decision.status === "approved" && !availableFeatures.includes(request.feature)) {
      throw new Error("The requested feature has no installed room adapter and cannot be enabled.");
    }
    return {
      request: { ...request, status: decision.status, resolvedAt: new Date(resolvedAt).toISOString() },
      features: decision.status === "approved" ? { ...features, [request.feature]: true } : features,
    };
  }

  if (actorRole !== "participant" || decision.participantId !== request.participantId) {
    throw new Error("Participants can only withdraw their own feature requests.");
  }
  return {
    request: { ...request, status: "withdrawn", resolvedAt: new Date(resolvedAt).toISOString() },
    features,
  };
}
