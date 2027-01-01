import { PRO_APPEARANCE, type ProInterfaceStyle, type ProNavigationStyle, type ProEffectStyle } from "../../config/src/index.js";

export type { ProInterfaceStyle, ProNavigationStyle, ProEffectStyle };

export type ThemePreference = "system" | "dark" | "light";
export type DensityPreference = "system" | "compact" | "comfortable";
export type MotionPreference = "system" | "reduced" | "full";
export interface UserPreferences {
  version: 1;
  appearance: {
    theme: ThemePreference;
    density: DensityPreference;
    motion: MotionPreference;
    transparency: "system" | "reduced" | "full";
    proStyle: ProInterfaceStyle;
    navigationStyle: ProNavigationStyle;
    effectStyle: ProEffectStyle;
    backgroundImageDataUrl: string | null;
  };
  feedback: {
    soundEnabled: boolean;
    hapticsEnabled: boolean;
  };
  privacy: {
    preferLocalProcessing: boolean;
    usageAnalytics: boolean;
  };
}

export const DEFAULT_PREFERENCES: Readonly<UserPreferences> = {
  version: 1,
  appearance: { theme: "system", density: "system", motion: "system", transparency: "system", proStyle: PRO_APPEARANCE.defaultStyle as ProInterfaceStyle, navigationStyle: "standard", effectStyle: "none", backgroundImageDataUrl: null },
  feedback: { soundEnabled: false, hapticsEnabled: true },
  privacy: { preferLocalProcessing: true, usageAnalytics: false },
};

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && allowed.includes(value as T) ? value as T : fallback;
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function defaultPreferences(): UserPreferences {
  return {
    version: 1,
    appearance: { ...DEFAULT_PREFERENCES.appearance },
    feedback: { ...DEFAULT_PREFERENCES.feedback },
    privacy: { ...DEFAULT_PREFERENCES.privacy },
  };
}

/** Safely normalizes persisted or imported settings; unknown fields are ignored. */
export function normalizePreferences(input: unknown): UserPreferences {
  if (!input || typeof input !== "object" || Array.isArray(input)) return defaultPreferences();

  const value = input as Record<string, unknown>;
  const appearance = value.appearance && typeof value.appearance === "object" ? value.appearance as Record<string, unknown> : {};
  const feedback = value.feedback && typeof value.feedback === "object" ? value.feedback as Record<string, unknown> : {};
  const privacy = value.privacy && typeof value.privacy === "object" ? value.privacy as Record<string, unknown> : {};
  const legacyCompactStyle = appearance.proStyle === "compact";
  const savedDensity = legacyCompactStyle && (appearance.density === undefined || appearance.density === "system")
    ? "compact"
    : appearance.density;
  const legacyProStyleAliases: Readonly<Record<string, ProInterfaceStyle>> = {
    violet: "classic",
    cyan: "blue",
    amber: "orange",
    compact: "classic",
  };
  const savedProStyle = typeof appearance.proStyle === "string"
    ? legacyProStyleAliases[appearance.proStyle] ?? appearance.proStyle
    : appearance.proStyle;

  return {
    version: 1,
    appearance: {
      theme: oneOf(appearance.theme, ["system", "dark", "light"], DEFAULT_PREFERENCES.appearance.theme),
      density: oneOf(savedDensity, ["system", "compact", "comfortable"], legacyCompactStyle ? "compact" : DEFAULT_PREFERENCES.appearance.density),
      motion: oneOf(appearance.motion, ["system", "reduced", "full"], DEFAULT_PREFERENCES.appearance.motion),
      transparency: oneOf(appearance.transparency, ["system", "reduced", "full"], DEFAULT_PREFERENCES.appearance.transparency),
      proStyle: oneOf(
        savedProStyle,
        PRO_APPEARANCE.styles.map((style) => style.id as ProInterfaceStyle),
        DEFAULT_PREFERENCES.appearance.proStyle,
      ),
      navigationStyle: oneOf(
        appearance.navigationStyle,
        PRO_APPEARANCE.navigationStyles.map((style) => style.id as ProNavigationStyle),
        DEFAULT_PREFERENCES.appearance.navigationStyle,
      ),
      effectStyle: oneOf(
        appearance.effectStyle,
        PRO_APPEARANCE.effectStyles.map((style) => style.id as ProEffectStyle),
        DEFAULT_PREFERENCES.appearance.effectStyle,
      ),
      backgroundImageDataUrl:
        typeof appearance.backgroundImageDataUrl === "string" &&
        appearance.backgroundImageDataUrl.startsWith("data:image/webp;base64,") &&
        appearance.backgroundImageDataUrl.length <= 700_000
          ? appearance.backgroundImageDataUrl
          : null,
    },
    feedback: {
      soundEnabled: booleanOr(feedback.soundEnabled, DEFAULT_PREFERENCES.feedback.soundEnabled),
      hapticsEnabled: booleanOr(feedback.hapticsEnabled, DEFAULT_PREFERENCES.feedback.hapticsEnabled),
    },
    privacy: {
      preferLocalProcessing: booleanOr(privacy.preferLocalProcessing, DEFAULT_PREFERENCES.privacy.preferLocalProcessing),
      usageAnalytics: booleanOr(privacy.usageAnalytics, DEFAULT_PREFERENCES.privacy.usageAnalytics),
    },
  };
}
