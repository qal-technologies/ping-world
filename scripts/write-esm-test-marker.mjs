import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Mark a compiled test output directory as ESM so CommonJS Node test files can
 * synchronously require its emitted modules on supported Node 22+ runtimes.
 */
const [directory] = process.argv.slice(2);
if (!directory) {
  throw new Error("Pass the compiled test output directory as the first argument.");
}
const outputDirectory = path.resolve(directory);
await mkdir(outputDirectory, { recursive: true });
await writeFile(
  path.join(outputDirectory, "package.json"),
  JSON.stringify({ type: "module" }, null, 2) + "\\n",
  "utf8",
);
