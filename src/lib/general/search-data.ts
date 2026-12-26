import { tools as catalogueTools } from "../../../packages/catalogue/src";

export interface SearchPageItem {
  id: string;
  title: string;
  category: "Tool" | "Page" | "Feature" | "Developer";
  description: string;
  keywords: string[];
  href: string;
  iconName?: string;
}

/** Main tool search records derive from the shared catalogue; no second metadata list. */
const toolSearchItems: SearchPageItem[] = catalogueTools.map((tool) => ({
  id: tool.id,
  title: tool.title,
  category: "Tool",
  description: tool.description,
  keywords: Array.from(new Set([
    ...(tool.keywords ?? []),
    tool.id,
    tool.tag,
    tool.category,
  ].map((keyword) => keyword.toLowerCase()))),
  href: tool.href,
  iconName: tool.icon,
}));

/** These are distinct workflows inside the PDF tool, not separate catalogue tools. */
const featureSearchItems: SearchPageItem[] = [
  {
    id: "book-creator",
    title: "Book Creator (Text to PDF)",
    category: "Feature",
    description: "Structure chapters, pages, title styles, footnotes, image placement and live pagination.",
    keywords: ["book", "creator", "pdf", "chapters", "pages", "write", "editor", "publish", "manuscript", "footnotes"],
    href: "/tools/pdf?tab=book-editor",
    iconName: "book-open",
  },
  {
    id: "pdf-conversion",
    title: "Universal Document Converter",
    category: "Feature",
    description: "Convert between supported PDF, Word, Excel, text and image formats.",
    keywords: ["convert", "conversion", "word to pdf", "pdf to word", "excel to pdf", "csv", "sheets"],
    href: "/tools/pdf?tab=conversion",
    iconName: "file-conversion",
  },
];

const pageSearchItems: SearchPageItem[] = [
  {
    id: 'browse-tools',
    title: 'Browse All Tools',
    category: 'Page',
    description: 'Explore the complete directory of productivity, utility, and creative tools.',
    keywords: ['tools', 'all', 'directory', 'catalog', 'browse', 'list'],
    href: '/tools',
  },
  {
    id: 'dashboard',
    title: 'User Dashboard',
    category: 'Page',
    description: 'View metrics, recent activity, quizzes, messages, and saved content.',
    keywords: ['dashboard', 'home', 'account', 'stats', 'analytics', 'activity', 'overview'],
    href: '/dashboard',
  },
  {
    id: 'pricing',
    title: 'Pricing & Plans',
    category: 'Page',
    description: 'Upgrade plans: Free, Flexible Tool Licenses, Standard, and Pro.',
    keywords: ['pricing', 'plans', 'pro', 'upgrade', 'billing', 'subscription', 'flexible', 'license', 'cost', 'payment'],
    href: '/pricing',
  },
  {
    id: 'settings',
    title: 'Account & App Settings',
    category: 'Page',
    description: 'Manage account profile, security, app preferences, offline cache, and logout.',
    keywords: ['settings', 'account', 'profile', 'security', 'preferences', 'cache', 'logout', 'password'],
    href: '/settings',
  },
  {
    id: 'developer-api',
    title: 'Developer APIs',
    category: 'Developer',
    description: 'API documentation, endpoints, and SDKs for developers building on Ping World.',
    keywords: ['api', 'developer', 'docs', 'rest', 'sdk', 'endpoints', 'keys'],
    href: '/api',
  },
  {
    id: 'documentation',
    title: 'Documentation & Guides',
    category: 'Page',
    description: 'Complete user guides and tutorials for all Ping World utilities.',
    keywords: ['docs', 'help', 'guide', 'tutorial', 'manual', 'how to'],
    href: '/docs',
  },

];

export const SEARCH_INDEX: SearchPageItem[] = [
  ...toolSearchItems,
  ...featureSearchItems,
  ...pageSearchItems,
];
