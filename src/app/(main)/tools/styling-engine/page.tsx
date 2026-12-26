import { createProductPageMetadata } from "@/lib/seo/metadata";
import StylingPreviewer from '@/components/dev-engines/StylingPreviewer';

export const metadata = createProductPageMetadata({
  title: "Glassmorphism Styling Decorator",
  description: "Experiment with glass surfaces, gradients, shadows and reusable interface styling tokens in a live preview.",
  path: "/tools/styling-engine",
  keywords: ["glassmorphism generator","CSS styling","design tokens","UI decorator"],
  
});

export default function StylingEngineUserPage() {
  return (
    <div className="container mx-auto px-6 py-12 max-w-4xl min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold font-display">Glassmorphism Styling Decorator</h1>
        <p className="text-pw-muted text-sm mt-1">Generate high-fidelity premium designs, liquid glass textures, custom button states, and live styling tokens.</p>
      </div>
      <StylingPreviewer />
    </div>
  );
}
