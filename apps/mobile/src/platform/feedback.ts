import { Vibration } from "react-native";
import type { FeedbackPort } from "../../../../packages/contracts/src";
import type { UserPreferences } from "../../../../packages/core/src/preferences";

/** Native haptics adapter. Unsupported or disabled haptics safely degrade to no-op. */
export function createMobileFeedbackPort(getPreferences: () => UserPreferences): FeedbackPort {
  return {
    vibrate(pattern) {
      if (!getPreferences().feedback.hapticsEnabled) return;
      try {
        if (pattern === undefined) Vibration.vibrate(12);
        else if (typeof pattern === "number") Vibration.vibrate(pattern);
        else Vibration.vibrate([...pattern]);
      } catch {
        // Device haptics are optional and must never interrupt a user task.
      }
    },
  };
}
