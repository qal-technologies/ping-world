import { calculateQuizScore, hasQuizAnswerValue, type ExpectedAnswerResolver, type QuizEvaluationQuestion } from "./quizEvaluation";

export type LiveQuizParticipantStatus = "active" | "left" | "removed";

export interface LiveQuizParticipantRecord {
  id: string;
  status: LiveQuizParticipantStatus;
}

export interface LiveQuizAnswerRecord<TAnswer = unknown> {
  participantId: string;
  questionId: string;
  answer: TAnswer;
  idempotencyKey: string;
  revision: number;
  submittedAt: number;
}

export interface LiveQuizSeenRecord {
  participantId: string;
  questionId: string;
  seenAt: number;
}

export interface LiveQuizParticipationState<TAnswer = unknown> {
  phase: "lobby" | "question" | "reveal" | "paused" | "finished" | "cancelled";
  currentQuestionId: string | null;
  questionEndsAt: number | null;
  participants: readonly LiveQuizParticipantRecord[];
  answers: readonly LiveQuizAnswerRecord<TAnswer>[];
  seen: readonly LiveQuizSeenRecord[];
}

export interface LiveQuizAnswerSubmission<TAnswer = unknown> {
  participantId: string;
  questionId: string;
  answer: TAnswer;
  idempotencyKey: string;
}

export interface LiveQuizParticipationLimits {
  maxParticipants?: number;
  maxAnswerJsonCharacters?: number;
}

export type LiveQuizAnswerDecision<TAnswer = unknown> =
  | { status: "accepted"; state: LiveQuizParticipationState<TAnswer>; answer: LiveQuizAnswerRecord<TAnswer>; answeredCount: number; participantCount: number }
  | { status: "duplicate"; state: LiveQuizParticipationState<TAnswer>; answer: LiveQuizAnswerRecord<TAnswer>; answeredCount: number; participantCount: number }
  | { status: "rejected"; state: LiveQuizParticipationState<TAnswer>; reason: string; answeredCount: number; participantCount: number };

function activeParticipants<TAnswer>(state: LiveQuizParticipationState<TAnswer>) {
  return state.participants.filter((participant) => participant.status === "active");
}

function countAnswered<TAnswer>(state: LiveQuizParticipationState<TAnswer>, questionId: string) {
  const active = new Set(activeParticipants(state).map((participant) => participant.id));
  return new Set(
    state.answers
      .filter((answer) => answer.questionId === questionId && active.has(answer.participantId))
      .map((answer) => answer.participantId),
  ).size;
}

function validateAnswerPayload(answer: unknown, maxCharacters: number): boolean {
  try {
    const serialized = JSON.stringify(answer);
    return serialized !== undefined && serialized.length <= maxCharacters;
  } catch {
    return false;
  }
}

/**
 * Record a participant's answer using server-supplied identity and time.
 *
 * Call this only after the API has authenticated the participant and derived
 * participantId from the room membership. Never trust participantId or now
 * directly from an untrusted request body.
 */
export function recordLiveQuizAnswer<TAnswer>(
  state: LiveQuizParticipationState<TAnswer>,
  input: LiveQuizAnswerSubmission<TAnswer>,
  now: number,
  options: LiveQuizParticipationLimits & { allowAnswerChanges?: boolean } = {},
): LiveQuizAnswerDecision<TAnswer> {
  const reject = (reason: string): LiveQuizAnswerDecision<TAnswer> => ({
    status: "rejected",
    state,
    reason,
    answeredCount: state.currentQuestionId ? countAnswered(state, state.currentQuestionId) : 0,
    participantCount: activeParticipants(state).length,
  });
  const maxParticipants = options.maxParticipants ?? 20_000;
  const maxAnswerJsonCharacters = options.maxAnswerJsonCharacters ?? 16_384;
  if (!Number.isInteger(maxParticipants) || maxParticipants < 1 || maxParticipants > 100_000) {
    throw new RangeError("Live participant limit must be between 1 and 100000.");
  }
  if (!Number.isInteger(maxAnswerJsonCharacters) || maxAnswerJsonCharacters < 128 || maxAnswerJsonCharacters > 262_144) {
    throw new RangeError("Live answer payload limit is invalid.");
  }
  if (!Number.isFinite(now) || now < 0) return reject("A valid server timestamp is required.");
  if (state.participants.length > maxParticipants) return reject("This room has reached its participant limit.");
  if (!input.participantId || !input.questionId || !/^[A-Za-z0-9_-]{12,128}$/.test(input.idempotencyKey)) {
    return reject("A valid participant, question and idempotency key are required.");
  }
  const participant = state.participants.find((item) => item.id === input.participantId);
  if (!participant || participant.status !== "active") return reject("This participant is not active in the room.");
  if (state.phase !== "question" || !state.currentQuestionId) return reject("Answers are accepted only while a question is active.");
  if (input.questionId !== state.currentQuestionId) return reject("This answer belongs to a question that is no longer active.");
  if (state.questionEndsAt !== null && now > state.questionEndsAt) return reject("The question timer has elapsed.");
  if (!validateAnswerPayload(input.answer, maxAnswerJsonCharacters)) return reject("The answer payload is invalid or too large.");

  const existingByKey = state.answers.find((answer) =>
    answer.participantId === input.participantId && answer.idempotencyKey === input.idempotencyKey,
  );
  if (existingByKey) {
    if (existingByKey.questionId !== input.questionId) return reject("This idempotency key was already used for another question.");
    return {
      status: "duplicate",
      state,
      answer: existingByKey,
      answeredCount: countAnswered(state, input.questionId),
      participantCount: activeParticipants(state).length,
    };
  }

  const existingIndex = state.answers.findIndex((answer) =>
    answer.participantId === input.participantId && answer.questionId === input.questionId,
  );
  if (existingIndex >= 0 && !options.allowAnswerChanges) {
    return reject("An answer has already been submitted for this question.");
  }

  const answer: LiveQuizAnswerRecord<TAnswer> = {
    participantId: input.participantId,
    questionId: input.questionId,
    answer: input.answer,
    idempotencyKey: input.idempotencyKey,
    revision: existingIndex >= 0 ? state.answers[existingIndex].revision + 1 : 1,
    submittedAt: now,
  };
  const answers = [...state.answers];
  if (existingIndex >= 0) answers[existingIndex] = answer;
  else answers.push(answer);
  const nextState = { ...state, answers };
  return {
    status: "accepted",
    state: nextState,
    answer,
    answeredCount: countAnswered(nextState, input.questionId),
    participantCount: activeParticipants(nextState).length,
  };
}

