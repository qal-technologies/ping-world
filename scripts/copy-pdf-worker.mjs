import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Copy the exact PDF.js worker and auxiliary resources used by the installed display module. */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pdfEntryPath = fileURLToPath(import.meta.resolve("pdfjs-dist/legacy/build/pdf.mjs"));
const pdfPackageRoot = resolve(dirname(pdfEntryPath), "../..");
const publicDirectory = resolve(projectRoot, "public");
const workerSource = resolve(dirname(pdfEntryPath), "pdf.worker.min.mjs");
const workerTarget = resolve(publicDirectory, "pdf.worker.min.mjs");
const publicPdfDirectory = resolve(publicDirectory, "pdfjs");

await mkdir(publicDirectory, { recursive: true });
await copyFile(workerSource, workerTarget);

// These version-matched resources keep CJK fonts, ICC profiles and advanced
// image decoders available without fetching files from a third-party CDN.
await rm(publicPdfDirectory, { recursive: true, force: true });
await mkdir(publicPdfDirectory, { recursive: true });
for (const directory of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(
    resolve(pdfPackageRoot, directory),
    resolve(publicPdfDirectory, directory),
    { recursive: true },
  );
}
