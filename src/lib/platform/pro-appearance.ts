import { PRO_APPEARANCE } from "@ping-world/config";
import type { UserPreferences } from "@ping-world/core";

type ProAppearanceStyle = (typeof PRO_APPEARANCE.styles)[number];

/**
 * Resolve a saved Worldscape to a valid palette, falling back to the configured
 * default when a preference is stale or the Pro appearance is not enabled.
 */
export function resolveProAppearanceStyle(
  styleId: string | undefined,
  enabled: boolean,
): ProAppearanceStyle {
  const defaultStyle =
    PRO_APPEARANCE.styles.find(
      (style) => style.id === PRO_APPEARANCE.defaultStyle,
    ) ?? PRO_APPEARANCE.styles[0];

  if (!enabled) return defaultStyle;

  return (
    PRO_APPEARANCE.styles.find((style) => style.id === styleId) ??
    defaultStyle
  );
}

/**
 * Convert a Worldscape into the complete semantic Ping World token palette.
 * Keep this mapping explicit: configuration fields must never become arbitrary
 * CSS property names.
 */
export function getProAppearanceTokens(
  style: ProAppearanceStyle,
): Readonly<Record<string, string>> {
  return {
    "--pw-primary": style.primary,\n    "--pw-primary-foreground": getAccentForeground(style.primary),
    "--pw-secondary": style.secondary,\n    "--pw-secondary-foreground": getAccentForeground(style.secondary),
    "--pw-bg": style.background,
    "--pw-surface": style.surface,
    "--pw-surface-elevated": style.surfaceElevated,
    "--pw-surface-muted": style.surfaceMuted,
    "--pw-muted": style.muted,
    "--pw-text": style.text,
    "--pw-border": style.border,
    "--pw-accent": style.accent,
    "--pw-accent-soft": style.accentSoft,
    "--pw-sidebar": style.sidebar,
    "--pw-success": style.success,
    "--pw-warning": style.warning,
    "--pw-danger": style.danger,
    "--pw-cyan": style.cyan,\n    "--pw-light-bg": `color-mix(in srgb, ${style.background} 92%, white)`,
    "--pw-glass": `color-mix(in srgb, ${style.surface} 78%, transparent)`,
  };
}

/** Apply the shared Pro appearance model to the web document root. */
export function applyProAppearanceToDocument(
  preferences: UserPreferences,
  enabled: boolean,
): void {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  const selectedStyle = resolveProAppearanceStyle(
    preferences.appearance.proStyle,
    enabled,
  );

  for (const [property, value] of Object.entries(
    getProAppearanceTokens(selectedStyle),
  )) {
    root.style.setProperty(property, value);
  }

  root.dataset.pwProStyle = enabled ? selectedStyle.id : "classic";
  root.dataset.pwProDensity = selectedStyle.density;
  root.dataset.pwProLayout = selectedStyle.layout;
  root.dataset.pwProNavigation = enabled
    ? preferences.appearance.navigationStyle
    : "standard";
  root.dataset.pwProEffects = enabled
    ? preferences.appearance.effectStyle
    : "none";

  const background = enabled
    ? preferences.appearance.backgroundImageDataUrl
    : null;

  if (
    background?.startsWith("data:image/webp;base64,") &&
    background.length <= 700_000
  ) {
    root.style.setProperty(
      "--pw-pro-background-image",
      `url("${background}")`,
    );
    root.dataset.pwProBackground = "custom";
  } else {
    root.style.removeProperty("--pw-pro-background-image");
    delete root.dataset.pwProBackground;
  }
}
