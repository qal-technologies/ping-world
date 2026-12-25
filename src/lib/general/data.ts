import { COMPANY } from "@/lib/config/company";
import { webTools } from "@/lib/platform/toolCatalogue";

/**
 * Compatibility exports for existing website consumers.
 * The serializable source of truth is packages/catalogue; this file no longer
 * maintains a second list of tool metadata or icon assignments.
 */
export const tools = webTools;

export const companyData = {
  webDomain: COMPANY.domain,
  webEmail: COMPANY.supportEmail,
  launchDate: COMPANY.launchDate,
  devName: COMPANY.developer.name,
  devLink: COMPANY.developer.contact,
  devBrandName: COMPANY.developer.name,
  devBrandLink: COMPANY.developer.url,
} as const;
