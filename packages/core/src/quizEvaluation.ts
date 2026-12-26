export interface QuizEvaluationOption {
  id?: string | number;
  scoreWeight?: number | string | null;
}

export interface QuizEvaluationQuestion {
  id?: string;
  type: string;
  options?: readonly QuizEvaluationOption[];
  caseSensitive?: boolean;
}

export type ExpectedAnswerResolver = (expected: string) => string;

export function hasQuizAnswerValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "boolean";
}

export function normalizeQuizOptionValue(
  question: QuizEvaluationQuestion,
  value: unknown,
): string {
  const raw =
    value && typeof value === "object" && "id" in value
      ? (value as { id: unknown }).id
      : value;
  const options = question.options ?? [];
  const byId = options.find(
    (option, index) => String(option.id ?? index) === String(raw),
  );
  if (byId) {
    const index = options.indexOf(byId);
    return String(byId.id ?? index);
  }

  const optionIndex = Number(raw);
  const option = Number.isInteger(optionIndex) ? options[optionIndex] : undefined;
  return option ? String(option.id ?? optionIndex) : String(raw ?? "");
}

/**
 * Shared quiz answer evaluation. Browser and server callers use this same
 * implementation so answer keys, stable option IDs and index-based legacy
 * answers cannot drift between preview scores and persisted results.
 */
export function evaluateQuizAnswer(
  question: QuizEvaluationQuestion,
  answer: unknown,
  correctAnswer: unknown,
  resolveExpectedText?: ExpectedAnswerResolver,
): boolean | undefined {
  if (question.type === "logic") return undefined;
  if (question.type === "upload") {
    const fileUrl =
      answer && typeof answer === "object" && "fileUrl" in answer
        ? (answer as { fileUrl?: unknown }).fileUrl
        : undefined;
    return hasQuizAnswerValue(fileUrl) ? true : undefined;
  }

  const hasCorrectAnswer =
    correctAnswer !== null &&
    correctAnswer !== undefined &&
    correctAnswer !== "" &&
    !(Array.isArray(correctAnswer) && correctAnswer.length === 0);

  // An answered free-response question is not automatically correct.
  // Without an answer key, it must remain ungraded for manual review.
  if (!hasCorrectAnswer) return undefined;

  if (question.type === "input") {
    const actual = String(answer ?? "").trim();
    const rawExpected = String(correctAnswer ?? "").trim();
    const expected = (resolveExpectedText?.(rawExpected) ?? rawExpected).trim();
    return question.caseSensitive
      ? actual === expected
      : actual.toLowerCase() === expected.toLowerCase();
  }

  if (question.type === "true_false") {
    return String(answer ?? "").trim().toLowerCase() ===
      String(correctAnswer ?? "").trim().toLowerCase();
  }

  if (question.type === "checkbox") {
    const expected = Array.from(new Set(
      (Array.isArray(correctAnswer) ? correctAnswer : [correctAnswer])
        .map((value) => normalizeQuizOptionValue(question, value)),
    )).sort();
    const actual = Array.from(new Set(
      (Array.isArray(answer) ? answer : [answer])
        .filter(hasQuizAnswerValue)
        .map((value) => normalizeQuizOptionValue(question, value)),
    )).sort();
    return actual.length === expected.length &&
      actual.every((value, index) => value === expected[index]);
  }

  return normalizeQuizOptionValue(question, answer) ===
    normalizeQuizOptionValue(question, correctAnswer);
}

export interface WeightedCheckboxScore {
  earned: number;
  possible: number;
}

/** Shared weighted partial-credit calculation; wrong selections subtract weight. */
export function calculateWeightedCheckboxScore(
  question: QuizEvaluationQuestion,
  selectedValues: unknown,
  correctValues: unknown,
): WeightedCheckboxScore {
  const options = question.options ?? [];
  const correctIds = Array.from(
    new Set(
      (Array.isArray(correctValues) ? correctValues : [correctValues])
        .map((value) => normalizeQuizOptionValue(question, value)),
    ),
  );
  const selectedIds = Array.from(
    new Set(
      (Array.isArray(selectedValues) ? selectedValues : [selectedValues])
        .filter(hasQuizAnswerValue)
        .map((value) => normalizeQuizOptionValue(question, value)),
    ),
  );
  const hasCustomWeights = options.some((option) =>
    option.scoreWeight !== undefined &&
    option.scoreWeight !== null &&
    option.scoreWeight !== "" &&
    Number.isFinite(Number(option.scoreWeight)) &&
    Number(option.scoreWeight) >= 0,
  );
  if (!hasCustomWeights) {
    const isExact = correctIds.length === selectedIds.length &&
      correctIds.every((id) => selectedIds.includes(id));
    return { earned: isExact ? 1 : 0, possible: 1 };
  }

  const weightFor = (id: string) => {
    const option = options.find((candidate, index) =>
      String(candidate.id ?? index) === id ||
      String(index) === id,
    );
    const rawWeight = option?.scoreWeight;
    const weight =
      rawWeight === null || rawWeight === undefined || rawWeight === ""
        ? Number.NaN
        : Number(rawWeight);
    return Number.isFinite(weight) && weight >= 0 ? weight : 1;
  };
  const possible = correctIds.reduce((sum, id) => sum + weightFor(id), 0);
  const correctSet = new Set(correctIds);
  const rawEarned = selectedIds.reduce(
    (sum, id) => sum + (correctSet.has(id) ? weightFor(id) : -weightFor(id)),
    0,
  );
  return {
    earned: Math.max(0, Math.min(possible, rawEarned)),
    possible,
  };
}

