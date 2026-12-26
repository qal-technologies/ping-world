import { createProductPageMetadata } from "@/lib/seo/metadata";
import { Suspense } from 'react';
import GamesClient from './GamesClient';

export const metadata = createProductPageMetadata({
  title: "Tournament Table",
  description: "Build tournament and league tables with standings, points, wins, draws, losses and goal statistics.",
  path: "/tools/games",
  keywords: ["tournament table","league table","standings calculator","sports tournament"],
  
});

export default function GamesTablePage() {
  return (
    <Suspense
      fallback={
        <div className='container mx-auto px-6 py-12 max-w-6xl text-center text-pw-muted'>
          Loading tournament data...
        </div>
      }>
      <GamesClient />
    </Suspense>
  );
}
