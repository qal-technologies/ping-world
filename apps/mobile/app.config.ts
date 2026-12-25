import type { ConfigContext, ExpoConfig } from "expo/config";
import { PLATFORM_IDENTITY, PRODUCT } from "../../packages/config/src";

/** Native app metadata is derived from the shared Ping World product configuration. */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: PRODUCT.name,
  slug: "ping-world-mobile",
  scheme: PLATFORM_IDENTITY.mobile.scheme,
  version: PRODUCT.version,
  ios: {
    ...config.ios,
    supportsTablet: true,
    bundleIdentifier: PLATFORM_IDENTITY.mobile.iosBundleIdentifier,
  },
  android: {
    ...config.android,
    package: PLATFORM_IDENTITY.mobile.androidPackage,
  },
});
