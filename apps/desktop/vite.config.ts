import { defineConfig, searchForWorkspaceRoot } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@ping-world/catalogue": fileURLToPath(new URL("../../packages/catalogue/src/index.ts", import.meta.url)),
      "@ping-world/config": fileURLToPath(new URL("../../packages/config/src/index.ts", import.meta.url)),
      "@ping-world/tokens": fileURLToPath(new URL("../../packages/tokens/src/index.ts", import.meta.url)),
      "@ping-world/core": fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url)),
      "@ping-world/platform-web": fileURLToPath(new URL("../../packages/platform-web/src/index.ts", import.meta.url)),
    },
  },
  server: {
    strictPort: true,
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), repositoryRoot] },
  },
  clearScreen: false,
});
