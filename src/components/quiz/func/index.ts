import type { Question, Quiz } from '@/app/(main)/quiz';
import { decodeStoredCorrectAnswer } from '@/lib/quiz/quiz-evaluation';
import { resolvePipedText } from '@/lib/quiz/quiz-piping';
import {
  calculateQuizScore,
  dedupeQuizAnswers,
  evaluateQuizAnswer as evaluateSharedQuizAnswer,
  normalizeQuizOptionValue,
  hasQuizAnswerValue,
} from '@ping-world/core';

export function getAssessmentDeviceKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    const keyName = 'pw_assessment_device_key_v1';
    const cookieName = 'pw_assessment_device_key_v1';
    const cookieKey = document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);
    let key = cookieKey || localStorage.getItem(keyName);
    if (!key) {
      key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
    }
    localStorage.setItem(keyName, key);
    document.cookie = `${cookieName}=${key}; Path=/; Max-Age=31536000; SameSite=Strict${window.location.protocol === 'https:' ? '; Secure' : ''}`;
    return key;
  } catch {
    return '';
  }
}

export function getPrivateQuizAccessToken(quizId: string): string {
  try {
    return sessionStorage.getItem(`pw_private_quiz_access_v1_${quizId}`) || '';
  } catch {
    return '';
  }
}

export function normalizeOptionValue(question: Question, value: unknown): string {
  return normalizeQuizOptionValue(question, value);
}

export function calculateQuizPoints(
  questions: Question[],
  answers: any[],
  correctKeys: Record<string, any>,
  pathIds: string[],
  context: { userData?: Record<string, string>; isSurvey?: boolean } = {},
) {
  const answerKeys = Object.fromEntries(
    questions.map((question) => [
      question.id,
      decodeStoredCorrectAnswer(correctKeys?.[question.id] ?? question.correctIndex),
    ]),
  );
  return calculateQuizScore(questions, answers, answerKeys, pathIds, {
    isSurvey: context.isSurvey,
    resolveExpectedText: (rawExpected) =>
      resolvePipedText(
        rawExpected,
        {
          userData: context.userData || {},
          userAnswers: answers,
          questions,
        },
        false,
        rawExpected,
      ).trim(),
  });
}

export function calculateCategoryScores(
  questions: Question[],
  answers: any[],
  pathIds?: string[],
  correctKeys: Record<string, any> = {},
  context: { userData?: Record<string, string>; isSurvey?: boolean } = {},
): Record<string, { correct: number; total: number }> {
  if (!questions?.length || context.isSurvey) return {};
  const catStats: Record<string, { correct: number; total: number }> = {};
  const uniqueAnswers = dedupeQuizAnswers(
    answers || [],
    new Set(questions.map((question) => String(question.id))),
  );
  const answerById = new Map(
    uniqueAnswers.map((answer) => [String(answer.questionId), answer]),
  );
  const questionById = new Map(questions.map((question) => [String(question.id), question]));
  const ids = pathIds?.length
    ? Array.from(new Set(pathIds.map(String)))
    : uniqueAnswers.map((answer) => String(answer.questionId));

  for (const id of ids) {
    const question = questionById.get(id);
    if (!question || question.type === 'logic' || !question.category?.trim()) continue;
    const answer = answerById.get(id);
    const category = question.category.trim();
    const correctKey = decodeStoredCorrectAnswer(
      correctKeys[id] ?? question.correctIndex,
    );
    const hasCorrectKey = !(
      correctKey === null ||
      correctKey === undefined ||
      correctKey === '' ||
      (Array.isArray(correctKey) && correctKey.length === 0)
    );

    let isCorrect: boolean | undefined;
    if (question.type === 'upload') {
      isCorrect = Boolean(answer && (
        hasQuizAnswerValue(answer.fileUrl) || hasQuizAnswerValue(answer.answer)
      ));
    } else if (hasCorrectKey) {
      isCorrect = evaluateSharedQuizAnswer(
        question,
        answer?.answer,
        correctKey,
        question.type === 'input'
          ? (rawExpected) => resolvePipedText(
              rawExpected,
              { userData: context.userData || {}, userAnswers: uniqueAnswers, questions },
              false,
              rawExpected,
            ).trim()
          : undefined,
      );
    } else {
      // Questions without an answer key are manually reviewed and excluded
      // from automatic category accuracy rather than treated as correct.
      continue;
    }

    if (!catStats[category]) catStats[category] = { correct: 0, total: 0 };
    catStats[category].total += 1;
    if (isCorrect === true) catStats[category].correct += 1;
  }

  return catStats;
}

