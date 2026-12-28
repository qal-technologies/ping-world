/**
 * Framework-independent color parsing, accessible contrast and mutable theme
 * state for Ping World web, desktop and mobile renderers.
 */
export interface RgbaColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}
export const colorRoles = [
  "primary", "secondary", "background", "surface", "surfaceElevated",
  "surfaceMuted", "text", "muted", "border", "accent", "accentSoft",
  "sidebar", "success", "warning", "danger", "cyan",
] as const;
export type ColorRole = (typeof colorRoles)[number];
export type PwColorTokens = Readonly<Record<ColorRole, string>>;
export interface PwGradient {
  readonly angle: number;
  readonly stops: readonly string[];
}
export interface PwColorPalette {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly colors: PwColorTokens;
  readonly gradient: PwGradient;
}
export interface AccessibleForeground {
  readonly color: string;
  readonly contrastRatio: number;
  readonly meetsMinimum: boolean;
}
export interface PwColorSnapshot {
  readonly paletteId: string;
  readonly name: string;
  readonly colors: PwColorTokens;
  readonly gradient: PwGradient;
}
export interface PwColorStore {
  getSnapshot(): PwColorSnapshot;
  getCssVariables(): Readonly<Record<string, string>>;
  subscribe(listener: (snapshot: PwColorSnapshot) => void): () => void;
  setPalette(paletteId: string): void;
  setColor(role: ColorRole, value: string): void;
  setGradient(gradient: PwGradient): void;
  reset(): void;
}

