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

export function groupQuizQuestions<T extends QuizBuilderItem>(
  questions: readonly T[],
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
    categories: Array.from(categories, ([name, groupedQuestions]) => ({
      name,
      questions: groupedQuestions,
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
  const targetCategory = category !== undefined ? category : question.category;
  return questions.flatMap((item, itemIndex) => {
    const matches = targetCategory
      ? item.category === targetCategory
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
  /** Position in the canonical persisted array. */
  sourceIndex: number;
  /** Position in the contiguous display/taking order. */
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
  /** Stable question ID -> canonical array index. */
  sourceIndexByQuestionId: Record<string, number>;
  /** Stable question ID -> display/taking index. */
  displayIndexByQuestionId: Record<string, number>;
  /** Display index -> canonical array index. */
  sourceIndexByDisplayIndex: number[];
  /** Stable group ID -> display index. Ungrouped questions have no group ID. */
  groupIndexById: Record<string, number>;
}

/**
 * Builds a stable index for grouped quiz questions.
 *
 * Groups are treated as ordered units: questions retain their original order
 * inside each group, while every group is rendered contiguously. Ungrouped
 * questions remain individual units in their original relative positions.
 * The returned maps keep UI display positions separate from persisted indices.
 */
export function buildQuizQuestionIndex<T extends QuizBuilderItem>(
  questions: readonly T[],
): QuizQuestionIndex<T> {
  type Unit = { groupId: string | null; items: Array<{ question: T; sourceIndex: number }> };
  const units: Unit[] = [];
  const groupUnits = new Map<string, Unit>();

  questions.forEach((question, sourceIndex) => {
    const groupId = String(question.category ?? "").trim() || null;
    if (!groupId) {
      units.push({ groupId: null, items: [{ question, sourceIndex }] });
      return;
    }
    let unit = groupUnits.get(groupId);
    if (!unit) {
      unit = { groupId, items: [] };
      groupUnits.set(groupId, unit);
      units.push(unit);
    }
    unit.items.push({ question, sourceIndex });
  });

  const entries: QuizQuestionIndexEntry<T>[] = [];
  const sourceIndexByQuestionId: Record<string, number> = Object.create(null);
  const displayIndexByQuestionId: Record<string, number> = Object.create(null);
  const sourceIndexByDisplayIndex: number[] = [];
  const groupIndexById: Record<string, number> = Object.create(null);
  let groupIndex = 0;

  for (const unit of units) {
    const groupStartIndex = entries.length;
    const currentGroupIndex = unit.groupId === null ? null : groupIndex++;
    if (unit.groupId !== null) groupIndexById[unit.groupId] = currentGroupIndex!;
    unit.items.forEach(({ question, sourceIndex }, indexWithinGroup) => {
      const displayIndex = entries.length;
      const questionId = String(question.id ?? `index:${sourceIndex}`);
      entries.push({
        question,
        questionId,
        sourceIndex,
        displayIndex,
        groupId: unit.groupId,
        groupIndex: currentGroupIndex,
        indexWithinGroup,
        groupQuestionCount: unit.items.length,
        groupStartIndex,
        groupEndIndex: groupStartIndex + unit.items.length - 1,
      });
      sourceIndexByQuestionId[questionId] = sourceIndex;
      displayIndexByQuestionId[questionId] = displayIndex;
      sourceIndexByDisplayIndex.push(sourceIndex);
    });
  }

  return {
    entries,
    sourceIndexByQuestionId,
    displayIndexByQuestionId,
    sourceIndexByDisplayIndex,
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

/** Move an entire group as one ordered unit; question order inside it is stable. */
export function moveQuizCategory<T extends QuizBuilderItem>(
  questions: readonly T[],
  category: string,
  direction: "up" | "down",
): T[] | null {
  const groupId = String(category ?? "").trim();
  if (!groupId) return null;

  const units: Array<{ groupId: string | null; items: T[] }> = [];
  const groupUnits = new Map<string, { groupId: string | null; items: T[] }>();
  for (const question of questions) {
    const currentGroup = String(question.category ?? "").trim() || null;
    if (!currentGroup) {
      units.push({ groupId: null, items: [question] });
      continue;
    }
    let unit = groupUnits.get(currentGroup);
    if (!unit) {
      unit = { groupId: currentGroup, items: [] };
      groupUnits.set(currentGroup, unit);
      units.push(unit);
    }
    unit.items.push(question);
  }

  const currentPosition = units.findIndex((unit) => unit.groupId === groupId);
  const targetPosition = currentPosition + (direction === "up" ? -1 : 1);
  if (currentPosition < 0 || targetPosition < 0 || targetPosition >= units.length) return null;

  const [current] = units.splice(currentPosition, 1);
  units.splice(targetPosition, 0, current);
  return units.flatMap((unit) => unit.items);
}

export function disbandQuizCategory<T extends QuizBuilderItem>(
  questions: readonly T[],
  category: string,
): T[] {
  return questions.map((question) =>
    question.category === category ? { ...question, category: undefined } : question,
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
    if (next[index].category === cleanCategory) {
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
