export interface LiveQuizProjectionOption {
  id?: string;
  text?: string;
  uploadUrl?: string;
  uploadType?: "image" | "video" | "audio";
  hidden?: boolean;
  [key: string]: unknown;
}

export interface LiveQuizProjectionQuestion {
  id: string;
  type: string;
  text: string;
  required?: boolean;
  imageUrl?: string;
  category?: string;
  options?: readonly LiveQuizProjectionOption[];
  correctIndex?: unknown;
  correctExplanation?: string;
  [key: string]: unknown;
}

export interface LiveQuizParticipantQuestionView {
  id: string;
  revision: number;
  type: string;
  text: string;
  required?: boolean;
  imageUrl?: string;
  category?: string;
  options: Array<{
    id: string;
    text: string;
    uploadUrl?: string;
    uploadType?: "image" | "video" | "audio";
  }>;
}

export interface LiveQuizAnswerRevealView {
  questionId: string;
  questionRevision: number;
  correctAnswer: unknown;
  explanation?: string;
}

/**
 * Build a participant-safe question projection. Answer keys, explanations,
 * branch routing, hidden options and scoring metadata are never copied.
 */
export function projectLiveQuizQuestion(
  question: LiveQuizProjectionQuestion,
  revision: number,
): LiveQuizParticipantQuestionView {
  if (!question.id || !Number.isSafeInteger(revision) || revision < 1) {
    throw new TypeError("A stable question ID and positive revision are required.");
  }
  const seenOptionIds = new Set<string>();
  const options = (question.options ?? [])
    .filter((option) => option.hidden !== true)
    .map((option, index) => {
      const id = String(option.id ?? index);
      if (!id || seenOptionIds.has(id)) {
        throw new TypeError("Participant-visible option IDs must be present and unique.");
      }
      seenOptionIds.add(id);
      return {
        id,
        text: String(option.text ?? ""),
        ...(option.uploadUrl ? { uploadUrl: option.uploadUrl } : {}),
        ...(option.uploadType ? { uploadType: option.uploadType } : {}),
      };
    });

  return {
    id: question.id,
    revision,
    type: question.type,
    text: question.text ?? "",
    ...(question.required !== undefined ? { required: question.required } : {}),
    ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
    ...(question.category?.trim() ? { category: question.category.trim() } : {}),
    options,
  };
}

/** Create the answer projection only after the authoritative reveal transition. */
export function projectLiveQuizAnswerReveal(
  question: LiveQuizProjectionQuestion,
  revision: number,
  decodedCorrectAnswer: unknown,
  phase: "lobby" | "question" | "reveal" | "paused" | "finished" | "cancelled",
): LiveQuizAnswerRevealView {
  if (phase !== "reveal") {
    throw new Error("The answer can only be projected after the room enters reveal phase.");
  }
  if (!question.id || !Number.isSafeInteger(revision) || revision < 1) {
    throw new TypeError("A stable question ID and positive revision are required.");
  }
  return {
    questionId: question.id,
    questionRevision: revision,
    correctAnswer: decodedCorrectAnswer,
    ...(question.correctExplanation ? { explanation: question.correctExplanation } : {}),
  };
}