const palettes: Readonly<Record<string, PwColorPalette>> = Object.freeze({
  classic: {
    id:"classic",name:"Classic",description:"Ping World's signature violet, blue and cyan palette.",
    colors:{
      primary:"#985CFF",secondary:"#2255FD",background:"#020311",surface:"#030612",
      surfaceElevated:"#0B1024",surfaceMuted:"#1A1F40",text:"#F8F9FF",muted:"#8B92B8",
      border:"rgba(92,111,255,0.16)",accent:"#311A3F",accentSoft:"rgba(152,92,255,0.14)",
      sidebar:"#0D0F22",success:"#22C985",warning:"#FFB347",danger:"#FF5C7A",cyan:"#22D4FD"
    },
    gradient:{angle:135,stops:["#985CFF","#2255FD","#22D4FD"]}
  },
  pink: {
    id:"pink",name:"Pink",description:"A vivid rose and magenta accent palette with dark plum surfaces.",
    colors:{
      primary:"#F472B6",secondary:"#DB2777",background:"#120812",surface:"#1C0D1B",
      surfaceElevated:"#2A1328",surfaceMuted:"#3B1B37",text:"#FFF5FB",muted:"#C5A0B7",
      border:"rgba(244,114,182,0.2)",accent:"#542044",accentSoft:"rgba(244,114,182,0.15)",
      sidebar:"#180B18",success:"#34D399",warning:"#FBBF24",danger:"#FB7185",cyan:"#DB2777"
    },
    gradient:{angle:135,stops:["#F472B6","#DB2777","#8B5CF6"]}
  },
  green: {
    id:"green",name:"Green",description:"A clear emerald and mint palette over deep forest surfaces.",
    colors:{
      primary:"#34D399",secondary:"#059669",background:"#04120D",surface:"#081C14",
      surfaceElevated:"#10291E",surfaceMuted:"#183B2B",text:"#F1FFF7",muted:"#9ABBA8",
      border:"rgba(52,211,153,0.2)",accent:"#174A35",accentSoft:"rgba(52,211,153,0.15)",
      sidebar:"#06170F",success:"#34D399",warning:"#FBBF24",danger:"#FB7185",cyan:"#059669"
    },
    gradient:{angle:135,stops:["#34D399","#059669","#22D3EE"]}
  },
  red: {
    id:"red",name:"Red",description:"Clear red and coral with dark garnet surfaces.",
    colors:{
      primary:"#EF4444",secondary:"#F87171",background:"#15070B",surface:"#210B12",
      surfaceElevated:"#30111B",surfaceMuted:"#451827",text:"#FFF5F6",muted:"#C9A0AA",
      border:"rgba(239,68,68,0.2)",accent:"#5A1B1B",accentSoft:"rgba(239,68,68,0.15)",
      sidebar:"#1B0910",success:"#34D399",warning:"#FBBF24",danger:"#EF4444",cyan:"#F87171"
    },
    gradient:{angle:135,stops:["#EF4444","#F87171","#B91C1C"]}
  },
  blue: {
    id:"blue",name:"Blue",description:"A confident sky-blue and cobalt palette over deep navy surfaces.",
    colors:{
      primary:"#60A5FA",secondary:"#3B82F6",background:"#060D1A",surface:"#0B1728",
      surfaceElevated:"#12243B",surfaceMuted:"#1B3450",text:"#F3F8FF",muted:"#9CB1CA",
      border:"rgba(96,165,250,0.2)",accent:"#173B63",accentSoft:"rgba(96,165,250,0.15)",
      sidebar:"#081322",success:"#34D399",warning:"#FBBF24",danger:"#FB7185",cyan:"#3B82F6"
    },
    gradient:{angle:135,stops:["#60A5FA","#3B82F6","#22D3EE"]}
  },
  orange: {
    id:"orange",name:"Orange",description:"A warm orange and amber palette with dark bronze surfaces.",
    colors:{
      primary:"#FB923C",secondary:"#D97706",background:"#150B04",surface:"#211307",
      surfaceElevated:"#301C0B",surfaceMuted:"#452710",text:"#FFF8EF",muted:"#C7A98C",
      border:"rgba(251,146,60,0.2)",accent:"#573014",accentSoft:"rgba(251,146,60,0.15)",
      sidebar:"#1B0F05",success:"#4ADE80",warning:"#FBBF24",danger:"#FB7185",cyan:"#D97706"
    },
    gradient:{angle:135,stops:["#FB923C","#D97706","#FBBF24"]}
  },
  white: {
    id:"white",name:"White",description:"A crisp high-contrast white and silver palette on midnight surfaces.",
    colors:{
      primary:"#FFFFFF",secondary:"#CBD5E1",background:"#080B12",surface:"#111722",
      surfaceElevated:"#1A2330",surfaceMuted:"#263344",text:"#FFFFFF",muted:"#AEB9C8",
      border:"rgba(226,232,240,0.2)",accent:"#344155",accentSoft:"rgba(226,232,240,0.14)",
      sidebar:"#0D121B",success:"#34D399",warning:"#FBBF24",danger:"#FB7185",cyan:"#CBD5E1"
    },
    gradient:{angle:135,stops:["#FFFFFF","#CBD5E1","#64748B"]}
  },
  black: {
    id:"black",name:"Paper",description:"A bright workspace with clean white surfaces and ink-black accents.",
    colors:{
      primary:"#111827",secondary:"#374151",background:"#F8FAFC",surface:"#FFFFFF",
      surfaceElevated:"#FFFFFF",surfaceMuted:"#E2E8F0",text:"#111827",muted:"#475569",
      border:"rgba(15,23,42,0.18)",accent:"#E2E8F0",accentSoft:"rgba(15,23,42,0.08)",
      sidebar:"#F1F5F9",success:"#047857",warning:"#B45309",danger:"#BE123C",cyan:"#374151"
    },
    gradient:{angle:135,stops:["#111827","#374151","#64748B"]}
  }
});

export const pwColorPalettes: readonly PwColorPalette[] = Object.freeze(
  Object.values(palettes).map(palette => freezePalette(palette))
);

export function getPwColorPalette(paletteId: string): PwColorPalette | null {
  return palettes[paletteId] ? freezePalette(palettes[paletteId]!) : null;
}


/**
 * Extract a compact, deterministic palette from RGBA pixel data.
 * Transparent pixels are ignored; dominant colours are followed by the
 * most visually distinct remaining colours to avoid near-duplicate swatches.
 */
