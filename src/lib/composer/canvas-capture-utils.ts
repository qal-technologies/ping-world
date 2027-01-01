import { captureElementToBlob as captureDomElementToBlob } from '@ping-world/platform-web/dom-capture';

/** Compatibility facade for the composer; rendering and encoding live in the shared engine. */
export function captureElementToBlob(
  targetEl: HTMLElement,
  options: { backgroundColor?: string | null; scale?: number } = {},
): Promise<Blob> {
  return captureDomElementToBlob(targetEl, {
    scale: options.scale ?? 2,
    backgroundColor: options.backgroundColor ?? '#02040f',
    imageTimeoutMs: 8_000,
    maxPixels: 16_000_000,
    disableBackdropFilter: true,
    type: 'image/png',
  });
}
