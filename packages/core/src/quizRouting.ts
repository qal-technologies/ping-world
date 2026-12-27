import {
  evaluateQuizCondition,
  resolvePipedText,
  type PipingContext,
} from "./quizPiping.js";

export interface QuizRoutingOption {
  id?: string | number;
  text?: string;
  skipTo?: string;
  skipToCat?: string;
  elseSkipTo?: string;
  elseSkipToCat?: string;
  branchCondition?: string;
}

export interface QuizInputBranchRule {
  keyword?: string;
  caseSensitive?: boolean;
  skipTo?: string;
  skipToCat?: string;
}

export interface QuizRoutingQuestion {
  id: string;
  type: string;
  category?: string;
  options?: readonly QuizRoutingOption[];
  logicExpression?: string;
  logicTrueRoute?: string;
  logicFalseRoute?: string;
  inputBranchRules?: readonly QuizInputBranchRule[];
  elseSkipTo?: string;
  elseSkipToCat?: string;
  skipTo?: string;
  skipToCat?: string;
}

export interface QuizBranchResolution {
  targetQuestionId?: string;
  category?: string;
}

/**
 * Resolve a question's explicit branch in one shared, deterministic engine.
 * Sequential progression and loop protection remain the caller's responsibility.
 */
export function resolveQuizBranch(
  question: QuizRoutingQuestion,
  options: readonly (QuizRoutingOption | string | null | undefined)[],
  selectedOptionValue: unknown,
  inputValue: string,
  context: PipingContext,
): QuizBranchResolution {
  let target: string | undefined;
  let category: string | undefined;
  let suppressQuestionFallback = false;

  if (question.type === "logic") {
    const matches = question.logicExpression
      ? evaluateQuizCondition(question.logicExpression, context)
      : false;
    const route = String(
      matches ? question.logicTrueRoute ?? "" : question.logicFalseRoute ?? "",
    ).trim();

    if (route.toLowerCase() === "end") target = "end";
    else if (route.toLowerCase().startsWith("group:")) {
      category = route.slice(6).trim() || undefined;
    } else if (route) target = route;
  } else if (question.type === "input") {
    const matchedRule = (question.inputBranchRules ?? []).find((rule) => {
      const keyword = String(rule.keyword ?? "").trim();
      if (!keyword) return false;
      const resolvedKeyword = resolvePipedText(
        keyword,
        context,
        false,
        keyword,
      ).trim();
      if (!resolvedKeyword) return false;
      return rule.caseSensitive
        ? inputValue.includes(resolvedKeyword)
        : inputValue.toLowerCase().includes(resolvedKeyword.toLowerCase());
    });

    if (matchedRule) {
      target = matchedRule.skipTo;
      category = matchedRule.skipToCat;
    } else {
      target = question.elseSkipTo;
      category = question.elseSkipToCat;
    }
  } else if (
    selectedOptionValue !== null &&
    selectedOptionValue !== undefined
  ) {
    const selected = String(selectedOptionValue);
    const selectedOption = options.find((option, index) => {
      if (option && typeof option === "object") {
        return (
          String(option.id ?? "") === selected ||
          String(index) === selected ||
          String(option.text ?? "") === selected
        );
      }
      return String(index) === selected || String(option ?? "") === selected;
    });

    if (selectedOption && typeof selectedOption === "object") {
      const condition = String(selectedOption.branchCondition ?? "").trim();
      const conditionPassed = !condition || evaluateQuizCondition(condition, context);
      suppressQuestionFallback = Boolean(condition);

      if (conditionPassed) {
        target = selectedOption.skipTo;
        category = selectedOption.skipToCat;
      } else {
        target = selectedOption.elseSkipTo;
        category = selectedOption.elseSkipToCat;
      }
    }
  }

  if (!target && !category && !suppressQuestionFallback) {
    target = question.skipTo;
    category = question.skipToCat;
  }

  const questions = context.questions ?? [];
  if (target?.toLowerCase() === "end") {
    target = "end";
  } else if (target) {
    target = resolvePipedText(target, context, false, "").trim() || undefined;
    if (target && !questions.some((item) => item.id === target)) {
      target = undefined;
    }
  }

  if (category) {
    category = resolvePipedText(category, context, false, "").trim() || undefined;
    if (
      category &&
      category.toLowerCase() !== "end" &&
      !questions.some(
        (item) => item.category?.trim().toLowerCase() === category?.toLowerCase(),
      )
    ) {
      category = undefined;
    }
  }

  return {
    ...(target ? { targetQuestionId: target } : {}),
    ...(category ? { category } : {}),
  };
}

