import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const sourceRoot = path.resolve("src");
const extensions = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const ignoredDirectories = new Set([".next", "node_modules", "dist", "build"]);
const importPattern = /\bfrom\s*["']next\/link["']|\bimport\s*\(\s*["']next\/link["']\s*\)/g;
const directNextRouterImport = /import\s*\{[^}]*\buseRouter\b[^}]*\}\s*from\s*["']next\/navigation["']/;
const directBrowserNavigation = /\b(?:window\.)?location\.(?:assign|replace|reload)\s*\(|\bwindow\.location\.href\s*=|\b(?:window\.)?history\.(?:pushState|replaceState|back|forward)\s*\(/g;
const rawInternalAnchor = /<a\b[^>]*\bhref\s*=\s*(?:"\/|'\/|\{\s*[`'"]\/)/g;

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

  // App-internal links must use NavigoLink, not raw anchors that bypass
  // route policy and adapter instrumentation.
  if (rawInternalAnchor.test(content)) {
    violations.push(`${relativePath} (raw internal anchor; use NavigoLink)`);
  }
  rawInternalAnchor.lastIndex = 0;

  // Browser history/location mutations are adapter internals, not feature
  // component APIs. Feature code must use Navigo's navigation/state methods.
  if (
    !relativePath.startsWith(path.join("src", "lib", "navigo") + path.sep) &&
    directBrowserNavigation.test(content)
  ) {
    violations.push(`${relativePath} (direct browser navigation/history mutation)`);
  }
  directBrowserNavigation.lastIndex = 0;

  // Next's router remains the rendering adapter inside Navigo itself. App
  // components must use useNavigoRouter for push/replace/back transitions.
  if (
    relativePath !== path.join("src", "lib", "navigo", "react.tsx") &&
    directNextRouterImport.test(content)
  ) {
    violations.push(`${relativePath} (direct Next router transition)`);
  }
}

if (violations.length) {
  console.error("Use NavigoLink and the Navigo router facade instead of direct Next.js navigation APIs:");
  for (const file of violations) console.error(` - ${file}`);
  process.exitCode = 1;
} else {
  console.log("Internal links, router actions and browser history mutations are routed through Navigo.");
}
