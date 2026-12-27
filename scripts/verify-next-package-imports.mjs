import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const roots = [
  "src",
  "packages/core/src",
  "packages/platform-web/src",
  "packages/navigo/src",
  "packages/contracts/src",
  "packages/config/src",
  "apps/desktop/src",
];
const sourceExtensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const importPattern = /\\b(?:from\\s*|import\\s*(?:\\(\\s*)?)(["'])(\\.{1,2}\\/[^"']+)\\1/g;

/** Check a path without changing its case, matching Linux/Vercel resolution. */
async function isFile(filePath) {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

/** Resolve a relative import using the source extensions supported by Next.js. */
async function resolves(sourceFile, specifier) {
  const base = path.resolve(path.dirname(sourceFile), specifier);
  const extension = path.extname(base);
  const candidates = [];

  if (extension) {
    candidates.push(base);
    if (extension === ".js") {
      candidates.push(base.slice(0, -3) + ".ts", base.slice(0, -3) + ".tsx");
    } else if (extension === ".jsx") {
      candidates.push(base.slice(0, -4) + ".tsx");
    }
  } else {
    for (const candidateExtension of sourceExtensions) {
      candidates.push(base + candidateExtension);
    }
  }

  for (const candidate of candidates) {
    if (await isFile(candidate)) return candidate;
  }

  for (const candidateExtension of sourceExtensions) {
    const indexFile = path.join(base, "index" + candidateExtension);
    if (await isFile(indexFile)) return indexFile;
  }
  return null;
}

/** Collect source modules recursively while excluding generated and dependency folders. */
async function collect(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== ".next" && entry.name !== "dist") {
        files.push(...await collect(fullPath));
      }
    } else if (entry.isFile() && /\\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

const sourceFiles = [];
for (const root of roots) sourceFiles.push(...await collect(root));

const unresolved = [];
let checkedImports = 0;
for (const sourceFile of sourceFiles) {
  const source = await readFile(sourceFile, "utf8");
  for (const match of source.matchAll(importPattern)) {
    const specifier = match[2];
    checkedImports += 1;
    if (!(await resolves(sourceFile, specifier))) {
      unresolved.push({
        file: path.relative(process.cwd(), sourceFile),
        specifier,
      });
    }
  }
}

if (unresolved.length) {
  process.stderr.write("Unresolved relative source imports (case-sensitive Vercel check):\\n");
  for (const item of unresolved) {
    process.stderr.write("  " + item.file + " -> " + item.specifier + "\\n");
  }
  process.exitCode = 1;
} else {
  process.stdout.write(
    "Verified " + checkedImports + " relative imports across " + sourceFiles.length +
    " source files. TypeScript-backed .js ESM imports resolve to their tracked .ts/.tsx sources.\\n",
  );
}
