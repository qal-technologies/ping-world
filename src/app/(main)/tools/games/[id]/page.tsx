import { createProductPageMetadata } from "@/lib/seo/metadata";
import { Suspense } from "react";
import GamesClient from "../GamesClient";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const metadata = createProductPageMetadata({
  title: "Tournament Standings",
  description: "View a shared tournament standings page and its current results.",
  path: "/tools/games",
  keywords: ["tournament standings","league standings"],
  noIndex: true,
});

export default async function TournamentViewerPage(props: PageProps) {
  const { id } = await props.params;

  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-6 py-12 max-w-6xl text-center text-pw-muted">
          Establishing websocket connection & loading live standings...
        </div>
      }>
      <GamesClient tournamentId={id} readOnly={true} />
    </Suspense>
  );
}
