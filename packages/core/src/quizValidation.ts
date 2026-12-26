export interface QuizDraftOption {
  id?: string;
  text?: string;
  skipTo?: string;
  skipToCat?: string;
  elseSkipTo?: string;
  elseSkipToCat?: string;
  branchCondition?: string;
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
    keyword?: string;
    caseSensitive?: boolean;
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

const SUPPORTED_QUESTION_TYPES = new Set([
  "multiple_choice",
  "true_false",
  "dropdown",
  "checkbox",
  "input",
  "range",
  "rating",
  "upload",
  "logic",
]);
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

/** Detect every route/condition form that can change a participant's path. */
export function quizHasBranching(
  questions: readonly QuizDraftQuestion[] = [],
): boolean {
  const hasTarget = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0;

  return questions.some((question) =>
    question.type === "logic" ||
    hasTarget(question.skipTo) ||
    hasTarget(question.skipToCat) ||
    hasTarget(question.elseSkipTo) ||
    hasTarget(question.elseSkipToCat) ||
    hasTarget(question.logicTrueRoute) ||
    hasTarget(question.logicFalseRoute) ||
    (question.inputBranchRules ?? []).some((rule) =>
      hasTarget(rule.keyword) ||
      hasTarget(rule.skipTo) ||
      hasTarget(rule.skipToCat),
    ) ||
    (question.options ?? []).some((option) =>
      hasTarget(option.skipTo) ||
      hasTarget(option.skipToCat) ||
      hasTarget(option.elseSkipTo) ||
      hasTarget(option.elseSkipToCat) ||
      hasTarget(option.branchCondition),
    ),
  );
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
    } else if (!SUPPORTED_QUESTION_TYPES.has(type)) {
      issues.push({
        code: "unsupported-question-type",
        message: "This question type is not supported by the current assessment engine.",
        questionId: id || undefined,
      });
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
        const keys: unknown[] = Array.isArray(question.correctIndex)
          ? question.correctIndex as unknown[]
          : [question.correctIndex];
        if (keys.some((key: unknown) => !optionExists(key, options))) {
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

    for (const rule of question.inputBranchRules ?? []) {
      if (!String(rule.keyword ?? "").trim()) {
        issues.push({
          code: "empty-input-branch-keyword",
          message: "Every input branch rule needs a keyword or matching value.",
          questionId: id || undefined,
        });
      }
    }

    if (type === "logic" && !String(question.logicExpression ?? "").trim()) {
      issues.push({ code: "missing-logic-expression", message: "Add a condition to this logic step.", questionId: id || undefined });
    }
    if (type === "logic" && !String(question.logicTrueRoute ?? "").trim()) {
      issues.push({ code: "missing-logic-route", message: "Choose where the logic step should route when its condition is true.", questionId: id || undefined });
    }
  }

  const branchEdges = new Map<string, Set<string>>();
  const addDirectEdge = (sourceId: string, target?: string) => {
    const destination = String(target ?? "").trim();
    if (!sourceId || !destination || destination === "end" || destination.startsWith("group:") || !ids.has(destination)) return;
    const edges = branchEdges.get(sourceId) ?? new Set<string>();
    edges.add(destination);
    branchEdges.set(sourceId, edges);
  };
  const firstQuestionByCategory = new Map<string, string>();
  for (const question of questions) {
    const category = String(question.category ?? "").trim();
    const questionId = String(question.id ?? "").trim();
    if (category && questionId && !firstQuestionByCategory.has(category)) {
      firstQuestionByCategory.set(category, questionId);
    }
  }
  const addCategoryEdge = (sourceId: string, targetCategory?: string) => {
    const category = String(targetCategory ?? "").trim();
    const destination = firstQuestionByCategory.get(category);
    if (destination) addDirectEdge(sourceId, destination);
  };
  const addRouteEdge = (
    sourceId: string,
    targetId?: string,
    targetCategory?: string,
  ) => {
    const target = String(targetId ?? "").trim();
    if (target.startsWith("group:")) addCategoryEdge(sourceId, target.slice(6));
    else addDirectEdge(sourceId, target);
    addCategoryEdge(sourceId, targetCategory);
  };

  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    const sourceId = String(question.id ?? "").trim();
    if (!sourceId) continue;

    // The ordinary next question remains possible when no question-level
    // route overrides the transition.
    const hasQuestionLevelRoute = Boolean(
      question.skipTo ||
      question.skipToCat ||
      question.elseSkipTo ||
      question.elseSkipToCat ||
      (question.logicTrueRoute && question.logicFalseRoute),
    );
    if (!hasQuestionLevelRoute && index + 1 < questions.length) {
      addDirectEdge(sourceId, String(questions[index + 1].id ?? "").trim());
    }

    addRouteEdge(sourceId, question.skipTo, question.skipToCat);
    addRouteEdge(sourceId, question.elseSkipTo, question.elseSkipToCat);
    addRouteEdge(sourceId, question.logicTrueRoute);
    addRouteEdge(sourceId, question.logicFalseRoute);
    for (const rule of question.inputBranchRules ?? []) {
      addRouteEdge(sourceId, rule.skipTo, rule.skipToCat);
    }
    for (const option of question.options ?? []) {
      addRouteEdge(sourceId, option.skipTo, option.skipToCat);
      addRouteEdge(sourceId, option.elseSkipTo, option.elseSkipToCat);
    }
  }

  const inDegree = new Map<string, number>(
    Array.from(ids, (id) => [id, 0] as const),
  );
  for (const destinations of branchEdges.values()) {
    for (const destination of destinations) {
      inDegree.set(destination, (inDegree.get(destination) ?? 0) + 1);
    }
  }
  const ready = Array.from(inDegree)
    .filter(([, degree]) => degree === 0)
    .map(([id]) => id);
  let processed = 0;
  for (let cursor = 0; cursor < ready.length; cursor += 1) {
    const id = ready[cursor];
    processed += 1;
    for (const destination of branchEdges.get(id) ?? []) {
      const nextDegree = (inDegree.get(destination) ?? 0) - 1;
      inDegree.set(destination, nextDegree);
      if (nextDegree === 0) ready.push(destination);
    }
  }
  const cycleFound = processed !== ids.size;
  if (cycleFound) {
    issues.push({
      code: "branch-cycle",
      message: "The branching rules create a loop. Change the destinations so participants can always progress.",
    });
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