export function extractColorPaletteFromRgba(
  data: ArrayLike<number>,
  maxColors = 5,
): string[] {
  if (!data || !Number.isSafeInteger(data.length) || data.length % 4 !== 0) {
    throw new TypeError("RGBA pixel data must contain complete four-channel pixels.");
  }
  if (!Number.isInteger(maxColors) || maxColors < 1 || maxColors > 12) {
    throw new RangeError("Palette size must be between 1 and 12 colours.");
  }

  const buckets = new Map<number, { r: number; g: number; b: number; count: number }>();
  for (let index = 0; index < data.length; index += 4) {
    const alpha = Number(data[index + 3]);
    if (!Number.isFinite(alpha) || alpha < 64) continue;
    const r = clamp(Math.round(Number(data[index])), 0, 255);
    const g = clamp(Math.round(Number(data[index + 1])), 0, 255);
    const b = clamp(Math.round(Number(data[index + 2])), 0, 255);
    if (![r, g, b].every(Number.isFinite)) continue;

    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.count += 1;
    } else {
      buckets.set(key, { r, g, b, count: 1 });
    }
  }

  const candidates = [...buckets.values()]
    .map((bucket) => ({
      r: Math.round(bucket.r / bucket.count),
      g: Math.round(bucket.g / bucket.count),
      b: Math.round(bucket.b / bucket.count),
      count: bucket.count,
    }))
    .sort((a, b) => b.count - a.count);

  if (!candidates.length) return [];
  const selected = [candidates[0]!];
  const maxFrequency = candidates[0]!.count;
  const remaining = candidates.slice(1);

  while (selected.length < maxColors && remaining.length) {
    let bestIndex = 0;
    let bestScore = -1;
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index]!;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const chosen of selected) {
        const redMean = (candidate.r + chosen.r) / 2;
        const redDelta = candidate.r - chosen.r;
        const greenDelta = candidate.g - chosen.g;
        const blueDelta = candidate.b - chosen.b;
        const redWeight = 2 + redMean / 256;
        const blueWeight = 2 + (255 - redMean) / 256;
        const distance = Math.sqrt(
          redWeight * redDelta * redDelta
          + 4 * greenDelta * greenDelta
          + blueWeight * blueDelta * blueDelta,
        );
        nearestDistance = Math.min(nearestDistance, distance);
      }
      const frequencyWeight = 0.8 + 0.2 * (candidate.count / maxFrequency);
      const score = nearestDistance * frequencyWeight;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    }
    selected.push(remaining.splice(bestIndex, 1)[0]!);
  }

  return selected.map(({ r, g, b }) =>
    "#" + [r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase(),
  );
}

export function parseColor(input: string): RgbaColor {
  if (typeof input !== "string" || input.length > 128) {
    throw new TypeError("Color must be a supported CSS color string.");
  }
  const value = input.trim();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  if (hex) {
    const raw = hex[1]!;
    const expanded = raw.length <= 4 ? [...raw].map(char => char + char).join("") : raw;
    const hasAlpha = expanded.length === 8;
    return Object.freeze({
      r:parseInt(expanded.slice(0,2),16),g:parseInt(expanded.slice(2,4),16),
      b:parseInt(expanded.slice(4,6),16),a:hasAlpha ? parseInt(expanded.slice(6,8),16)/255 : 1
    });
  }
  const rgb = /^rgba?\(\s*([+-]?(?:\d+\.?\d*|\.\d+)%?)\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)%?)\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)%?)(?:\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)%?))?\s*\)$/i.exec(value);
  if (rgb) {
    const channels = rgb.slice(1,4).map(part => parseCssChannel(part!));
    return Object.freeze({r:channels[0]!,g:channels[1]!,b:channels[2]!,a:rgb[4] === undefined ? 1 : parseAlpha(rgb[4])});
  }
  const hsl = /^hsla?\(\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))%\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))%(?:\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)%?))?\s*\)$/i.exec(value);
  if (hsl) {
    const hue = ((Number(hsl[1]) % 360) + 360) % 360;
    const saturation = clamp(Number(hsl[2])/100,0,1);
    const lightness = clamp(Number(hsl[3])/100,0,1);
    const chroma = (1-Math.abs(2*lightness-1))*saturation;
    const section = hue/60;
    const x = chroma*(1-Math.abs(section%2-1));
    const [red,green,blue] =
      section < 1 ? [chroma,x,0] : section < 2 ? [x,chroma,0] :
      section < 3 ? [0,chroma,x] : section < 4 ? [0,x,chroma] :
      section < 5 ? [x,0,chroma] : [chroma,0,x];
    const m = lightness-chroma/2;
    return Object.freeze({
      r:Math.round((red!+m)*255),g:Math.round((green!+m)*255),b:Math.round((blue!+m)*255),
      a:hsl[4] === undefined ? 1 : parseAlpha(hsl[4])
    });
  }
  throw new TypeError("Unsupported color format. Use hex, rgb(a) or hsl(a).");
}