export interface QuizAnswerRecord {
  questionId?: unknown;
}

/** Keep the latest answer for each question and optionally discard unknown IDs. */
export function dedupeQuizAnswers<T extends QuizAnswerRecord>(
  answers: readonly T[],
  allowedQuestionIds?: ReadonlySet<string>,
): T[] {
  const latestByQuestion = new Map<string, T>();
  for (const answer of answers) {
    const questionId = String(answer?.questionId ?? "");
    if (!questionId) continue;
    if (allowedQuestionIds && !allowedQuestionIds.has(questionId)) continue;
    latestByQuestion.set(questionId, answer);
  }
  return Array.from(latestByQuestion.values());
}

export interface QuizScoreAnswer extends QuizAnswerRecord {
  answer?: unknown;
  fileUrl?: string;
  passed?: boolean;
}

export interface QuizScoreContext {
  isSurvey?: boolean;
  resolveExpectedText?: ExpectedAnswerResolver;
}

export interface QuizScoreResult {
  earned: number;
  possible: number;
}

/**
 * Shared quiz scoring for preview, respondent UI and server reporting.
 * Only questions with an answer key contribute automatic marks; open-response
 * questions without a key remain available for manual review.
 */
export function calculateQuizScore(
  questions: readonly (QuizEvaluationQuestion & { id: string })[],
  answers: readonly QuizScoreAnswer[],
  correctAnswers: Readonly<Record<string, unknown>>,
  pathQuestionIds: readonly string[],
  context: QuizScoreContext = {},
): QuizScoreResult {
  if (context.isSurvey) return { earned: 0, possible: 0 };

  const questionById = new Map(questions.map((question) => [String(question.id), question]));
  const latestAnswers = new Map(
    dedupeQuizAnswers(answers, new Set(questionById.keys())).map((answer) => [
      String(answer.questionId),
      answer,
    ]),
  );
  let earned = 0;
  let possible = 0;

  for (const questionId of new Set(pathQuestionIds.map(String))) {
    const question = questionById.get(questionId);
    if (!question || question.type === "logic") continue;

    const answer = latestAnswers.get(questionId);
    // A skipped answer may retain a previous value for review, but must never
    // receive marks. It still contributes to the possible score denominator.
    const answerValue = answer?.passed ? undefined : answer?.answer;
    const answerFileUrl = answer?.passed ? undefined : answer?.fileUrl;
    if (question.type === "upload") {
      possible += 1;
      if (hasQuizAnswerValue(answerFileUrl)) earned += 1;
      continue;
    }

    const correctAnswer = correctAnswers[questionId];
    const hasCorrectAnswer =
      correctAnswer !== null &&
      correctAnswer !== undefined &&
      correctAnswer !== "" &&
      !(Array.isArray(correctAnswer) && correctAnswer.length === 0);
    if (!hasCorrectAnswer) continue;

    if (question.type === "checkbox") {
      const weighted = calculateWeightedCheckboxScore(
        question,
        answerValue,
        correctAnswer,
      );
      possible += weighted.possible;
      earned += weighted.earned;
      continue;
    }

    const options = question.options ?? [];
    const hasCustomWeights = options.some((option) =>
      option.scoreWeight !== undefined &&
      option.scoreWeight !== null &&
      option.scoreWeight !== "" &&
      Number.isFinite(Number(option.scoreWeight)) &&
      Number(option.scoreWeight) >= 0,
    );
    let points = 1;
    if (hasCustomWeights && question.type !== "input") {
      const correctId = normalizeQuizOptionValue(question, correctAnswer);
      const option = options.find((candidate, index) =>
        String(candidate.id ?? index) === correctId ||
        String(index) === correctId,
      );
      const weight = Number(option?.scoreWeight);
      points = Number.isFinite(weight) && weight >= 0 ? weight : 1;
    }

    possible += points;
    if (
      evaluateQuizAnswer(
        question,
        answer?.answer,
        correctAnswer,
        question.type === "input" ? context.resolveExpectedText : undefined,
      ) === true
    ) {
      earned += points;
    }
  }

  return { earned, possible };
}
