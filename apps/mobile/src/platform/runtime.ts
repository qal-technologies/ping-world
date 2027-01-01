import { AccessibilityInfo } from "react-native";
import { createRuntimeCapabilities } from "../../../../packages/core/src/runtime";
import type { RuntimeCapabilities } from "../../../../packages/core/src/capabilities";

/** Reads native accessibility preferences without requesting device permissions. */
export async function detectMobileRuntime(): Promise<RuntimeCapabilities> {
  let reducedMotion = false;
  try {
    reducedMotion = await AccessibilityInfo.isReduceMotionEnabled();
  } catch {
    // Keep a conservative, usable default when the platform query is unavailable.
  }

  return createRuntimeCapabilities({
    platform: "mobile",
    available: ["haptics", "audio.playback", "file.read", "file.write", "file.stream", "persistent-storage"],
    input: ["touch"],
    reducedMotion,
    memoryClass: "standard",
  });
}
