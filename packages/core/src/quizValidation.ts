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
  const normalizedTarget = String(targetId ?? "").trim();
  const normalizedTargetLower = normalizedTarget.toLowerCase();
  if (normalizedTarget && normalizedTargetLower !== "end") {
    if (normalizedTargetLower.startsWith("group:")) {
      const category = normalizedTarget.slice(6).trim();
      if (category && !categories.has(category.toLowerCase())) {
        issues.push({ code: "unknown-branch-category", message: `A branch points to an unknown category: ${category}.`, questionId });
      }
    } else if (!ids.has(normalizedTarget)) {
      issues.push({
        code: "unknown-branch-target",
        message: `A branch points to a question that no longer exists: ${targetId}.`,
        questionId,
      });
    } else if (normalizedTarget === questionId) {
      issues.push({
        code: "self-branch",
        message: "A question cannot branch directly to itself.",
        questionId,
      });
    }
  }
  if (targetCategory && !categories.has(targetCategory.trim().toLowerCase())) {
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
  const categoryLabels = new Map<string, string>();
  const categories = new Set<string>();

  for (const question of questions) {
    const category = String(question.category ?? "").trim();
    if (category) {
      const normalizedCategory = category.toLowerCase();
      categories.add(normalizedCategory);
      const existingLabel = categoryLabels.get(normalizedCategory);
      if (existingLabel && existingLabel !== category) {
        issues.push({
          code: "ambiguous-category-casing",
          message: `Category "${category}" differs only by letter casing from "${existingLabel}". Use one consistent category name so branching and grouping resolve identically.`,
          questionId: String(question.id ?? "").trim() || undefined,
        });
      } else if (!existingLabel) {
        categoryLabels.set(normalizedCategory, category);
      }
    }
  }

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

  const flow = analyzeQuizFlow(questions);
  if (flow.hasCycle) {
    issues.push({
      code: "branch-cycle",
      message: "The branching rules create a loop. Change the destinations so participants can always progress.",
    });
  }
  if (flow.unreachableQuestionIds.length) {
    issues.push({
      code: "unreachable-questions",
      message: `These questions cannot be reached from the start of the assessment: ${flow.unreachableQuestionIds.join(", ")}.`,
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

/**
 * Build a framework-independent directed flow graph for the quiz editor,
 * pre-publish checks, preview simulator and future native clients.
 * Every edge means a transition is possible, not that it is unconditional.
 */
export interface QuizFlowEdge {
  from: string;
  to: string;
  kind: "next" | "branch";
}

export interface QuizFlowAnalysis {
  entryQuestionId: string | null;
  edges: QuizFlowEdge[];
  unreachableQuestionIds: string[];
  hasCycle: boolean;
}

export function analyzeQuizFlow(
  questions: readonly QuizDraftQuestion[] = [],
): QuizFlowAnalysis {
  const ids = new Set(
    questions.map((question) => String(question.id ?? "").trim()).filter(Boolean),
  );
  const edges = new Map<string, Map<string, QuizFlowEdge["kind"]>>();
  const firstQuestionByCategory = new Map<string, string>();

  const addEdge = (
    from: string,
    to: string | undefined,
    kind: QuizFlowEdge["kind"] = "branch",
  ) => {
    const target = String(to ?? "").trim();
    if (!ids.has(from) || !ids.has(target) || from === target) return;
    const outgoing = edges.get(from) ?? new Map<string, QuizFlowEdge["kind"]>();
    // Preserve the explicit branch label when a route also matches ordinary
    // sequence progression; it is the more useful diagnostic in the editor.
    if (!outgoing.has(target) || kind === "branch") outgoing.set(target, kind);
    edges.set(from, outgoing);
  };

  for (const question of questions) {
    const category = String(question.category ?? "").trim();
    const id = String(question.id ?? "").trim();
    const normalizedCategory = category.toLowerCase();
    if (normalizedCategory && id && !firstQuestionByCategory.has(normalizedCategory)) {
      firstQuestionByCategory.set(normalizedCategory, id);
    }
  }

  const addCategoryEdge = (from: string, category?: string) => {
    const target = firstQuestionByCategory.get(String(category ?? "").trim().toLowerCase());
    if (target) addEdge(from, target);
  };
  const addRoute = (from: string, targetId?: string, targetCategory?: string) => {
    const target = String(targetId ?? "").trim();
    if (target.toLowerCase().startsWith("group:")) addCategoryEdge(from, target.slice(6));
    else addEdge(from, target);
    addCategoryEdge(from, targetCategory);
  };

  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    const from = String(question.id ?? "").trim();
    if (!ids.has(from)) continue;

    const hasQuestionLevelRoute = Boolean(
      question.skipTo ||
      question.skipToCat ||
      question.elseSkipTo ||
      question.elseSkipToCat ||
      (question.logicTrueRoute && question.logicFalseRoute),
    );
    if (!hasQuestionLevelRoute && index + 1 < questions.length) {
      addEdge(from, String(questions[index + 1].id ?? "").trim(), "next");
    }

    addRoute(from, question.skipTo, question.skipToCat);
    addRoute(from, question.elseSkipTo, question.elseSkipToCat);
    addRoute(from, question.logicTrueRoute);
    addRoute(from, question.logicFalseRoute);
    for (const rule of question.inputBranchRules ?? []) {
      addRoute(from, rule.skipTo, rule.skipToCat);
    }
    for (const option of question.options ?? []) {
      addRoute(from, option.skipTo, option.skipToCat);
      addRoute(from, option.elseSkipTo, option.elseSkipToCat);
    }
  }

  const entryQuestionId = questions
    .map((question) => String(question.id ?? "").trim())
    .find((id) => ids.has(id)) ?? null;
  const reachable = new Set<string>();
  if (entryQuestionId) {
    const queue = [entryQuestionId];
    reachable.add(entryQuestionId);
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      for (const target of edges.get(queue[cursor])?.keys() ?? []) {
        if (!reachable.has(target)) {
          reachable.add(target);
          queue.push(target);
        }
      }
    }
  }

  const inDegree = new Map<string, number>(
    Array.from(ids, (id) => [id, 0] as const),
  );
  for (const outgoing of edges.values()) {
    for (const target of outgoing.keys()) {
      inDegree.set(target, (inDegree.get(target) ?? 0) + 1);
    }
  }
  const ready = Array.from(inDegree)
    .filter(([, degree]) => degree === 0)
    .map(([id]) => id);
  let processed = 0;
  for (let cursor = 0; cursor < ready.length; cursor += 1) {
    const current = ready[cursor];
    processed += 1;
    for (const target of edges.get(current)?.keys() ?? []) {
      const nextDegree = (inDegree.get(target) ?? 0) - 1;
      inDegree.set(target, nextDegree);
      if (nextDegree === 0) ready.push(target);
    }
  }

  return {
    entryQuestionId,
    edges: Array.from(edges, ([from, outgoing]) =>
      Array.from(outgoing, ([to, kind]) => ({ from, to, kind })),
    ).flat(),
    unreachableQuestionIds: Array.from(ids).filter((id) => !reachable.has(id)),
    hasCycle: processed !== ids.size,
  };
}
