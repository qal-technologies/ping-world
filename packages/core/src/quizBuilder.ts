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

export function moveQuizCategory<T extends QuizBuilderItem>(
  questions: readonly T[],
  category: string,
  direction: "up" | "down",
): T[] | null {
  const categories = Array.from(
    new Set(questions.map((question) => question.category).filter(Boolean)),
  ) as string[];
  const currentPosition = categories.indexOf(category);
  const targetPosition = currentPosition + (direction === "up" ? -1 : 1);
  if (
    currentPosition < 0 ||
    targetPosition < 0 ||
    targetPosition >= categories.length
  ) {
    return null;
  }

  const targetCategory = categories[targetPosition];
  const currentGroup = questions.filter((question) => question.category === category);
  const targetGroup = questions.filter((question) => question.category === targetCategory);
  const groupSlots = questions.flatMap((question, index) =>
    question.category === category || question.category === targetCategory
      ? [index]
      : [],
  );
  const reorderedGroup =
    direction === "up"
      ? [...currentGroup, ...targetGroup]
      : [...targetGroup, ...currentGroup];
  const next = [...questions];
  groupSlots.forEach((slot, index) => {
    next[slot] = reorderedGroup[index];
  });
  return next;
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