export function normalizeColor(input: string): string {
  const color = parseColor(input);
  if (color.a >= 1) {
    return "#" + [color.r,color.g,color.b].map(value => Math.round(value).toString(16).padStart(2,"0")).join("").toUpperCase();
  }
  return "rgba(" + Math.round(color.r) + ", " + Math.round(color.g) + ", " + Math.round(color.b) + ", " + Number(color.a.toFixed(4)) + ")";
}

export function compositeColor(foreground: string, background: string): RgbaColor {
  const front = parseColor(foreground);
  const back = parseColor(background);
  const alpha = front.a + back.a*(1-front.a);
  if (alpha <= 0) return Object.freeze({r:0,g:0,b:0,a:0});
  return Object.freeze({
    r:(front.r*front.a+back.r*back.a*(1-front.a))/alpha,
    g:(front.g*front.a+back.g*back.a*(1-front.a))/alpha,
    b:(front.b*front.a+back.b*back.a*(1-front.a))/alpha,
    a:alpha
  });
}

export function getRelativeLuminance(input: string): number {
  const color = parseColor(input);
  const channels = [color.r,color.g,color.b].map(channel => {
    const value = channel/255;
    return value <= 0.04045 ? value/12.92 : ((value+0.055)/1.055)**2.4;
  });
  return 0.2126*channels[0]!+0.7152*channels[1]!+0.0722*channels[2]!;
}

export function getContrastRatio(foreground: string, background: string): number {
  const base = compositeColor(background,"#FFFFFF");
  const visible = compositeColor(foreground,"rgb("+base.r+", "+base.g+", "+base.b+")");
  const first = getRelativeLuminance("rgb("+visible.r+", "+visible.g+", "+visible.b+")");
  const second = getRelativeLuminance("rgb("+base.r+", "+base.g+", "+base.b+")");
  return Number(((Math.max(first,second)+0.05)/(Math.min(first,second)+0.05)).toFixed(4));
}

export function getAccessibleForeground(
  background: string,
  candidates: readonly string[] = ["#FFFFFF","#000000"],
  minimumRatio = 4.5
): AccessibleForeground {
  if (!Array.isArray(candidates) || candidates.length === 0) throw new TypeError("At least one foreground candidate is required.");
  if (!Number.isFinite(minimumRatio) || minimumRatio < 1 || minimumRatio > 21) throw new RangeError("Minimum contrast ratio must be between 1 and 21.");
  const evaluated = candidates.map(color => ({color:normalizeColor(color),contrastRatio:getContrastRatio(color,background)})).sort((a,b)=>b.contrastRatio-a.contrastRatio);
  const best = evaluated[0]!;
  return Object.freeze({...best,meetsMinimum:best.contrastRatio>=minimumRatio});
}

export function createPwColorStore(initialPalette = "classic"): PwColorStore {
  const initial = palettes[initialPalette];
  if (!initial) throw new TypeError("Unknown Ping World color palette: " + initialPalette);
  const defaultPaletteId = initialPalette;
  let snapshot = createSnapshot(initial);
  const listeners = new Set<(value: PwColorSnapshot) => void>();
  const publish = (next: PwColorSnapshot) => {
    snapshot = next;
    for (const listener of [...listeners]) {
      try { listener(snapshot); } catch { /* One consumer cannot block other theme listeners. */ }
    }
  };
  return {
    getSnapshot:() => snapshot,
    getCssVariables:() => cssVariables(snapshot),
    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("Color store listener must be a function.");
      listeners.add(listener);
      let active = true;
      return () => { if (active) { active = false; listeners.delete(listener); } };
    },
    setPalette(paletteId) {
      const palette = palettes[paletteId];
      if (!palette) throw new TypeError("Unknown Ping World color palette: " + paletteId);
      publish(createSnapshot(palette));
    },
    setColor(role,value) {
      if (!(colorRoles as readonly string[]).includes(role)) throw new TypeError("Unknown semantic color role.");
      const color = normalizeColor(value);
      publish(createSnapshot({...snapshot,colors:{...snapshot.colors,[role]:color}}));
    },
    setGradient(gradient) { publish(createSnapshot({...snapshot,gradient})); },
    reset() { publish(createSnapshot(palettes[defaultPaletteId]!)); }
  };
}

