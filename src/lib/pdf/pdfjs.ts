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
  getDocument(options: { data: ArrayBuffer }): { promise: Promise<PdfDocument> };
};

let pdfJsPromise: Promise<PdfJsApi> | null = null;

/**
 * Load the locally bundled legacy PDF.js build on demand and configure its
 * same-version worker. User documents stay in the browser; no CDN is required.
 */
export async function loadPdfJs(): Promise<PdfJsApi> {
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

  return pdfJsPromise;
}
