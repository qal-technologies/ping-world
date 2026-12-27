import { createIndexMapping, moveIndexGroup } from "./indexMapping.js";

/**
 * Framework-independent question/category operations for the Quiz builder.
 * UI components own state and feedback; ordering and grouping rules live here
 * so web, desktop and mobile builders can share identical behaviour.
 */
export interface QuizBuilderItem {
  id?: string;
  category?: string;
}

export interface QuizQuestionGroup<T extends QuizBuilderItem> {
  name: string;
  questions: Array<{ question: T; index: number }>;
}

export interface QuizQuestionGroups<T extends QuizBuilderItem> {
  uncategorized: Array<{ question: T; index: number }>;
  categories: QuizQuestionGroup<T>[];
}

export function resolveQuizGroupOrder<T extends QuizBuilderItem>(
  questions: readonly T[],
  preferredOrder: readonly string[] = [],
): string[] {
  const available = new Set(
    questions.map((question) => String(question.category ?? "").trim()).filter(Boolean),
  );
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const key of [...preferredOrder, ...Array.from(available)]) {
    const clean = String(key ?? "").trim();
    if (clean && available.has(clean) && !seen.has(clean)) {
      seen.add(clean);
      ordered.push(clean);
    }
  }
  return ordered;
}

/** Move a stable group key within the persisted logical group order. */
export function moveQuizGroupOrder<T extends QuizBuilderItem>(
  questions: readonly T[],
  category: string,
  direction: "up" | "down",
  preferredOrder: readonly string[] = [],
): string[] | null {
  const order = resolveQuizGroupOrder(questions, preferredOrder);
  const currentIndex = order.indexOf(String(category ?? "").trim());
  const targetIndex = currentIndex + (direction === "up" ? -1 : 1);
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= order.length) return null;
  const next = [...order];
  [next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]];
  return next;
}

export function groupQuizQuestions<T extends QuizBuilderItem>(
  questions: readonly T[],
  groupOrder?: readonly string[],
): QuizQuestionGroups<T> {
  const uncategorized: QuizQuestionGroups<T>["uncategorized"] = [];
  const categories = new Map<string, QuizQuestionGroup<T>["questions"]>();

  questions.forEach((question, index) => {
    const category = String(question.category ?? "").trim();
    if (!category) {
      uncategorized.push({ question, index });
      return;
    }
    const group = categories.get(category) ?? [];
    group.push({ question, index });
    categories.set(category, group);
  });

  return {
    uncategorized,
    categories: resolveQuizGroupOrder(questions, groupOrder).map((name) => ({
      name,
      questions: categories.get(name) ?? [],
    })),
  };
}

function getQuestionGroupIndices<T extends QuizBuilderItem>(
  questions: readonly T[],
  index: number,
  category?: string,
): number[] {
  const question = questions[index];
  if (!question) return [];
  const targetCategory = String(category !== undefined ? category : question.category ?? "").trim();
  return questions.flatMap((item, itemIndex) => {
    const matches = targetCategory
      ? String(item.category ?? "").trim() === targetCategory
      : !String(item.category ?? "").trim();
    return matches ? [itemIndex] : [];
  });
}

