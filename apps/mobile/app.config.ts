import type { ConfigContext, ExpoConfig } from "expo/config";
import sharedConfig from "../../packages/config/product.json";

const { platformIdentity: PLATFORM_IDENTITY, product: PRODUCT } = sharedConfig;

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
