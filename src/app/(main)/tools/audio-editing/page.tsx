import { createProductPageMetadata } from "@/lib/seo/metadata";
import AudioVisualizer from '@/components/dev-engines/AudioVisualizer';

export const metadata = createProductPageMetadata({
  title: "Audio Editor & Analyzer",
  description: "Inspect local audio tracks, view waveforms, estimate tempo and key, trim segments, apply fades and export WAV audio.",
  path: "/tools/audio-editing",
  keywords: ["audio editor","audio trim","waveform generator","WAV export"],
  
});

export default function AudioEditingUserPage() {
  return (
    <div className="container mx-auto px-6 py-12 max-w-4xl min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold font-display">Audio Editor & Analyzer</h1>
        <p className="text-pw-muted text-sm mt-1">Upload an audio track to inspect its waveform, estimate tempo and key, select ranges, apply fades, normalize and export WAV segments.</p>
      </div>
      <AudioVisualizer showSynthesizer={false} />
    </div>
  );
}
