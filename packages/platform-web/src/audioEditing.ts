import {
  MAX_AUDIO_UPLOAD_BYTES,
  MAX_AUDIO_EXPORT_BYTES,
  MAX_AUDIO_BATCH_EXPORT_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  MAX_AUDIO_BATCH_EXPORT_SECONDS,
  MAX_AUDIO_SEGMENTS,
  MAX_DECODED_AUDIO_SAMPLES,
} from "./mediaLimits.js";

export { MAX_AUDIO_UPLOAD_BYTES, MAX_AUDIO_EXPORT_BYTES, MAX_AUDIO_BATCH_EXPORT_BYTES, MAX_AUDIO_DURATION_SECONDS, MAX_AUDIO_BATCH_EXPORT_SECONDS, MAX_AUDIO_SEGMENTS };

// ============================================================
// Audio Editing Engine — For developers AND musicians
// Synthesis, analysis, effects, frequency tools, WAV export
// Beat detector, BPM estimator, scale detector, chord builder
// ============================================================

export type WaveType = 'sine' | 'square' | 'sawtooth' | 'triangle' | 'custom';

export interface ToneResult {
  frequency: number;
  note: string; // e.g. "A4"
  duration: number;
  waveType: string;
  volume: number;
  status: 'playing' | 'stopped' | 'unsupported';
}

export interface AudioSegmentRange {
  startTime: number;
  endTime: number;
}

export interface AudioTrimOptions {
  fadeInSeconds?: number;
  fadeOutSeconds?: number;
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
  normalize?: boolean;
  targetPeak?: number;
}

function audioAbortError(): Error {
  const error = new Error("Audio export was cancelled.");
  error.name = "AbortError";
  return error;
}

function throwIfAudioAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw audioAbortError();
}

/** Return copied channel buffers with linear fades applied at both ends. */
function normalizeAudioInPlace(
  channels: Float32Array[],
  targetPeak = 0.98,
): void {
  if (!Number.isFinite(targetPeak) || targetPeak <= 0 || targetPeak > 1) {
    throw new RangeError("Audio normalization target must be greater than zero and at most one.");
  }
  let peak = 0;
  for (const channel of channels) {
    for (let index = 0; index < channel.length; index += 1) {
      peak = Math.max(peak, Math.abs(channel[index]));
    }
  }
  if (peak <= 1e-8) return;
  const gain = targetPeak / peak;
  for (const channel of channels) {
    for (let index = 0; index < channel.length; index += 1) {
      channel[index] *= gain;
    }
  }
}

/** Return copied channel buffers normalized to a target peak without mutating input. */
export function normalizeAudioChannels(
  channels: readonly Float32Array[],
  targetPeak = 0.98,
): Float32Array[] {
  const copies = channels.map((channel) => channel.slice());
  if (!copies.length || !copies[0].length || copies.some((channel) => channel.length !== copies[0].length)) {
    throw new Error("Audio channel data is empty or inconsistent.");
  }
  normalizeAudioInPlace(copies, targetPeak);
  return copies;
}

function applyAudioFadesInPlace(
  channels: Float32Array[],
  sampleRate: number,
  options: AudioTrimOptions = {},
): void {
  const frameCount = channels[0]?.length ?? 0;
  if (!channels.length || !frameCount || channels.some((channel) => channel.length !== frameCount)) {
    throw new Error("Audio channel data is empty or inconsistent.");
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error("Invalid audio sample rate.");
  }

  const fadeInSeconds = options.fadeInSeconds ?? 0;
  const fadeOutSeconds = options.fadeOutSeconds ?? 0;
  if (
    !Number.isFinite(fadeInSeconds) ||
    !Number.isFinite(fadeOutSeconds) ||
    fadeInSeconds < 0 ||
    fadeOutSeconds < 0
  ) {
    throw new RangeError("Fade durations must be zero or greater.");
  }

  const fadeInFrames = Math.round(fadeInSeconds * sampleRate);
  const fadeOutFrames = Math.round(fadeOutSeconds * sampleRate);
  if (fadeInFrames + fadeOutFrames > frameCount) {
    throw new RangeError("Fade durations exceed the selected audio segment.");
  }

  for (const output of channels) {
    if (fadeInFrames === 1) output[0] = 0;
    else {
      for (let index = 0; index < fadeInFrames; index += 1) {
        output[index] *= index / (fadeInFrames - 1);
      }
    }
    if (fadeOutFrames === 1) output[frameCount - 1] = 0;
    else {
      const start = frameCount - fadeOutFrames;
      for (let index = 0; index < fadeOutFrames; index += 1) {
        output[start + index] *= (fadeOutFrames - 1 - index) / (fadeOutFrames - 1);
      }
    }
  }
  if (options.normalize) {
    normalizeAudioInPlace(channels, options.targetPeak ?? 0.98);
  }
}

/** Return copied channel buffers with linear fades applied at both ends. */
export function applyAudioFades(
  channels: readonly Float32Array[],
  sampleRate: number,
  options: AudioTrimOptions = {},
): Float32Array[] {
  const copies = channels.map((channel) => channel.slice());
  applyAudioFadesInPlace(copies, sampleRate, options);
  return copies;
}

