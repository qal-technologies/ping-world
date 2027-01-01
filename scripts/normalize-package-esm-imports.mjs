import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const roots = [
  "packages/core/src",
  "packages/platform-web/src",
  "packages/config/src",
];
const writeMode = process.argv.includes("--write");
const importPattern = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"']+)\2/g;

/** Return a Node ESM specifier for a matching source file, or null when none exists. */
async function normalizeSpecifier(sourceFile, specifier) {
  const extension = path.extname(specifier);
  if ([".js", ".mjs", ".cjs", ".json"].includes(extension)) return null;

  const absoluteBase = path.resolve(path.dirname(sourceFile), specifier);
  if ([".ts", ".tsx", ".mts", ".cts"].includes(extension)) {
    try {
      await stat(absoluteBase);
      return specifier.replace(/\.(?:tsx?|mts|cts)$/, ".js");
    } catch {
      return null;
    }
  }
  if (extension) return null;

  const candidates = [
    [".ts", ".js"],
    [".tsx", ".js"],
    [".mts", ".mjs"],
    [".cts", ".cjs"],
    [".js", ".js"],
    [".mjs", ".mjs"],
    [".cjs", ".cjs"],
  ];
  for (const [sourceExtension, runtimeExtension] of candidates) {
    try {
      await stat(absoluteBase + sourceExtension);
      return specifier + runtimeExtension;
    } catch {
      // Try the next source extension.
    }
  }

  const indexCandidates = [
    ["/index.ts", "/index.js"],
    ["/index.tsx", "/index.js"],
    ["/index.mts", "/index.mjs"],
    ["/index.cts", "/index.cjs"],
    ["/index.js", "/index.js"],
    ["/index.mjs", "/index.mjs"],
    ["/index.cjs", "/index.cjs"],
  ];
  for (const [sourceSuffix, runtimeSuffix] of indexCandidates) {
    try {
      await stat(absoluteBase + sourceSuffix);
      return specifier + runtimeSuffix;
    } catch {
      // Try the next directory entry.
    }
  }
  return null;
}

/** Recursively collect TypeScript source files under a package source directory. */
async function collectTypeScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectTypeScriptFiles(absolutePath));
    } else if (entry.isFile() && /\.(?:ts|tsx|mts|cts)$/.test(entry.name)) {
      files.push(absolutePath);
    }
  }
  return files;
}

const changedFiles = [];
for (const root of roots) {
  for (const sourceFile of await collectTypeScriptFiles(root)) {
    const original = await readFile(sourceFile, "utf8");
    let updated = original;
    for (const match of original.matchAll(importPattern)) {
      const [fullMatch, prefix, quote, specifier] = match;
      const normalized = await normalizeSpecifier(sourceFile, specifier);
      if (normalized) {
        updated = updated.replace(fullMatch, prefix + quote + normalized + quote);
      }
    }
    if (updated !== original) {
      if (writeMode) await writeFile(sourceFile, updated, "utf8");
      changedFiles.push(path.relative(process.cwd(), sourceFile));
    }
  }
}

if (!writeMode && changedFiles.length > 0) {
  throw new Error(
    "NodeNext requires explicit runtime extensions in these files:\n" +
      changedFiles.join("\n") +
      "\nRun with --write to normalize them.",
  );
}
if (changedFiles.length > 0) {
  process.stdout.write(
    "Normalized " + changedFiles.length + " source files:\n" +
      changedFiles.join("\n") + "\n",
  );
} else {
  process.stdout.write("All package source imports already use Node-compatible specifiers.\n");
}
