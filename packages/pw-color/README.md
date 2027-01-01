# @ping-world/pw-color

Framework-independent semantic color and theme-state utilities for Ping World.

## Features

- Strict parsing and normalization for hex, RGB/RGBA and HSL/HSLA colors.
- WCAG contrast-ratio calculation and accessible foreground selection.
- Deterministic dominant-and-diverse palette extraction from RGBA pixels, with transparent-pixel handling and no browser dependencies.
- Eight built-in palettes: Classic, Pink, Green, Red, Blue, Orange, White and Paper.
- An isolated mutable theme store with immutable snapshots, subscriptions, palette switching, individual semantic color overrides and gradients.
- CSS-variable projection for web renderers, including accessible foreground tokens for primary, secondary, accent and semantic colours, plus profile-aware CTA gradients and RGB channel tokens for effects. Native renderers can consume the same typed snapshot without importing browser APIs.

## Usage

~~~ts
import { createPwColorStore, getContrastRatio } from "@ping-world/pw-color";

const colors = createPwColorStore("classic");
const unsubscribe = colors.subscribe(snapshot => {
  // Apply the snapshot through your platform's own theme adapter.
});

colors.setPalette("pink");
colors.setColor("primary", "#EC4899");
colors.setGradient({ angle: 135, stops: ["#EC4899", "#9333EA"] });

const cssVariables = colors.getCssVariables();
const contrast = getContrastRatio("#FFFFFF", "#111827");

unsubscribe();
~~~

The store is instance-based. It has no process-wide singleton, browser globals, storage writes, React dependency or implicit persistence. The host application owns preference persistence and applies the returned variables/snapshot through its platform adapter.

Color parsing rejects unsupported CSS syntax rather than guessing. Contrast calculations composite translucent colors over a white canvas; use opaque or pre-composited values when the actual surface differs.
