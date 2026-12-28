type PdfPage = {
  getTextContent(): Promise<{ items: Array<{ str?: string }> }>;
  getViewport(options: { scale: number }): { width: number; height: number };
  render(options: { canvasContext: CanvasRenderingContext2D; viewport: unknown }): { promise: Promise<void> };
};

type PdfDocument = {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPage>;
  destroy(): Promise<void>;
};

type PdfJsApi = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(options: {
    data: ArrayBuffer;
    cMapUrl: string;
    cMapPacked: boolean;
    standardFontDataUrl: string;
    wasmUrl: string;
    iccUrl: string;
  }): { promise: Promise<PdfDocument> };
};

let pdfJsPromise: Promise<PdfJsApi> | null = null;

/**
 * Load the locally bundled legacy PDF.js build on demand and configure its
 * same-version worker and auxiliary resources. User documents stay in-browser.
 */
export async function loadPdfDocument(data: ArrayBuffer): Promise<PdfDocument> {
  if (typeof window === "undefined") {
    throw new Error("PDF processing is available in a browser environment only.");
  }

  if (!pdfJsPromise) {
    pdfJsPromise = import("pdfjs-dist/legacy/build/pdf.mjs")
      .then((module) => {
        const pdfjs = module as unknown as PdfJsApi;
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        return pdfjs;
      })
      .catch((error: unknown) => {
        pdfJsPromise = null;
        throw error;
      });
  }

  const pdfjs = await pdfJsPromise;
  return pdfjs.getDocument({
    data,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  }).promise;
}
