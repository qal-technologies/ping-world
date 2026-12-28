'use client';

import { NavigoLink as Link } from '@/lib/navigo';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { getRelatedTools, tools } from '@ping-world/catalogue';
import { webTools } from '@/lib/platform/toolCatalogue';

const webIcons = new Map(webTools.map((tool) => [tool.id, tool.icon]));

/** Automatically appends relevant, usable tools to every matching tool route. */
export default function RelatedTools() {
  const pathname = usePathname();
  const currentPath = pathname.replace(/\/$/, '') || '/';
  const currentTool = tools.find((tool) => tool.href === currentPath) ??
    [...tools]
      .filter((tool) => currentPath.startsWith(`${tool.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0];

  const recommendations = useMemo(() => {
    if (!currentTool) return [];
    return getRelatedTools({
      currentToolId: currentTool.id,
      platform: 'web',
      limit: 4,
    });
  }, [currentTool]);

  if (!currentTool || recommendations.length === 0) return null;

  return (
    <section
      aria-labelledby="related-tools-title"
      className="mx-auto mt-9 w-full max-w-7xl border-t border-white/[0.08] px-4 pb-8 pt-6 sm:px-6"
    >
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-pw-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Keep exploring
          </div>
          <h2 id="related-tools-title" className="text-base font-bold text-pw-text sm:text-lg">
            Tools that work well with this
          </h2>
        </div>
        <span className="hidden text-[10px] text-pw-muted sm:block">Selected for this workflow</span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {recommendations.map(({ tool }) => {
          const Icon = webIcons.get(tool.id);
          return (
            <Link
              key={tool.id}
              href={tool.href}
              className="group flex min-w-0 items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2.5 transition-colors duration-150 hover:border-pw-primary/30 hover:bg-pw-primary/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pw-primary"
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ color: tool.accent, backgroundColor: `${tool.accent}18` }}
                aria-hidden="true"
              >
                {Icon ? <Icon className="h-[17px] w-[17px]" /> : <Sparkles className="h-[17px] w-[17px]" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-pw-text">{tool.title}</span>
                <span className="mt-0.5 block truncate text-[10px] text-pw-muted">{tool.tag}</span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-pw-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-pw-primary" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
