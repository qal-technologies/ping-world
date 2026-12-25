export interface QuizDraftOption {
  id?: string;
  text?: string;
  skipTo?: string;
  skipToCat?: string;
  elseSkipTo?: string;
  elseSkipToCat?: string;
  scoreWeight?: number | string;
}

export interface QuizDraftQuestion {
  id?: string;
  type?: string;
  text?: string;
  category?: string;
  options?: readonly QuizDraftOption[];
  correctIndex?: unknown;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  timer?: number;
  skipTo?: string;
  skipToCat?: string;
  elseSkipTo?: string;
  elseSkipToCat?: string;
  inputBranchRules?: readonly {
    skipTo?: string;
    skipToCat?: string;
  }[];
  logicExpression?: string;
  logicTrueRoute?: string;
  logicFalseRoute?: string;
}

export interface QuizDraft {
  title?: string;
  type?: "quiz" | "survey" | string;
  questions?: readonly QuizDraftQuestion[];
}

export interface QuizValidationIssue {
  code: string;
  message: string;
  questionId?: string;
}

export interface QuizValidationResult {
  valid: boolean;
  issues: QuizValidationIssue[];
}

const CHOICE_TYPES = new Set(["multiple_choice", "true_false", "dropdown", "checkbox"]);

function hasAnswerKey(value: unknown): boolean {
  return value !== undefined &&
    value !== null &&
    value !== "" &&
    !(Array.isArray(value) && value.length === 0);
}

function optionExists(
  value: unknown,
  options: readonly QuizDraftOption[],
): boolean {
  if (value && typeof value === "object" && "id" in value) {
    value = (value as { id: unknown }).id;
  }
  const raw = String(value);
  if (options.some((option) => String(option.id ?? "") === raw)) return true;
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < options.length;
}

function addBranchTargetIssue(
  issues: QuizValidationIssue[],
  question: QuizDraftQuestion,
  ids: Set<string>,
  categories: Set<string>,
  targetId?: string,
  targetCategory?: string,
) {
  const questionId = String(question.id || "");
  if (targetId && targetId !== 'end') {
    if (targetId.startsWith('group:')) {
      const category = targetId.slice(6).trim();
      if (category && !categories.has(category)) {
        issues.push({ code: 'unknown-branch-category', message: `A branch points to an unknown category: ${category}.`, questionId });
      }
    } else if (!ids.has(targetId)) {
      issues.push({
        code: "unknown-branch-target",
        message: `A branch points to a question that no longer exists: ${targetId}.`,
        questionId,
      });
    } else if (targetId === questionId) {
      issues.push({
        code: "self-branch",
        message: "A question cannot branch directly to itself.",
        questionId,
      });
    }
  }
  if (targetCategory && !categories.has(targetCategory.trim())) {
    issues.push({
      code: "unknown-branch-category",
      message: `A branch points to an unknown category: ${targetCategory}.`,
      questionId,
    });
  }
}

/**
 * Validate a quiz before saving or publishing. This is deliberately framework-
 * independent so builders, importers and future native clients share the same
 * rules rather than each implementing partial validation.
 */
