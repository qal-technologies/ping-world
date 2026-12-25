import { recommendRelatedTools } from "../../core/src/recommendations";
import type { RecommendationOptions } from "../../core/src/recommendations";
import { toolDiscoveryMetadata } from "./discovery";

export type ToolCategory = "Engagement" | "Content" | "Media" | "Utility" | "Security";

export interface ToolDefinition {
  id: string;
  title: string;
  description: string;
  href: string;
  category: ToolCategory;
  tag: string;
  accent: string;
  icon: string;
  version: { value: string; status: "Stable" | "Beta" | "Experimental" };
  platforms: Readonly<Record<"web" | "desktop" | "mobile", "available" | "planned" | "beta" | "unavailable">>;
  keywords?: readonly string[];
  relatedToolIds?: readonly string[];
}

/** Serializable catalogue. UI frameworks map icon names to their own icon components. */
export const tools: readonly ToolDefinition[] = [
  { id: "quiz", title: "Quizzable", description: "Create interactive quizzes and export or share them.", href: "/quiz", category: "Engagement", tag: "Assessment", accent: "#18cb83", icon: "brain", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "composer", title: "Creator Hub", description: "Create and refine social posts with writing and content tools.", href: "/composer", category: "Engagement", tag: "Social Post", accent: "#0ebae1", icon: "pen-tool", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "anonlink", title: "Anonymous Link", description: "Create a link for receiving anonymous messages.", href: "/message", category: "Engagement", tag: "Anon Inbox", accent: "#7b8afb", icon: "message-circle", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "text-editor", title: "Text Editor", description: "An offline-first rich-text workspace for documents and notes.", href: "/text-editor", category: "Content", tag: "Notes & Editor", accent: "#f622fd", icon: "type", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "media", title: "Media Editor", description: "Edit, convert and optimize images and other media locally where supported.", href: "/media", category: "Media", tag: "Media Edit", accent: "#ffb347", icon: "image", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "countries", title: "Country Directory", description: "Search country flags, codes, languages, currencies and geographic data.", href: "/countries", category: "Utility", tag: "Countries", accent: "#0ea5e9", icon: "globe", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "shortener", title: "URL Shortener", description: "Shorten links and inspect link health.", href: "/tools/url-shortener", category: "Utility", tag: "Link Tool", accent: "#fe7790", icon: "link", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "qr-code", title: "QR Code Generator", description: "Generate QR codes for URLs, Wi-Fi, contacts and messages.", href: "/tools/qr-code", category: "Utility", tag: "QR Code", accent: "#adff72", icon: "qr-code", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "color-palette", title: "Color Palette", description: "Generate, inspect and extract color palettes.", href: "/tools/colors", category: "Utility", tag: "Color Tool", accent: "#ea6b89", icon: "palette", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "password-gen", title: "Password Generator", description: "Generate passwords locally with cryptographically secure random bytes and configurable character sets.", href: "/tools/password-gen", category: "Security", tag: "Security", accent: "#00ba7c", icon: "lock", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "word-counter", title: "Word Counter", description: "Analyze word and character counts, sentence structure, reading time and text complexity.", href: "/tools/word-counter", category: "Content", tag: "Text Tool", accent: "#ff8c42", icon: "file-text", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "games", title: "Tournament Table", description: "Manage tournament and league standings.", href: "/tools/games", category: "Utility", tag: "Standings", accent: "#bc1888", icon: "trophy", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "ip-locator", title: "IP Locator", description: "Inspect public IP and network information with approximate region data, not precise person-level location.", href: "/tools/ip-locator", category: "Security", tag: "Network", accent: "#ff5c7a", icon: "compass", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "calculator", title: "Multi Calculator", description: "A collection of everyday, unit and financial calculators.", href: "/tools/calculator", category: "Utility", tag: "Calculator", accent: "#1d9bf0", icon: "calculator", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "encryption", title: "Secure Encryption", description: "Encrypt and authenticate text locally with AES-256-GCM and PBKDF2-SHA-256.", href: "/tools/encryption", category: "Security", tag: "Encryption", accent: "#985cff", icon: "lock", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "pdf-tools", title: "PDF & Word Tool", description: "Create, inspect and transform supported document formats locally.", href: "/tools/pdf", category: "Utility", tag: "PDF", accent: "#ff3b30", icon: "file-text", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "autocorrect-user", title: "AutoCorrect Studio", description: "Spell-checking and text correction workspace.", href: "/tools/autocorrect", category: "Content", tag: "Autocorrect", accent: "#ffe000", icon: "type", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "audio-user", title: "Audio Synthesizer & Editor", description: "Inspect, edit and export supported audio formats.", href: "/tools/audio-editing", category: "Media", tag: "Audio Edit", accent: "#a770ff", icon: "audio-lines", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "alerts-user", title: "Alert & Toast Center", description: "Themed dialogs, notifications and platform feedback.", href: "/tools/alerting-toast", category: "Utility", tag: "Alerts", accent: "#ff0055", icon: "bell", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "email-user", title: "Modular Email Builder", description: "Compose responsive HTML email layouts.", href: "/tools/email-engine", category: "Content", tag: "Email Tool", accent: "#00f0ff", icon: "mail", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "styling-user", title: "Glassmorphism Style Decorator", description: "Generate glass and liquid-inspired interface styling tokens.", href: "/tools/styling-engine", category: "Utility", tag: "CSS Style", accent: "#ffad61", icon: "zap", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
  { id: "chat-editor", title: "Chat & Post Mimicry", description: "Create clearly labelled mockups of chat and social-post layouts.", href: "/tools/chat-editor", category: "Engagement", tag: "Social Mockup", accent: "#34d399", icon: "message-circle", version: { value: "1.0", status: "Stable" }, platforms: { web: "available", desktop: "planned", mobile: "planned" } },
] as const;

export function getToolById(id: string): ToolDefinition | undefined {
  return tools.find((tool) => tool.id === id);
}

/** Single shared recommendation entry point for every platform renderer. */
export function getRelatedTools(options: RecommendationOptions) {
  const enriched = tools.map((tool) => ({ ...tool, ...toolDiscoveryMetadata[tool.id] }));
  return recommendRelatedTools(enriched, options);
}
