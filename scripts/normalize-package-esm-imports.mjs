import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const roots = [
  "packages/core/src",
  "packages/platform-web/src",
  "packages/config/src",
];
const writeMode = process.argv.includes("--write");
const importPattern = /(\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\bimport\\s+)(["'])(\\.{1,2}\\/[^"']+)\\2/g;

/** Return the Node ESM specifier for a TypeScript source target, if one exists. */
async function normalizeSpecifier(sourceFile, specifier) {
  const extension = path.extname(specifier);
  if (extension === ".js" || extension === ".mjs" || extension === ".cjs" || extension === ".json") return null;

  const absoluteBase = path.resolve(path.dirname(sourceFile), specifier);
  if (extension === ".ts" || extension === ".tsx" || extension === ".mts" || extension === ".cts") {
    try {
      await stat(absoluteBase);
      return specifier.replace(/\\.(?:tsx?|mts|cts)$/, ".js");
    } catch {
      return null;
    }
  }
  if (extension) return null;

  for (const suffix of [".ts", ".tsx", ".mts", ".cts"]) {
    try {
      await stat(absoluteBase + suffix);
      return specifier + ".js";
    } catch {
      // Continue to the next supported source extension.
    }
  }
  for (const suffix of ["/index.ts", "/index.tsx", "/index.mts", "/index.cts"]) {
    try {
      await stat(absoluteBase + suffix);
      return specifier + "/index.js";
    } catch {
      // No matching source entry at this path.
    }
  }
  return null;
}

/** Recursively collect TypeScript source files without traversing generated folders. */
async function collectTypeScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectTypeScriptFiles(absolutePath));
    } else if (entry.isFile() && /\\.(?:ts|tsx|mts|cts)$/.test(entry.name)) {
      files.push(absolutePath);
    }
  }
  return files;
}

const changedFiles = [];
for (const root of roots) {
  const sourceFiles = await collectTypeScriptFiles(root);
  for (const sourceFile of sourceFiles) {
    const original = await readFile(sourceFile, "utf8");
    const matches = [...original.matchAll(importPattern)];
    let updated = original;
    for (const match of matches) {
      const prefix = match[1];
      const quote = match[2];
      const specifier = match[3];
      const normalized = await normalizeSpecifier(sourceFile, specifier);
      if (normalized) {
        const oldText = prefix + quote + specifier + quote;
        const newText = prefix + quote + normalized + quote;
        updated = updated.replace(oldText, newText);
      }
    }
    if (updated !== original) {
      if (writeMode) await writeFile(sourceFile, updated, "utf8");
      changedFiles.push(path.relative(process.cwd(), sourceFile));
    }
  }
}

if (!writeMode && changedFiles.length > 0) {
  throw new Error(`NodeNext requires explicit .js specifiers in these files:\\n${changedFiles.join("\\n")}\\nRun with --write to normalize them.`);
}
if (changedFiles.length > 0) {
  process.stdout.write(`Normalized ${changedFiles.length} source files:\\n${changedFiles.join("\\n")}\\n`);
} else {
  process.stdout.write("All package source imports already use Node-compatible specifiers.\\n");
}
