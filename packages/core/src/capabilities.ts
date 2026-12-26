export type PlatformId = "web" | "desktop" | "mobile";

export type Capability =
  | "file.read"
  | "file.write"
  | "file.stream"
  | "media.image"
  | "media.audio"
  | "audio.playback"
  | "media.video"
  | "worker"
  | "background"
  | "network"
  | "persistent-storage"
  | "camera"
  | "microphone"
  | "gpu"
  | "clipboard"
  | "notifications"
  | "haptics"
  | "secure-crypto";

export interface RuntimeCapabilities {
  platform: PlatformId;
  available: ReadonlySet<Capability>;
  reducedMotion: boolean;
  reducedTransparency: boolean;
  memoryClass: "constrained" | "standard" | "high";
  input: ReadonlySet<"touch" | "pointer" | "keyboard" | "pen">;
}

export interface CapabilityRequirement {
  allOf?: readonly Capability[];
  anyOf?: readonly Capability[];
  noneOf?: readonly Capability[];
}

export interface CapabilityMatch {
  supported: boolean;
  missing: readonly Capability[];
  forbidden: readonly Capability[];
}

/** Resolve capabilities by feature, never by user-agent sniffing. */
export function matchCapabilities(
  runtime: RuntimeCapabilities,
  requirement: CapabilityRequirement = {},
): CapabilityMatch {
  const missing = (requirement.allOf ?? []).filter((item) => !runtime.available.has(item));
  const anyOf = requirement.anyOf ?? [];
  const missingAny = anyOf.length > 0 && !anyOf.some((item) => runtime.available.has(item));
  const forbidden = (requirement.noneOf ?? []).filter((item) => runtime.available.has(item));

  return {
    supported: missing.length === 0 && !missingAny && forbidden.length === 0,
    missing: missingAny ? [...missing, ...anyOf] : missing,
    forbidden,
  };
}

export interface ImplementationCandidate<T> {
  id: string;
  priority: number;
  requirement?: CapabilityRequirement;
  implementation: T;
}

export function resolveImplementation<T>(
  runtime: RuntimeCapabilities,
  candidates: readonly ImplementationCandidate<T>[],
): ImplementationCandidate<T> | null {
  return [...candidates]
    .filter((candidate) => matchCapabilities(runtime, candidate.requirement).supported)
    .sort((a, b) => b.priority - a.priority)[0] ?? null;
}