export function moveQuizQuestion<T extends QuizBuilderItem>(
  questions: readonly T[],
  index: number,
  direction: "up" | "down",
  category?: string,
): { questions: T[]; activeIndex: number } | null {
  const indices = getQuestionGroupIndices(questions, index, category);
  const position = indices.indexOf(index);
  const targetPosition = position + (direction === "up" ? -1 : 1);
  if (position < 0 || targetPosition < 0 || targetPosition >= indices.length) {
    return null;
  }

  const targetIndex = indices[targetPosition];
  const next = [...questions];
  [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
  return { questions: next, activeIndex: targetIndex };
}

export function moveQuizQuestionToEdge<T extends QuizBuilderItem>(
  questions: readonly T[],
  index: number,
  edge: "top" | "bottom",
  category?: string,
): { questions: T[]; activeIndex: number } | null {
  const indices = getQuestionGroupIndices(questions, index, category);
  const position = indices.indexOf(index);
  if (position < 0) return null;

  const targetPosition = edge === "top" ? 0 : indices.length - 1;
  if (position === targetPosition) return null;

  const reorderedIndices = [...indices];
  reorderedIndices.splice(position, 1);
  if (edge === "top") reorderedIndices.unshift(index);
  else reorderedIndices.push(index);

  const next = [...questions];
  indices.forEach((slot, slotPosition) => {
    next[slot] = questions[reorderedIndices[slotPosition]];
  });
  return { questions: next, activeIndex: indices[targetPosition] };
}

export interface QuizQuestionIndexEntry<T extends QuizBuilderItem> {
  question: T;
  questionId: string;
  sourceIndex: number;
  displayIndex: number;
  groupId: string | null;
  groupIndex: number | null;
  indexWithinGroup: number;
  groupQuestionCount: number;
  groupStartIndex: number;
  groupEndIndex: number;
}

export interface QuizQuestionIndex<T extends QuizBuilderItem> {
  entries: QuizQuestionIndexEntry<T>[];
  sourceIndexByQuestionId: Record<string, number>;
  displayIndexByQuestionId: Record<string, number>;
  sourceIndexByDisplayIndex: number[];
  groupIndexById: Record<string, number>;
}

/** Quiz adapter over the reusable, framework-independent index mapping engine. */
export function buildQuizQuestionIndex<T extends QuizBuilderItem>(
  questions: readonly T[],
  groupOrder?: readonly string[],
): QuizQuestionIndex<T> {
  const mapping = createIndexMapping(questions, {
    getItemKey: (question, sourceIndex) => String(question.id ?? `index:${sourceIndex}`),
    getGroupKey: (question) => String(question.category ?? "").trim() || null,
    ...(groupOrder ? { groupOrder: resolveQuizGroupOrder(questions, groupOrder) } : {}),
  });
  const sourceIndexByQuestionId: Record<string, number> = Object.create(null);
  const displayIndexByQuestionId: Record<string, number> = Object.create(null);
  const groupIndexById: Record<string, number> = Object.create(null);

  const entries = mapping.entries.map((entry) => {
    sourceIndexByQuestionId[entry.itemKey] = entry.sourceIndex;
    displayIndexByQuestionId[entry.itemKey] = entry.displayIndex;
    if (entry.groupKey !== null) groupIndexById[entry.groupKey] = entry.groupIndex!;
    return {
      question: entry.item,
      questionId: entry.itemKey,
      sourceIndex: entry.sourceIndex,
      displayIndex: entry.displayIndex,
      groupId: entry.groupKey,
      groupIndex: entry.groupIndex,
      indexWithinGroup: entry.indexWithinGroup,
      groupQuestionCount: entry.groupSize,
      groupStartIndex: entry.groupStartIndex,
      groupEndIndex: entry.groupEndIndex,
    };
  });

  return {
    entries,
    sourceIndexByQuestionId,
    displayIndexByQuestionId,
    sourceIndexByDisplayIndex: mapping.sourceIndexByDisplayIndex,
    groupIndexById,
  };
}

/** Resolve a display/taking index without treating it as a persisted array index. */
export function resolveQuizDisplayIndex<T extends QuizBuilderItem>(
  index: QuizQuestionIndex<T>,
  displayIndex: number,
): QuizQuestionIndexEntry<T> | null {
  if (!Number.isInteger(displayIndex) || displayIndex < 0) return null;
  return index.entries[displayIndex] ?? null;
}

/** Move a group as one ordered unit through the generic mapping engine. */
export function moveQuizCategory<T extends QuizBuilderItem>(
  questions: readonly T[],
  category: string,
  direction: "up" | "down",
  groupOrder?: readonly string[],
): T[] | null {
  const groupId = String(category ?? "").trim();
  if (!groupId) return null;
  return moveIndexGroup(questions, groupId, direction, (question) =>
    String(question.category ?? "").trim() || null,
    groupOrder ? resolveQuizGroupOrder(questions, groupOrder) : undefined,
  );
}

export function disbandQuizCategory<T extends QuizBuilderItem>(
  questions: readonly T[],
  category: string,
): T[] {
  const targetCategory = String(category ?? "").trim();
  return questions.map((question) =>
    String(question.category ?? "").trim() === targetCategory
      ? { ...question, category: undefined }
      : question,
  );
}

export function setQuizQuestionCategory<T extends QuizBuilderItem>(
  questions: readonly T[],
  questionId: string,
  category?: string,
): { questions: T[]; activeIndex: number | null } | null {
  const targetIndex = questions.findIndex((question) => question.id === questionId);
  if (targetIndex < 0) return null;

  const next = [...questions];
  const cleanCategory = String(category ?? "").trim();
  if (!cleanCategory) {
    next[targetIndex] = { ...next[targetIndex], category: undefined };
    return { questions: next, activeIndex: null };
  }

  const [target] = next.splice(targetIndex, 1);
  const updated = { ...target, category: cleanCategory };
  let lastGroupIndex = -1;
  for (let index = next.length - 1; index >= 0; index -= 1) {
    if (String(next[index].category ?? "").trim() === cleanCategory) {
      lastGroupIndex = index;
      break;
    }
  }

  if (lastGroupIndex >= 0) {
    const activeIndex = lastGroupIndex + 1;
    next.splice(activeIndex, 0, updated);
    return { questions: next, activeIndex };
  }

  next.splice(targetIndex, 0, updated);
  return { questions: next, activeIndex: null };
}
