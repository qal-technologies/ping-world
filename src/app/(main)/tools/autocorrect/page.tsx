import { createProductPageMetadata } from "@/lib/seo/metadata";
import AutocorrectStudio from '@/components/dev-engines/AutocorrectStudio';

export const metadata = createProductPageMetadata({
  title: "AutoCorrect Studio",
  description: "Review and improve spelling and text consistency with an interactive correction workspace.",
  path: "/tools/autocorrect",
  keywords: ["spell checker","autocorrect","text correction","proofreading"],
  
});

export default function AutocorrectUserPage() {
  return (
    <div className="container mx-auto px-6 py-12 max-w-4xl min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold font-display">AutoCorrect Studio</h1>
        <p className="text-pw-muted text-sm mt-1">Clean and verify your text with our phonetic typo corrector and live spell checker.</p>
      </div>
      <AutocorrectStudio />
    </div>
  );
}
