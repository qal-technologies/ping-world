function safeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100) || "media";
}

/** Validate the exact attempt-scoped object path used by quiz response uploads. */
export function isQuizResponseMediaPath(
  objectPath: unknown,
  quizId: string,
  attemptId: string,
  questionId: string,
): objectPath is string {
  if (typeof objectPath !== "string" || objectPath.length > 512) return false;
  if (!quizId || !attemptId || !questionId || questionId.length > 100) return false;

  const parts = objectPath.split("/");
  if (
    parts.length !== 3 ||
    parts[0] !== quizId ||
    parts[1] !== attemptId
  ) {
    return false;
  }

  const leafPattern = new RegExp(
    "^" + safeSegment(questionId) + "-[a-zA-Z0-9_-]{1,100}\\.[a-zA-Z0-9]{1,12}$",
  );
  return leafPattern.test(parts[2]);
}