export function validateQuizDraft(quiz: QuizDraft): QuizValidationResult {
  const issues: QuizValidationIssue[] = [];
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];

  if (!String(quiz.title ?? "").trim()) {
    issues.push({ code: "missing-title", message: "Give the assessment a title." });
  }
  if (questions.length === 0) {
    issues.push({ code: "empty-assessment", message: "Add at least one question before saving." });
    return { valid: false, issues };
  }

  const ids = new Set<string>();
  const categories = new Set(
    questions.map((question) => String(question.category ?? "").trim()).filter(Boolean),
  );

  for (const question of questions) {
    const id = String(question.id ?? "").trim();
    if (!id) {
      issues.push({ code: "missing-question-id", message: "A question is missing its internal ID." });
    } else if (ids.has(id)) {
      issues.push({ code: "duplicate-question-id", message: "Question IDs must be unique.", questionId: id });
    } else {
      ids.add(id);
    }

    const type = String(question.type ?? "");
    if (!type) {
      issues.push({ code: "missing-question-type", message: "Choose a question type.", questionId: id || undefined });
    }
    if (type !== "logic" && !String(question.text ?? "").trim()) {
      issues.push({ code: "missing-question-text", message: "Add the question text before saving.", questionId: id || undefined });
    }

    const options = Array.isArray(question.options) ? question.options : [];
    if (CHOICE_TYPES.has(type)) {
      if (options.length < 2) {
        issues.push({ code: "insufficient-options", message: "Choice questions need at least two options.", questionId: id || undefined });
      }
      const optionIds = new Set<string>();
      for (const option of options) {
        const optionId = String(option.id ?? "").trim();
        if (!optionId || optionIds.has(optionId)) {
          issues.push({ code: "invalid-option-id", message: "Every answer option needs a unique ID.", questionId: id || undefined });
          break;
        }
        optionIds.add(optionId);
        if (!String(option.text ?? "").trim()) {
          issues.push({ code: "empty-option", message: "Complete or remove every empty answer option.", questionId: id || undefined });
          break;
        }
        if (
          option.scoreWeight !== undefined &&
          option.scoreWeight !== "" &&
          (!Number.isFinite(Number(option.scoreWeight)) || Number(option.scoreWeight) < 0)
        ) {
          issues.push({ code: "invalid-score-weight", message: "Option score weights must be zero or a positive number.", questionId: id || undefined });
          break;
        }
      }

      if (quiz.type === "quiz" && hasAnswerKey(question.correctIndex)) {
        const keys = Array.isArray(question.correctIndex) ? question.correctIndex : [question.correctIndex];
        if (keys.some((key) => !optionExists(key, options))) {
          issues.push({ code: "invalid-answer-key", message: "The correct answer references an option that no longer exists.", questionId: id || undefined });
        }
        if (type === "checkbox" && !Array.isArray(question.correctIndex)) {
          issues.push({ code: "invalid-checkbox-key", message: "Checkbox questions must have one or more correct options selected.", questionId: id || undefined });
        }
      }
    }

    if (type === "range") {
      const min = Number(question.min);
      const max = Number(question.max);
      const step = Number(question.step ?? 1);
      if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max ||
          !Number.isFinite(step) || step <= 0) {
        issues.push({ code: "invalid-range", message: "Range questions need a minimum below the maximum and a positive step.", questionId: id || undefined });
      }
    }

    if (question.timer !== undefined &&
        (!Number.isFinite(Number(question.timer)) || Number(question.timer) <= 0)) {
      issues.push({ code: "invalid-question-timer", message: "Question timers must be greater than zero.", questionId: id || undefined });
    }

    if (type === "logic" && !String(question.logicExpression ?? "").trim()) {
      issues.push({ code: "missing-logic-expression", message: "Add a condition to this logic step.", questionId: id || undefined });
    }
    if (type === "logic" && !String(question.logicTrueRoute ?? "").trim()) {
      issues.push({ code: "missing-logic-route", message: "Choose where the logic step should route when its condition is true.", questionId: id || undefined });
    }
  }

  for (const question of questions) {
    const options = Array.isArray(question.options) ? question.options : [];
    addBranchTargetIssue(issues, question, ids, categories, question.skipTo, question.skipToCat);
    addBranchTargetIssue(issues, question, ids, categories, question.elseSkipTo, question.elseSkipToCat);
    addBranchTargetIssue(issues, question, ids, categories, question.logicTrueRoute);
    addBranchTargetIssue(issues, question, ids, categories, question.logicFalseRoute);
    for (const rule of question.inputBranchRules ?? []) {
      addBranchTargetIssue(issues, question, ids, categories, rule.skipTo, rule.skipToCat);
    }
    for (const option of options) {
      addBranchTargetIssue(issues, question, ids, categories, option.skipTo, option.skipToCat);
      addBranchTargetIssue(issues, question, ids, categories, option.elseSkipTo, option.elseSkipToCat);
    }
  }

  return { valid: issues.length === 0, issues };
}
