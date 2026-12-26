import { BILLING } from "@ping-world/config";
import type { UserPreferences } from "@ping-world/core";

/** Apply the shared Pro appearance model to the web document root. */
export function applyProAppearanceToDocument(
  preferences: UserPreferences,
  enabled: boolean,
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const defaultStyle = BILLING.proExperience.styles.find(
    (style) => style.id === BILLING.proExperience.defaultStyle,
  ) ?? BILLING.proExperience.styles[0];
  const selectedStyle = enabled
    ? BILLING.proExperience.styles.find(
        (style) => style.id === preferences.appearance.proStyle,
      ) ?? defaultStyle
    : defaultStyle;

  root.style.setProperty("--pw-primary", selectedStyle.primary);
  root.style.setProperty("--pw-secondary", selectedStyle.secondary);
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
  if (background?.startsWith("data:image/webp;base64,") && background.length <= 700_000) {
    root.style.setProperty("--pw-pro-background-image", `url("${background}")`);
    root.dataset.pwProBackground = "custom";
  } else {
    root.style.removeProperty("--pw-pro-background-image");
    delete root.dataset.pwProBackground;
  }
}