function cssVariables(snapshot: PwColorSnapshot): Readonly<Record<string,string>> {
  const colors = snapshot.colors;
  const primaryRgb = parseColor(colors.primary);
  return Object.freeze({
    "--pw-primary":colors.primary,"--pw-secondary":colors.secondary,"--pw-bg":colors.background,
    "--pw-primary-rgb":[primaryRgb.r,primaryRgb.g,primaryRgb.b].map(Math.round).join(", "),
    "--pw-surface":colors.surface,"--pw-surface-elevated":colors.surfaceElevated,
    "--pw-surface-muted":colors.surfaceMuted,"--pw-text":colors.text,"--pw-muted":colors.muted,
    "--pw-border":colors.border,"--pw-accent":colors.accent,"--pw-accent-soft":colors.accentSoft,
    "--pw-sidebar":colors.sidebar,"--pw-success":colors.success,"--pw-warning":colors.warning,
    "--pw-danger":colors.danger,"--pw-cyan":colors.cyan,
    "--pw-success-foreground":getAccessibleForeground(colors.success).color,
    "--pw-warning-foreground":getAccessibleForeground(colors.warning).color,
    "--pw-danger-foreground":getAccessibleForeground(colors.danger).color,
    "--pw-cyan-foreground":getAccessibleForeground(colors.cyan).color,
    "--pw-primary-foreground":getAccessibleForeground(colors.primary).color,
    "--pw-secondary-foreground":getAccessibleForeground(colors.secondary).color,
    "--pw-accent-foreground":getAccessibleForeground(colors.accent).color,
    "--pw-gradient-brand":"linear-gradient("+snapshot.gradient.angle+"deg, "+snapshot.gradient.stops.join(", ")+")",
    "--pw-gradient-cta":snapshot.paletteId === "black"
      ? "linear-gradient(135deg, color-mix(in srgb, "+colors.primary+" 82%, black), color-mix(in srgb, "+colors.secondary+" 82%, black))"
      : "linear-gradient(135deg, color-mix(in srgb, "+colors.primary+" 85%, white), color-mix(in srgb, "+colors.secondary+" 85%, white))",
    "--pw-gradient-foreground":snapshot.paletteId === "black" ? "#FFFFFF" : "#080B12"
  });
}

function createSnapshot(palette: PwColorPalette | (Partial<PwColorPalette> & {colors: PwColorTokens})): PwColorSnapshot {
  const id = palette.id ?? "custom";
  const name = palette.name ?? "Custom";
  const colors = Object.freeze({...palette.colors});
  const gradient = normalizeGradient(palette.gradient ?? {angle:135,stops:[colors.primary,colors.secondary]});
  return Object.freeze({paletteId:id,name,colors,gradient});
}

function normalizeGradient(value: PwGradient): PwGradient {
  if (!value || !Number.isFinite(value.angle) || value.angle < 0 || value.angle > 360 ||
      !Array.isArray(value.stops) || value.stops.length < 2 || value.stops.length > 8) {
    throw new TypeError("Gradient requires an angle from 0 to 360 and between 2 and 8 color stops.");
  }
  return Object.freeze({angle:value.angle,stops:Object.freeze(value.stops.map(normalizeColor))});
}

function freezePalette(palette: PwColorPalette): PwColorPalette {
  return Object.freeze({...palette,colors:Object.freeze({...palette.colors}),gradient:normalizeGradient(palette.gradient)});
}
function parseCssChannel(value: string): number {
  const percent = value.endsWith("%");
  const number = Number(percent ? value.slice(0,-1) : value);
  if (!Number.isFinite(number)) throw new TypeError("Invalid RGB channel.");
  return clamp(percent ? number*2.55 : number,0,255);
}
function parseAlpha(value: string): number {
  const percent = value.endsWith("%");
  const number = Number(percent ? value.slice(0,-1) : value);
  if (!Number.isFinite(number)) throw new TypeError("Invalid alpha channel.");
  return clamp(percent ? number/100 : number,0,1);
}
function clamp(value: number,min: number,max: number): number { return Math.min(max,Math.max(min,value)); }
