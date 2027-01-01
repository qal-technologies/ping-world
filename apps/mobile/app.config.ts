import type { ConfigContext, ExpoConfig } from "expo/config";
import PRODUCT from "../../packages/config/data/product.json";
import PLATFORM_IDENTITY from "../../packages/config/data/identity.json";

/** Native app metadata is derived from the shared Ping World product and identity configuration. */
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
