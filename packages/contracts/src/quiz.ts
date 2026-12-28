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
export type LiveQuizRoomFeatureKey = "leaderboard" | "chat" | "reactions" | "audio" | "participantRequests";
export type LiveQuizRequestableFeature = "leaderboard" | "chat" | "reactions" | "audio";
export type LiveQuizFeatureName = LiveQuizRoomFeatureKey;
export type LiveQuizFeatureRequestStatus = "pending" | "approved" | "denied" | "withdrawn";

export interface LiveQuizRoomFeatureSettings {
  leaderboard: boolean;
  chat: boolean;
  reactions: boolean;
  /** Reserved for a future WebRTC/SFU transport. */
  audio: boolean;
  participantRequests: boolean;
}
export type LiveQuizRoomFeatureFlags = LiveQuizRoomFeatureSettings;

export interface LiveQuizChatSettings {
  enabled: boolean;
  audience: "participants" | "everyone";
  slowModeSeconds: number;
  maxMessageLength: number;
}

export interface LiveQuizRoomHostControls {
  liveEditingEnabled: boolean;
  questionAdditionEnabled: boolean;
  questionRemovalEnabled: boolean;
  settingsEditingEnabled: boolean;
  participantFeatureRequestsEnabled: boolean;
}

export interface QuizLiveRoomSettings {
  enabled: boolean;
  mode: "hosted" | "timed_reveal";
  questionDurationSeconds?: number | null;
  revealAnswerAfterTimeout: boolean;
  showExplanationAfterReveal?: boolean;
  purpose?: LiveQuizRoomPurpose;
  revealPolicy?: LiveQuizRevealPolicy;
  advancePolicy?: LiveQuizAdvancePolicy;
  revealDelaySeconds?: number;
  leaderboardVisibility?: LiveQuizLeaderboardVisibility;
  allowReactions?: boolean;
  rankBySpeedOnTie?: boolean;
  /** Host-controlled optional capabilities; chat/audio remain disabled by default. */
  features?: Partial<LiveQuizRoomFeatureSettings>;
  /** Future chat configuration; no chat transport is implied by this setting. */
  chatSettings?: LiveQuizChatSettings;
  hostControls?: Partial<LiveQuizRoomHostControls>;
}

export type LiveQuizRoomStatus = "waiting" | "running" | "paused" | "finished" | "cancelled";

export interface LiveQuizRoomSnapshot {
  id: string;
  status: LiveQuizRoomStatus;
  currentQuestionIndex: number;
  questionStartedAt: string | null;
  questionEndsAt: string | null;
  answerRevealedAt: string | null;
  sequence: number;
  contentRevision: number;
  settingsRevision: number;
  participantCount: number;
  currentQuestionId?: string | null;
  updatedAt: string;
  features: LiveQuizRoomFeatureSettings;
}

/** Participant-safe question projection; answer keys are withheld until reveal. */
export interface LiveQuizRoomQuestionView {
  id: string;
  /** Monotonic revision of this question snapshot. */
  revision: number;
  type: QuestionType;
  text: string;
  required?: boolean;
  imageUrl?: string;
  category?: string;
  options: Array<{ id: string; text: string; uploadUrl?: string; uploadType?: "image" | "video" | "audio" }>;
}

export interface LiveQuizAnswerReveal {
  questionId: string;
  questionRevision: number;
  correctAnswer: unknown;
  explanation?: string;
}

/** Request to create a room from a quiz already owned by the authenticated host. */
export interface LiveQuizRoomCreateRequest {
  sourceQuizId: string;
  title?: string;
  settings?: Partial<QuizLiveRoomSettings>;
}

/** Join code is exchanged server-side; never use it as a Realtime channel topic. */
export interface LiveQuizRoomJoinRequest {
  joinCode: string;
  displayName?: string;
}

/** Participant identity is derived from the authenticated room membership, not this body. */
export interface LiveQuizAnswerSubmitRequest {
  questionId: string;
  answer: unknown;
  idempotencyKey: string;
}

export interface LiveQuizAnswerSeenRequest {
  questionId: string;
}

