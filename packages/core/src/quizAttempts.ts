export const MAX_QUIZ_ATTEMPT_QUESTIONS = 500;

export type QuizAttemptAction = "start" | "save" | "quit";

/**
 * Parse the supported attempt API actions. Missing action remains "save" for
 * compatibility with older clients; unknown explicit values are rejected.
 */
export function parseQuizAttemptAction(value: unknown): QuizAttemptAction | null {
  if (value === undefined) return "save";
  return value === "start" || value === "save" || value === "quit"
    ? value
    : null;
}


export interface QuizAttemptOrderQuestion {
  id: string;
  category?: string | null;
}

export interface QuizAttemptOrderValidationOptions {
  /** Persisted display order of question groups. */
  groupOrder?: readonly string[];
  /** Permit shuffled items while still requiring a complete, valid group layout. */
  allowRandomization?: boolean;
}

export type QuizAttemptOrderValidationReason =
  | "invalid_question_set"
  | "invalid_group_order"
  | "split_group"
  | "non_canonical_order";

export interface QuizAttemptOrderValidation {
  valid: boolean;
  reason?: QuizAttemptOrderValidationReason;
}

/**
 * Validate the complete question sequence submitted when a remote attempt starts.
 *
 * The server never accepts a partial set of questions: every saved question ID
 * must appear exactly once. Grouped questions must remain contiguous and follow
 * the persisted group order. When randomization is disabled, the sequence must
 * also match the canonical source order produced by the same group-slot rules
 * used by the shared index-mapping engine.
 */
export function validateQuizAttemptQuestionOrder<
  T extends QuizAttemptOrderQuestion,
>(
  questionOrder: readonly string[],
  questions: readonly T[],
  options: QuizAttemptOrderValidationOptions = {},
): QuizAttemptOrderValidation {
  const sourceIds = questions.map((question) => {
    const rawId = String(question.id ?? "");
    return rawId.trim() === rawId ? rawId : "";
  });
  const sourceIdSet = new Set(sourceIds);
  const submittedIdSet = new Set(questionOrder.map(String));
  if (
    sourceIds.some((id) => !id) ||
    sourceIdSet.size !== sourceIds.length ||
    sourceIds.length > MAX_QUIZ_ATTEMPT_QUESTIONS ||
    questionOrder.length !== sourceIds.length ||
    submittedIdSet.size !== questionOrder.length ||
    questionOrder.some(
      (id) => typeof id !== "string" || !sourceIdSet.has(id),
    )
  ) {
    return { valid: false, reason: "invalid_question_set" };
  }

  const questionById = new Map(
    questions.map((question) => [String(question.id), question]),
  );
  const groupKey = (question: T) => {
    const key = String(question.category ?? "").trim();
    return key || null;
  };
  const availableGroups: string[] = [];
  const availableSet = new Set<string>();
  for (const question of questions) {
    const key = groupKey(question);
    if (key && !availableSet.has(key)) {
      availableSet.add(key);
      availableGroups.push(key);
    }
  }
  const preferred = (options.groupOrder ?? []).filter(
    (key, index, all) =>
      availableSet.has(key) && all.indexOf(key) === index,
  );
  const expectedGroupOrder = [
    ...preferred,
    ...availableGroups.filter((key) => !preferred.includes(key)),
  ];
  const submittedGroupOrder: string[] = [];
  const closedGroups = new Set<string>();
  let activeGroup: string | null = null;

  for (const id of questionOrder) {
    const question = questionById.get(String(id))!;
    const key = groupKey(question);
    if (key !== activeGroup) {
      if (activeGroup) closedGroups.add(activeGroup);
      if (key && closedGroups.has(key)) {
        return { valid: false, reason: "split_group" };
      }
      activeGroup = key;
      if (key && !submittedGroupOrder.includes(key)) {
        submittedGroupOrder.push(key);
      }
    }
  }

  if (
    submittedGroupOrder.length !== expectedGroupOrder.length ||
    submittedGroupOrder.some((key, index) => key !== expectedGroupOrder[index])
  ) {
    return { valid: false, reason: "invalid_group_order" };
  }

  if (!options.allowRandomization) {
    type Unit = { key: string | null; ids: string[] };
    const units: Unit[] = [];
    const grouped = new Map<string, Unit>();
    for (const question of questions) {
      const key = groupKey(question);
      if (!key) {
        units.push({ key: null, ids: [String(question.id)] });
        continue;
      }
      let unit = grouped.get(key);
      if (!unit) {
        unit = { key, ids: [] };
        grouped.set(key, unit);
        units.push(unit);
      }
      unit.ids.push(String(question.id));
    }
    const sortedGroups = units
      .filter((unit): unit is Unit & { key: string } => unit.key !== null)
      .sort(
        (left, right) =>
          expectedGroupOrder.indexOf(left.key) -
          expectedGroupOrder.indexOf(right.key),
      );
    let groupCursor = 0;
    const canonicalUnits = units.map((unit) =>
      unit.key === null ? unit : sortedGroups[groupCursor++],
    );
    const canonicalOrder = canonicalUnits.flatMap((unit) => unit.ids);
    if (canonicalOrder.some((id, index) => id !== questionOrder[index])) {
      return { valid: false, reason: "non_canonical_order" };
    }
  }

  return { valid: true };
}


/**
 * Confirm that an existing attempt keeps the exact question sequence fixed at
 * creation. Progress saves may update answers and the active position, never
 * the server-owned sequence or its index mapping.
 */
export function isQuizAttemptQuestionOrderUnchanged(
  submittedOrder: readonly unknown[],
  canonicalOrder: readonly string[],
): boolean {
  return (
    submittedOrder.length === canonicalOrder.length &&
    submittedOrder.every(
      (id, index) => typeof id === "string" && id === canonicalOrder[index],
    )
  );
}
