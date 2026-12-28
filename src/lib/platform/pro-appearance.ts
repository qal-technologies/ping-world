import { PRO_APPEARANCE } from "@ping-world/config";
import type { UserPreferences } from "@ping-world/core";

type ProAppearanceStyle = (typeof PRO_APPEARANCE.styles)[number];

/** Choose readable foreground text for a configured accent colour. */
function getAccentForeground(color: string): string {
  const normalized = color.startsWith("#") ? color.slice(1) : color;
  if (!/^(?:[\da-fA-F]{3}|[\da-fA-F]{6})$/.test(normalized)) return "#FFFFFF";
  const hex = normalized.length === 3
    ? normalized.split("").map((part) => part + part).join("")
    : normalized;
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance > 0.42 ? "#10121B" : "#FFFFFF";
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
  return {
    "--pw-primary": style.primary,
    "--pw-primary-foreground": getAccentForeground(style.primary),
    "--pw-logo-filter": style.logoFilter,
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
    "--pw-light-bg": "color-mix(in srgb, " + style.background + " 92%, white)",
    "--pw-glass": "color-mix(in srgb, " + style.surface + " 78%, transparent)",
    "--pw-gradient-brand": "linear-gradient(135deg, " + style.primary + ", " + style.secondary + ")",
    "--pw-gradient-cta": "linear-gradient(135deg, color-mix(in srgb, " + style.primary + " 85%, white), color-mix(in srgb, " + style.secondary + " 85%, white))",
    "--pw-gradient-foreground": style.id === "black" ? "#FFFFFF" : "#080B12",
  };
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
  root.dataset.pwProDensity = selectedStyle.density;
  root.dataset.pwProLayout = selectedStyle.layout;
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