export interface LiveQuizHostParticipantSummary {
  participantId: string;
  displayName: string;
  status: "active" | "left" | "removed";
  score: number;
  scorePossible: number;
  answeredCount: number;
  totalQuestions: number;
}

export interface LiveQuizHostSnapshot {
  room: LiveQuizRoomSnapshot;
  settings: QuizLiveRoomSettings;
  /** Host-only question content including answer and evaluation keys. */
  questions: Question[];
  participants: LiveQuizHostParticipantSummary[];
  featureRequests: LiveQuizParticipantRequest[];
  capabilities: LiveQuizHostCapabilities;
}

export interface LiveQuizLeaderboardEntry {
  participantId: string;
  displayName: string;
  rank: number;
  position: number;
  tiePosition: number;
  tieCount: number;
  score: number;
  scorePossible: number;
  accuracyPercent: number;
  answeredCount: number;
  totalQuestions: number;
  groupKey?: string | number | null;
}

export interface LiveQuizParticipantSnapshot {
  room: LiveQuizRoomSnapshot;
  /** Only the current visible question; never includes answer keys or branch logic. */
  currentQuestion: LiveQuizRoomQuestionView | null;
  /** Null until the authoritative reveal transition. */
  answerReveal: LiveQuizAnswerReveal | null;
  ownAnswerSubmitted: boolean;
  ownAnswerSeen: boolean;
  capabilities: LiveQuizParticipantCapabilities;
  leaderboard?: LiveQuizLeaderboardEntry[];
}

export interface LiveQuizRoomJoinResult {
  snapshot: LiveQuizParticipantSnapshot;
  /** Opaque participant membership identifier; never grants access by itself. */
  participantId: string;
}

export interface LiveQuizRoomCreationResult {
  room: LiveQuizRoomSnapshot;
  /** Bearer-style invite code returned only to the host at creation. */
  joinCode: string;
}

export interface LiveQuizRoomContentRevision {
  revision: number;
  questionId: string;
  changedAt: string;
  /** Full question version is host/server-only; never broadcast answer keys. */
  question: Question;
  impactPolicy: "reopen" | "regrade" | "preserve_existing_answers";
}

export type LiveQuizRoomEditOperation =
  | { type: "question.add"; question: Question }
  | {
      type: "question.update";
      question: Question;
      expectedQuestionRevision: number;
      impactPolicy: "reopen" | "regrade" | "preserve_existing_answers";
    }
  | { type: "question.remove"; questionId: string; expectedQuestionRevision: number }
  | { type: "settings.update"; patch: Partial<QuizLiveRoomSettings> }
  | { type: "feature.set"; feature: LiveQuizRoomFeatureKey; enabled: boolean };

/** Host-only command; the API must authenticate the host and enforce revisions atomically. */
export interface LiveQuizRoomEditCommand {
  expectedRevision: number;
  /** Required for settings and feature changes; independent from question content revisions. */
  expectedSettingsRevision?: number;
  idempotencyKey: string;
  operation: LiveQuizRoomEditOperation;
}

export interface LiveQuizParticipantRequest {
  id: string;
  participantId: string;
  feature: LiveQuizRequestableFeature;
  status: LiveQuizFeatureRequestStatus;
  createdAt: string;
  resolvedAt?: string | null;
}
export type LiveQuizParticipantFeatureRequest = LiveQuizParticipantRequest;