export function evaluateQuizAnswer({
  question,
  answer,
  correctKey,
  isSurvey = false,
  context,
}: {
  question?: Question | null;
  answer: any;
  correctKey: any;
  isSurvey?: boolean;
  context?: {
    userData?: Record<string, string>;
    userAnswers?: any[];
    questions?: Question[];
    score?: number;
    totalQuestions?: number;
  };
}): boolean | undefined {
  if (isSurvey || !question) return undefined;

  const decodedCorrect = decodeStoredCorrectAnswer(correctKey);
  return evaluateSharedQuizAnswer(
    question,
    answer,
    decodedCorrect,
    question.type === 'input'
      ? (rawExpected) =>
          resolvePipedText(rawExpected, context || {}, false, rawExpected).trim()
      : undefined,
  );
}

export function hasActiveBranching(questions: Question[]): boolean {
  if (!Array.isArray(questions)) return false;
  return questions.some(
    (q) =>
      Boolean(q.skipTo || q.skipToCat || q.elseSkipTo || q.elseSkipToCat) ||
      Boolean(q.logicExpression || q.logicTrueRoute || q.logicFalseRoute) ||
      (Array.isArray(q.inputBranchRules) && q.inputBranchRules.length > 0) ||
      (Array.isArray(q.options) &&
        q.options.some(
          (o: any) =>
            typeof o === 'object' &&
            Boolean(o?.skipTo || o?.skipToCat || o?.elseSkipTo || o?.elseSkipToCat || o?.branchCondition),
        )),
  );
}

export function computeQuizExpiry(daysUntilExpiry: number): string {
  const capped = Math.min(Math.max(daysUntilExpiry, 1), 3);
  const d = new Date();
  d.setDate(d.getDate() + capped);
  return d.toISOString();
}

export function quizExpiryCountdown(expires_at: string): {
  label: string;
  urgent: boolean;
} {
  const diff = new Date(expires_at).getTime() - Date.now();
  if (diff <= 0) return { label: 'Expired', urgent: true };
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (days >= 1)
    return { label: `${days}d ${remHours}h left`, urgent: days === 0 };
  return { label: `${hours}h left`, urgent: hours < 6 };
}

export const isExpired = async (quiz: {
  expires_at?: string;
}): Promise<boolean> => {
  const now = Date.now();
  if (quiz.expires_at) {
    const expiresAt = new Date(quiz.expires_at).getTime();
    return expiresAt < now;
  }
  return false;
};

export const generateQuizId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
};

export const seedTemplateStorageKey = (): string => `pw_quiz_template_v1`;

export function countQuestions({
  quiz,
  label = 'Questions',
  showLogic,
}: {
  quiz: Quiz;
    label?: string;
    showLogic?: boolean;
}) {
  if (!quiz) return;

  if (!quiz.questions || quiz.questions.length === 0) return 'No Questions';

  const questionList = quiz.questions.filter((q) => q.type !== 'logic');
  const logic = quiz.questions.filter(q => q.type === 'logic').length;
  const count = questionList.length;
  const tag = (isFor?: 'logic' | 'question') => {
    let returning = 'Questions';
    if(isFor === 'logic') {
      returning = logic && logic > 1 ? 'logics' : 'logic';
    }

    if(isFor === 'question') {
      returning = label && label.endsWith('s') ? label : label && !label.endsWith('s') ? `${label}s` : ''
    }
    return returning;
  };

  return `${count} ${tag('question')}${showLogic && logic > 0 ? `, ${logic} ${tag('logic')}` : ''}`;
}
