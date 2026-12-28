import { createProductPageMetadata } from "@/lib/seo/metadata";
import AudioVisualizer from '@/components/dev-engines/AudioVisualizer';

export const metadata = createProductPageMetadata({
  title: "Audio Synthesizer & Editor",
  description: "Create waveforms, inspect audio, trim tracks and export supported audio formats locally in your browser.",
  path: "/tools/audio-editing",
  keywords: ["audio editor","audio trim","waveform generator","WAV export"],
  
});

export default function AudioEditingUserPage() {
  return (
    <div className="container mx-auto px-6 py-12 max-w-4xl min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold font-display">Audio Synthesizer & Editor</h1>
        <p className="text-pw-muted text-sm mt-1">Synthesize custom frequency waveforms, upload audio tracks, analyze tempos, keys, and export trimmed WAV segments.</p>
      </div>
      <AudioVisualizer showSynthesizer={false} />
    </div>
  );
}
