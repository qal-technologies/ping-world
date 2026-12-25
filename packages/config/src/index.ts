/** Canonical product metadata shared by web, desktop and mobile. Keep secrets and runtime APIs out. */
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
    developer: "https://pascodes-tech.netlify.app",
  },
  supportEmail: "ping.world@gmail.com",
  developer: {
    name: "Poshcodes",
    contact: "https://wa.me/2349016561308",
    website: "https://pascodes-tech.netlify.app",
  },
  social: {
    youtube: "https://www.youtube.com/@ping-world",
    x: "https://x.com/ping_world",
    instagram: "https://www.instagram.com/ping.world",
    linkedin: "https://www.linkedin.com/company/ping-world",
  },
  legal: {
    privacyPath: "/privacy",
    termsPath: "/terms",
  },
} as const;

/** Stable app identifiers and local namespaces; independent of any parent/holding company. */
export const PLATFORM_IDENTITY = {
  desktop: {
    identifier: "com.pingworld.desktop",
    storageNamespace: "pingworld:",
  },
  mobile: {
    iosBundleIdentifier: "com.pingworld.mobile",
    androidPackage: "com.pingworld.mobile",
    storageNamespace: "pingworld:",
    scheme: "pingworld",
  },
} as const;

export type ProductConfig = typeof PRODUCT;
export type PlatformIdentity = typeof PLATFORM_IDENTITY;
