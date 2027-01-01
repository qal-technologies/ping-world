'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Film, Pause, Play, Upload, Video, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FilePickerButton } from '@/components/ui/file-picker';
import { ThemedSlider } from '@/components/ui/themed-slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { isSupportedVideoFile, VideoEditingEngine, MAX_VIDEO_UPLOAD_BYTES, MAX_VIDEO_EXPORT_BYTES, MAX_VIDEO_TRIM_DURATION_SECONDS } from '@ping-world/platform-web/video-editing';
import { downloadBlob } from '@/lib/image/download-blob';
import { formatDuration } from '@ping-world/core';

interface VideoEditorProps {
  initialFile?: File | null;
}

export default function VideoEditor({ initialFile = null }: VideoEditorProps) {
  const [file, setFile] = useState<File | null>(initialFile);
  const [sourceUrl, setSourceUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [muteAudio, setMuteAudio] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [previewMuted, setPreviewMuted] = useState(false);
  const outputDuration = Math.max(0, trimEnd - trimStart) / playbackRate;
  const exceedsOutputLimit = outputDuration > MAX_VIDEO_TRIM_DURATION_SECONDS;
  const videoRef = useRef<HTMLVideoElement>(null);
  const mountedRef = useRef(true);
  const engineRef = useRef(new VideoEditingEngine());
  const exportAbortRef = useRef<AbortController | null>(null);

  const acceptFile = useCallback((nextFile: File) => {
    if (!isSupportedVideoFile(nextFile)) {
      toast.error('Choose a supported video file.');
      return;
    }
    if (nextFile.size > MAX_VIDEO_UPLOAD_BYTES) {
      toast.error(`Choose a video under ${Math.round(MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024))} MB for local editing.`);
      return;
    }
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
    videoRef.current?.pause();
    if (videoRef.current) videoRef.current.muted = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setPreviewMuted(false);
    setDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setPlaybackRate(1);
    setMuteAudio(false);
    setProgress(0);
    setFile(nextFile);
  }, []);

  useEffect(() => {
    if (initialFile) acceptFile(initialFile);
  }, [initialFile, acceptFile]);

  useEffect(() => {
    if (!file) {
      setSourceUrl('');
      return;
    }
    const url = URL.createObjectURL(file);
    setSourceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      exportAbortRef.current?.abort();
      exportAbortRef.current = null;
      videoRef.current?.pause();
    };
  }, []);

  const handleMetadata = () => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      toast.error('The selected video could not be decoded.');
      return;
    }
    setDuration(video.duration);
    setCurrentTime(0);
    setIsPlaying(false);
    setTrimStart(0);
    setTrimEnd(video.duration);
  };

  const handleTogglePreview = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => toast.error('Video playback could not start.'));
    } else {
      video.pause();
    }
  };

  const handleSeekPreview = (nextTime: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(nextTime)) return;
    video.currentTime = Math.max(0, Math.min(nextTime, duration));
    setCurrentTime(video.currentTime);
  };

  const handleTogglePreviewMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setPreviewMuted(video.muted);
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
    videoRef.current?.pause();
    setProgress(0);
  };

  const handleExport = async () => {
    const video = videoRef.current;
    if (!video || !file || duration <= 0) return;

    const controller = new AbortController();
    exportAbortRef.current?.abort();
    exportAbortRef.current = controller;
    setExporting(true);
    setProgress(0);
    video.pause();

    try {
      const output = await engineRef.current.trimVideo(video, {
        startTime: trimStart,
        endTime: trimEnd,
        playbackRate,
        muteAudio,
        maxOutputBytes: MAX_VIDEO_EXPORT_BYTES,
        signal: controller.signal,
        onProgress: (value) => {
          if (mountedRef.current) setProgress(value);
        },
      });

      if (controller.signal.aborted) return;
      const baseName = file.name.replace(/\.[^/.]+$/, '') || 'video';
      const extension = output.type.includes('webm') ? 'webm' : 'video';
      downloadBlob(output, `pingworld-${baseName}-trimmed.${extension}`);
      toast.success('Trimmed video exported.');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        toast.info('Video export cancelled.');
      } else {
        toast.error(error instanceof Error ? error.message : 'Video export failed.');
      }
    } finally {
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
      if (mountedRef.current) setExporting(false);
    }
  };

  return (
    <Card className="flex flex-col gap-5 border-white/10 bg-pw-surface/40 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Video className="h-5 w-5 text-pw-primary" />
          <div>
            <h2 className="font-bold">Video trim studio</h2>
            <p className="text-xs text-pw-muted">Local trim, speed and audio controls with bounded WebM export</p>
          </div>
        </div>
        <FilePickerButton
          accept="video/*"
          onFilesSelected={(files) => {
            const nextFile = files[0];
            if (nextFile) acceptFile(nextFile);
          }}
          disabled={exporting}
          className="h-9 px-3 text-xs font-semibold"
        >
          <Upload className="h-4 w-4" />
          Choose video
        </FilePickerButton>
      </div>

      {!file || !sourceUrl ? (
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/15 bg-black/10 p-6 text-center">
          <Film className="h-10 w-10 text-pw-muted" />
          <p className="text-sm text-pw-muted">Choose a video to preview and trim. Files stay on this device.</p>
        </div>
      ) : (
        <>
          <video
            ref={videoRef}
            src={sourceUrl}
            controls={false}
            playsInline
            preload="metadata"
            onLoadedMetadata={handleMetadata}
            onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime ?? 0)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            className="max-h-[65vh] w-full rounded-xl bg-black"
          />
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-2 py-2">
            <Button type="button" variant="ghost" size="icon-sm" aria-label={isPlaying ? 'Pause video' : 'Play video'} onClick={handleTogglePreview}>
              {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
            </Button>
            <div className="min-w-0 flex-1">
              <ThemedSlider
                min="0"
                max={duration}
                step="0.05"
                value={Math.min(currentTime, duration)}
                disabled={!duration || exporting}
                onChange={(event) => handleSeekPreview(Number(event.target.value))}
                className="h-1 w-full"
              />
            </div>
            <span className="shrink-0 text-[10px] font-mono text-pw-muted">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={previewMuted ? 'Unmute preview' : 'Mute preview'} onClick={handleTogglePreviewMute}>
              {previewMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs">
              <span className="flex justify-between"><span>Start</span><strong>{formatDuration(trimStart)}</strong></span>
              <input type="range" min={0} max={Math.max(0, duration)} step={0.05} value={Math.min(trimStart, duration)} onChange={(event) => setTrimStart(Math.min(Number(event.target.value), trimEnd - 0.05))} className="w-full accent-pw-primary" disabled={!duration || exporting} />
            </label>
            <label className="space-y-2 text-xs">
              <span className="flex justify-between"><span>End</span><strong>{formatDuration(trimEnd)}</strong></span>
              <input type="range" min={0} max={Math.max(0, duration)} step={0.05} value={Math.min(trimEnd, duration)} onChange={(event) => setTrimEnd(Math.max(Number(event.target.value), trimStart + 0.05))} className="w-full accent-pw-primary" disabled={!duration || exporting} />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-black/10 p-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-white/80">Export playback speed</span>
              <Select
                value={String(playbackRate)}
                onValueChange={(nextValue) => {
                  if (nextValue !== null) setPlaybackRate(Number(nextValue));
                }}
                disabled={exporting}
              >
                <SelectTrigger aria-label="Export playback speed">
                  <SelectValue placeholder="Playback speed" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0.5">0.5× slow</SelectItem>
                  <SelectItem value="0.75">0.75×</SelectItem>
                  <SelectItem value="1">1× original</SelectItem>
                  <SelectItem value="1.25">1.25×</SelectItem>
                  <SelectItem value="1.5">1.5×</SelectItem>
                  <SelectItem value="2">2× fast</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="flex cursor-pointer items-center gap-2 self-end rounded-lg border border-white/10 px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={muteAudio}
                onChange={(event) => setMuteAudio(event.target.checked)}
                disabled={exporting}
                className="accent-pw-primary"
              />
              Mute audio in exported video
            </label>
          </div>
            {exceedsOutputLimit && (
              <p role="alert" className="text-xs text-amber-300">
                This speed would exceed the 10-minute browser export limit. Shorten the clip or choose a faster speed.
              </p>
            )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-pw-muted">
              {duration ? `${formatDuration(trimEnd - trimStart)} selected · ${formatDuration(outputDuration)} output · ${(file.size / (1024 * 1024)).toFixed(1)} MB` : 'Reading video metadata…'}
            </span>
            {exporting ? (
              <Button variant="outline" onClick={handleCancelExport} className="gap-2">
                Cancel export
              </Button>
            ) : (
              <Button onClick={handleExport} disabled={!duration || trimEnd <= trimStart || exceedsOutputLimit} className="gap-2">
                <Download className="h-4 w-4" />
                Export trimmed WebM
              </Button>
            )}
          </div>
          {exporting && (
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-pw-primary transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
