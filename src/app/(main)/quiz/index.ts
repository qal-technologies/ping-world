export type { QuestionType, QuizOption, InputBranchRule, Question, Details, QuizTakerResponse, Quiz } from "@ping-world/contracts";

export function quizHaptic(pattern: number | number[]) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
      navigator.vibrate(pattern);
  } catch {
    /* Haptics are optional; continue without device support. */
  }
}
