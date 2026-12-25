import { createRuntimeCapabilities } from "../../../../packages/core/src/runtime";
import type { RuntimeCapabilities } from "../../../../packages/core/src/capabilities";
import { detectBrowserRuntime } from "@ping-world/platform-web";

/** Merges browser feature detection with capabilities provided by the Tauri native adapters. */
export function detectDesktopRuntime(): RuntimeCapabilities {
  const browser = detectBrowserRuntime("desktop");
  return createRuntimeCapabilities({
    ...browser,
    platform: "desktop",
    available: [...browser.available, "file.read", "file.write", "file.stream"],
    input: [...browser.input],
  });
}