export interface QuizBranchPathEntry {
  fromQuestionId: string;
  targetQuestionId?: string;
  category?: string;
  questionIds: string[];
  at: string;
}

export interface ReconciledQuizBranchPath {
  visitedQuestionIds: string[];
  branchHistory: QuizBranchPathEntry[];
}

/**
 * Rebuild the active progressive path when a participant navigates backward.
 * Branch decisions made after the current navigation point are discarded,
 * preventing stale answers from an abandoned branch from entering scoring.
 */
export function reconcileQuizBranchPath(
  navigationQuestionIds: readonly string[],
  currentQuestionId: string | undefined,
  branchHistory: readonly QuizBranchPathEntry[],
): ReconciledQuizBranchPath {
  const prefixIds = new Set(
    navigationQuestionIds.map((id) => String(id)).filter(Boolean),
  );
  const retainedHistory = branchHistory.filter((entry) =>
    prefixIds.has(String(entry.fromQuestionId)),
  );
  const visited = new Set<string>(prefixIds);
  if (currentQuestionId) visited.add(String(currentQuestionId));
  for (const entry of retainedHistory) {
    for (const questionId of entry.questionIds) {
      if (questionId) visited.add(String(questionId));
    }
  }
  return {
    visitedQuestionIds: Array.from(visited),
    branchHistory: retainedHistory.map((entry) => ({
      ...entry,
      questionIds: Array.from(new Set(entry.questionIds.map(String))),
    })),
  };
}

export interface QuizBranchReplayAnswer {
  questionId: string;
  answer: unknown;
  passed?: boolean;
}

export interface ReplayQuizBranchPathInput {
  questions: readonly QuizRoutingQuestion[];
  questionOrder: readonly string[];
  answers: readonly QuizBranchReplayAnswer[];
  context?: Omit<PipingContext, "questions" | "userAnswers">;
}

/**
 * Reconstructs the active path from saved answers using the same branch
 * resolver as the participant UI. Answers from abandoned branches are never
 * added to the replay context or returned path.
 */
export function replayQuizBranchPath(
  input: ReplayQuizBranchPathInput,
): string[] {
  const orderedIds = Array.from(
    new Set(input.questionOrder.map((id) => String(id)).filter(Boolean)),
  );
  const questionMap = new Map(
    input.questions.map((question) => [String(question.id), question]),
  );
  const answerMap = new Map(
    input.answers.map((answer) => [String(answer.questionId), answer]),
  );
  const visited: string[] = [];
  const visitedSet = new Set<string>();
  const replayedAnswers: Array<{ questionId: string; answer: unknown }> = [];
  let currentId = orderedIds[0];

  for (let step = 0; currentId && step < orderedIds.length; step += 1) {
    if (visitedSet.has(currentId)) break;
    const question = questionMap.get(currentId);
    if (!question) break;

    visitedSet.add(currentId);
    visited.push(currentId);

    const saved = answerMap.get(currentId);
    const answer = saved?.passed ? undefined : saved?.answer;
    const context: PipingContext = {
      ...input.context,
      questions: input.questions,
      userAnswers: replayedAnswers,
    };

    if (saved && !saved.passed) {
      replayedAnswers.push({ questionId: currentId, answer });
    }

    if (question.type !== "logic" && !saved) break;

    const resolution = resolveQuizBranch(
      question,
      question.options ?? [],
      Array.isArray(answer) ? answer[0] : answer,
      typeof answer === "string" ? answer : "",
      {
        ...context,
        userAnswers: replayedAnswers,
      },
    );

    const target = resolution.targetQuestionId;
    if (target?.toLowerCase() === "end") break;

    let nextId: string | undefined;
    if (target) {
      nextId = target;
    } else if (resolution.category) {
      nextId = orderedIds.find((id) =>
        questionMap
          .get(id)
          ?.category?.trim()
          .toLowerCase() === resolution.category?.trim().toLowerCase(),
      );
    } else {
      const currentIndex = orderedIds.indexOf(currentId);
      nextId = orderedIds[currentIndex + 1];
    }

    if (!nextId || visitedSet.has(nextId)) break;
    currentId = nextId;
  }

  return visited;
}

