import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  transpilePackages: [
    "@ping-world/catalogue",
    "@ping-world/config",
    "@ping-world/contracts",
    "@ping-world/core",
    "@ping-world/platform-web",
    "@ping-world/tokens",
  ],
};

export default nextConfig;
