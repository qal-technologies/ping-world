import {
  resolveLiveQuizRoomConfiguration,
  type LiveQuizRoomConfigurationInput,
  type LiveQuizFeatureKey,
  type ResolvedLiveQuizRoomConfiguration,
} from "./liveQuizRoomConfiguration.js";
import {
  createLiveQuizEditableState,
  type LiveQuizEditableState,
} from "./liveQuizEditing.js";
import {
  createLiveQuizRuntime,
  reconcileLiveQuizQuestionOrder,
  type LiveQuizRuntimeState,
} from "./liveQuizRuntime.js";
import {
  prepareQuizForLiveRoom,
  type LiveQuizSource,
  type LiveQuizSourceQuestion,
  type PreparedLiveQuizSnapshot,
  type LiveQuizPreparationFailure,
} from "./liveQuizPreparation.js";

export interface CreateLiveQuizRoomRecordInput {
  roomId: string;
  hostId: string;
  /** Persist only a cryptographic hash; never pass or store the raw join code here. */
  joinCodeHash: string;
  sourceQuiz: LiveQuizSource;
  title?: string;
  settings?: LiveQuizRoomConfigurationInput;
  /** Server-installed adapters only; never accept this from a host request. */
  availableFeatures?: readonly LiveQuizFeatureKey[];
  createdAt?: string;
}

export interface PreparedLiveQuizRoomRecord {
  id: string;
  hostId: string;
  sourceQuizId: string;
  title: string;
  joinCodeHash: string;
  status: "waiting";
  hostSnapshot: PreparedLiveQuizSnapshot;
  questionOrder: string[];
  settings: ResolvedLiveQuizRoomConfiguration;
  editingState: LiveQuizEditableState<
    LiveQuizSourceQuestion,
    ResolvedLiveQuizRoomConfiguration,
    ResolvedLiveQuizRoomConfiguration["features"]
  >;
  runtime: LiveQuizRuntimeState;
  sequence: number;
  contentRevision: number;
  settingsRevision: number;
  createdAt: string;
  updatedAt: string;
}

export type LiveQuizRoomFactoryFailure =
  | "invalid_room_identity"
  | "invalid_join_code_hash"
  | "invalid_title"
  | LiveQuizPreparationFailure;

export type LiveQuizRoomFactoryResult =
  | { ok: true; record: PreparedLiveQuizRoomRecord }
  | { ok: false; reason: LiveQuizRoomFactoryFailure };

/**
 * Assemble the initial domain record that a transactional repository persists.
 *
 * This factory does not authenticate the host, generate/hash join codes or
 * persist anything. The API must verify quiz ownership, generate a high-entropy
 * join code, hash it with a server secret, and persist the returned record in
 * one database transaction. The raw join code is returned separately by that
 * API exactly once and is never included in this record.
 */
export function createLiveQuizRoomRecord(
  input: CreateLiveQuizRoomRecordInput,
): LiveQuizRoomFactoryResult {
  if (
    !input.roomId?.trim() ||
    input.roomId.length > 128 ||
    !input.hostId?.trim() ||
    input.hostId.length > 128
  ) {
    return { ok: false, reason: "invalid_room_identity" };
  }
  if (
    typeof input.joinCodeHash !== "string" ||
    input.joinCodeHash.length < 32 ||
    input.joinCodeHash.length > 256 ||
    /\s/.test(input.joinCodeHash)
  ) {
    return { ok: false, reason: "invalid_join_code_hash" };
  }
  const title = (input.title ?? input.sourceQuiz.title).trim();
  if (!title || title.length > 100) return { ok: false, reason: "invalid_title" };

  const createdAt = input.createdAt ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(createdAt))) throw new TypeError("A valid room creation timestamp is required.");

  const prepared = prepareQuizForLiveRoom(input.sourceQuiz, createdAt);
  if (!prepared.ok) return prepared;

  const settings = resolveLiveQuizRoomConfiguration(input.settings ?? {}, {
    availableFeatures: input.availableFeatures,
  });
  const editingState = createLiveQuizEditableState({
    questions: prepared.snapshot.questions,
    settings,
    features: settings.features,
    status: "waiting",
    now: createdAt,
  });
  const runtime = reconcileLiveQuizQuestionOrder(
    createLiveQuizRuntime(),
    prepared.snapshot.questionOrder,
  );

  return {
    ok: true,
    record: {
      id: input.roomId,
      hostId: input.hostId,
      sourceQuizId: input.sourceQuiz.id,
      title,
      joinCodeHash: input.joinCodeHash,
      status: "waiting",
      hostSnapshot: {
        ...prepared.snapshot,
        title,
      },
      questionOrder: [...prepared.snapshot.questionOrder],
      settings,
      editingState,
      runtime,
      sequence: runtime.sequence,
      contentRevision: editingState.contentRevision,
      settingsRevision: editingState.settingsRevision,
      createdAt,
      updatedAt: createdAt,
    },
  };
}
