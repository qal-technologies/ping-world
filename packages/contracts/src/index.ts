import type { PlatformId } from "../../core/src/capabilities";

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

export interface FeedbackPort {
  play?(kind: "success" | "warning" | "error" | "notification"): Promise<void> | void;
  vibrate?(pattern?: number | readonly number[]): Promise<void> | void;
}

export interface PlatformServices {
  platform: PlatformId;
  interactions: InteractionPort;
  feedback: FeedbackPort;
}
export * from "./files";
