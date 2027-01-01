'use client';
import { ThemedSlider } from '@/components/ui/themed-slider';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  Play,
  Pause,
  Square,
  Volume2,
  Music,
  Download,
  Upload,
  Sliders,
  AudioLines,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FilePickerButton } from '@/components/ui/file-picker';
import { Card } from '@/components/ui/card';
import { AudioEditingEngine, createOscillatorPreview, type AudioMetadata, type AudioSegmentRange } from '@ping-world/platform-web/audio-editing';
import { toast } from 'sonner';
import { tagWavBlob } from '@/lib/pingworld-attribution';
import { downloadBlob } from '@/lib/image/download-blob';
import { classifyMediaFile, formatDuration } from '@ping-world/core';
import { MAX_AUDIO_UPLOAD_BYTES, MAX_AUDIO_SEGMENTS } from '@ping-world/platform-web/audio-editing';

export default function AudioVisualizer({
  initialFile = null,
  showSynthesizer = true,
}: {
  initialFile?: File | null;
  showSynthesizer?: boolean;
}) {
  const [freq, setFreq] = useState(440);
  const [waveType, setWaveType] = useState<
    'sine' | 'square' | 'sawtooth' | 'triangle'
  >('sine');
  const [volume, setVolume] = useState(0.5);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeMode, setActiveMode] = useState<'editor' | 'synthesizer'>(
    initialFile || !showSynthesizer ? 'editor' : 'synthesizer',
  );
  const [filePreviewPlaying, setFilePreviewPlaying] = useState(false);
  const [filePreviewTime, setFilePreviewTime] = useState(0);

  // File Upload states
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [audioMetadata, setAudioMetadata] = useState<AudioMetadata | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement>(null);
  const trimPreviewCleanupRef = useRef<(() => void) | null>(null);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(5);
  const [fadeInSeconds, setFadeInSeconds] = useState(0);
  const [fadeOutSeconds, setFadeOutSeconds] = useState(0);
  const [normalizeAudio, setNormalizeAudio] = useState(false);
  const [segments, setSegments] = useState<AudioSegmentRange[]>([]);
  const [segmentExports, setSegmentExports] = useState<Array<{ name: string; url: string }>>([]);
  const [isBatchExporting, setIsBatchExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  const engineRef = useRef(new AudioEditingEngine());
  const playbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
    trimPreviewCleanupRef.current?.();
    audioPreviewRef.current?.pause();
    engineRef.current.dispose();
  }, []);

  const handlePlay = () => {
    try {
      if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
      engineRef.current.generateTone(freq, 2.0, waveType, volume);
      setIsPlaying(true);
      playbackTimerRef.current = setTimeout(() => {
        setIsPlaying(false);
        playbackTimerRef.current = null;
      }, 2000);
    } catch (e) {
      console.error(e);
    }
  };

  const handleStop = () => {
    audioPreviewRef.current?.pause();
    if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
    playbackTimerRef.current = null;
    engineRef.current.stop();
    setIsPlaying(false);
  };

  const handleDownload = async () => {
    try {
      const blob = await tagWavBlob(
        engineRef.current.exportWAV(freq, 2.0, waveType),
      );
      downloadBlob(blob, `pingworld_${waveType}_${freq}Hz.wav`);
      toast.success('Generated synthesis WAV exported!');
    } catch {
      toast.error('Could not export the generated WAV file.');
    }
  };

  const loadAudioFile = useCallback(async (file: File) => {
    if (classifyMediaFile(file) !== 'audio') {
      toast.error('Choose a supported audio file.');
      return;
    }
    if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
      toast.error(`Choose an audio file under ${Math.round(MAX_AUDIO_UPLOAD_BYTES / (1024 * 1024))} MB for local editing.`);
      return;
    }

    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;
    setActiveMode('editor');
    audioPreviewRef.current?.pause();
    setFilePreviewTime(0);
    setUploadedFile(file);
    setAudioMetadata(null);
    toast.info('Inspecting and decoding audio locally...');
    try {
      const meta = await engineRef.current.analyzeUploadedAudio(file, controller.signal);
      if (controller.signal.aborted) return;
      if (!Number.isFinite(meta.duration) || meta.duration <= 0) {
        throw new Error('Audio duration could not be read.');
      }
      setAudioMetadata(meta);
      setTrimStart(0);
      setTrimEnd(Math.min(meta.duration, 5));
      setFadeInSeconds(0);
      setFadeOutSeconds(0);
      setNormalizeAudio(false);
      setSegments([]);
      setSegmentExports([]);
      toast.success('Audio analysis complete!');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setUploadedFile(null);
      setAudioMetadata(null);
      toast.error(error instanceof Error ? error.message : 'This audio file could not be decoded by your browser.');
    } finally {
      if (analysisAbortRef.current === controller) analysisAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (initialFile) {
      setActiveMode('editor');
      void loadAudioFile(initialFile);
    }
  }, [initialFile, loadAudioFile]);

  useEffect(() => {
    if (!uploadedFile) {
      setAudioPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(uploadedFile);
    setAudioPreviewUrl(url);
    return () => {
      trimPreviewCleanupRef.current?.();
      audioPreviewRef.current?.pause();
      URL.revokeObjectURL(url);
    };
  }, [uploadedFile]);



  const handlePreviewTrim = async () => {
    const audio = audioPreviewRef.current;
    if (!audio || !audioMetadata) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }

    trimPreviewCleanupRef.current?.();
    const stopAtEnd = () => {
      if (audio.currentTime >= trimEnd) audio.pause();
    };
    const cleanup = () => {
      audio.removeEventListener('timeupdate', stopAtEnd);
      audio.removeEventListener('pause', cleanup);
      if (trimPreviewCleanupRef.current === cleanup) {
        trimPreviewCleanupRef.current = null;
      }
    };

    trimPreviewCleanupRef.current = cleanup;
    try {
      audio.currentTime = trimStart;
      audio.addEventListener('timeupdate', stopAtEnd);
      audio.addEventListener('pause', cleanup, { once: true });
      await audio.play();
    } catch {
      cleanup();
      toast.error('The selected audio range could not be previewed.');
    }
  };

  const handleAddSegment = () => {
    if (!uploadedFile || trimEnd <= trimStart) {
      toast.error('Choose a valid audio range first.');
      return;
    }
    if (segments.length >= MAX_AUDIO_SEGMENTS) {
      toast.error(`A batch can contain at most ${MAX_AUDIO_SEGMENTS} segments.`);
      return;
    }
    setSegments((current) => [
      ...current,
      { startTime: trimStart, endTime: trimEnd },
    ]);
  };

  const handleExportSegments = async () => {
    if (!uploadedFile || !engineRef.current) return;
    const ranges = segments.length
      ? segments
      : [{ startTime: trimStart, endTime: trimEnd }];
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsBatchExporting(true);
    setExportProgress(0);
    try {
      audioPreviewRef.current?.pause();
      const maxBatchFadeSeconds = Math.min(
        ...ranges.map((range) => Math.max(0, (range.endTime - range.startTime) / 2)),
      );
      const blobs = await engineRef.current.trimAudioSegments(uploadedFile, ranges, {
        fadeInSeconds: Math.min(fadeInSeconds, maxBatchFadeSeconds),
        fadeOutSeconds: Math.min(fadeOutSeconds, maxBatchFadeSeconds),
        normalize: normalizeAudio,
        signal: controller.signal,
        onProgress: (progress) => {
          if (exportAbortRef.current === controller) setExportProgress(Math.round(progress));
        },
      });
      if (controller.signal.aborted) return;
      const baseName = uploadedFile.name.replace(/\.[^/.]+$/, '') || 'audio';
      const outputs = blobs.map((blob, index) => ({
        name: baseName + '-segment-' + (index + 1) + '.wav',
        url: URL.createObjectURL(blob),
      }));
      setSegmentExports(outputs);
      toast.success(String(outputs.length) + ' audio segment(s) are ready to download.');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        toast.info('Audio export cancelled.');
      } else {
        toast.error(error instanceof Error ? error.message : 'Batch audio export failed.');
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
        setIsBatchExporting(false);
        setExportProgress(0);
      }
    }
  };

  const removeSegment = (index: number) => {
    setSegments((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  useEffect(() => {
    return () => {
      segmentExports.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [segmentExports]);

  // This engine currently emits PCM WAV. Do not relabel WAV bytes as MP3.
  const handleExportTrimmed = async () => {
    if (!uploadedFile || !audioMetadata) return;
    if (
      !Number.isFinite(trimStart) ||
      !Number.isFinite(trimEnd) ||
      trimStart < 0 ||
      trimEnd <= trimStart ||
      trimEnd > audioMetadata.duration
    ) {
      toast.error('Choose a valid audio trim range.');
      return;
    }

    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsBatchExporting(true);
    setExportProgress(0);
    toast.info('Trimming audio and exporting WAV...');
    try {
      const maxFadeSeconds = Math.max(0, (trimEnd - trimStart) / 2);
      audioPreviewRef.current?.pause();
      const trimmedBlob = await engineRef.current.trimAudio(
        uploadedFile,
        trimStart,
        trimEnd,
        {
          fadeInSeconds: Math.min(fadeInSeconds, maxFadeSeconds),
          fadeOutSeconds: Math.min(fadeOutSeconds, maxFadeSeconds),
          normalize: normalizeAudio,
          signal: controller.signal,
          onProgress: (progress) => {
            if (exportAbortRef.current === controller) setExportProgress(Math.round(progress));
          },
        },
      );
      if (controller.signal.aborted) return;
      const finalBlob = await tagWavBlob(trimmedBlob);
      const baseName = uploadedFile.name.replace(/\.[^/.]+$/, '') || 'audio';
      downloadBlob(finalBlob, 'trimmed_' + baseName + '.wav');
      toast.success('Trimmed WAV exported successfully.');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        toast.info('Audio export cancelled.');
      } else {
        toast.error(error instanceof Error ? error.message : 'Audio export failed. Your original file is unchanged.');
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
        setIsBatchExporting(false);
        setExportProgress(0);
      }
    }
  };

  const handleCancelExport = () => exportAbortRef.current?.abort();

  const maxFadeSeconds = Math.max(0, (trimEnd - trimStart) / 2);

  return (
    <Card className='bg-transparent ring-0 sm:ring-1 sm:bg-pw-glass sm:glass sm:bkblur p-2 sm:p-4 flex flex-col gap-5'>
      <div className='flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3'>
        <h3 className='text-lg font-bold font-display flex items-center gap-2'>
          <AudioLines className='h-5 w-5 text-pw-primary' />
          {activeMode === 'editor' ? 'Audio Editor' : 'Audio Synthesizer'}
        </h3>
        <div className='flex items-center gap-2'>
          {showSynthesizer && (
          <div role='group' aria-label='Audio workspace' className='flex items-center gap-1 rounded-lg bg-white/5 p-1'>
            <Button type='button' size='sm' variant={activeMode === 'editor' ? 'default' : 'ghost'} aria-pressed={activeMode === 'editor'} onClick={() => {
              if (activeMode !== 'editor') {
                handleStop();
                setActiveMode('editor');
              }
            }}>
              <AudioLines className='size-3.5' /> Editor
            </Button>
            <Button type='button' size='sm' variant={activeMode === 'synthesizer' ? 'default' : 'ghost'} aria-pressed={activeMode === 'synthesizer'} onClick={() => {
              if (activeMode !== 'synthesizer') {
                audioPreviewRef.current?.pause();
                setActiveMode('synthesizer');
              }
            }}>
              <Music className='size-3.5' /> Synthesizer
            </Button>
          </div>
          )}
          {activeMode === 'synthesizer' && (
            <span className={`text-[10px] px-2.5 py-1 rounded-full font-mono font-bold ${isPlaying ? 'bg-emerald-500/20 text-emerald-400 animate-pulse' : 'bg-white/5 text-pw-muted'}`}>
              {isPlaying ? 'PLAYING' : 'STOPPED'}
            </span>
          )}
        </div>
      </div>

      {/* The synthesizer keeps its own preview; the editor has one file-backed waveform below. */}
      {activeMode === 'synthesizer' && (
        <div className={`h-28 rounded-xl bg-black/60 border border-white/10 flex items-center justify-center relative overflow-hidden ${isPlaying ? 'motion-safe:animate-pulse' : ''}`}>
          <div className='flex items-center h-full gap-[2px] px-4 py-2 w-full justify-around'>
            {createOscillatorPreview(waveType, 64).map((amplitude, index) => (
              <div key={index} className='min-w-[2px] flex-1 bg-pw-primary rounded-full transition-[height] duration-100' style={{ height: `${Math.max(3, amplitude * 100)}%`, opacity: 0.5 }} />
            ))}
          </div>
        </div>
      )}

      <div className='grid grid-cols-1 gap-6'>
        {activeMode === 'synthesizer' && (
        <div className='flex flex-col gap-4'>
          <span className='text-xs font-mono font-bold text-pw-primary uppercase tracking-wider'>
            Tone Synthesis Mode
          </span>
          <div>
            <label className='text-xs font-bold uppercase text-pw-muted mb-2 block'>
              Wave Type
            </label>
            <div className='flex flex-wrap gap-2'>
              {(['sine', 'square', 'sawtooth', 'triangle'] as const).map(
                (w) => (
                  <Button
                    key={w}
                    variant={waveType === w ? 'default' : 'outline'}
                    onClick={() => setWaveType(w)}
                    className={`h-9 px-4 text-xs capitalize hover:rounded-xl ${waveType === w ? 'bg-pw-primary text-black font-bold' : 'border-white/10'}`}>
                    {w}
                  </Button>
                ),
              )}
            </div>
          </div>

          <div>
            <label className='text-xs font-bold uppercase text-pw-muted mb-2 block'>
              Frequency: {freq} Hz
            </label>
            <ThemedSlider
              min='100'
              max='2000'
              step='10'
              value={freq}
              onChange={(e) => setFreq(Number(e.target.value))}
              className='w-full h-2 appearance-none cursor-pointer accent-pw-primary'
            />
          </div>

          <div className='flex flex-wrap gap-3 pt-2 items-center w-full'>
            {!isPlaying ?
              <Button
                onClick={handlePlay}
                className='h-11 btn-primary font-bold gap-2 flex-1'>
                <Play className='h-4 w-4 fill-current' />
                Synthesize
              </Button>
            : <Button
                onClick={handleStop}
                variant='destructive'
                className='h-11 font-bold gap-2 flex-1'>
                <Square className='h-4 w-4 fill-current' />
                Stop Playback
              </Button>
            }
            <Button
              onClick={handleDownload}
              variant='outline'
              className='h-11 border-white/10 gap-2'>
              <Download className='h-4 w-4' />
              Export WAV
            </Button>
          </div>
        </div>

        )}

        {activeMode === 'editor' && (
        <div className='flex flex-col gap-4'>
          <span className='text-xs font-mono font-bold text-pw-primary uppercase tracking-wider'>
            Audio Editing
          </span>

          <FilePickerButton
            accept='audio/*'
            onFilesSelected={(files) => {
              const file = files[0];
              if (file) void loadAudioFile(file);
            }}
            className='h-10 justify-start border-dashed border-white/20 hover:border-pw-primary'
          >
            <Upload className='h-4 w-4 text-pw-primary' />
            {uploadedFile ? 'Change audio file' : 'Choose audio file'}
          </FilePickerButton>

          {audioPreviewUrl && (
            <div className="rounded-xl border border-white/10 bg-black/20 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-pw-text truncate">{uploadedFile?.name}</span>
                <span className="text-[10px] text-pw-muted">Local playback</span>
              </div>
              <audio
                ref={audioPreviewRef}
                src={audioPreviewUrl}
                controls={false}
                preload="metadata"
                onTimeUpdate={() => setFilePreviewTime(audioPreviewRef.current?.currentTime ?? 0)}
                onPlay={() => setFilePreviewPlaying(true)}
                onPause={() => setFilePreviewPlaying(false)}
                onEnded={() => setFilePreviewPlaying(false)}
                onError={() => toast.error('This browser cannot play the selected audio format.')}
              />
              <div className='flex items-center gap-2'>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  disabled={!audioMetadata}
                  aria-label={filePreviewPlaying ? 'Pause audio preview' : 'Play audio preview'}
                  onClick={() => {
                    const audio = audioPreviewRef.current;
                    if (!audio) return;
                    if (audio.paused) {
                      void audio.play().catch(() => toast.error('Audio preview could not start.'));
                    } else {
                      audio.pause();
                    }
                  }}
                >
                  {filePreviewPlaying ? <Pause className='size-4' /> : <Play className='size-4' />}
                </Button>
                <div className='min-w-0 flex-1'>
                  <ThemedSlider
                    min='0'
                    max={audioMetadata?.duration ?? 0}
                    step='0.1'
                    value={filePreviewTime}
                    disabled={!audioMetadata}
                    onChange={(event) => {
                      const nextTime = Number(event.target.value);
                      if (audioPreviewRef.current) audioPreviewRef.current.currentTime = nextTime;
                      setFilePreviewTime(nextTime);
                    }}
                    className='h-1 w-full'
                  />
                </div>
                <span className='shrink-0 text-[10px] font-mono text-pw-muted'>
                  {formatDuration(filePreviewTime)} / {formatDuration(audioMetadata?.duration ?? 0)}
                </span>
              </div>
            </div>
          )}

          <Card className="p-4 rounded-xl bg-pw-surface/40 border border-white/5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-wide text-pw-primary">Waveform</span>
              <span className="text-[10px] text-pw-muted">
                {audioMetadata ? 'Analyzed audio' : 'Choose audio to view waveform'}
              </span>
            </div>
            <div
              role="img"
              aria-label={audioMetadata ? 'Waveform generated from the selected audio file' : 'Choose an audio file to display its waveform'}
              className="flex h-20 items-center gap-[2px] overflow-hidden"
            >
              {(audioMetadata?.waveform?.length ? audioMetadata.waveform : Array.from({ length: 64 }, () => 0.04)).map((amplitude, index, waveform) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className="min-w-[2px] flex-1 rounded-full bg-pw-primary transition-opacity duration-100"
                  style={{
                    height: `${Math.max(3, amplitude * 100)}%`,
                    opacity: audioMetadata && waveform.length > 0 && index / waveform.length <= filePreviewTime / audioMetadata.duration ? 1 : 0.42,
                  }}
                />
              ))}
            </div>
          </Card>

          {audioMetadata && (
            <div className='p-4 rounded-xl bg-pw-surface/40 border border-white/5 flex flex-col gap-3'>
              <div className='flex items-center gap-1.5 text-xs font-bold text-pw-primary uppercase'>
                <Info className='h-4 w-4' />
                Audio Analysis Details
              </div>
              <div className='grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono'>
                <div>
                  <span className='text-pw-muted block'>Duration:</span>
                  <span className='text-pw-text font-bold'>
                    {formatDuration(audioMetadata.duration)}
                  </span>
                </div>
                <div>
                  <span className='text-pw-muted block'>Est. Key:</span>
                  <span className='text-pw-text font-bold text-emerald-400'>
                    {audioMetadata.estimatedKey}
                  </span>
                </div>
                <div>
                  <span className='text-pw-muted block'>Est. Tempo:</span>
                  <span className='text-pw-text font-bold text-emerald-400'>
                    {audioMetadata.estimatedBpm} BPM
                  </span>
                </div>
                <div>
                  <span className='text-pw-muted block'>Sample Rate:</span>
                  <span className='text-pw-text font-bold'>
                    {audioMetadata.sampleRate} Hz
                  </span>
                </div>
                <div>
                  <span className='text-pw-muted block'>Channels:</span>
                  <span className='text-pw-text font-bold'>
                    {audioMetadata.channels === 1 ? 'Mono' : 'Stereo'}
                  </span>
                </div>
                <div>
                  <span className='text-pw-muted block'>Avg Volume:</span>
                  <span className='text-pw-text font-bold'>
                    {(audioMetadata.averageVolume * 100).toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Trim Sliders */}
              <div className='border-t border-white/5 pt-3 space-y-3'>
                <div className='flex justify-between text-[11px] font-mono text-pw-muted'>
                  <span>
                    Trim Region: {formatDuration(trimStart)} to {formatDuration(trimEnd)}
                    s
                  </span>
                  <span>Duration: {formatDuration(trimEnd - trimStart)}</span>
                </div>
                <div className='flex gap-4'>
                  <div className='flex-1'>
                    <label className='text-[10px] text-pw-muted font-bold block mb-1'>
                      Start Cut
                    </label>
                    <ThemedSlider
                      min='0'
                      max={audioMetadata.duration}
                      step='0.1'
                      value={trimStart}
                      onChange={e => {
                        const nextStart = Math.min(Number(e.target.value), trimEnd - 0.1);
                        setTrimStart(nextStart);
                        const nextMaxFade = Math.max(0, (trimEnd - nextStart) / 2);
                        setFadeInSeconds((current) => Math.min(current, nextMaxFade));
                        setFadeOutSeconds((current) => Math.min(current, nextMaxFade));
                      }}
                      className="w-full h-1 accent-pw-primary"
                    />
                  </div>
                  <div className='flex-1'>
                    <label className='text-[10px] text-pw-muted font-bold block mb-1'>
                      End Cut
                    </label>
                    <ThemedSlider
                      min='0'
                      max={audioMetadata.duration}
                      step='0.1'
                      value={trimEnd}
                      onChange={e => {
                        const nextEnd = Math.max(Number(e.target.value), trimStart + 0.1);
                        setTrimEnd(nextEnd);
                        const nextMaxFade = Math.max(0, (nextEnd - trimStart) / 2);
                        setFadeInSeconds((current) => Math.min(current, nextMaxFade));
                        setFadeOutSeconds((current) => Math.min(current, nextMaxFade));
                      }}
                      className="w-full h-1 accent-pw-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-white/5 pt-3">
                  <div className="min-w-0">
                    <label className="text-[10px] text-pw-muted font-bold block mb-1">
                      Fade In: {formatDuration(fadeInSeconds)}
                    </label>
                    <ThemedSlider
                      min="0"
                      max={maxFadeSeconds}
                      step="0.05"
                      value={Math.min(fadeInSeconds, maxFadeSeconds)}
                      onChange={(event) => setFadeInSeconds(Math.min(Number(event.target.value), maxFadeSeconds))}
                      className="w-full h-1 accent-pw-primary"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="text-[10px] text-pw-muted font-bold block mb-1">
                      Fade Out: {formatDuration(fadeOutSeconds)}
                    </label>
                    <ThemedSlider
                      min="0"
                      max={maxFadeSeconds}
                      step="0.05"
                      value={Math.min(fadeOutSeconds, maxFadeSeconds)}
                      onChange={(event) => setFadeOutSeconds(Math.min(Number(event.target.value), maxFadeSeconds))}
                      className="w-full h-1 accent-pw-primary"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] text-pw-muted">
                  <input
                    type="checkbox"
                    checked={normalizeAudio}
                    onChange={(event) => setNormalizeAudio(event.target.checked)}
                    disabled={isBatchExporting}
                    className="accent-pw-primary"
                  />
                  Normalize peak volume before WAV export
                </label>

                <div className="rounded-xl border border-white/10 bg-black/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">Batch segments</p>
                      <p className="text-[10px] text-pw-muted">{segments.length}/50 saved ranges</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleAddSegment}
                      disabled={!uploadedFile || segments.length >= 50}
                      className="h-8 px-3 text-[10px]"
                    >
                      Add current range
                    </Button>
                  </div>
                  {segments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {segments.map((segment, index) => (
                        <button
                          key={`${segment.startTime}-${segment.endTime}-${index}`}
                          type="button"
                          onClick={() => removeSegment(index)}
                          className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-pw-muted hover:text-white"
                          title="Remove this segment"
                        >
                          {index + 1}. {formatDuration(segment.startTime)}–{formatDuration(segment.endTime)} ×
                        </button>
                      ))}
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleExportSegments}
                    disabled={!uploadedFile || isBatchExporting}
                    className="h-9 w-full text-xs"
                  >
                    {isBatchExporting ? 'Preparing segments…' : `Prepare ${segments.length || 1} WAV segment(s)`}
                  </Button>
                  {isBatchExporting && (
                    <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
                      <div className="flex items-center justify-between text-[10px] text-pw-muted">
                        <span>Processing locally</span>
                        <span className="font-mono">{exportProgress}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-pw-primary transition-[width]" style={{ width: exportProgress + '%' }} />
                      </div>
                      <Button type="button" variant="outline" onClick={handleCancelExport} className="h-8 w-full text-xs">
                        Cancel export
                      </Button>
                    </div>
                  )}
                  {segmentExports.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {segmentExports.map((item, index) => (
                        <a
                          key={item.url}
                          href={item.url}
                          download={item.name}
                          className="rounded-md border border-pw-primary/20 bg-pw-primary/10 px-2 py-1 text-[10px] text-pw-primary hover:bg-pw-primary/20"
                        >
                          Download segment {index + 1}
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[10px] font-mono text-pw-muted">PCM WAV</span>
                  <Button
                    variant="outline"
                    onClick={handlePreviewTrim}
                    className="h-10 font-bold text-xs flex-1 gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Preview Selection
                  </Button>
                  <Button
                    onClick={handleExportTrimmed}
                    disabled={!uploadedFile || isBatchExporting}
                    className="h-10 btn-primary font-bold text-xs flex-1 gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isBatchExporting ? 'Exporting...' : 'Export WAV'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
        )}
      </div>
      <div className='divider my-5 sm:hidden' />
    </Card>
  );
}