/** Generate a truthful local preview for the selected oscillator shape. */
export function createOscillatorPreview(
  waveType: OscillatorType,
  sampleCount = 64,
  cycles = 2,
): number[] {
  if (!Number.isInteger(sampleCount) || sampleCount < 8 || sampleCount > 2048) {
    throw new RangeError("Waveform preview sample count must be between 8 and 2,048.");
  }
  if (!Number.isFinite(cycles) || cycles <= 0 || cycles > 32) {
    throw new RangeError("Waveform preview cycles must be greater than zero and at most 32.");
  }

  return Array.from({ length: sampleCount }, (_, index) => {
    const phase = ((index / sampleCount) * cycles) % 1;
    let sample: number;
    switch (waveType) {
      case "square":
        sample = phase < 0.5 ? 1 : -1;
        break;
      case "sawtooth":
        sample = 2 * phase - 1;
        break;
      case "triangle":
        sample = 1 - 4 * Math.abs(phase - 0.5);
        break;
      case "sine":
      default:
        sample = Math.sin(phase * Math.PI * 2);
        break;
    }
    return Number(Math.max(0, Math.min(1, Math.abs(sample))).toFixed(3));
  });
}

export interface AudioMetadata {
  name?: string;
  size?: number;
  duration: number; // seconds
  channels: number;
  sampleRate: number;
  bitDepth?: number;
  peakAmplitude: number; // 0.0 – 1.0
  rmsLevel: number; // RMS loudness 0.0 – 1.0
  estimatedTempo?: number; // BPM estimate
  dominantFrequency?: number; // Hz
  frequencyBands: { bass: number; mid: number; treble: number }; // energy %
  estimatedKey: string;
  estimatedBpm: number;
  averageVolume: number;
  waveform: number[];
}

export interface AudioNote {
  name: string; // e.g. "A4"
  frequency: number;
  midi: number; // MIDI note number
  octave: number;
}

export interface NoteResult {
  note: string;
  octave: number;
  frequency: number;
  midi: number;
  cents: number; // cents deviation from perfect pitch
  inTune: boolean;
}

export interface ScaleResult {
  root: string;
  type: 'major' | 'minor' | 'pentatonic' | 'blues' | 'chromatic';
  notes: AudioNote[];
  frequencies: number[];
}

export interface ChordResult {
  name: string;
  root: string;
  type: string; // major, minor, dim, aug, 7th, maj7, etc.
  notes: AudioNote[];
  frequencies: number[];
}

// MIDI note number → note name + octave
const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];
const A4_FREQ = 440;
const A4_MIDI = 69;

