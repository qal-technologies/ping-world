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
