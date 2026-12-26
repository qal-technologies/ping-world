// --- Types ---
export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'dropdown'
  | 'checkbox'
  | 'input'
  | 'range'
  | 'rating'
  | 'upload'
  | 'logic';

export interface QuizOption {
  id: string; // questionId-index or uuid
  text: string;
  uploadUrl?: string; // Image upload URL for option
  uploadType?: 'image' | 'video' | 'audio';
  skipTo?: string; // ID of the next question to jump to
  skipToCat?: string; // Category name to jump to (jumps to first question in category)
  branchCondition?: string; // Conditional expression evaluated with taker details and prior answers
  elseSkipTo?: string;
  elseSkipToCat?: string;
  explanation?: string; // Option-level explanation shown in feedback
  hidden?: boolean; // Hidden from taker view (setter-only)
  scoreWeight?: number; // Checkbox: custom score weight for this option
}

export interface InputBranchRule {
  keyword: string;
  caseSensitive?: boolean;
  skipTo?: string;
  skipToCat?: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  text: string;
  required?: boolean;
  imageUrl?: string;
  options: QuizOption[];
  correctExplanation?: string;
  correctIndex: any; // index, bool, string (optionId), or Array<string> (optionIds)
  caseSensitive?: boolean; // for input type
  inputBranchRules?: InputBranchRule[]; // Branching rules for input type questions
  elseSkipTo?: string; // Branching if no input rule matches
  elseSkipToCat?: string;
  min?: number; // for range
  max?: number; // for range
  step?: number; // for range
  allowedTypes?: string; // e.g. "image/*,.pdf,.docx,.zip" (auto-mapped from plain-word upload type)
  maxFileSize?: number; // max upload size in MB
  uploadInstruction?: string; // Optional taker upload instructions
  accessory?:
    | 'none'
    | 'calculator'
    | 'note'
    | 'periodic_table'
    | 'formula_sheet'
    | 'glossary';
  accessoryNote?: string; // content for the 'note' or custom formulas
  accessoryConfig?: any; // specific IDs or categories for formulas/glossary
  skipTo?: string; // Question-level branching: jump to specific question after this one
  skipToCat?: string; // Question-level branching: jump to first question of this category
  category?: string; // Optional category tag for grouping questions
  timer?: number; // Optional question timer in seconds
  logicExpression?: string;
  logicTrueRoute?: string;
  logicFalseRoute?: string;
}

export interface Details {
  title: string;
  type:
    | 'sex'
    | 'input'
    | 'number'
    | 'date'
    | 'tel'
    | 'email'
    | 'dropdown'
    | 'dob';
  allowlist?: string;
  restrictedKeywords?: string;
  options?: string[];
  maxLength?: number;
  minLength?: number;
  minAge?: number;
}

export interface QuizTakerResponse {
  id?: string;
  takerNumber?: number;
  status?: 'in_progress' | 'submitted' | 'expired';
  userData: Record<string, string>;
  answers: any[];
  score: number;
  categoryScores?: Record<string, { correct: number; total: number }>;
  totalQuestions: number;
  answeredQuestions?: number;
  currentQuestion?: {
    id: string;
    text: string;
    type: string;
    category?: string;
    index: number;
    total: number;
  } | null;
  scorePossible?: number;
  currentPathQuestionIds?: string[];
  pathQuestionSnapshots?: any[];
  timestamp: string;
  submissionReason?: 'completion' | 'timeout' | 'self_submit' | 'violation' | 'quit';
  startedAt?: string | null;
  submittedAt?: string | null;
  durationSeconds?: number | null;
  branchHistory?: Array<{ fromQuestionId: string; targetQuestionId?: string; category?: string; questionIds: string[]; at?: string }>;
  isSignedUser?: boolean;
  signedUser?: { username: string; displayName: string; email: string } | null;
  country?: string;
  continent?: string; // Continent-level geo tag (free tier)
}

export type LiveQuizRoomPurpose = "competition" | "teaching" | "examination";
export type LiveQuizRevealPolicy = "host" | "timer" | "all_answered";
export type LiveQuizAdvancePolicy = "host" | "all_seen" | "after_delay";
export type LiveQuizLeaderboardVisibility = "hidden" | "participants" | "host_only" | "after_finish";
export type LiveQuizReactionKind = "clap" | "celebrate" | "thinking" | "support";

