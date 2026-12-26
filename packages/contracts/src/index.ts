import type { PlatformId } from "../../core/src/capabilities";
import type { UserPreferences } from "../../core/src/preferences";

export type DialogResult =
  | { action: "confirm" }
  | { action: "cancel" }
  | { action: "submit"; value: string };

export interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  placeholder?: string;
  initialValue?: string;
}

export interface InteractionPort {
  alert(options: Omit<DialogOptions, "cancelLabel" | "placeholder" | "initialValue">): Promise<void>;
  confirm(options: DialogOptions): Promise<boolean>;
  prompt(options: DialogOptions): Promise<string | null>;
  toast(message: string, options?: { durationMs?: number; tone?: "info" | "success" | "warning" | "error" }): void;
}

export type FeedbackKind = "success" | "warning" | "error" | "notification";
export type HapticPattern = number | readonly number[];

export interface FeedbackPort {
  /** Call from a trusted user gesture to unlock browser audio where required. */
  unlock?(): Promise<void> | void;
  play?(kind: FeedbackKind): Promise<void> | void;
  vibrate?(pattern?: HapticPattern): Promise<void> | void;
}

export interface PreferencesPort {
  load(): Promise<UserPreferences>;
  save(preferences: UserPreferences): Promise<void>;
  reset(): Promise<UserPreferences>;
}

export interface PlatformServices {
  platform: PlatformId;
  interactions: InteractionPort;
  feedback: FeedbackPort;
  preferences: PreferencesPort;
}
export * from "./files";
export * from "./quiz";
