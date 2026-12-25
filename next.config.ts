import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@ping-world/core", "@ping-world/platform-web"],
};

export default nextConfig;
