import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@ping-world/core", "@ping-world/platform-web", "@ping-world/config", "@ping-world/catalogue", "@ping-world/navigo"],
  // jsPDF dynamically imports the optional "html2canvas" package. Point that
  // import at the modern fork so PDF HTML exports don't pull in the old parser.
  turbopack: {
    resolveAlias: {
      html2canvas: "html2canvas-pro",
    },
  },
  webpack(config) {
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      html2canvas: "html2canvas-pro",
    };
    return config;
  },
};

export default nextConfig;
