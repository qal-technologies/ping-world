import { PRO_APPEARANCE } from "@ping-world/config";
import type { UserPreferences } from "@ping-world/core";
import { getAccessibleForeground, parseColor } from "@ping-world/pw-color";

type ProAppearanceStyle = (typeof PRO_APPEARANCE.styles)[number];

/** Choose WCAG-readable foreground text for a configured accent colour. */
function getAccentForeground(color: string): string {
  return getAccessibleForeground(color).color;
}

/**
 * Resolve a saved Worldscape to a valid palette, falling back to the configured
 * default when a preference is stale or the Pro appearance is not enabled.
 */
export function resolveProAppearanceStyle(styleId: string | undefined, enabled: boolean): ProAppearanceStyle {
  const defaultStyle = PRO_APPEARANCE.styles.find((style) => style.id === PRO_APPEARANCE.defaultStyle) ?? PRO_APPEARANCE.styles[0];
  if (!enabled) return defaultStyle;
  const legacyAliases: Readonly<Record<string, string>> = {
    violet: "classic",
    cyan: "blue",
    amber: "orange",
    compact: "classic",
  };
  const resolvedId = styleId ? (legacyAliases[styleId] ?? styleId) : undefined;
  return PRO_APPEARANCE.styles.find((style) => style.id === resolvedId) ?? defaultStyle;
}

/** Convert a Worldscape into the complete semantic Ping World token palette. */
export function getProAppearanceTokens(style: ProAppearanceStyle): Readonly<Record<string, string>> {
  const primaryRgb = parseColor(style.primary);
  return {
    "--pw-primary": style.primary,
    "--pw-primary-rgb": [primaryRgb.r, primaryRgb.g, primaryRgb.b].map(Math.round).join(", "),
    "--pw-primary-foreground": getAccentForeground(style.primary),
    "--pw-logo-filter": style.logoFilter,
    "--pw-logo-primary": "logoPrimary" in style && typeof style.logoPrimary === "string" ? style.logoPrimary : style.primary,
    "--pw-logo-secondary": "logoSecondary" in style && typeof style.logoSecondary === "string" ? style.logoSecondary : style.secondary,
    "--pw-logo-overlay-opacity": "logoOpacity" in style && typeof style.logoOpacity === "string" ? style.logoOpacity : "0.94",
    "--pw-gradient-brand": "linear-gradient(135deg, " + style.primary + ", " + style.secondary + ")",
    "--pw-gradient-cta": style.id === "black"
      ? "linear-gradient(135deg, color-mix(in srgb, " + style.primary + " 82%, black), color-mix(in srgb, " + style.secondary + " 82%, black))"
      : "linear-gradient(135deg, color-mix(in srgb, " + style.primary + " 85%, white), color-mix(in srgb, " + style.secondary + " 85%, white))",
    "--pw-gradient-foreground": style.id === "black" ? "#FFFFFF" : "#080B12",
    "--pw-secondary": style.secondary,
    "--pw-secondary-foreground": getAccentForeground(style.secondary),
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
    "--pw-cyan": style.cyan,
    "--pw-success-foreground": getAccentForeground(style.success),
    "--pw-warning-foreground": getAccentForeground(style.warning),
    "--pw-danger-foreground": getAccentForeground(style.danger),
    "--pw-cyan-foreground": getAccentForeground(style.cyan),
    "--pw-light-bg": "color-mix(in srgb, " + style.background + " 92%, white)",
    "--pw-glass": "color-mix(in srgb, " + style.surface + " 78%, transparent)",
  };
}

/**
 * Apply an owner-authorized palette to a public quiz taker without consulting
 * the visitor's account preferences. Pass null to restore the standard palette.
 */
export function applyPublicAppearanceStyle(styleId: string | null | undefined): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const selectedStyle = styleId
    ? PRO_APPEARANCE.styles.find((style) => style.id === styleId)
    : undefined;
  const style = selectedStyle ?? PRO_APPEARANCE.styles.find(
    (item) => item.id === PRO_APPEARANCE.defaultStyle,
  ) ?? PRO_APPEARANCE.styles[0];

  for (const [property, value] of Object.entries(getProAppearanceTokens(style))) {
    root.style.setProperty(property, value);
  }
  root.dataset.pwProStyle = style.id;
  root.dataset.pwProDensity = style.density;
  root.dataset.pwProLayout = style.layout;
  root.dataset.pwProNavigation = "standard";
  root.dataset.pwProEffects = "none";
  root.dataset.pwPublicAppearance = selectedStyle ? selectedStyle.id : "default";
  root.style.removeProperty("--pw-pro-background-image");
  delete root.dataset.pwProBackground;
}

/** Apply the shared Pro appearance model to the web document root. */
export function applyProAppearanceToDocument(preferences: UserPreferences, enabled: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const selectedStyle = resolveProAppearanceStyle(preferences.appearance.proStyle, enabled);

  for (const [property, value] of Object.entries(getProAppearanceTokens(selectedStyle))) {
    root.style.setProperty(property, value);
  }

  root.dataset.pwProStyle = enabled ? selectedStyle.id : "classic";
  const selectedDensity = enabled && preferences.appearance.density !== "system"
    ? preferences.appearance.density
    : selectedStyle.density;
  root.dataset.pwProDensity = selectedDensity;
  root.dataset.pwProLayout = selectedDensity === "compact" ? "compact" : selectedStyle.layout;
  root.dataset.pwProNavigation = enabled ? preferences.appearance.navigationStyle : "standard";
  root.dataset.pwProEffects = enabled ? preferences.appearance.effectStyle : "none";

  const background = enabled ? preferences.appearance.backgroundImageDataUrl : null;
  if (background?.startsWith("data:image/webp;base64,") && background.length <= 700_000) {
    root.style.setProperty("--pw-pro-background-image", "url(\"" + background + "\")");
    root.dataset.pwProBackground = "custom";
  } else {
    root.style.removeProperty("--pw-pro-background-image");
    delete root.dataset.pwProBackground;
  }
}
