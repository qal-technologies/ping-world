import type { Capability, PlatformId, RuntimeCapabilities } from "../../core/src/capabilities.js";
import { createRuntimeCapabilities } from "../../core/src/runtime.js";
import type { FeedbackPort } from "../../contracts/src/index.js";
import type { UserPreferences } from "../../core/src/preferences.js";
export { createBrowserStoragePort } from "./storage.js";
export { createBrowserPreferencesPort } from "./preferences.js";
export { createBrowserFileAccessPort } from "./files.js";
export { browserImageCodec } from "./imageCodec.js";
export { createBrowserSecurityAdapter } from "./security.js";

type BrowserWindow = Window & { webkitAudioContext?: typeof AudioContext };

const TONES = {
  success: { frequency: 660, duration: 0.09, wave: "sine" as OscillatorType },
  warning: { frequency: 440, duration: 0.12, wave: "triangle" as OscillatorType },
  error: { frequency: 220, duration: 0.16, wave: "sawtooth" as OscillatorType },
  notification: { frequency: 560, duration: 0.07, wave: "sine" as OscillatorType },
};

function safeStorageAvailable(): boolean {
  try {
    const storage = window.localStorage;
    return Boolean(storage && typeof storage.getItem === "function");
  } catch {
    return false;
  }
}

/** Detects API availability without requesting permissions or relying on user-agent strings. */
export function detectBrowserRuntime(platform: Extract<PlatformId, "web" | "desktop"> = "web"): RuntimeCapabilities {
  if (typeof window === "undefined" || typeof navigator === "undefined") return createRuntimeCapabilities({ platform });

  const available = new Set<Capability>();
  const nav = navigator as Navigator & { deviceMemory?: number; gpu?: unknown };
  const matches = (query: string) => {
    try { return window.matchMedia(query).matches; } catch { return false; }
  };

  if (typeof File !== "undefined" && typeof Blob !== "undefined") available.add("file.read");
  if (typeof window.AudioContext === "function" || typeof (window as BrowserWindow).webkitAudioContext === "function") available.add("audio.playback");
  if (typeof Blob !== "undefined" && "stream" in Blob.prototype) available.add("file.stream");
  if ("showSaveFilePicker" in window) available.add("file.write");
  if (typeof Worker !== "undefined") available.add("worker");
  if ("serviceWorker" in nav) available.add("background");
  if (typeof fetch === "function") available.add("network");
  if (safeStorageAvailable()) available.add("persistent-storage");
  if (nav.mediaDevices) {
    available.add("camera");
    available.add("microphone");
  }
  if (nav.gpu) available.add("gpu");
  if (nav.clipboard) available.add("clipboard");
  if ("Notification" in window) available.add("notifications");
  if (typeof nav.vibrate === "function") available.add("haptics");
  if (typeof crypto !== "undefined" && Boolean(crypto.subtle)) available.add("secure-crypto");

  const input = new Set<"touch" | "pointer" | "keyboard" | "pen">();
  if (nav.maxTouchPoints > 0 || matches("(pointer: coarse)")) input.add("touch");
  if (matches("(pointer: fine)")) input.add("pointer");
  if (platform === "desktop" || nav.maxTouchPoints === 0) input.add("keyboard");
  if (matches("(any-pointer: fine)") && nav.maxTouchPoints > 0) input.add("pen");

  const memory = nav.deviceMemory;
  const cores = nav.hardwareConcurrency;
  const memoryClass = (memory !== undefined && memory <= 4) || (cores !== undefined && cores <= 4)
    ? "constrained"
    : (memory !== undefined && memory >= 8 && cores !== undefined && cores >= 8) ? "high" : "standard";

  return createRuntimeCapabilities({
    platform,
    available,
    input,
    reducedMotion: matches("(prefers-reduced-motion: reduce)"),
    reducedTransparency: matches("(prefers-reduced-transparency: reduce)"),
    memoryClass,
  });
}

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const browserWindow = window as BrowserWindow;
  const Constructor = window.AudioContext ?? browserWindow.webkitAudioContext;
  if (!Constructor) return null;
  try { return new Constructor(); } catch { return null; }
}

/** Web Audio is opt-in and is unlocked only after a trusted user gesture. */
export function createWebFeedbackPort(getPreferences: () => UserPreferences): FeedbackPort {
  let context: AudioContext | null = null;
  const unlock = () => {
    if (!context) context = audioContext();
    if (context?.state === "suspended") void context.resume().catch(() => undefined);
  };

  return {
    unlock,
    play(kind) {
      if (!getPreferences().feedback.soundEnabled || !context || context.state !== "running") return;
      try {
        const tone = TONES[kind];
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const now = context.currentTime;
        oscillator.type = tone.wave;
        oscillator.frequency.setValueAtTime(tone.frequency, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.045, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.duration);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(now);
        oscillator.stop(now + tone.duration + 0.01);
      } catch {
        // Feedback must never interrupt the primary action.
      }
    },
    vibrate(pattern) {
      if (!getPreferences().feedback.hapticsEnabled || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
      try {
        const vibrationPattern = pattern === undefined ? 12 : typeof pattern === "number" ? pattern : [...pattern];
        navigator.vibrate(vibrationPattern);
      } catch {
        // Unsupported haptics are a no-op.
      }
    },
  };
}

/** Installs one-time passive gesture listeners to unlock audio and returns cleanup. */
export function installWebFeedbackUnlock(feedback: FeedbackPort, target?: EventTarget): () => void {
  if (typeof document === "undefined") return () => undefined;
  const eventTarget = target ?? document;
  let unlocked = false;
  const cleanup = () => {
    eventTarget.removeEventListener("pointerdown", onGesture);
    eventTarget.removeEventListener("keydown", onGesture);
    eventTarget.removeEventListener("touchstart", onGesture);
  };
  const onGesture = () => {
    if (unlocked) return;
    unlocked = true;
    cleanup();
    void feedback.unlock?.();
  };
  eventTarget.addEventListener("pointerdown", onGesture, { passive: true });
  eventTarget.addEventListener("keydown", onGesture);
  eventTarget.addEventListener("touchstart", onGesture, { passive: true });
  return cleanup;
}
export { getBrowserRandomBytes } from "./random.js";
export { decryptText, encryptText, generateSecurePassphrase } from "./secureEncryption.js";
export { optimizeImageForStorage } from "./imageOptimization.js";
export type { ImageStorageOptimizationOptions } from "./imageOptimization.js";

export { AudioEditingEngine, applyAudioFades, normalizeAudioChannels } from "./audioEditing.js";
export type { WaveType, ToneResult, AudioMetadata, AudioNote, NoteResult, ScaleResult, ChordResult, AudioSegmentRange, AudioTrimOptions } from "./audioEditing.js";

export { parseHexColor, applyColorKeyToPixels, removeColorBackground, cropImageToCanvas, canvasToBlob, getAlphaBounds, trimTransparentCanvas } from "./imageCanvasEngine.js";
export type { ImageCropRect, RgbColor, PixelBounds } from "./imageCanvasEngine.js";

export { VideoEditingEngine, isSupportedVideoFile, selectSupportedVideoMimeType, validateVideoTrimRange, validateVideoPlaybackRate, validateVideoOutputDuration } from "./videoEditing.js";
export type { VideoTrimRange, VideoTrimOptions } from "./videoEditing.js";


export * from "./imageEditorEngine.js";
export * from "./mediaLimits.js";

export { encodeImageAsWebP } from "./imageOptimization.js";
export * from "./haptics.js";
