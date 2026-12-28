import { NavigoLink as Link } from '@/lib/navigo';
import { ArrowRight, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { tools } from "@/lib/general/data";
import { createProductPageMetadata } from "@/lib/seo/metadata";

export const metadata = createProductPageMetadata({
  title: "Showroom",
  description: "Explore curated collections of Ping World tools and practical workflows.",
  path: "/showroom",
  keywords: ["Ping World tools", "creative workflows", "productivity tools", "showcase"],
});

const collections = [
  {
    eyebrow: "Create and share",
    title: "Turn ideas into experiences",
    description: "Build quizzes, collect feedback, create QR codes and share useful links.",
    toolIds: ["quiz", "anonlink", "qr-code", "shortener"],
  },
  {
    eyebrow: "Edit and design",
    title: "Shape your content",
    description: "Work with images, audio, colour palettes and everyday documents.",
    toolIds: ["media", "color-palette", "audio-user", "pdf-tools"],
  },
  {
    eyebrow: "Write and organize",
    title: "Keep your work moving",
    description: "Draft, analyze, compose and organize information in one place.",
    toolIds: ["composer", "text-editor", "word-counter", "email-user"],
  },
  {
    eyebrow: "Everyday utilities",
    title: "Make small tasks simpler",
    description: "Handle calculations, country lookups, secure passwords and network checks.",
    toolIds: ["calculator", "countries", "password-gen", "ip-locator"],
  },
] as const;

export default function ShowroomPage() {
  return (
    <main className="min-h-screen px-3 py-8 sm:px-6 sm:py-12">
      <section className="mx-auto max-w-7xl">
        <div className="mb-10 flex flex-col gap-5 sm:mb-14 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-pw-primary/20 bg-pw-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-pw-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Ping World collections
            </div>
            <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-5xl">
              Explore the <span className="gradient-text">Showroom.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-pw-muted sm:text-base">
              A curated look at what you can do with Ping World. Each collection
              links to real tools you can open and use, not demo-only previews.
            </p>
          </div>
          <Link href="/tools" className="inline-flex items-center gap-2 self-start rounded-xl border border-pw-primary/25 bg-pw-primary/10 px-4 py-3 text-xs font-semibold text-pw-text transition-colors hover:bg-pw-primary/15 sm:self-auto">
            Browse all tools <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="space-y-12 sm:space-y-16">
          {collections.map((collection, index) => {
            const collectionTools = collection.toolIds
              .map((id) => tools.find((tool) => tool.id === id))
              .filter((tool): tool is (typeof tools)[number] => Boolean(tool));

            return (
              <section key={collection.eyebrow} aria-labelledby={`showroom-section-${index}`}>
                <div className="mb-4 flex flex-col gap-2 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-pw-primary">{collection.eyebrow}</p>
                    <h2 id={`showroom-section-${index}`} className="mt-1 font-display text-xl font-bold text-pw-text sm:text-2xl">{collection.title}</h2>
                  </div>
                  <p className="max-w-lg text-xs leading-relaxed text-pw-muted sm:text-sm">{collection.description}</p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {collectionTools.map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <Link key={tool.id} href={tool.href} className="group min-w-0">
                        <Card className="flex h-full min-h-44 flex-col gap-3 rounded-2xl border-white/10 bg-pw-surface/45 p-4 transition-colors hover:border-pw-primary/35 hover:bg-pw-surface/65">
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                              <Icon className="h-5 w-5" style={{ color: tool.color }} />
                            </span>
                            {tool.version.s === "Beta" && (
                              <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-amber-200">Beta</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-base font-bold text-pw-text transition-colors group-hover:text-pw-primary">{tool.title}</h3>
                            <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-pw-muted">{tool.description}</p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-pw-primary">
                            Explore tool <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                          </span>
                        </Card>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </section>
    </main>
  );
}
