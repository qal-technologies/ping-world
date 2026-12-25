import * as Haptics from "expo-haptics";
import type { FeedbackPort } from "../../../../packages/contracts/src";
import type { UserPreferences } from "../../../../packages/core/src/preferences";

/** Native haptics adapter; respects user preference and degrades safely. */
export function createMobileFeedbackPort(getPreferences: () => UserPreferences): FeedbackPort {
  return {
    vibrate(pattern) {
      if (!getPreferences().feedback.hapticsEnabled) return;
      const action = Array.isArray(pattern)
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        : typeof pattern === "number" && pattern >= 18
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return action.catch(() => undefined);
    },
  };
}
