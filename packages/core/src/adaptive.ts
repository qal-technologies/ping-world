import type { RuntimeCapabilities } from "./capabilities.js";

export type AdaptiveDensity = "compact" | "comfortable" | "expanded";
export type NavigationPattern = "bottom-tabs" | "navigation-rail" | "sidebar";

export interface ViewportProfile {
  width: number;
  height: number;
  safeArea?: { top: number; right: number; bottom: number; left: number };
  textScale?: number;
}

export interface AdaptiveLayout {
  density: AdaptiveDensity;
  navigation: NavigationPattern;
  columns: 1 | 2 | 3;
  showSecondaryPanels: boolean;
  useCompactControls: boolean;
  orientation: "portrait" | "landscape";
}

/**
 * Produces layout guidance from the actual viewport and runtime input capabilities.
 * The renderer still owns the UI; this function only returns a deterministic layout profile.
 */
export function resolveAdaptiveLayout(
  viewport: ViewportProfile,
  runtime: RuntimeCapabilities,
): AdaptiveLayout {
  const width = Math.max(0, viewport.width);
  const height = Math.max(0, viewport.height);
  const shortestSide = Math.min(width, height);
  const touchFirst = runtime.input.has("touch") && !runtime.input.has("pointer");

  const compact = width < 720 || (touchFirst && shortestSide < 600);
  const medium = !compact && (width < 1120 || (touchFirst && height < 720));
  const density: AdaptiveDensity = compact
    ? "compact"
    : medium
      ? "comfortable"
      : "expanded";

  return {
    density,
    navigation: compact
      ? "bottom-tabs"
      : medium
        ? "navigation-rail"
        : "sidebar",
    columns: width < 390 ? 1 : width < 900 ? 2 : 3,
    showSecondaryPanels: !compact && width >= 900,
    useCompactControls: compact || (viewport.textScale ?? 1) > 1.2,
    orientation: width >= height ? "landscape" : "portrait",
  };
}
