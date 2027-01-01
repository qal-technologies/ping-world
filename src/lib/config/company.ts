import { PRODUCT } from "@ping-world/config";

/**
 * Backwards-compatible website metadata facade.
 * Canonical product details live in packages/config and are shared by all clients.
 */
export const COMPANY = {
  name: PRODUCT.name,
  tagline: PRODUCT.tagline,
  description: PRODUCT.description,
  version: PRODUCT.version,
  launchDate: PRODUCT.launchDate,
  domain: PRODUCT.urls.web,
  supportEmail: PRODUCT.supportEmail,
  contactEmail: PRODUCT.supportEmail,
  legal: {
    privacyUrl: PRODUCT.legal.privacyPath,
    termsUrl: PRODUCT.legal.termsPath,
    year: new Date().getFullYear(),
  },
  developer: {
    name: PRODUCT.developer.name,
    contact: PRODUCT.developer.contact,
    url: PRODUCT.developer.website,
  },
  socials: {
    ...PRODUCT.social,
    email: PRODUCT.urls.support,
  },
} as const;

export type CompanyData = typeof COMPANY;