export interface QuizLiveRoomSettings {
  enabled: boolean;
  mode: "hosted" | "timed_reveal";
  /** Optional: questions may be untimed. A timer is recommended for paced rooms. */
  questionDurationSeconds?: number | null;
  revealAnswerAfterTimeout: boolean;
  showExplanationAfterReveal?: boolean;
  purpose?: LiveQuizRoomPurpose;
  revealPolicy?: LiveQuizRevealPolicy;
  advancePolicy?: LiveQuizAdvancePolicy;
  /** Used only when advancePolicy is after_delay. */
  revealDelaySeconds?: number;
  leaderboardVisibility?: LiveQuizLeaderboardVisibility;
  /** Competition default can be enabled; examinations should default this off. */
  allowReactions?: boolean;
  /** Only use answer speed as a tie-break when explicitly enabled. */
  rankBySpeedOnTie?: boolean;
  /** Feature switches are controlled by the host; chat is opt-in and disabled by default. */
  features?: Partial<LiveQuizRoomFeatureSettings>;
  chatSettings?: LiveQuizChatSettings;
}

export type LiveQuizRoomStatus = "waiting" | "running" | "paused" | "finished" | "cancelled";

/** Sanitized room state safe to return to authorized room members. Never include join secrets or host account IDs. */
export interface LiveQuizRoomSnapshot {
  id: string;
  status: LiveQuizRoomStatus;
  currentQuestionIndex: number;
  questionStartedAt: string | null;
  questionEndsAt: string | null;
  answerRevealedAt: string | null;
  sequence: number;
  participantCount: number;
  currentQuestionId?: string | null;
  updatedAt: string;
}

/** Question presentation returned to participants; answer keys are intentionally absent. */
export interface LiveQuizRoomQuestionView {
  id: string;
  type: QuestionType;
  text: string;
  required?: boolean;
  imageUrl?: string;
  category?: string;
  options: Array<{ id: string; text: string; uploadUrl?: string; uploadType?: "image" | "video" | "audio" }>;
}

/** Returned only after the server has committed the answer-reveal transition. */
export interface LiveQuizAnswerReveal {
  questionId: string;
  correctAnswer: unknown;
  explanation?: string;
}

export interface LiveQuizRoomCreationResult {
  room: LiveQuizRoomSnapshot;
  /** Bearer-style invite code returned only to the host at room creation. */
  joinCode: string;
}


/** Host-controlled optional capabilities; these can be toggled while a room is running. */
export interface LiveQuizRoomFeatureFlags {
  leaderboard: boolean;
  chat: boolean;
  reactions: boolean;
  participantRequests: boolean;
  /** Reserved for a future WebRTC/SFU audio integration. */
  audio: boolean;
}

export type LiveQuizFeatureName = keyof LiveQuizRoomFeatureFlags;
export type LiveQuizFeatureRequestStatus = "pending" | "approved" | "denied" | "withdrawn";

export interface LiveQuizParticipantFeatureRequest {
  id: string;
  participantId: string;
  feature: LiveQuizFeatureName;
  status: LiveQuizFeatureRequestStatus;
  requestedAt: string;
  resolvedAt?: string;
}

export interface LiveQuizRoomContentRevision {
  revision: number;
  questionId: string;
  changedAt: string;
  /** Question data is host-only; never broadcast answer keys to participants. */
  question: Question;
  impactPolicy: "reopen" | "regrade" | "preserve_existing_answers";
}

export type LiveQuizRoomEditOperation =
  | { type: "question.add"; question: Question }
  | { type: "question.update"; question: Question; impactPolicy: "reopen" | "regrade" | "preserve_existing_answers" }
  | { type: "question.remove"; questionId: string }
  | { type: "settings.update"; patch: Partial<QuizLiveRoomSettings> }
  | { type: "feature.set"; feature: LiveQuizFeatureName; enabled: boolean };

export interface LiveQuizRoomEditCommand {
  /** Optimistic concurrency guard; server rejects stale host edits. */
  expectedRevision: number;
  /** Unique per host action; server persists to prevent duplicate additions/edits. */
  idempotencyKey: string;
  operation: LiveQuizRoomEditOperation;
}

