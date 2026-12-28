'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Download, QrCode, X } from 'lucide-react';
import { toast } from 'sonner';
import { detectSharePayload, getShareContentLabel } from '@ping-world/core';
import type { DetectedSharePayload } from '@ping-world/core';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ShareCopyButtonProps {
  value: string;
  label?: string;
  qrTitle?: string;
  showQrCode?: boolean;
  autoDismissMs?: number;
  className?: string;
  iconOnly?: boolean;
  onCopied?: () => void;
}

/**
 * Copies a text/link/file reference and optionally opens a QR bottom sheet.
 * Local blob/data URLs remain copyable on this device but are never offered as
 * QR codes because another device cannot resolve the local reference.
 */
export function ShareCopyButton({
  value,
  label = 'Copy link',
  qrTitle = 'Scan to open',
  showQrCode = true,
  autoDismissMs = 30_000,
  className,
  iconOnly = false,
  onCopied,
}: ShareCopyButtonProps) {
  const [payload, setPayload] = useState<DetectedSharePayload | null>(null);
  const [open, setOpen] = useState(false);
  const [fading, setFading] = useState(false);
  const id = useId().replace(/:/g, '');
  const qrId = `pw-share-qr-${id}`;

  const handleOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    if (!next) setFading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const duration = Math.max(5_000, autoDismissMs);
    const fadeTimer = window.setTimeout(() => setFading(true), duration - 500);
    const closeTimer = window.setTimeout(() => setOpen(false), duration);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(closeTimer);
    };
  }, [open, autoDismissMs]);

  const handleCopy = async () => {
    try {
      if (typeof value !== 'string' || !value.trim() || value.includes('[object Object]')) {
        throw new TypeError('There is no valid text or link to copy. Refresh the page if this is a shared quiz link.');
      }
      const detected = detectSharePayload(value);
      await navigator.clipboard.writeText(detected.value);
      onCopied?.();
      if (showQrCode && detected.qrValue) {
        setPayload(detected);
        setFading(false);
        setOpen(true);
      } else {
        toast.success(
          detected.kind === 'file' && !detected.qrValue
            ? 'Local file reference copied. QR sharing is unavailable for local-only files.'
            : detected.qrValue === null
              ? 'Copied. A QR code is unavailable for this local or oversized content.'
              : `${getShareContentLabel(detected.kind)} copied.`,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Clipboard access is unavailable in this browser.',
      );
    }
  };

  const handleDownload = () => {
    const svg = document.getElementById(qrId);
    if (!(svg instanceof SVGElement)) {
      toast.error('The QR code is not ready to download.');
      return;
    }
    try {
      const source = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'ping-world-share-qr.svg';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      toast.success('QR code downloaded.');
    } catch {
      toast.error('Could not prepare the QR code download.');
    }
  };

  return (
    <>
      <Button
        type='button'
        variant='outline'
        aria-label={label}
        title={label}
        onClick={handleCopy}
        className={cn(
          'h-10 gap-2 border-pw-primary/20 hover:bg-pw-primary/5',
          iconOnly && 'w-10 px-0',
          className,
        )}>
        <Copy className='h-4 w-4' />
        {!iconOnly && <span>{label}</span>}
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={false}
          className={cn(
            'fixed inset-x-0 bottom-0 top-auto left-0 z-[var(--pw-z-dialog)] w-full max-w-none translate-x-0 translate-y-0 rounded-t-[28px] rounded-b-none border border-white/10 pw-glass-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-pw-text shadow-2xl transition-opacity duration-500 sm:left-1/2 sm:right-auto sm:bottom-5 sm:w-[min(92vw,420px)] sm:-translate-x-1/2 sm:rounded-[28px]',
            fading && 'pointer-events-none opacity-0',
          )}>
          <div className='mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden' />
          <DialogHeader className='items-center text-center'>
            <div className='flex h-10 w-10 items-center justify-center rounded-2xl border border-pw-primary/20 bg-pw-primary/10 text-pw-primary'>
              <QrCode className='h-5 w-5' />
            </div>
            <DialogTitle className='text-base font-semibold'>
              {qrTitle}
            </DialogTitle>
            <DialogDescription className='max-w-xs text-xs'>
              Scan this code with another device to open the shared content.
            </DialogDescription>
          </DialogHeader>

          {payload?.qrValue && (
            <div className='mx-auto mt-2 flex w-full max-w-[260px] flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white p-4'>
              <QRCodeSVG
                id={qrId}
                value={payload.qrValue}
                size={220}
                level='M'
                marginSize={2}
                title={qrTitle}
                bgColor='#ffffff'
                fgColor='#10131d'
              />
              <p className='w-full truncate text-center text-[10px] text-slate-500'>
                {payload.qrValue}
              </p>
            </div>
          )}

          <DialogFooter className='mt-2 grid grid-cols-2 gap-2 border-0 bg-transparent p-0 sm:flex'>
            <Button
              type='button'
              variant='outline'
              onClick={handleDownload}
              className='h-10 gap-2 border-white/10'>
              <Download className='h-4 w-4' />
              Download QR
            </Button>
            <Button
              type='button'
              onClick={() => handleOpenChange(false)}
              className='btn-primary h-10 gap-2'>
              <X className='h-4 w-4' />
              Cancel
            </Button>
          </DialogFooter>
          <button
            type='button'
            onClick={() => handleOpenChange(false)}
            aria-label='Close QR code'
            className='absolute right-4 top-4 rounded-full p-2 text-pw-muted transition-colors hover:bg-white/10 hover:text-pw-text'>
            <X className='h-4 w-4' />
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default ShareCopyButton;
