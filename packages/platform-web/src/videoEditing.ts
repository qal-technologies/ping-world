import { classifyMediaFile } from "../../core/src/mediaFileRouting.js";
import { MAX_VIDEO_UPLOAD_BYTES, MAX_VIDEO_EXPORT_BYTES, MAX_VIDEO_TRIM_DURATION_SECONDS } from "./mediaLimits.js";

export { MAX_VIDEO_UPLOAD_BYTES, MAX_VIDEO_EXPORT_BYTES, MAX_VIDEO_TRIM_DURATION_SECONDS };

export interface VideoTrimRange {
  startTime: number;
  endTime: number;
}

export interface VideoTrimOptions extends VideoTrimRange {
  maxOutputBytes?: number;
  mimeTypes?: readonly string[];
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
  playbackRate?: number;
  muteAudio?: boolean;
}

export const DEFAULT_VIDEO_MIME_TYPES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
] as const;

export function selectSupportedVideoMimeType(
  isTypeSupported: (mimeType: string) => boolean,
  candidates: readonly string[] = DEFAULT_VIDEO_MIME_TYPES,
): string | null {
  for (const candidate of candidates) {
    try {
      if (isTypeSupported(candidate)) return candidate;
    } catch {
      // Try the next browser-supported encoding.
    }
  }
  return null;
}

export function validateVideoPlaybackRate(playbackRate: number): void {
  if (!Number.isFinite(playbackRate) || playbackRate < 0.5 || playbackRate > 2) {
    throw new RangeError("Video playback speed must be between 0.5× and 2×.");
  }
}

/** Keep slow-motion exports inside the same bounded browser output window. */
export function validateVideoOutputDuration(
  selectedDuration: number,
  playbackRate: number,
  maxDuration = MAX_VIDEO_TRIM_DURATION_SECONDS,
): void {
  validateVideoPlaybackRate(playbackRate);
  if (
    !Number.isFinite(selectedDuration) ||
    selectedDuration <= 0 ||
    !Number.isFinite(maxDuration) ||
    maxDuration <= 0 ||
    selectedDuration / playbackRate > maxDuration
  ) {
    throw new RangeError("The adjusted video duration exceeds the browser export limit.");
  }
}

export function validateVideoTrimRange(
  range: VideoTrimRange,
  duration: number,
): void {
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(range.startTime) ||
    !Number.isFinite(range.endTime) ||
    range.startTime < 0 ||
    range.endTime <= range.startTime ||
    range.endTime > duration ||
    range.endTime - range.startTime > MAX_VIDEO_TRIM_DURATION_SECONDS
  ) {
    throw new RangeError("Choose a valid video trim range within the video duration and under the browser export limit.");
  }
}

function abortError(): Error {
  const error = new Error("Video export was cancelled.");
  error.name = "AbortError";
  return error;
}

/**
 * Browser video trim engine. The React editor only supplies the preview element
 * and range; capture, recording, progress, cancellation and cleanup are owned
 * here so file viewers and other web/desktop workspaces can reuse the same flow.
 */
export class VideoEditingEngine {
  public async trimVideo(
    video: HTMLVideoElement,
    options: VideoTrimOptions,
  ): Promise<Blob> {
    validateVideoTrimRange(options, video.duration);
    if (options.signal?.aborted) throw abortError();
    const playbackRate = options.playbackRate ?? 1;
    validateVideoOutputDuration(options.endTime - options.startTime, playbackRate);
    if (typeof MediaRecorder === "undefined") {
      throw new Error("This browser does not support local video recording.");
    }

    const mimeType = selectSupportedVideoMimeType((candidate) =>
      MediaRecorder.isTypeSupported(candidate),
      options.mimeTypes,
    );
    if (!mimeType) {
      throw new Error("This browser does not provide a supported local video encoder.");
    }

    const maxOutputBytes = options.maxOutputBytes ?? MAX_VIDEO_EXPORT_BYTES;
    if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes <= 0) {
      throw new RangeError("The video export size limit must be a positive safe integer.");
    }

    const media = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const capture = media.captureStream ?? media.mozCaptureStream;
    if (!capture) {
      throw new Error("This browser cannot capture video for local export.");
    }

