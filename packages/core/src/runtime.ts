import type { Capability, PlatformId, RuntimeCapabilities } from "./capabilities.js";

export interface RuntimeCapabilitySnapshot {
  platform: PlatformId;
  available?: Iterable<Capability>;
  reducedMotion?: boolean;
  reducedTransparency?: boolean;
  memoryClass?: RuntimeCapabilities["memoryClass"];
  input?: Iterable<"touch" | "pointer" | "keyboard" | "pen">;
}

/** Builds an immutable-by-contract capability snapshot from platform feature detection. */
export function createRuntimeCapabilities(snapshot: RuntimeCapabilitySnapshot): RuntimeCapabilities {
  return {
    platform: snapshot.platform,
    available: new Set(snapshot.available ?? []),
    reducedMotion: snapshot.reducedMotion ?? false,
    reducedTransparency: snapshot.reducedTransparency ?? false,
    memoryClass: snapshot.memoryClass ?? "standard",
    input: new Set(snapshot.input ?? []),
  };
}
