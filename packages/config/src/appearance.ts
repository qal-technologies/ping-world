import appearanceConfig from "../data/appearance.json" with { type: "json" };

/** Pro-only visual presets, navigation layouts and effects. */
export const PRO_APPEARANCE = appearanceConfig;
export type ProAppearanceConfig = typeof PRO_APPEARANCE;
export type ProInterfaceStyle = (typeof PRO_APPEARANCE.styles)[number]["id"];
export type ProNavigationStyle = "standard" | "pill" | "bottom" | "sidebar";
export type ProEffectStyle = "none" | "shadow" | "glow" | "glitter";