/** A future chat contract; no chat message storage or transport is implied yet. */
export interface LiveQuizRoomChatSettings {
  enabled: boolean;
  participantPosting: boolean;
  hostOnly: boolean;
  slowModeSeconds: number;
  maxMessageLength: number;
  moderationMode: "host_review" | "open" | "restricted";
}

export interface LiveQuizRoomChatMessage {
  id: string;
  roomId: string;
  senderParticipantId: string;
  senderDisplayName: string;
  body: string;
  createdAt: string;
  status: "visible" | "pending" | "removed";
  replyToMessageId?: string;
}

/** Host and participant clients receive different capability sets from the server. */
export interface LiveQuizHostCapabilities {
  editQuestions: true;
  editSettings: true;
  manageFeatures: true;
  manageParticipants: true;
  revealAnswers: true;
  advanceQuestions: true;
  moderateChat: true;
  resolveFeatureRequests: true;
}

export interface LiveQuizParticipantCapabilities {
  submitAnswers: boolean;
  acknowledgeReveal: boolean;
  react: boolean;
  chat: boolean;
  requestFeatures: boolean;
  viewLeaderboard: boolean;
}

export type LiveQuizRoomEvent =
  | { type: "room.started"; roomId: string; sequence: number; at: string }
  | { type: "participant.joined"; roomId: string; sequence: number; participantId: string; at: string }
  | { type: "question.started"; roomId: string; sequence: number; questionId: string; questionIndex: number; endsAt: string | null }
  | { type: "participant.answered"; roomId: string; sequence: number; participantId: string; questionId: string; at: string }
  | { type: "participant.seen"; roomId: string; sequence: number; participantId: string; questionId: string; at: string }
  | { type: "answer.revealed"; roomId: string; sequence: number; questionId: string; at: string }
  | { type: "reaction.created"; roomId: string; sequence: number; participantId: string; targetParticipantId?: string; reaction: LiveQuizReactionKind; at: string }
  | { type: "leaderboard.changed"; roomId: string; sequence: number; at: string }
  | { type: "question.updated"; roomId: string; sequence: number; questionId: string; revision: number; at: string }
  | { type: "questions.appended"; roomId: string; sequence: number; questionIds: string[]; revision: number; at: string }
  | { type: "settings.updated"; roomId: string; sequence: number; changedKeys: string[]; revision: number; at: string }
  | { type: "feature.updated"; roomId: string; sequence: number; feature: LiveQuizRoomFeatureKey; enabled: boolean; revision: number; at: string }
  | { type: "participant.requested_feature"; roomId: string; sequence: number; requestId: string; feature: LiveQuizRoomFeatureKey; at: string }
  | { type: "participant.request_resolved"; roomId: string; sequence: number; requestId: string; status: "approved" | "denied"; at: string }
  | { type: "chat.message.created"; roomId: string; sequence: number; message: LiveQuizChatMessage; at: string }
  | { type: "question.added" | "question.updated" | "question.removed"; roomId: string; sequence: number; revision: number; questionId: string; at: string }
  | { type: "room.settings.updated" | "room.feature.updated"; roomId: string; sequence: number; revision: number; at: string }
  | { type: "participant.feature_requested"; roomId: string; sequence: number; requestId: string; feature: LiveQuizFeatureName; at: string }
  | { type: "chat.message.created"; roomId: string; sequence: number; messageId: string; at: string }
  | { type: "room.paused" | "room.resumed" | "room.finished" | "room.cancelled"; roomId: string; sequence: number; at: string };

