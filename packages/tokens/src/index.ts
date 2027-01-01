import { getPwColorPalette } from "@ping-world/pw-color";
export {
  colorRoles,
  createPwColorStore,
  getAccessibleForeground,
  getContrastRatio,
  getPwColorPalette,
  getRelativeLuminance,
  normalizeColor,
  parseColor,
  pwColorPalettes,
} from "@ping-world/pw-color";
export type {
  AccessibleForeground,
  ColorRole,
  PwColorPalette,
  PwColorSnapshot,
  PwColorStore,
  PwColorTokens,
  PwGradient,
  RgbaColor,
} from "@ping-world/pw-color";

/** Canonical classic palette, used as the immutable default brand baseline. */
const classic = getPwColorPalette("classic");
if (!classic) throw new Error("The classic Ping World color palette is unavailable.");

/** Brand and interface tokens shared by web, desktop and mobile renderers. */
export const brand = {
  color: {
    primary: classic.colors.primary,
    secondary: classic.colors.secondary,
    background: classic.colors.background,
    surface: classic.colors.surface,
    surfaceRaised: classic.colors.surfaceElevated,
    muted: classic.colors.muted,
    success: classic.colors.success,
    warning: classic.colors.warning,
    danger: classic.colors.danger,
    text: classic.colors.text,
    cyan: classic.colors.cyan,
    border: classic.colors.border,
    overlay: "rgba(2,3,17,0.76)",
  },
  typography: {
    display: "Syne",
    body: "Space Grotesk",
    mono: "JetBrains Mono",
  },
  radius: {
    control: 10,
    card: 14,
    panel: 18,
    pill: 999,
  },
  /** Four-point spacing units; renderers may map these to native density scales. */
  spacing: {
    none: 0,
    hairline: 1,
    tight: 2,
    compact: 3,
    control: 4,
    section: 5,
    panel: 6,
    page: 8,
  },
  motion: {
    instant: 80,
    fast: 120,
    normal: 200,
    slow: 320,
  },
  elevation: {
    low: "0 2px 10px rgba(0,0,0,0.18)",
    medium: "0 8px 24px rgba(0,0,0,0.24)",
    high: "0 16px 48px rgba(0,0,0,0.32)",
  },
} as const;

export type BrandTokens = typeof brand;
