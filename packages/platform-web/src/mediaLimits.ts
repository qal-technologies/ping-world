/** Conservative local-media limits shared by upload surfaces and engines. */
export const MAX_IMAGE_UPLOAD_BYTES = 25 * 1024 * 1024;
export const MAX_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_EXPORT_BYTES = 100 * 1024 * 1024;
export const MAX_AUDIO_BATCH_EXPORT_BYTES = 100 * 1024 * 1024;
export const MAX_VIDEO_UPLOAD_BYTES = 250 * 1024 * 1024;
export const MAX_VIDEO_EXPORT_BYTES = MAX_VIDEO_UPLOAD_BYTES;

/** Browser audio decoding expands compressed files into large PCM buffers. */
export const MAX_AUDIO_DURATION_SECONDS = 5 * 60;
export const MAX_AUDIO_BATCH_EXPORT_SECONDS = 10 * 60;
export const MAX_AUDIO_SEGMENTS = 50;
export const MAX_DECODED_AUDIO_SAMPLES = 30_000_000;

/** Web video capture is real-time, so bound the selected export segment. */
export const MAX_VIDEO_TRIM_DURATION_SECONDS = 10 * 60;

export const MEDIA_UPLOAD_LIMITS_MB = Object.freeze({
  image: MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024),
  audio: MAX_AUDIO_UPLOAD_BYTES / (1024 * 1024),
  video: MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024),
});
