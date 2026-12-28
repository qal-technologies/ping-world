import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const sourceRoot = path.resolve("src");
const extensions = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const ignoredDirectories = new Set([".next", "node_modules", "dist", "build"]);
const importPattern = /\bfrom\s*["']next\/link["']|\bimport\s*\(\s*["']next\/link["']\s*\)/g;

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (ignoredDirectories.has(entry.name)) continue;
      files.push(...(await walk(path.join(directory, entry.name))));
    } else if (extensions.has(path.extname(entry.name))) {
      files.push(path.join(directory, entry.name));
    }
  }
  return files;
}

const violations = [];
for (const file of await walk(sourceRoot)) {
  const content = await readFile(file, "utf8");
  if (importPattern.test(content)) {
    violations.push(path.relative(process.cwd(), file));
  }
  importPattern.lastIndex = 0;
}

if (violations.length) {
  console.error("Use NavigoLink for internal application links instead of next/link:");
  for (const file of violations) console.error(` - ${file}`);
  process.exitCode = 1;
} else {
  console.log("No next/link imports remain in the application source.");
}
