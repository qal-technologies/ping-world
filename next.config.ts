import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@ping-world/core", "@ping-world/platform-web", "@ping-world/config", "@ping-world/catalogue", "@ping-world/navigo", "@ping-world/pw-color"],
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
    // Navigo's NodeNext ESM source uses .js specifiers so its published build
    // works in Node. Resolve those specifiers to TypeScript source while the
    // monorepo app transpiles the package directly.
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias || {}),
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
