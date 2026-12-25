/** Brand and interface tokens shared by web, desktop and mobile renderers. */
export const brand = {
  color: {
    primary: "#985cff",
    secondary: "#2255fd",
    background: "#020311",
    surface: "#030612",
    surfaceRaised: "#080d25",
    muted: "#8b92b8",
    success: "#22c985",
    warning: "#ffb347",
    danger: "#ff5c7a",
    text: "#f8f9ff",
    cyan: "#22d4fd",
    border: "rgba(143,151,255,0.14)",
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
