/** Brand tokens shared by web, desktop and mobile renderers. */
export const brand = {
  color: {
    primary: "#985cff",
    secondary: "#2255fd",
    background: "#020311",
    surface: "#030612",
    muted: "#8b92b8",
    success: "#22c985",
    warning: "#ffb347",
    danger: "#ff5c7a",
    text: "#f8f9ff",
    cyan: "#22d4fd",
  },
  typography: {
    display: "Syne",
    body: "Space Grotesk",
    mono: "JetBrains Mono",
  },
  radius: {
    control: 10,
    card: 16,
    pill: 999,
  },
  motion: {
    fast: 120,
    normal: 200,
    slow: 320,
  },
} as const;

export type BrandTokens = typeof brand;
