import {
  evaluateQuizCondition,
  resolvePipedText,
  type PipingContext,
} from "./quizPiping";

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
