declare module "html2canvas-pro" {
  export interface Html2CanvasOptions {
    scale?: number;
    backgroundColor?: string | null;
    logging?: boolean;
    useCORS?: boolean;
    allowTaint?: boolean;
    imageTimeout?: number;
    signal?: AbortSignal;
    onclone?: (clonedDocument: Document) => void | Promise<void>;
  }

  export default function html2canvas(
    element: HTMLElement,
    options?: Html2CanvasOptions,
  ): Promise<HTMLCanvasElement>;
}