/**
 * Record that an active participant has seen the revealed answer.
 * The acknowledgement is unique per participant/question and uses server time.
 */
export function acknowledgeLiveQuizAnswerSeen<TAnswer>(
  state: LiveQuizParticipationState<TAnswer>,
  participantId: string,
  questionId: string,
  now: number,
): { accepted: boolean; duplicate: boolean; state: LiveQuizParticipationState<TAnswer>; seenCount: number; participantCount: number } {
  if (!Number.isFinite(now) || now < 0) throw new RangeError("A valid server timestamp is required.");
  if (state.phase !== "reveal" || !state.currentQuestionId || questionId !== state.currentQuestionId) {
    throw new Error("An answer can only be marked seen after its reveal.");
  }
  const participant = state.participants.find((item) => item.id === participantId);
  if (!participant || participant.status !== "active") {
    throw new Error("This participant is not active in the room.");
  }
  const duplicate = state.seen.some((item) => item.participantId === participantId && item.questionId === questionId);
  const nextState = duplicate
    ? state
    : { ...state, seen: [...state.seen, { participantId, questionId, seenAt: now }] };
  const active = new Set(activeParticipants(nextState).map((item) => item.id));
  const seenCount = new Set(
    nextState.seen.filter((item) => item.questionId === questionId && active.has(item.participantId))
      .map((item) => item.participantId),
  ).size;
  return {
    accepted: true,
    duplicate,
    state: nextState,
    seenCount,
    participantCount: active.size,
  };
}

/** Progress counts are computed from active room membership, never client claims. */
export function getLiveQuizQuestionProgress<TAnswer>(
  state: LiveQuizParticipationState<TAnswer>,
  questionId = state.currentQuestionId,
): { participantCount: number; answeredCount: number; seenCount: number } {
  if (!questionId) return { participantCount: activeParticipants(state).length, answeredCount: 0, seenCount: 0 };
  const active = new Set(activeParticipants(state).map((item) => item.id));
  return {
    participantCount: active.size,
    answeredCount: countAnswered(state, questionId),
    seenCount: new Set(
      state.seen.filter((item) => item.questionId === questionId && active.has(item.participantId))
        .map((item) => item.participantId),
    ).size,
  };
}

export interface LiveQuizAnswerGrade {
  graded: boolean;
  correct: boolean | null;
  pointsEarned: number;
  pointsPossible: number;
}

export interface LiveQuizGradingContext {
  resolveExpectedText?: ExpectedAnswerResolver;
}

/**
 * Grade one answer using the exact shared scoring rules used by normal Quiz,
 * including custom option weights, weighted checkbox partial credit, upload
 * questions and optional server-side piped-text resolution.
 *
 * The caller must supply a server-decoded answer key from the private host
 * snapshot; neither that key nor this grade result belongs in a participant
 * projection before reveal.
 */
export function gradeLiveQuizAnswer(
  question: QuizEvaluationQuestion & { id: string },
  answer: unknown,
  decodedCorrectAnswer: unknown,
  context: LiveQuizGradingContext = {},
): LiveQuizAnswerGrade {
  const isUpload = question.type === "upload";
  if (
    !isUpload &&
    !hasQuizAnswerValue(decodedCorrectAnswer)
  ) {
    return { graded: false, correct: null, pointsEarned: 0, pointsPossible: 0 };
  }

  const answerRecord =
    isUpload && answer && typeof answer === "object" && "fileUrl" in answer
      ? { questionId: question.id, fileUrl: String((answer as { fileUrl?: unknown }).fileUrl ?? "") }
      : { questionId: question.id, answer };

  const score = calculateQuizScore(
    [question],
    [answerRecord],
    { [question.id]: decodedCorrectAnswer },
    [question.id],
    context,
  );

  return {
    graded: true,
    correct: score.possible > 0 ? score.earned >= score.possible : null,
    pointsEarned: score.earned,
    pointsPossible: score.possible,
  };
}
    const weighted = calculateWeightedCheckboxScore(question, answer, decodedCorrectAnswer);
    return {
      graded: true,
      correct: weighted.earned === weighted.possible,
      pointsEarned: weighted.earned,
      pointsPossible: weighted.possible,
    };
  }
  const correct = evaluateQuizAnswer(question, answer, decodedCorrectAnswer);
  if (correct === undefined) {
    return { graded: false, correct: null, pointsEarned: 0, pointsPossible: 0 };
  }
  return {
    graded: true,
    correct,
    pointsEarned: correct ? 1 : 0,
    pointsPossible: 1,
  };
}