    if (Math.abs(video.currentTime - options.startTime) > 0.05) {
      await this.seek(video, options.startTime, options.signal);
    }
    if (options.signal?.aborted) throw abortError();

    const stream = capture.call(video);
    if (options.muteAudio) {
      stream.getAudioTracks().forEach((track) => {
        stream.removeTrack(track);
        track.stop();
      });
    }
    const previousPlaybackRate = video.playbackRate;
    let recorder: MediaRecorder | null = null;
    const chunks: BlobPart[] = [];
    let totalBytes = 0;
    let settled = false;

    return new Promise<Blob>((resolve, reject) => {
      const cleanup = () => {
        video.pause();
        video.playbackRate = previousPlaybackRate;
        video.removeEventListener("timeupdate", onTimeUpdate);
        video.removeEventListener("ended", onEnded);
        video.removeEventListener("error", onVideoError);
        options.signal?.removeEventListener("abort", onAbort);
        stream.getTracks().forEach((track) => track.stop());
      };

      const rejectOnce = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (recorder && recorder.state !== "inactive") {
          try { recorder.stop(); } catch { /* Already stopped by the browser. */ }
        }
        reject(error);
      };

      const onTimeUpdate = () => {
        const elapsed = Math.max(0, video.currentTime - options.startTime);
        const range = options.endTime - options.startTime;
        options.onProgress?.(Math.min(99, Math.round((elapsed / range) * 100)));
        if (video.currentTime >= options.endTime && recorder?.state !== "inactive") {
          video.pause();
          recorder?.stop();
        }
      };

      const onEnded = () => {
        if (video.currentTime + 0.05 < options.endTime) {
          rejectOnce(new Error("Video playback ended before the selected trim range finished."));
          return;
        }
        if (recorder && recorder.state !== "inactive") recorder.stop();
      };

      const onVideoError = () => rejectOnce(new Error("Video playback failed during export."));
      const onAbort = () => {
        video.pause();
        rejectOnce(abortError());
      };

      try {
        recorder = new MediaRecorder(stream, { mimeType });
      } catch {
        cleanup();
        reject(new Error("The browser could not initialize its video encoder."));
        return;
      }

      recorder.ondataavailable = (event) => {
        if (settled || event.data.size <= 0) return;
        totalBytes += event.data.size;
        if (totalBytes > maxOutputBytes) {
          rejectOnce(new Error("Video export exceeded the local memory limit. Choose a shorter range."));
          return;
        }
        chunks.push(event.data);
      };

      recorder.onerror = () => rejectOnce(new Error("The browser video encoder failed."));
      recorder.onstop = () => {
        if (settled) return;
        const output = new Blob(chunks, { type: recorder?.mimeType || mimeType });
        if (output.size <= 0) {
          rejectOnce(new Error("The browser produced an empty video file."));
          return;
        }
        if (output.size > maxOutputBytes) {
          rejectOnce(new Error("Video export exceeded the local memory limit. Choose a shorter range."));
          return;
        }
        settled = true;
        cleanup();
        options.onProgress?.(100);
        resolve(output);
      };

      video.addEventListener("timeupdate", onTimeUpdate);
      video.addEventListener("ended", onEnded);
      video.addEventListener("error", onVideoError);
      options.signal?.addEventListener("abort", onAbort, { once: true });

      try {
        video.playbackRate = playbackRate;
        recorder.start(250);
        void video.play().catch(() => rejectOnce(new Error("Video playback could not start for export.")));
      } catch {
        rejectOnce(new Error("The browser could not start video export."));
      }
    });
  }

  private seek(video: HTMLVideoElement, time: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("error", onError);
        signal?.removeEventListener("abort", onAbort);
      };
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const onSeeked = () => finish();
      const onError = () => finish(new Error("Could not seek to the selected video start point."));
      const onAbort = () => finish(abortError());

      if (signal?.aborted) {
        finish(abortError());
        return;
      }
      video.addEventListener("seeked", onSeeked, { once: true });
      video.addEventListener("error", onError, { once: true });
      signal?.addEventListener("abort", onAbort, { once: true });
      video.currentTime = time;
    });
  }
}

/** Shared metadata validation for a video selected from any file surface. */
export function isSupportedVideoFile(file: File): boolean {
  return classifyMediaFile(file) === "video" && file.size > 0;
}
