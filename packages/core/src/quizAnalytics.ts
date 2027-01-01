export interface QuizAnalyticsOption {
  id?: unknown;
  text?: unknown;
}

export interface QuizAnalyticsQuestion {
  id: string;
  text?: string;
  type?: string;
  category?: string;
  options?: readonly (QuizAnalyticsOption | string | null | undefined)[];
}

export interface QuizAnalyticsAnswer {
  questionId: string;
  answer?: unknown;
  correct?: boolean;
  passed?: boolean;
}

export interface QuizAnalyticsResponse {
  answers?: readonly QuizAnalyticsAnswer[];
  categoryScores?: Record<string, { total?: unknown; correct?: unknown }>;
  country?: string | null;
  continent?: string | null;
  score?: unknown;
  scorePossible?: unknown;
  totalQuestions?: unknown;
  submissionReason?: string;
  takerNumber?: unknown;
  userData?: unknown;
}

export interface QuizAnalyticsInput {
  type?: string;
  surveyType?: string;
  questions: readonly QuizAnalyticsQuestion[];
  responses: readonly QuizAnalyticsResponse[];
  responsesTotalCount?: number;
  isProTier: boolean;
}

export interface QuizCategoryStat {
  attempts: number;
  pass: number;
  fail: number;
}

export interface QuizQuestionStat {
  text: string;
  correct: number;
  incorrect: number;
  wrongChoices: Record<string, number>;
}

export interface QuizSurveyStat {
  text: string;
  attempts: number;
  skipped: number;
  votes: Record<string, number>;
}

export interface QuizAnalytics {
  totalParticipants: number;
  totalPass: number;
  totalFail: number;
  timeouts: number;
  violations: number;
  completions: number;
  selfSubmits: number;
  quits: number;
  categoryStats: Record<string, QuizCategoryStat>;
  questionStats: Record<string, QuizQuestionStat>;
  countriesCount: Record<string, number>;
  bestTaker: { name: string; score: number };
  worstTaker: { name: string; score: number };
  surveyStats: Record<string, QuizSurveyStat>;
  passPct: number;
  topFailedQuestion?: QuizQuestionStat;
  mostAttemptedSurveyQ?: QuizSurveyStat;
  mostSkippedSurveyQ?: QuizSurveyStat;
  isQuizType: boolean;
  isPollType: boolean;
  isProTier: boolean;
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

/** Resolve saved option IDs, legacy option positions and boolean answers. */
export function resolveQuizAnswerToText(
  questions: readonly QuizAnalyticsQuestion[],
  questionId: string,
  value: unknown,
): string {
  const question = questions.find((item) => item.id === questionId);
  if (!question || question.type === "input") {
    return value === undefined || value === null ? "" : String(value);
  }
  const options = question.options ?? [];
  const findText = (id: unknown): string => {
    if (id === undefined || id === null) return "";
    const idString = String(id);
    const foundById = options.find(
      (option) => option && typeof option === "object" &&
        String(option.id ?? "") === idString,
    );
    if (foundById && typeof foundById === "object") {
      return String(foundById.text ?? idString);
    }
    if (/^(0|[1-9]\d*)$/.test(idString)) {
      const indexed = options[Number(idString)];
      if (indexed && typeof indexed === "object") {
        return String(indexed.text ?? idString);
      }
      if (typeof indexed === "string") return indexed;
    }
    if (idString === "true" || idString === "false") {
      const booleanOption = options.find(
        (option) => option && typeof option === "object" &&
          String(option.id ?? "").toLowerCase() === idString,
      );
      if (booleanOption && typeof booleanOption === "object") {
        return String(booleanOption.text ?? idString);
      }
      return idString === "true" ? "True" : "False";
    }
    return idString;
  };
  return Array.isArray(value)
    ? value.map(findText).join(", ")
    : findText(value);
}

function takerIdentifier(
  response: QuizAnalyticsResponse,
  index: number,
  responsesTotalCount: number,
  responseCount: number,
): string {
  const suppliedNumber = asFiniteNumber(response.takerNumber);
  const fallbackNumber = responsesTotalCount - index || responseCount - index;
  const number = Math.max(1, suppliedNumber || fallbackNumber);
  const fallback = `Taker #${number}`;
  const data = response.userData;
  if (data === undefined || data === null) return fallback;
  if (typeof data !== "object") return String(data) || fallback;

  const record = data as Record<string, unknown>;
  const keys = [
    "name", "fullName", "pingAuthName", "pingAuthEmail", "email",
    "username", "phone", "userId", "0",
  ];
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value);
    }
  }
  const firstValue = Object.values(record).find(
    (value) => value !== undefined && value !== null && String(value).trim(),
  );
  return firstValue === undefined ? fallback : String(firstValue);
}