export interface Quiz {
  id: string;
  title: string;
  description: string;
  type: 'quiz' | 'survey';
  surveyType?: 'research' | 'form' | 'poll'; // Poll uses survey responses, question-level branching, and live option tallies.
  questions: Question[];
  canGoBack?: boolean;
  showScore?: boolean;
  category?: {
    show?: boolean; // Admin setting to display category above question headers
    inPerformance?: boolean;
  };
  askDetails?: Details[];
  allowlistMessage?: string;
  timer?: {
    hasTimer?: boolean | string | number;
    timerUnit?: 'seconds' | 'minutes' | 'hours'; // Unit for hasTimer value
  };
  randomizeOptions?: boolean;
  randomizeQuestions?: boolean;
  allowRetry?: boolean;
  enforceSecurity?: boolean;
  endScreen: {
    title: string;
    message: string;
    showPerformance?: boolean;
    enableConfetti?: boolean; // Pro: show confetti on completion
    confettiType?: 'standard' | 'fireworks' | 'stars' | 'ribbons'; // Confetti style
    completionIcon?: 'check' | 'diamond' | 'badge' | 'trophy'; // Icon shown in end screen
    textAlign?: 'left' | 'center' | 'right'; // End screen text alignment
  };
  correctOption?: boolean;
  correctOptionDes?: 'in-question' | 'in-result';
  createdAt: number;
  responses?: QuizTakerResponse[];
  responsesTotalCount?: number;
  responsesSubmittedCount?: number;
  responsesActiveCount?: number;
  responsesAttemptsUnavailable?: boolean;
  responsesPollResults?: Array<{ questionId: string; text: string; category: string; totalVotes: number; options: Array<{ label: string; votes: number }> }>;
  responsesPollTruncated?: boolean;
  responsesNextOffset?: number | null;
  responsesNextCursor?: string | null;
  responsesLoadingMore?: boolean;
  allowEarlySubmit?: boolean;
  expires_at?: string; // ISO date
  expiryHistory?: string[]; // Previous expiry values (max 3 changes allowed)
  isExpiryLocked?: boolean; // Locked after 3 expiry changes
  quizScroll?: boolean;
  quizLayout?: string;
  branding?: {
    image?: string;
    opacity?: number;
    shadeColor?: string;
    blur?: number;
    icon?: string;
  };
  userId?: string;
  isCustom?: boolean;
  customUrl?: string;
  responsesPublicId?: string;
  info?: string; // Setter-provided assessment information shown before questions and at the top while answering
  showRealtimeScore?: boolean; // Pro: show live score badge during quiz
  liveRoomSettings?: QuizLiveRoomSettings;
  nextButtonText?: string; // Pro: custom Next button label
  prevButtonText?: string; // Pro: custom Previous button label
  allowPass?: boolean; // Allow takers to pass/skip questions without answering
  calculateAllBranches?: boolean; // Include unvisited branch questions in the denominator
  fromPremium?: boolean;
  isTemplate?: boolean;
  isPrivate?: boolean;
  privateKey?: string;
  privateKeyHash?: string;
  allowedParticipantUsernames?: string[];
  accessGranted?: boolean;
}

export type LiveQuizRoomFeatureKey =
  | "leaderboard"
  | "chat"
  | "reactions"
  | "audio"
  | "participantRequests";

export interface LiveQuizRoomFeatureSettings {
  leaderboard: boolean;
  chat: boolean;
  reactions: boolean;
  audio: boolean;
  participantRequests: boolean;
}

/** Host-only settings and moderation controls. Never send this object to participants. */
export interface LiveQuizRoomHostSnapshot {
  room: LiveQuizRoomSnapshot;
  settings: QuizLiveRoomSettings;
  features: LiveQuizRoomFeatureSettings;
  pendingRequests: LiveQuizParticipantRequest[];
}

/** Participant-safe room view; no host-only settings, answer keys or pending moderation details. */
export interface LiveQuizRoomParticipantSnapshot {
  room: LiveQuizRoomSnapshot;
  currentQuestion: LiveQuizRoomQuestionView | null;
  features: Pick<LiveQuizRoomFeatureSettings, "leaderboard" | "chat" | "reactions" | "audio">;
}

/** A participant can request a capability; only the host can approve or deny it. */
export interface LiveQuizParticipantRequest {
  id: string;
  participantId: string;
  feature: LiveQuizRoomFeatureKey;
  status: "pending" | "approved" | "denied" | "withdrawn";
  createdAt: string;
  resolvedAt?: string | null;
}

/** Future chat contract. Chat remains disabled until a separately secured transport is installed. */
export interface LiveQuizChatSettings {
  enabled: boolean;
  audience: "participants" | "everyone";
  slowModeSeconds: number;
  maxMessageLength: number;
}

export interface LiveQuizChatMessage {
  id: string;
  roomId: string;
  participantId: string;
  displayName: string;
  text: string;
  createdAt: string;
}

export interface LiveQuizChatPort {
  send(message: { roomId: string; text: string; idempotencyKey: string }): Promise<LiveQuizChatMessage>;
  subscribe(
    roomId: string,
    listener: (message: LiveQuizChatMessage) => void,
  ): () => void;
}