export interface LiveQuizHostCapabilities {
  editQuestions: true;
  addQuestions: true;
  removeQuestions: true;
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

export interface LiveQuizRoomEventEnvelope {
  roomId: string;
  sequence: number;
  at: string;
}

export type LiveQuizRoomEvent =
  | (LiveQuizRoomEventEnvelope & { type: "room.started" })
  | (LiveQuizRoomEventEnvelope & { type: "participant.joined"; participantId: string })
  | (LiveQuizRoomEventEnvelope & { type: "question.started"; questionId: string; questionIndex: number; endsAt: string | null })
  | (LiveQuizRoomEventEnvelope & { type: "participant.answered"; participantId: string; questionId: string })
  | (LiveQuizRoomEventEnvelope & { type: "participant.seen"; participantId: string; questionId: string })
  | (LiveQuizRoomEventEnvelope & { type: "answer.revealed"; questionId: string; questionRevision: number })
  | (LiveQuizRoomEventEnvelope & { type: "reaction.created"; participantId: string; targetParticipantId?: string; reaction: LiveQuizReactionKind })
  | (LiveQuizRoomEventEnvelope & { type: "leaderboard.changed" })
  | (LiveQuizRoomEventEnvelope & { type: "question.added" | "question.updated" | "question.removed"; questionId: string; revision: number; impactPolicy?: "reopen" | "regrade" | "preserve_existing_answers" })
  | (LiveQuizRoomEventEnvelope & { type: "settings.updated"; revision: number; changedKeys: string[] })
  | (LiveQuizRoomEventEnvelope & { type: "feature.updated"; feature: LiveQuizRoomFeatureKey; enabled: boolean; revision: number })
  | (LiveQuizRoomEventEnvelope & { type: "participant.requested_feature"; requestId: string; participantId: string; feature: LiveQuizRequestableFeature })
  | (LiveQuizRoomEventEnvelope & { type: "participant.request_resolved"; requestId: string; status: "approved" | "denied" })
  | (LiveQuizRoomEventEnvelope & { type: "chat.message.created"; messageId: string })
  | (LiveQuizRoomEventEnvelope & { type: "chat.message.moderated"; messageId: string; status: "visible" | "hidden" | "deleted" })
  | (LiveQuizRoomEventEnvelope & { type: "room.paused" | "room.resumed" | "room.finished" | "room.cancelled" });

export interface Quiz {
  id: string;
  title: string;
  description: string;
  type: 'quiz' | 'survey';
  surveyType?: 'research' | 'form' | 'poll'; // Poll uses survey responses, question-level branching, and live option tallies.
  questions: Question[];
  /** Stable display order for question groups; question IDs remain canonical. */
  questionGroupOrder?: string[];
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
  /** Owner-selected public taker palette; enforced against the owner's server-verified Pro tier. */
  publicAppearance?: string;
}

/** Host-only room state; never serialize this object to participant clients. */
export interface LiveQuizHostSnapshot {
  room: LiveQuizRoomSnapshot;
  settings: QuizLiveRoomSettings;
  features: LiveQuizRoomFeatureSettings;
  pendingRequests: LiveQuizParticipantRequest[];
  /** Features with an installed backend/transport; host toggles cannot enable others. */
  availableFeatures: LiveQuizRoomFeatureKey[];
}

/** Participant-safe snapshot omits host controls, answer keys and moderation queues. */
export interface LiveQuizRoomParticipantSnapshot {
  room: LiveQuizRoomSnapshot;
  currentQuestion: LiveQuizRoomQuestionView | null;
  features: Pick<LiveQuizRoomFeatureSettings, "leaderboard" | "chat" | "reactions" | "audio">;
}

export interface LiveQuizChatMessage {
  id: string;
  roomId: string;
  participantId: string;
  displayName: string;
  text: string;
  createdAt: string;
  status: "visible" | "pending" | "removed";
  replyToMessageId?: string;
}

/** Future chat transport; it must use its own authenticated and moderated channel. */
export interface LiveQuizChatPort {
  send(message: { roomId: string; text: string; idempotencyKey: string }): Promise<LiveQuizChatMessage>;
  subscribe(roomId: string, listener: (message: LiveQuizChatMessage) => void): () => void;
}

export type LiveQuizRoomHostCommand = LiveQuizRoomEditCommand;

export type LiveQuizRoomParticipantAction =
  | { type: "answer.submit"; questionId: string; answer: unknown; idempotencyKey: string }
  | { type: "answer.seen"; questionId: string; idempotencyKey: string }
  | { type: "feature.request"; feature: LiveQuizRequestableFeature; idempotencyKey: string }
  | { type: "reaction.send"; reaction: LiveQuizReactionKind; targetParticipantId?: string; idempotencyKey: string }
  | { type: "chat.send"; text: string; idempotencyKey: string };
