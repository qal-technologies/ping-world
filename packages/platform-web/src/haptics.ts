/**
 * Best-effort platform haptics. Unsupported devices and denied browser
 * capabilities safely fall back to no feedback.
 */
export function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Haptics are optional and must never interrupt a user workflow.
  }
}
