/**
 * Centralised company & developer data.
 * Import from here instead of hard-coding strings across the codebase.
 */

export const COMPANY = {
  name: 'Ping World',
  tagline: 'Your world of tools.',
  description:
    'An open premium multi-utility platform for digital tools for creators, developers, businesses, inidividuals, anyone and everyone.',
  version:[ '1.0.0', ],
  launchDate: ['2026-08-01', ],

  domain: 'https://ping-world.vercel.app',
  supportEmail: 'ping.world@gmail.com',
  contactEmail: 'ping.world@gmail.com',

  legal: {
    privacyUrl: '/privacy',
    termsUrl: '/terms',
    year: new Date().getFullYear(),
  },

  developer: {
    name: 'Poshcodes',
    contact: 'https://wa.me/2349016561308',
    url: 'https://pascodes-tech.netlify.app',
  },

  parent: {
    name: 'Basic Alley LLC',
    url: 'https://basic-alley.vercel.app',
    short: 'Basic Alley LLC',
  },

  socials: {
    youtube: 'https://www.youtube.com/@ping-world',
    email: 'mailto:ping.world@gmail.com',
    x: 'https://x.com/ping_world',
    instagram: 'https://www.instagram.com/ping.world',
    linkedin: 'https://www.linkedin.com/company/ping-world',
  },
} as const;

export type CompanyData = typeof COMPANY;
