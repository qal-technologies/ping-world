import type { ToolDefinition } from "./index";

/** Curated relationships and search vocabulary shared by every platform. */
export const toolDiscoveryMetadata: Readonly<Record<string, {
  keywords: readonly string[];
  relatedToolIds: readonly string[];
}>> = {
  quiz: { keywords: ["quiz", "assessment", "learning", "questions", "scoring", "tournament"], relatedToolIds: ["games", "chat-editor", "composer"] },
  composer: { keywords: ["writing", "social", "captions", "posts", "email", "proofreading"], relatedToolIds: ["email-user", "chat-editor", "autocorrect-user"] },
  anonlink: { keywords: ["anonymous", "messages", "inbox", "feedback", "communication"], relatedToolIds: ["chat-editor", "alerts-user"] },
  "text-editor": { keywords: ["writing", "documents", "notes", "editing", "proofreading"], relatedToolIds: ["word-counter", "autocorrect-user", "email-user"] },
  media: { keywords: ["image", "video", "editing", "audio", "design", "conversion"], relatedToolIds: ["audio-user", "styling-user", "pdf-tools"] },
  countries: { keywords: ["geography", "country", "currency", "region", "network"], relatedToolIds: ["calculator", "ip-locator", "qr-code"] },
  shortener: { keywords: ["url", "links", "sharing", "qr", "network"], relatedToolIds: ["qr-code", "ip-locator"] },
  "qr-code": { keywords: ["qr", "links", "url", "wifi", "contact", "sharing"], relatedToolIds: ["shortener", "countries"] },
  "color-palette": { keywords: ["color", "design", "branding", "css", "visual"], relatedToolIds: ["styling-user", "media"] },
  "password-gen": { keywords: ["password", "security", "random", "credentials", "encryption"], relatedToolIds: ["encryption", "alerts-user"] },
  "word-counter": { keywords: ["writing", "words", "characters", "reading", "proofreading"], relatedToolIds: ["text-editor", "autocorrect-user", "email-user"] },
  games: { keywords: ["tournament", "league", "standings", "quiz", "scoring"], relatedToolIds: ["quiz", "calculator"] },
  "ip-locator": { keywords: ["ip", "network", "location", "country", "links"], relatedToolIds: ["countries", "shortener"] },
  calculator: { keywords: ["math", "finance", "currency", "numbers", "statistics"], relatedToolIds: ["countries", "games"] },
  encryption: { keywords: ["cryptography", "privacy", "security", "password", "data"], relatedToolIds: ["password-gen"] },
  "pdf-tools": { keywords: ["pdf", "documents", "word", "files", "conversion", "editing"], relatedToolIds: ["text-editor", "media", "email-user"] },
  "autocorrect-user": { keywords: ["writing", "spelling", "grammar", "proofreading", "text"], relatedToolIds: ["word-counter", "text-editor", "composer"] },
  "audio-user": { keywords: ["audio", "sound", "music", "waveform", "editing", "media"], relatedToolIds: ["media", "styling-user"] },
  "alerts-user": { keywords: ["notifications", "feedback", "dialogs", "sound", "haptics"], relatedToolIds: ["anonlink", "password-gen"] },
  "email-user": { keywords: ["email", "html", "templates", "writing", "documents"], relatedToolIds: ["composer", "text-editor"] },
  "styling-user": { keywords: ["css", "design", "colors", "visual", "interface"], relatedToolIds: ["color-palette", "media"] },
  "chat-editor": { keywords: ["chat", "social", "messages", "mockup", "posts"], relatedToolIds: ["composer", "anonlink", "quiz"] },
};

export function withToolDiscoveryMetadata<T extends ToolDefinition>(tool: T) {
  return { ...tool, ...toolDiscoveryMetadata[tool.id] };
}
