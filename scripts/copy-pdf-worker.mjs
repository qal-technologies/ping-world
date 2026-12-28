import { copyFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Copy the exact PDF.js legacy worker that matches the installed display module. */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pdfEntryPath = fileURLToPath(import.meta.resolve("pdfjs-dist/legacy/build/pdf.mjs"));
const workerSource = resolve(dirname(pdfEntryPath), "pdf.worker.min.mjs");
const publicDirectory = resolve(projectRoot, "public");
const workerTarget = resolve(publicDirectory, "pdf.worker.min.mjs");

await mkdir(publicDirectory, { recursive: true });
await copyFile(workerSource, workerTarget);
