import identityConfig from "../data/identity.json";

/** Stable desktop/mobile identifiers and local storage namespaces. */
export const PLATFORM_IDENTITY = identityConfig;
export type PlatformIdentity = typeof PLATFORM_IDENTITY;
