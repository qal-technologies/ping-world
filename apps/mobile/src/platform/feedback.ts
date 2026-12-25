import { createAudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import type { FeedbackPort } from "../../../../packages/contracts/src";
import type { UserPreferences } from "../../../../packages/core/src/preferences";

const FEEDBACK_FILE = "ping-world-feedback-v1.wav";
const FEEDBACK_WAV_BASE64 = "UklGRtQEAABXQVZFZm10IBAAAAABAAEAgD4AAIA+AAABAAgAZGF0YbAEAACAgICAgIGBgYGBgYCAgH9+fX18fHx9fn+AgYKEhYaGhoaFhIKAf317eXh3d3d4enx/gYSHiYuMjIuKiIWCf3t4dXNycXJzdnl9gYWJjY+RkpGPjIiEgHt2cm9sbGxucnZ7gIWLj5OVlZWTj4uGgHt2cW5ra2ttcHV6f4SJjpKUlZWTkIyHgX13cm9sa2tsb3N4foOIjZGUlZWUkY2Ig355dG9sa2tsb3J3fYGHjJCTlZWUko6JhH96dXBta2trbnF2e4CFi4+TlZaVk4+LhYB7dnFua2trbXB1en+EiY6SlJWVk5CMh4F9d3JvbGtrbG90eX6DiI2RlJWVlJGNiIN+eHNvbGtrbG9yd32Bh4yQk5WVlJKOiYR/enVwbWtra25xdnuAhouPk5WVlZOPi4WAe3Zxbmtra21wdXqAhIqOkpSVlZOQjIeBfHdybmxra21wdHl+g4iNkZSVlZSRjYiCfnhzb2xra2tsb3N4foOIjZGUlZWUkY2Jg355dHBta2tsbnJ3fIGGjJCTlZWUko6KhIB6dXFta2trbnF2e4CFio+SlZWVk4+LhoB8dnJubGtrbXB0en+EiY6SlJWVk5CMh4J9d3NvbGtrbG9zeH6CiI2RlJWVlJGNiIN+eXRwbWtrbG5yd3yBh4yQk5WVlJKOioSAenVwbWtra25xdnuAhYuPk5WVlZOPi4aAe3Zxbmtra21wdXp/hImOkpSVlZOQjIeBfXdyb2xra2xvc3h+g4iNkZSVlZSRjYiDfnl0b2xra2xvcnd9gYeMkJOVlZSSjomEf3p1cG1ra2tucXZ7gIWLj5OVlpWTj4uFgHt2cW5sa2xucXV6gISJjZCTlJORjouGgX14dHFvbm5wcnZ6f4KHio6QkZGPjYqGgn96d3RycXFydHd6foGFiIuNjo6Ni4mGgoB8eXd1dHN0dnh7foCDhoiKi4uLiYiFgoB+e3l3dnZ3eHl7foCChIaHiIiIh4aEgoB/fXt6eXl5ent8foCBgoSFhYaGhYSDgoCAf319fHx8fH1+f4CAgYKCg4ODg4KBgYCAgH9/f35/f39/gICAgICAgICAgICAgIA=";

type MobileAudioPlayer = ReturnType<typeof createAudioPlayer>;
let audioPlayer: MobileAudioPlayer | null = null;
let audioPlayerPromise: Promise<MobileAudioPlayer | null> | null = null;

async function getAudioPlayer(): Promise<MobileAudioPlayer | null> {
  if (audioPlayer) return audioPlayer;
  if (!audioPlayerPromise) {
    audioPlayerPromise = (async () => {
      try {
        const file = new File(Paths.cache, FEEDBACK_FILE);
        if (!file.exists) {
          file.create();
          await file.write(FEEDBACK_WAV_BASE64, { encoding: "base64" });
        }
        const player = createAudioPlayer(file.uri, { updateInterval: 1000 });
        player.volume = 0.16;
        audioPlayer = player;
        return player;
      } catch {
        audioPlayerPromise = null;
        return null;
      }
    })();
  }
  return audioPlayerPromise;
}

/** One cached native player is reused for short feedback cues to avoid per-action allocations. */
export function createMobileFeedbackPort(getPreferences: () => UserPreferences): FeedbackPort {
  return {
    async play(_kind) {
      if (!getPreferences().feedback.soundEnabled) return;
      const player = await getAudioPlayer();
      if (!player) return;
      try {
        await player.seekTo(0);
        player.play();
      } catch {
        // Feedback is best-effort and must never interrupt the primary action.
      }
    },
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

/** Releases the one shared native audio player when the app root is disposed. */
export function releaseMobileFeedback(): void {
  audioPlayer?.release();
  audioPlayer = null;
  audioPlayerPromise = null;
}