async function assertAudioFileWithinBrowserLimits(file: File, signal?: AbortSignal): Promise<void> {
  if (!file.size) throw new Error("The selected audio file is empty.");
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error(`Audio files must be under ${Math.round(MAX_AUDIO_UPLOAD_BYTES / (1024 * 1024))} MB for local editing.`);
  }
  if (typeof document === "undefined") {
    throw new Error("Audio metadata inspection requires a browser environment.");
  }

  const objectUrl = URL.createObjectURL(file);
  const audio = document.createElement("audio");
  audio.preload = "metadata";
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      let settled = false;
      const timeout = window.setTimeout(() => {
        finish(new Error("The browser could not read this audio file's duration."));
      }, 15_000);
      const cleanup = () => {
        window.clearTimeout(timeout);
        audio.removeEventListener("loadedmetadata", onLoaded);
        audio.removeEventListener("error", onError);
        signal?.removeEventListener("abort", onAbort);
        audio.removeAttribute("src");
        try { audio.load(); } catch { /* Metadata cleanup is best effort. */ }
      };
      const finish = (error?: Error, value?: number) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve(value ?? 0);
      };
      const onLoaded = () => {
        const value = audio.duration;
        if (!Number.isFinite(value) || value <= 0) {
          finish(new Error("The browser could not determine this audio file's duration."));
        } else {
          finish(undefined, value);
        }
      };
      const onError = () => finish(new Error("The selected audio file could not be read."));
      const onAbort = () => finish(audioAbortError());
      audio.addEventListener("loadedmetadata", onLoaded, { once: true });
      audio.addEventListener("error", onError, { once: true });
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) {
        finish(audioAbortError());
        return;
      }
      audio.src = objectUrl;
      audio.load();
    });

    if (duration > MAX_AUDIO_DURATION_SECONDS) {
      throw new Error(`Web audio editing is limited to ${Math.round(MAX_AUDIO_DURATION_SECONDS / 60)} minutes per source file to protect device memory.`);
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
// Major scale intervals (semitones)
const SCALE_INTERVALS: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

// Chord intervals (semitones from root)
const CHORD_INTERVALS: Record<string, { intervals: number[]; name: string }> = {
  major: { intervals: [0, 4, 7], name: 'Major' },
  minor: { intervals: [0, 3, 7], name: 'Minor' },
  dim: { intervals: [0, 3, 6], name: 'Diminished' },
  aug: { intervals: [0, 4, 8], name: 'Augmented' },
  '7': { intervals: [0, 4, 7, 10], name: 'Dominant 7th' },
  maj7: { intervals: [0, 4, 7, 11], name: 'Major 7th' },
  min7: { intervals: [0, 3, 7, 10], name: 'Minor 7th' },
  sus2: { intervals: [0, 2, 7], name: 'Sus2' },
  sus4: { intervals: [0, 5, 7], name: 'Sus4' },
  dim7: { intervals: [0, 3, 6, 9], name: 'Diminished 7th' },
  '9': { intervals: [0, 4, 7, 10, 14], name: 'Dominant 9th' },
};

export class AudioEditingEngine {
  private audioCtx: AudioContext | null = null;
  private currentNodes: AudioNode[] = [];

  // ---- Synthesis ----

  /** Play a tone at a given frequency, wave type, and volume */
  public generateTone(
    frequencyHz: number,
    durationSec = 1.5,
    waveType: WaveType = 'sine',
    volume = 0.5,
  ): ToneResult {
    const note = this.frequencyToNote(frequencyHz).note;
    if (typeof window === 'undefined') {
      return {
        frequency: frequencyHz,
        note,
        duration: durationSec,
        waveType,
        volume,
        status: 'unsupported',
      };
    }
    try {
      this.stop();
      const ctx = this._getCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = waveType as OscillatorType;
      osc.frequency.setValueAtTime(frequencyHz, ctx.currentTime);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + durationSec,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationSec);
      this.currentNodes = [osc, gain];
      return {
        frequency: frequencyHz,
        note,
        duration: durationSec,
        waveType,
        volume,
        status: 'playing',
      };
    } catch {
      return {
        frequency: frequencyHz,
        note,
        duration: durationSec,
        waveType,
        volume,
        status: 'stopped',
      };
    }
  }

  /** Play a musical note by name (e.g. "A4", "C#3", "Eb5") */
  public playNote(
    noteName: string,
    durationSec = 1.0,
    waveType: WaveType = 'sine',
    volume = 0.5,
  ): ToneResult {
    const freq = this.noteToFrequency(noteName);
    return this.generateTone(freq, durationSec, waveType, volume);
  }

  /** Play a chord: root note + chord type (e.g. "C4", "major") */
  public playChord(
    rootNote: string,
    chordType: string = 'major',
    durationSec = 1.5,
    volume = 0.35,
  ): ChordResult {
    const chord = this.buildChord(rootNote, chordType);
    if (typeof window !== 'undefined') {
      try {
        this.stop();
        const ctx = this._getCtx();
        chord.frequencies.forEach((freq) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(volume, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(
            0.001,
            ctx.currentTime + durationSec,
          );
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + durationSec);
          this.currentNodes.push(osc, gain);
        });
      } catch {
        /* no-op */
      }
    }
    return chord;
  }

  /** Play a scale (ascending) starting at rootNote */
  public playScale(
    rootNote: string,
    scaleType: keyof typeof SCALE_INTERVALS = 'major',
    noteGapSec = 0.3,
  ): ScaleResult {
    const scale = this.buildScale(rootNote, scaleType);
    if (typeof window !== 'undefined') {
      try {
        const ctx = this._getCtx();
        let time = ctx.currentTime + 0.05;
        scale.frequencies.forEach((freq) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, time);
          gain.gain.setValueAtTime(0.4, time);
          gain.gain.exponentialRampToValueAtTime(
            0.001,
            time + noteGapSec * 0.9,
          );
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(time);
          osc.stop(time + noteGapSec);
          time += noteGapSec;
        });
      } catch {
        /* no-op */
      }
    }
    return scale;
  }

  /** Stop all currently playing audio */
  public stop(): void {
    this.currentNodes.forEach((node) => {
      try {
        (node as OscillatorNode).stop?.();
      } catch {}
      try {
        node.disconnect();
      } catch {}
    });
    this.currentNodes = [];
  }

  /** Stop active synthesis and release the Web Audio context on teardown. */
  public dispose(): void {
    this.stop();
    const context = this.audioCtx;
    this.audioCtx = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => undefined);
    }
  }

  // ---- Frequency & Note Utilities ----

  /** Convert MIDI note number to frequency (Hz) */
  public midiToFrequency(midi: number): number {
    return Number((A4_FREQ * Math.pow(2, (midi - A4_MIDI) / 12)).toFixed(4));
  }

  /** Convert frequency (Hz) to nearest note + cents deviation */
  public frequencyToNote(freq: number): NoteResult {
    const midi = 12 * Math.log2(freq / A4_FREQ) + A4_MIDI;
    const roundedMidi = Math.round(midi);
    const cents = Math.round((midi - roundedMidi) * 100);
    const octave = Math.floor(roundedMidi / 12) - 1;
    const noteName = NOTE_NAMES[roundedMidi % 12];
    return {
      note: `${noteName}${octave}`,
      octave,
      frequency: Number(freq.toFixed(2)),
      midi: roundedMidi,
      cents,
      inTune: Math.abs(cents) <= 5,
    };
  }

  /** Convert note name to frequency (e.g. "A4" → 440) */
  public noteToFrequency(note: string): number {
    const m = note.match(/^([A-G][#b]?)(\d+)$/);
    if (!m) return 440;
    const sharp = m[1].replace('b', '#').replace(/([A-G])#/, (_, n) => {
      const flat = {
        Cb: 'B',
        Db: 'C#',
        Eb: 'D#',
        Fb: 'E',
        Gb: 'F#',
        Ab: 'G#',
        Bb: 'A#',
      }[m[1]];
      return flat ?? n + '#';
    });
    const noteIdx =
      NOTE_NAMES.indexOf(m[1]) !== -1 ?
        NOTE_NAMES.indexOf(m[1])
      : NOTE_NAMES.indexOf(sharp);
    const octaveNum = parseInt(m[2]);
    const midi = (octaveNum + 1) * 12 + noteIdx;
    return this.midiToFrequency(midi);
  }

  /** Build a Note object from a note name */
  public buildNote(noteName: string): AudioNote {
    const freq = this.noteToFrequency(noteName);
    const m = noteName.match(/^([A-G][#b]?)(\d+)$/);
    const octave = m ? parseInt(m[2]) : 4;
    const name = m ? m[1] : 'A';
    const noteIdx = NOTE_NAMES.indexOf(name);
    const midi = (octave + 1) * 12 + noteIdx;
    return { name: noteName, frequency: Number(freq.toFixed(2)), midi, octave };
  }

  /** Build a full scale starting from rootNote */
  public buildScale(
    rootNote: string,
    type: keyof typeof SCALE_INTERVALS = 'major',
  ): ScaleResult {
    const intervals = SCALE_INTERVALS[type] ?? SCALE_INTERVALS.major;
    const rootFreq = this.noteToFrequency(rootNote);
    const m = rootNote.match(/^([A-G][#b]?)(\d+)$/);
    const rootMidi =
      m ? (parseInt(m[2]) + 1) * 12 + NOTE_NAMES.indexOf(m[1]) : A4_MIDI;
    const root = m?.[1] ?? 'A';

    const notes: AudioNote[] = intervals.map((i) => {
      const midi = rootMidi + i;
      const freq = this.midiToFrequency(midi);
      const octave = Math.floor(midi / 12) - 1;
      const name = NOTE_NAMES[midi % 12];
      return {
        name: `${name}${octave}`,
        frequency: Number(freq.toFixed(2)),
        midi,
        octave,
      };
    });

    return {
      root,
      type: type as ScaleResult['type'],
      notes,
      frequencies: notes.map((n) => n.frequency),
    };
  }

  /** Build a chord from root note + chord type */
  public buildChord(
    rootNote: string,
    chordType: string = 'major',
  ): ChordResult {
    const chord = CHORD_INTERVALS[chordType] ?? CHORD_INTERVALS.major;
    const m = rootNote.match(/^([A-G][#b]?)(\d+)$/);
    const rootMidi =
      m ? (parseInt(m[2]) + 1) * 12 + NOTE_NAMES.indexOf(m[1]) : A4_MIDI;
    const root = m?.[1] ?? 'A';

    const notes: AudioNote[] = chord.intervals.map((i) => {
      const midi = rootMidi + i;
      const freq = this.midiToFrequency(midi);
      const octave = Math.floor(midi / 12) - 1;
      const name = NOTE_NAMES[midi % 12];
      return {
        name: `${name}${octave}`,
        frequency: Number(freq.toFixed(2)),
        midi,
        octave,
      };
    });

    return {
      name: `${root} ${chord.name}`,
      root,
      type: chordType,
      notes,
      frequencies: notes.map((n) => n.frequency),
    };
  }

  /** List all chord types available */
  public listChordTypes(): string[] {
    return Object.keys(CHORD_INTERVALS);
  }

  /** List all scale types available */
  public listScaleTypes(): string[] {
    return Object.keys(SCALE_INTERVALS);
  }

  // ---- Audio Analysis (from AudioBuffer) ----

  /** Analyze an AudioBuffer for metadata: peak, RMS, frequency bands, tempo estimate */
  /** Analyze decoded audio using sampled waveform, spectral bands, key and tempo. */
  public analyzeBuffer(buffer: AudioBuffer): AudioMetadata {
    const data = buffer.getChannelData(0);
    const length = data.length;
    if (!length || !Number.isFinite(buffer.duration) || buffer.duration <= 0) {
      throw new Error("Audio buffer is empty or invalid.");
    }
    if (buffer.length * buffer.numberOfChannels > MAX_DECODED_AUDIO_SAMPLES) {
      throw new Error("This audio is too long or large for safe in-browser analysis.");
    }

    let peak = 0;
    let rmsSum = 0;
    for (let index = 0; index < length; index += 1) {
      const sample = data[index];
      const absolute = Math.abs(sample);
      if (absolute > peak) peak = absolute;
      rmsSum += sample * sample;
    }

    const rms = Math.sqrt(rmsSum / length);
    const frequencyBands = this._estimateFrequencyBands(data, buffer.sampleRate);
    const chromagram = this._computeChromagram(data, buffer.sampleRate);
    const waveform = this._buildWaveform(data, 64);

    return {
      duration: Number(buffer.duration.toFixed(2)),
      channels: buffer.numberOfChannels,
      sampleRate: buffer.sampleRate,
      peakAmplitude: Number(peak.toFixed(4)),
      rmsLevel: Number(rms.toFixed(4)),
      frequencyBands,
      averageVolume: Number(rms.toFixed(3)),
      estimatedBpm: this._estimateTempo(data, buffer.sampleRate),
      estimatedKey: this._chromagramToKey(chromagram),
      waveform,
    };
  }

  private _computeChromagram(data: Float32Array, sampleRate: number): number[] {
    const fftSize = 2048;
    const chromagram = new Array(12).fill(0);
    const real = new Float32Array(fftSize);
    const imaginary = new Float32Array(fftSize);
    const windowFn = this._hannWindow(fftSize);
    const availableFrames = Math.max(1, Math.floor((data.length - fftSize) / 1024) + 1);
    const frameCount = Math.min(128, availableFrames);
    const frameStep = frameCount > 1
      ? Math.floor((data.length - fftSize) / (frameCount - 1))
      : 0;

    for (let frame = 0; frame < frameCount; frame += 1) {
      const offset = frame * frameStep;
      for (let index = 0; index < fftSize; index += 1) {
        real[index] = (data[offset + index] ?? 0) * windowFn[index];
        imaginary[index] = 0;
      }
      this._fft(real, imaginary);

      for (let bin = 1; bin <= fftSize / 2; bin += 1) {
        const frequency = (bin * sampleRate) / fftSize;
        if (frequency < 27.5 || frequency > 5000) continue;
        const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
        const pitchClass = ((midi % 12) + 12) % 12;
        chromagram[pitchClass] += Math.hypot(real[bin], imaginary[bin]);
      }
    }

    return chromagram;
  }

  private _chromagramToKey(chromagram: number[]): string {
    const majorProfile = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
    const minorProfile = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
    const totalEnergy = chromagram.reduce((sum, value) => sum + value, 0);
    if (!Number.isFinite(totalEnergy) || totalEnergy < 1e-6) return "Unknown";

    let bestScore = Number.NEGATIVE_INFINITY;
    let bestTonic = 0;
    let bestMode: "major" | "minor" = "major";

    for (let tonic = 0; tonic < 12; tonic += 1) {
      const majorScore = majorProfile.reduce(
        (sum, weight, degree) => sum + weight * chromagram[(tonic + degree) % 12],
        0,
      );
      if (majorScore > bestScore) {
        bestScore = majorScore;
        bestTonic = tonic;
        bestMode = "major";
      }

      const minorScore = minorProfile.reduce(
        (sum, weight, degree) => sum + weight * chromagram[(tonic + degree) % 12],
        0,
      );
      if (minorScore > bestScore) {
        bestScore = minorScore;
        bestTonic = tonic;
        bestMode = "minor";
      }
    }

    return `${NOTE_NAMES[bestTonic]} ${bestMode}`;
  }

  private _fft(real: Float32Array, imaginary: Float32Array): void {
    const length = real.length;
    if (length <= 1 || (length & (length - 1)) !== 0) return;

    for (let index = 1, reversed = 0; index < length; index += 1) {
      let bit = length >> 1;
      while (reversed & bit) {
        reversed ^= bit;
        bit >>= 1;
      }
      reversed ^= bit;
      if (index < reversed) {
        [real[index], real[reversed]] = [real[reversed], real[index]];
        [imaginary[index], imaginary[reversed]] = [imaginary[reversed], imaginary[index]];
      }
    }

    for (let size = 2; size <= length; size <<= 1) {
      const halfSize = size >> 1;
      const angleStep = (-2 * Math.PI) / size;
      for (let start = 0; start < length; start += size) {
        for (let offset = 0; offset < halfSize; offset += 1) {
          const angle = angleStep * offset;
          const cosine = Math.cos(angle);
          const sine = Math.sin(angle);
          const even = start + offset;
          const odd = even + halfSize;
          const transformedReal = cosine * real[odd] - sine * imaginary[odd];
          const transformedImaginary = cosine * imaginary[odd] + sine * real[odd];

          real[odd] = real[even] - transformedReal;
          imaginary[odd] = imaginary[even] - transformedImaginary;
          real[even] += transformedReal;
          imaginary[even] += transformedImaginary;
        }
      }
    }
  }

  private _hannWindow(length: number): Float32Array {
    const window = new Float32Array(length);
    for (let index = 0; index < length; index += 1) {
      window[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (length - 1));
    }
    return window;
  }

  private _estimateFrequencyBands(
    data: Float32Array,
    sampleRate: number,
  ): { bass: number; mid: number; treble: number } {
    const fftSize = 2048;
    const hopSize = 1024;
    const availableFrames = Math.max(1, Math.floor((data.length - fftSize) / hopSize) + 1);
    const frameCount = Math.min(128, availableFrames);
    const frameStep = frameCount > 1
      ? Math.floor((data.length - fftSize) / (frameCount - 1))
      : 0;
    const window = this._hannWindow(fftSize);
    const real = new Float32Array(fftSize);
    const imaginary = new Float32Array(fftSize);
    let bass = 0;
    let mid = 0;
    let treble = 0;

    for (let frame = 0; frame < frameCount; frame += 1) {
      const offset = frame * frameStep;
      for (let index = 0; index < fftSize; index += 1) {
        real[index] = (data[offset + index] ?? 0) * window[index];
        imaginary[index] = 0;
      }
      this._fft(real, imaginary);
      for (let bin = 1; bin <= fftSize / 2; bin += 1) {
        const frequency = (bin * sampleRate) / fftSize;
        const energy = real[bin] ** 2 + imaginary[bin] ** 2;
        if (frequency < 250) bass += energy;
        else if (frequency < 4000) mid += energy;
        else treble += energy;
      }
    }

    const total = bass + mid + treble;
    if (total <= 0) return { bass: 0, mid: 0, treble: 0 };
    return {
      bass: Number(((bass / total) * 100).toFixed(2)),
      mid: Number(((mid / total) * 100).toFixed(2)),
      treble: Number(((treble / total) * 100).toFixed(2)),
    };
  }

  private _buildWaveform(data: Float32Array, buckets: number): number[] {
    const peak = data.reduce((maximum, sample) => Math.max(maximum, Math.abs(sample)), 0);
    if (peak <= 0) return Array.from({ length: buckets }, () => 0);
    return Array.from({ length: buckets }, (_, bucket) => {
      const start = Math.floor((bucket * data.length) / buckets);
      const end = Math.max(start + 1, Math.floor(((bucket + 1) * data.length) / buckets));
      let bucketPeak = 0;
      for (let index = start; index < end; index += 1) {
        bucketPeak = Math.max(bucketPeak, Math.abs(data[index]));
      }
      return Number((bucketPeak / peak).toFixed(3));
    });
  }

  /** Decode and analyze uploaded audio locally; never return fabricated metadata. */
  public async analyzeUploadedAudio(file: File, signal?: AbortSignal): Promise<AudioMetadata> {
    throwIfAudioAborted(signal);
    await assertAudioFileWithinBrowserLimits(file, signal);
    throwIfAudioAborted(signal);
    if (typeof window === "undefined") {
      throw new Error("Audio decoding requires a browser environment.");
    }

    const AudioContextConstructor =
      window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) throw new Error("Web Audio decoding is not supported.");

    const context = new AudioContextConstructor();
    try {
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      throwIfAudioAborted(signal);
      if (decoded.length * decoded.numberOfChannels > MAX_DECODED_AUDIO_SAMPLES) {
        throw new Error("This audio is too long or large for safe in-browser analysis.");
      }
      return {
        ...this.analyzeBuffer(decoded),
        name: file.name,
        size: file.size,
      };
    } finally {
      if (context.state !== "closed") await context.close().catch(() => undefined);
    }
  }

  /** Trim and preserve every decoded channel in a valid PCM WAV output. */
  public async trimAudio(
    file: File,
    startTime: number,
    endTime: number,
    options: AudioTrimOptions = {},
  ): Promise<Blob> {
    const [blob] = await this.trimAudioSegments(
      file,
      [{ startTime, endTime }],
      options,
    );
    return blob;
  }

  /** Decode once and export multiple selected segments as independent WAV files. */
  public async trimAudioSegments(
    file: File,
    segments: readonly AudioSegmentRange[],
    options: AudioTrimOptions = {},
  ): Promise<Blob[]> {
    throwIfAudioAborted(options.signal);
    await assertAudioFileWithinBrowserLimits(file, options.signal);
    throwIfAudioAborted(options.signal);

    if (!segments.length || segments.length > MAX_AUDIO_SEGMENTS) {
      throw new RangeError(`Choose between 1 and ${MAX_AUDIO_SEGMENTS} audio segments.`);
    }
    const totalSelectedSeconds = segments.reduce(
      (total, segment) => total + Math.max(0, segment.endTime - segment.startTime),
      0,
    );
    if (totalSelectedSeconds > MAX_AUDIO_BATCH_EXPORT_SECONDS) {
      throw new RangeError("The combined audio export is too long for a browser session. Export fewer or shorter segments.");
    }
    if (typeof window === "undefined") {
      throw new Error("Audio decoding requires a browser environment.");
    }

    const AudioContextConstructor =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) throw new Error("Web Audio decoding is not supported.");

    const context = new AudioContextConstructor();
    try {
      options.onProgress?.(5);
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      throwIfAudioAborted(options.signal);
      if (decoded.length * decoded.numberOfChannels > MAX_DECODED_AUDIO_SAMPLES) {
        throw new Error("This audio is too long or large for safe in-browser trimming.");
      }
      options.onProgress?.(25);

      const sourceChannels = Array.from(
        { length: decoded.numberOfChannels },
        (_, channel) => decoded.getChannelData(channel),
      );
      const outputs: Blob[] = [];
      let totalOutputBytes = 0;

      for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex += 1) {
        throwIfAudioAborted(options.signal);
        const { startTime, endTime } = segments[segmentIndex];
        if (
          !Number.isFinite(startTime) ||
          !Number.isFinite(endTime) ||
          startTime < 0 ||
          endTime <= startTime ||
          endTime > decoded.duration + 0.05
        ) {
          throw new Error("One of the selected audio segments has an invalid time range.");
        }

        const startSample = Math.min(decoded.length, Math.floor(startTime * decoded.sampleRate));
        const endSample = Math.min(decoded.length, Math.floor(endTime * decoded.sampleRate));
        if (endSample <= startSample) {
          throw new Error("One of the selected audio segments is too short.");
        }

        const estimatedBytes =
          44 + (endSample - startSample) * decoded.numberOfChannels * 2;
        if (totalOutputBytes + estimatedBytes > MAX_AUDIO_BATCH_EXPORT_BYTES) {
          throw new Error("The combined WAV export exceeds the browser memory limit. Export fewer or shorter segments.");
        }

        // Slice once, then apply fades in-place to avoid a second full PCM copy.
        const channels = sourceChannels.map((channel) =>
          channel.slice(startSample, endSample),
        );
        applyAudioFadesInPlace(channels, decoded.sampleRate, options);

        const segmentBase = 25 + (segmentIndex / segments.length) * 75;
        const segmentSpan = 75 / segments.length;
        const blob = await this.encodeWAVChannelsChunked(
          channels,
          decoded.sampleRate,
          options.signal,
          (progress) => options.onProgress?.(segmentBase + (progress / 100) * segmentSpan),
        );
        totalOutputBytes += blob.size;
        if (totalOutputBytes > MAX_AUDIO_BATCH_EXPORT_BYTES) {
          throw new Error("The combined WAV export exceeds the browser memory limit. Export fewer or shorter segments.");
        }
        outputs.push(blob);
      }

      options.onProgress?.(100);
      return outputs;
    } finally {
      if (context.state !== "closed") await context.close().catch(() => undefined);
    }
  }

  /** Encode WAV in bounded chunks so large exports yield to the UI and can be cancelled. */
  private async encodeWAVChannelsChunked(
    channels: readonly Float32Array[],
    sampleRate: number,
    signal?: AbortSignal,
    onProgress?: (progress: number) => void,
  ): Promise<Blob> {
    const channelCount = channels.length;
    const frameCount = channels[0]?.length ?? 0;
    if (!channelCount || !frameCount || channels.some((channel) => channel.length !== frameCount)) {
      throw new Error("Audio channel data is empty or inconsistent.");
    }

    const bytesPerSample = 2;
    const blockAlign = channelCount * bytesPerSample;
    const dataSize = frameCount * blockAlign;
    if (!Number.isSafeInteger(dataSize) || dataSize > 0xffffffff - 36) {
      throw new RangeError("The selected WAV export is too large.");
    }

    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const writeString = (offset: number, value: string) => {
      for (let index = 0; index < value.length; index += 1) {
        view.setUint8(offset + index, value.charCodeAt(index));
      }
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channelCount, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    const chunkFrames = 16_384;
    let offset = 44;
    for (let startFrame = 0; startFrame < frameCount; startFrame += chunkFrames) {
      throwIfAudioAborted(signal);
      const endFrame = Math.min(frameCount, startFrame + chunkFrames);
      for (let frame = startFrame; frame < endFrame; frame += 1) {
        for (let channel = 0; channel < channelCount; channel += 1) {
          const sample = Math.max(-1, Math.min(1, channels[channel][frame]));
          view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
          offset += bytesPerSample;
        }
      }
      onProgress?.((endFrame / frameCount) * 100);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    throwIfAudioAborted(signal);
    return new Blob([buffer], { type: "audio/wav" });
  }

  /** Encode interleaved 16-bit PCM WAV while preserving mono/stereo/multichannel audio. */
  public encodeWAVChannels(channels: readonly Float32Array[], sampleRate = 44100): Blob {
    const channelCount = channels.length;
    const frameCount = channels[0]?.length ?? 0;
    if (!channelCount || !frameCount || channels.some((channel) => channel.length !== frameCount)) {
      throw new Error("Audio channel data is empty or inconsistent.");
    }
    if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new Error("Invalid audio sample rate.");
    }

    const bytesPerSample = 2;
    const blockAlign = channelCount * bytesPerSample;
    const dataSize = frameCount * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const writeString = (offset: number, value: string) => {
      for (let index = 0; index < value.length; index += 1) {
        view.setUint8(offset + index, value.charCodeAt(index));
      }
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channelCount, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let frame = 0; frame < frameCount; frame += 1) {
      for (let channel = 0; channel < channelCount; channel += 1) {
        const sample = Math.max(-1, Math.min(1, channels[channel][frame]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += bytesPerSample;
      }
    }

    return new Blob([buffer], { type: "audio/wav" });
  }

  // Encodes raw Float32 array channel into a standardized WAV file blob
  public encodeWAV(samples: Float32Array, sampleRate = 44100): Blob {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    // Helper to write string to DataView
    const writeString = (view: DataView, offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono channel
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    writeString(view, 36, 'data');
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

 
// ---- WAV Export ----

  /** Export a synthesized tone as a WAV Blob */
  public exportWAV (
    frequencyHz: number,
    durationSec = 2.0,
    waveType: WaveType = 'sine',
    volume = 0.5,
    sampleRate = 44100,
  ): Blob {
    const numSamples = Math.floor(sampleRate * durationSec);
    const buffer = new Float32Array(numSamples);

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let s = 0;
      switch (waveType) {
        case 'sine':
          s = Math.sin(2 * Math.PI * frequencyHz * t);
          break;
        case 'square':
          s = Math.sin(2 * Math.PI * frequencyHz * t) >= 0 ? 1 : -1;
          break;
        case 'sawtooth':
          s = 2 * (t * frequencyHz - Math.floor(0.5 + t * frequencyHz));
          break;
        case 'triangle':
          s =
            2 *
              Math.abs(
                2 * (t * frequencyHz - Math.floor(0.5 + t * frequencyHz)),
              ) -
            1;
          break;
        default:
          s = Math.sin(2 * Math.PI * frequencyHz * t);
      }
      // ADSR-like envelope
      const attack = 0.01 * sampleRate,
        release = 0.1 * sampleRate;
      const env =
        i < attack ? i / attack
        : i > numSamples - release ? (numSamples - i) / release
        : 1;
      buffer[i] = s * env * volume;
    }

    const wavBuffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(wavBuffer);
    this._writeWAVHeader(view, sampleRate, numSamples);
    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, buffer[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
    return new Blob([wavBuffer], { type: 'audio/wav' });
  }

  /** Export a chord as WAV */
  public exportChordWAV(
    rootNote: string,
    chordType = 'major',
    durationSec = 2.0,
    sampleRate = 44100,
  ): Blob {
    const chord = this.buildChord(rootNote, chordType);
    const numSamples = Math.floor(sampleRate * durationSec);
    const buffer = new Float32Array(numSamples);

    chord.frequencies.forEach((freq) => {
      for (let i = 0; i < numSamples; i++) {
        const t = i / sampleRate;
        buffer[i] +=
          Math.sin(2 * Math.PI * freq * t) * (0.4 / chord.frequencies.length);
      }
    });

    const wavBuffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(wavBuffer);
    this._writeWAVHeader(view, sampleRate, numSamples);
    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, buffer[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
    return new Blob([wavBuffer], { type: 'audio/wav' });
  }

  // ---- Additional utilities ----

  /** Get frequency in Hz for any MIDI note (0-127) */
  public midiRange(): AudioNote[] {
    return Array.from({ length: 128 }, (_, midi) => {
      const freq = this.midiToFrequency(midi);
      const octave = Math.floor(midi / 12) - 1;
      const name = NOTE_NAMES[midi % 12];
      return {
        name: `${name}${octave}`,
        frequency: Number(freq.toFixed(2)),
        midi,
        octave,
      };
    });
  }

  /** Convert BPM to milliseconds per beat */
  public bpmToMs(bpm: number): number {
    return Number((60000 / bpm).toFixed(2));
  }

  /** Convert milliseconds per beat to BPM */
  public msToBpm(ms: number): number {
    return Number((60000 / ms).toFixed(2));
  }

  // ---- Low-level helpers ----

  private _getCtx(): AudioContext {
    if (typeof window === 'undefined') {
      throw new Error('Web Audio synthesis requires a browser environment.');
    }
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    return this.audioCtx;
  }

  private _estimateTempo(data: Float32Array, sampleRate: number): number {
    const windowSize = Math.max(1, Math.floor(sampleRate * 0.01));
    const frameCount = Math.min(12000, Math.floor(data.length / windowSize));
    if (frameCount < 8) return 0;

    const frameStep = Math.max(1, Math.floor(data.length / frameCount));
    const energies = new Float64Array(frameCount);
    for (let frame = 0; frame < frameCount; frame += 1) {
      const start = frame * frameStep;
      const end = Math.min(data.length, start + windowSize);
      let energy = 0;
      for (let index = start; index < end; index += 1) energy += data[index] ** 2;
      energies[frame] = energy / Math.max(1, end - start);
    }

    const mean = energies.reduce((sum, value) => sum + value, 0) / frameCount;
    const centered = Array.from(energies, (value) => value - mean);
    const frameDuration = frameStep / sampleRate;
    const minLag = Math.max(1, Math.floor(60 / (200 * frameDuration)));
    const maxLag = Math.min(frameCount - 2, Math.ceil(60 / (55 * frameDuration)));
    let bestLag = 0;
    let bestCorrelation = 0;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
      let correlation = 0;
      for (let index = lag; index < frameCount; index += 1) {
        correlation += centered[index] * centered[index - lag];
      }
      if (correlation > bestCorrelation) {
        bestCorrelation = correlation;
        bestLag = lag;
      }
    }

    if (!bestLag || bestCorrelation <= 0) return 0;
    const bpm = 60 / (bestLag * frameDuration);
    return bpm >= 55 && bpm <= 200 ? Math.round(bpm) : 0;
  }

  private _writeWAVHeader(
    view: DataView,
    sampleRate: number,
    numSamples: number,
  ): void {
    const write = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++)
        view.setUint8(offset + i, str.charCodeAt(i));
    };
    write(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    write(36, 'data');
    view.setUint32(40, numSamples * 2, true);
  }
}
