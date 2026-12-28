import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const sourceRoot = path.resolve("src");
const extensions = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const ignoredDirectories = new Set([".next", "node_modules", "dist", "build"]);
const importPattern = /\bfrom\s*["']next\/link["']|\bimport\s*\(\s*["']next\/link["']\s*\)/g;
const directNextRouterImport = /import\s*\{[^}]*\buseRouter\b[^}]*\}\s*from\s*["']next\/navigation["']/;
const directNextNavigationCall = /\b(?:router|nextRouter|appRouter)\.(?:push|replace|back|forward|refresh)\s*\(/g;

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
  const relativePath = path.relative(process.cwd(), file);
  if (importPattern.test(content)) {
    violations.push(relativePath);
  }
  importPattern.lastIndex = 0;

  // Next's router remains the rendering adapter inside Navigo itself. App
  // components must use useNavigoRouter for push/replace/back transitions.
  if (
    relativePath !== path.join("src", "lib", "navigo", "react.tsx") &&
    directNextRouterImport.test(content)
  ) {
    violations.push(`${relativePath} (direct Next router transition)`);
  }
  directNextNavigationCall.lastIndex = 0;
}

if (violations.length) {
  console.error("Use NavigoLink and the Navigo router facade instead of direct Next.js navigation APIs:");
  for (const file of violations) console.error(` - ${file}`);
  process.exitCode = 1;
} else {
  console.log("No next/link imports or direct useRouter imports remain outside the Navigo integration.");
}
