/** Canonical, platform-neutral Ping World product metadata. Keep UI and runtime APIs out. */
export const PRODUCT = {
  name: "Ping World",
  shortName: "Ping World",
  tagline: "Your world of tools.",
  description:
    "A hybrid multi-utility and creator platform for productivity, media, content and everyday digital workflows.",
  version: "1.0.0",
  launchDate: "2026-08-01",
  urls: {
    web: "https://ping-world.vercel.app",
    support: "mailto:ping.world@gmail.com",
    parent: "https://basic-alley.vercel.app",
    developer: "https://pascodes-tech.netlify.app",
  },
  people: {
    parent: "Basic Alley LLC",
    developer: "Poshcodes",
  },
  social: {
    youtube: "https://www.youtube.com/@ping-world",
    x: "https://x.com/ping_world",
    instagram: "https://www.instagram.com/ping.world",
    linkedin: "https://www.linkedin.com/company/ping-world",
  },
} as const;

export type ProductConfig = typeof PRODUCT;