/** Calculate quiz/survey reporting metrics without React or database dependencies. */
export function calculateQuizAnalytics(input: QuizAnalyticsInput): QuizAnalytics {
  const responses = input.responses ?? [];
  const questions = input.questions ?? [];
  const totalParticipants = responses.length;
  let totalPass = 0;
  let totalFail = 0;
  let timeouts = 0;
  let violations = 0;
  let completions = 0;
  let selfSubmits = 0;
  let quits = 0;

  const categoryStats: Record<string, QuizCategoryStat> = {};
  const questionStats: Record<string, QuizQuestionStat> = {};
  const countriesCount: Record<string, number> = {};
  const surveyStats: Record<string, QuizSurveyStat> = {};

  for (const question of questions) {
    surveyStats[question.id] = {
      text: question.text ?? "",
      attempts: 0,
      skipped: 0,
      votes: {},
    };
  }

  let bestTaker = { name: "None", score: -1 };
  let worstTaker = { name: "None", score: Number.MAX_SAFE_INTEGER };
  const totalResponseCount = Math.max(
    0,
    asFiniteNumber(input.responsesTotalCount, responses.length),
  );

  responses.forEach((response, responseIndex) => {
    const reason = response.submissionReason || "completion";
    if (reason === "timeout") timeouts++;
    else if (reason === "violation") violations++;
    else if (reason === "self_submit") selfSubmits++;
    else if (reason === "quit") quits++;
    else completions++;

    const geoKey = input.isProTier
      ? response.country || response.continent || "Unknown"
      : response.continent || "Global";
    countriesCount[geoKey] = (countriesCount[geoKey] || 0) + 1;

    const takerName = takerIdentifier(
      response,
      responseIndex,
      totalResponseCount,
      responses.length,
    );
    const score = asFiniteNumber(response.score);
    if (score > bestTaker.score) bestTaker = { name: takerName, score };
    if (score < worstTaker.score) worstTaker = { name: takerName, score };

    const possible = asFiniteNumber(
      response.scorePossible ?? response.totalQuestions ?? questions.length,
    );
    if (score >= possible * 0.5) totalPass++;
    else totalFail++;

    if (response.categoryScores && typeof response.categoryScores === "object") {
      for (const [category, rawStat] of Object.entries(response.categoryScores)) {
        const total = asFiniteNumber(rawStat?.total);
        const correct = asFiniteNumber(rawStat?.correct);
        const stat = categoryStats[category] ??= { attempts: 0, pass: 0, fail: 0 };
        stat.attempts += total;
        stat.pass += correct;
        stat.fail += Math.max(0, total - correct);
      }
    }

    const answers = Array.isArray(response.answers) ? response.answers : [];
    const answeredQuestionIds = new Set(
      answers.map((answer) => answer.questionId),
    );
    for (const question of questions) {
      const stat = surveyStats[question.id];
      if (!stat) continue;
      if (answeredQuestionIds.has(question.id)) stat.attempts++;
      else stat.skipped++;
    }

    for (const answer of answers) {
      const surveyQuestion = surveyStats[answer.questionId];
      if (
        surveyQuestion &&
        answer.passed !== true &&
        answer.answer !== undefined &&
        answer.answer !== ""
      ) {
        const answerText = resolveQuizAnswerToText(
          questions,
          answer.questionId,
          answer.answer,
        ) || String(answer.answer);
        for (const label of answerText.split(",").map((item) => item.trim()).filter(Boolean)) {
          surveyQuestion.votes[label] = (surveyQuestion.votes[label] || 0) + 1;
        }
      }

      if (typeof answer.correct !== "boolean") continue;
      const question = questions.find((item) => item.id === answer.questionId);
      if (!question) continue;
      const stat = questionStats[question.id] ??= {
        text: question.text ?? "",
        correct: 0,
        incorrect: 0,
        wrongChoices: {},
      };
      if (answer.correct) {
        stat.correct++;
      } else {
        stat.incorrect++;
        const choice = resolveQuizAnswerToText(
          questions,
          question.id,
          answer.answer,
        ) || "Selected Incorrect Option";
        stat.wrongChoices[choice] = (stat.wrongChoices[choice] || 0) + 1;
      }
    }
  });

  const passPct = totalParticipants > 0
    ? Math.round((totalPass / totalParticipants) * 100)
    : 0;
  const topFailedQuestion = Object.values(questionStats).sort(
    (left, right) => right.incorrect - left.incorrect,
  )[0];
  const sortedSurveyByAttempts = Object.values(surveyStats).sort(
    (left, right) => right.attempts - left.attempts,
  );
  const mostAttemptedSurveyQ = sortedSurveyByAttempts[0];
  const mostSkippedSurveyQ = [...sortedSurveyByAttempts].sort(
    (left, right) => right.skipped - left.skipped,
  )[0];

  return {
    totalParticipants,
    totalPass,
    totalFail,
    timeouts,
    violations,
    completions,
    selfSubmits,
    quits,
    categoryStats,
    questionStats,
    countriesCount,
    bestTaker,
    worstTaker,
    surveyStats,
    passPct,
    topFailedQuestion,
    mostAttemptedSurveyQ,
    mostSkippedSurveyQ,
    isQuizType: input.type === "quiz",
    isPollType: input.type === "survey" && input.surveyType === "poll",
    isProTier: input.isProTier,
  };
}
