import type { PipingContext } from "./quizPiping.js";
import {
  replayQuizBranchPath,
  type QuizBranchReplayAnswer,
  type QuizRoutingQuestion,
} from "./quizRouting.js";
import { quizHasBranching, type QuizDraftQuestion } from "./quizValidation.js";

export type VerifiedQuizPathSource = "all" | "replayed" | "visited";

export interface ResolveVerifiedQuizPathInput {
  readonly questions: readonly QuizRoutingQuestion[];
  readonly questionOrder: readonly string[];
  readonly answers: readonly QuizBranchReplayAnswer[];
  readonly visitedQuestionIds?: readonly string[];
  readonly calculateAllBranches?: boolean;
  readonly quizScroll?: boolean;
  readonly quizLayout?: string;
  readonly context?: Omit<PipingContext, "questions" | "userAnswers">;
}

export interface VerifiedQuizPath {
  readonly questionIds: readonly string[];
  readonly ignoredVisitedQuestionIds: readonly string[];
  readonly source: VerifiedQuizPathSource;
}

/**
 * Derives the question path used for scoring from server-owned attempt data.
 * Client-supplied visited IDs are only used for non-branching legacy layouts;
 * branching quizzes are replayed from saved answers and the frozen question
 * order so abandoned-branch answers cannot enter the scoring path.
 */
export function resolveVerifiedQuizPath(
  input: ResolveVerifiedQuizPathInput,
): VerifiedQuizPath {
  const questionMap = new Map(
    input.questions.map((question) => [String(question.id), question]),
  );
  const uniqueIds = (values: readonly string[]) =>
    Array.from(
      new Set(values.filter((value): value is string => typeof value === "string")),
    );
  const uniqueKnownIds = (values: readonly string[]) =>
    uniqueIds(values).filter((value) => questionMap.has(value));

  const questionOrder = uniqueKnownIds(input.questionOrder);
  const visitedClaims = uniqueIds(input.visitedQuestionIds ?? []);
  const visitedIds = uniqueKnownIds(visitedClaims);
  const allQuestionsInPath =
    input.calculateAllBranches === true ||
    (input.quizScroll === true && input.quizLayout !== "scroll_show");

  let source: VerifiedQuizPathSource;
  let pathSource: readonly string[];

  if (allQuestionsInPath) {
    source = "all";
    pathSource = questionOrder;
  } else if (quizHasBranching(input.questions as readonly QuizDraftQuestion[])) {
    source = "replayed";
    pathSource = replayQuizBranchPath({
      questions: input.questions,
      questionOrder,
      answers: input.answers,
      context: input.context,
    });
  } else {
    source = "visited";
    pathSource = visitedIds;
  }

  const questionIds = uniqueKnownIds(pathSource);
  const verified = new Set(questionIds);
  return Object.freeze({
    questionIds: Object.freeze(questionIds),
    ignoredVisitedQuestionIds: Object.freeze(
      visitedClaims.filter((id) => !verified.has(id)),
    ),
    source,
  });
}

/**
 * Rebuilds the frozen question map for an attempt. Server-created snapshots
 * take precedence over a subsequently edited quiz, and mismatched snapshot
 * keys are ignored rather than attaching one question's content to another ID.
 */
export function mergeAttemptQuestionSnapshots<T extends { id: string }>(
  currentQuestions: readonly T[],
  snapshots: Readonly<Record<string, unknown>> | null | undefined,
): Map<string, T> {
  const merged = new Map(
    currentQuestions.map((question) => [String(question.id), question]),
  );
  if (!snapshots || typeof snapshots !== "object" || Array.isArray(snapshots)) {
    return merged;
  }

  for (const [key, value] of Object.entries(snapshots)) {
    if (!key || !value || typeof value !== "object" || Array.isArray(value)) {
      continue;
    }
    const snapshot = value as Partial<T>;
    if (typeof snapshot.id !== "string" || snapshot.id !== key) continue;
    merged.set(key, snapshot as T);
  }
  return merged;
}
