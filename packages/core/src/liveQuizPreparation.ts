import { createIndexMapping } from "./indexMapping.js";
import { quizHasBranching, type QuizDraftQuestion } from "./quizValidation.js";

export interface LiveQuizSourceQuestion extends QuizDraftQuestion {
  id: string;
  type: string;
  text: string;
  category?: string;
}

export interface LiveQuizSource {
  id: string;
  title: string;
  description?: string;
  type?: "quiz" | "survey" | string;
  questions: readonly LiveQuizSourceQuestion[];
  questionGroupOrder?: readonly string[];
}

export interface PreparedLiveQuizGroup {
  id: string;
  index: number;
  startIndex: number;
  endIndex: number;
  questionIds: string[];
}

export interface PreparedLiveQuizSnapshot {
  sourceQuizId: string;
  title: string;
  description: string;
  type: string;
  questions: LiveQuizSourceQuestion[];
  questionOrder: string[];
  sourceIndexByQuestionId: Record<string, number>;
  displayIndexByQuestionId: Record<string, number>;
  groups: PreparedLiveQuizGroup[];
  preparedAt: string;
}

export type LiveQuizPreparationFailure =
  | "missing_quiz_id"
  | "missing_title"
  | "no_questions"
  | "branched_quiz_not_supported"
  | "invalid_question_id"
  | "duplicate_question_id"
  | "invalid_question_content";

export type LiveQuizPreparationResult =
  | { ok: true; snapshot: PreparedLiveQuizSnapshot }
  | { ok: false; reason: LiveQuizPreparationFailure };

function cloneQuizQuestion<T extends LiveQuizSourceQuestion>(question: T): T {
  try {
    return JSON.parse(JSON.stringify(question)) as T;
  } catch {
    throw new TypeError("Live quiz questions must contain serializable data.");
  }
}

/**
 * Create a host-side live snapshot from a saved quiz.
 *
 * Branching is deliberately rejected: a shared live room requires one
 * deterministic question sequence for every participant. Question answer
 * keys and evaluation fields are retained in this host-side snapshot; callers
 * must never send this complete object to participants before reveal.
 *
 * The saved source quiz is not mutated. The returned projection groups
 * questions contiguously while preserving their relative order in each group.
 */
export function prepareQuizForLiveRoom(
  quiz: LiveQuizSource,
  preparedAt = new Date().toISOString(),
): LiveQuizPreparationResult {
  if (!String(quiz.id ?? "").trim()) return { ok: false, reason: "missing_quiz_id" };
  if (!String(quiz.title ?? "").trim()) return { ok: false, reason: "missing_title" };
  if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    return { ok: false, reason: "no_questions" };
  }
  if (quizHasBranching(quiz.questions)) {
    return { ok: false, reason: "branched_quiz_not_supported" };
  }

  const seenIds = new Set<string>();
  for (const question of quiz.questions) {
    const id = String(question.id ?? "").trim();
    if (!id) return { ok: false, reason: "invalid_question_id" };
    if (seenIds.has(id)) return { ok: false, reason: "duplicate_question_id" };
    if (
      typeof question.type !== "string" ||
      !question.type.trim() ||
      question.type.length > 64 ||
      typeof question.text !== "string" ||
      !question.text.trim() ||
      question.text.length > 20_000
    ) {
      return { ok: false, reason: "invalid_question_content" };
    }
    seenIds.add(id);
  }

  const mapping = createIndexMapping(quiz.questions, {
    getItemKey: (question) => question.id,
    getGroupKey: (question) => String(question.category ?? "").trim() || null,
    ...(quiz.questionGroupOrder ? { groupOrder: quiz.questionGroupOrder } : {}),
  });
  const questions = mapping.entries.map((entry) => cloneQuizQuestion(entry.item));
  const sourceIndexByQuestionId: Record<string, number> = Object.create(null);
  const displayIndexByQuestionId: Record<string, number> = Object.create(null);

  for (const entry of mapping.entries) {
    sourceIndexByQuestionId[entry.itemKey] = entry.sourceIndex;
    displayIndexByQuestionId[entry.itemKey] = entry.displayIndex;
  }

  return {
    ok: true,
    snapshot: {
      sourceQuizId: quiz.id,
      title: quiz.title,
      description: quiz.description ?? "",
      type: quiz.type ?? "quiz",
      questions: [...questions],
      questionOrder: questions.map((question) => question.id),
      sourceIndexByQuestionId,
      displayIndexByQuestionId,
      groups: mapping.groups.map((group) => ({
        id: group.key,
        index: group.index,
        startIndex: group.startIndex,
        endIndex: group.endIndex,
        questionIds: questions
          .slice(group.startIndex, group.endIndex + 1)
          .map((question) => question.id),
      })),
      preparedAt,
    },
  };
}
