'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Film, Upload, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { classifyMediaFile } from '@ping-world/core';
import { downloadBlob } from '@/lib/image/download-blob';

interface VideoEditorProps {
  initialFile?: File | null;
}

type CapturableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

export default function VideoEditor({ initialFile = null }: VideoEditorProps) {
  const [file, setFile] = useState<File | null>(initialFile);
  const [sourceUrl, setSourceUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const cancelledRef = useRef(false);
  const mountedRef = useRef(true);

  const acceptFile = useCallback((nextFile: File) => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      cancelledRef.current = true;
      videoRef.current?.pause();
      recorderRef.current.stop();
    }
    if (classifyMediaFile(nextFile) !== 'video') {
      toast.error('Choose a supported video file.');
      return;
    }
    if (nextFile.size > 250 * 1024 * 1024) {
      toast.error('Choose a video under 250 MB for local editing.');
      return;
    }
    setDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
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
      cancelledRef.current = true;
      videoRef.current?.pause();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
    };
  }, []);

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextFile = event.target.files?.[0];
    event.target.value = '';
    if (nextFile) acceptFile(nextFile);
  };

  const handleMetadata = () => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      toast.error('The selected video could not be decoded.');
      return;
    }
    setDuration(video.duration);
    setTrimStart(0);
    setTrimEnd(video.duration);
  };

  const handleCancelExport = () => {
    cancelledRef.current = true;
    videoRef.current?.pause();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    setProgress(0);
  };

  const handleExport = async () => {
    const video = videoRef.current as CapturableVideo | null;
    if (!video || !file || duration <= 0) return;
    if (
      !Number.isFinite(trimStart) ||
      !Number.isFinite(trimEnd) ||
      trimStart < 0 ||
      trimEnd <= trimStart ||
      trimEnd > duration
    ) {
      toast.error('Choose a valid video trim range.');
      return;
    }

    const capture = video.captureStream || video.mozCaptureStream;
    if (!capture || typeof MediaRecorder === 'undefined') {
      toast.error('This browser cannot export a local video trim. Try a supported desktop browser.');
      return;
    }

    const mimeType = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ].find((candidate) => MediaRecorder.isTypeSupported(candidate));
    if (!mimeType) {
      toast.error('This browser does not provide a supported WebM encoder.');
      return;
    }

    cancelledRef.current = false;
    setExporting(true);
    setProgress(0);
    video.pause();

    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let removeListeners = () => {};

    try {
      if (Math.abs(video.currentTime - trimStart) > 0.05) {
        await new Promise<void>((resolve, reject) => {
          const onSeeked = () => { cleanup(); resolve(); };
          const onError = () => { cleanup(); reject(new Error('Could not seek to the selected start point.')); };
          const cleanup = () => {
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('error', onError);
          };
          video.addEventListener('seeked', onSeeked, { once: true });
          video.addEventListener('error', onError, { once: true });
          video.currentTime = trimStart;
        });
      }

      if (cancelledRef.current) return;
      stream = capture.call(video);
      streamRef.current = stream;
      recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;
      const chunks: BlobPart[] = [];
      let totalBytes = 0;

      await new Promise<void>((resolve, reject) => {
        if (!recorder) return reject(new Error('Video recorder could not start.'));
        const activeRecorder = recorder;
        let allowDownload = true;
        const stopAtEnd = () => {
          const elapsed = Math.max(0, video.currentTime - trimStart);
          if (!cancelledRef.current) {
            setProgress(Math.min(99, Math.round((elapsed / (trimEnd - trimStart)) * 100)));
          }
          if (video.currentTime >= trimEnd && activeRecorder.state !== 'inactive') {
            video.pause();
            activeRecorder.stop();
          }
        };
        const onEnded = () => {
          if (activeRecorder.state !== 'inactive') activeRecorder.stop();
        };
        const onError = () => {
          allowDownload = false;
          if (activeRecorder.state !== 'inactive') activeRecorder.stop();
          reject(new Error('Video playback failed during export.'));
        };
        removeListeners = () => {
          video.removeEventListener('timeupdate', stopAtEnd);
          video.removeEventListener('ended', onEnded);
          video.removeEventListener('error', onError);
        };

        activeRecorder.ondataavailable = (event) => {
          if (event.data.size <= 0 || cancelledRef.current || !allowDownload) return;
          totalBytes += event.data.size;
          if (totalBytes > 250 * 1024 * 1024) {
            allowDownload = false;
            if (activeRecorder.state !== 'inactive') activeRecorder.stop();
            reject(new Error('Video export exceeded the 250 MB local memory limit. Choose a shorter range.'));
            return;
          }
          chunks.push(event.data);
        };
        activeRecorder.onerror = () => {
          allowDownload = false;
          reject(new Error('The browser video encoder failed.'));
        };
        activeRecorder.onstop = () => {
          removeListeners();
          if (cancelledRef.current) {
            resolve();
            return;
          }
          if (!allowDownload) return;
          const output = new Blob(chunks, { type: activeRecorder.mimeType || 'video/webm' });
          if (output.size === 0) {
            reject(new Error('The browser produced an empty video file.'));
            return;
          }
          if (output.size > 250 * 1024 * 1024) {
            reject(new Error('Video export exceeded the 250 MB local memory limit. Choose a shorter range.'));
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, '') || 'video';
          downloadBlob(output, `pingworld-${baseName}-trimmed.webm`);
          setProgress(100);
          resolve();
        };

        video.addEventListener('timeupdate', stopAtEnd);
        video.addEventListener('ended', onEnded);
        video.addEventListener('error', onError);
        activeRecorder.start(250);
        video.play().catch((error) => {
          allowDownload = false;
          reject(error);
        });
      });

      toast.success('Trimmed WebM video exported.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Video export failed.');
    } finally {
      removeListeners();
      video.pause();
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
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
            <p className="text-xs text-pw-muted">Local preview and WebM trim export</p>
          </div>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/5">
          <Upload className="h-4 w-4" />
          Choose video
          <input className="sr-only" type="file" accept="video/*" onChange={handleUpload} disabled={exporting} />
        </label>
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
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={handleMetadata}
            className="max-h-[65vh] w-full rounded-xl bg-black"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs">
              <span className="flex justify-between"><span>Start</span><strong>{trimStart.toFixed(2)}s</strong></span>
              <input type="range" min={0} max={Math.max(0, duration)} step={0.05} value={Math.min(trimStart, duration)} onChange={(event) => setTrimStart(Math.min(Number(event.target.value), trimEnd - 0.05))} className="w-full accent-pw-primary" disabled={!duration || exporting} />
            </label>
            <label className="space-y-2 text-xs">
              <span className="flex justify-between"><span>End</span><strong>{trimEnd.toFixed(2)}s</strong></span>
              <input type="range" min={0} max={Math.max(0, duration)} step={0.05} value={Math.min(trimEnd, duration)} onChange={(event) => setTrimEnd(Math.max(Number(event.target.value), trimStart + 0.05))} className="w-full accent-pw-primary" disabled={!duration || exporting} />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-pw-muted">
              {duration ? `${(trimEnd - trimStart).toFixed(2)}s selected · ${(file.size / (1024 * 1024)).toFixed(1)} MB` : 'Reading video metadata…'}
            </span>
            {exporting ? (
              <Button variant="outline" onClick={handleCancelExport} className="gap-2">
                Cancel export
              </Button>
            ) : (
              <Button onClick={handleExport} disabled={!duration || trimEnd <= trimStart} className="gap-2">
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
          <p className="text-[11px] leading-relaxed text-pw-muted">
            Export records the selected playback range in real time. Output is WebM; browser support for local video capture varies by device.
          </p>
        </>
      )}
    </Card>
  );
}
