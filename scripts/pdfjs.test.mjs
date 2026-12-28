import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const [packageText, loader, pdfClient, copyScript, serviceWorker] = await Promise.all([
  readFile(new URL("package.json", root), "utf8"),
  readFile(new URL("src/lib/pdf/pdfjs.ts", root), "utf8"),
  readFile(new URL("src/app/(main)/tools/pdf/PdfClient.tsx", root), "utf8"),
  readFile(new URL("scripts/copy-pdf-worker.mjs", root), "utf8"),
  readFile(new URL("public/sw.js", root), "utf8"),
]);
const packageJson = JSON.parse(packageText);

test("PDF conversion uses the bundled legacy PDF.js build and same-origin worker", () => {
  assert.equal(packageJson.dependencies["pdfjs-dist"], "~6.5.438");
  assert.match(loader, /import\("pdfjs-dist\/legacy\/build\/pdf\.mjs"\)/);
  assert.match(loader, /workerSrc = "\/pdf\.worker\.min\.mjs"/);
  assert.match(copyScript, /pdf\.worker\.min\.mjs/);
  assert.match(copyScript, /"cmaps", "standard_fonts", "wasm", "iccs"/);
  assert.match(loader, /cMapUrl: "\/pdfjs\/cmaps\/"/);
  assert.match(loader, /standardFontDataUrl: "\/pdfjs\/standard_fonts\/"/);
  assert.match(loader, /wasmUrl: "\/pdfjs\/wasm\/"/);
  assert.match(loader, /iccUrl: "\/pdfjs\/iccs\/"/);
  assert.match(serviceWorker, /"\/pdfjs\/"/);
  assert.match(serviceWorker, /pdf\.worker\.min\.mjs/);
  assert.doesNotMatch(pdfClient, /cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js/);
});
