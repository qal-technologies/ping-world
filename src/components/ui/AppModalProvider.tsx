'use client';

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertCircle, HelpCircle, CheckCircle2, Info } from 'lucide-react';
import { DEFAULT_PREFERENCES, normalizePreferences } from '@ping-world/core';
import type { FeedbackPort } from '@ping-world/contracts';
import { createBrowserPreferencesPort, createWebFeedbackPort, installWebFeedbackUnlock } from '@ping-world/platform-web';

interface ModalOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  defaultValue?: string;
  placeholder?: string;
  type?: 'info' | 'warning' | 'danger' | 'success';
}

type ModalMode = 'alert' | 'confirm' | 'prompt';
type ModalValue = void | boolean | string | null;

interface ModalRequest {
  mode: ModalMode;
  options: ModalOptions;
  resolve: (value: ModalValue) => void;
}

interface AppModalContextType {
  showAlert: (message: string, options?: Omit<ModalOptions, 'message'>) => Promise<void>;
  showConfirm: (message: string, options?: Omit<ModalOptions, 'message'>) => Promise<boolean>;
  showPrompt: (message: string, options?: Omit<ModalOptions, 'message'>) => Promise<string | null>;
}

const AppModalContext = createContext<AppModalContextType | null>(null);

function cancelledValue(mode: ModalMode): ModalValue {
  if (mode === 'confirm') return false;
  if (mode === 'prompt') return null;
  return undefined;
}

export function AppModalProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ModalRequest | null>(null);
  const [inputValue, setInputValue] = useState('');
  const activeRef = useRef<ModalRequest | null>(null);
  const queueRef = useRef<ModalRequest[]>([]);
  const feedbackRef = useRef<FeedbackPort | null>(null);
  const preferencesRef = useRef(normalizePreferences(DEFAULT_PREFERENCES));

  const activateNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    activeRef.current = next;
    setActive(next);
    setInputValue(next?.mode === 'prompt' ? next.options.defaultValue ?? '' : '');
  }, []);

  const enqueue = useCallback((request: ModalRequest) => {
    queueRef.current.push(request);
    if (!activeRef.current) activateNext();
  }, [activateNext]);

  const settle = useCallback((value: ModalValue) => {
    const request = activeRef.current;
    if (!request) return;
    activeRef.current = null;
    request.resolve(value);
    activateNext();
  }, [activateNext]);

  const showAlert = useCallback(
    (message: string, opts?: Omit<ModalOptions, 'message'>): Promise<void> =>
      new Promise((resolve) => enqueue({
        mode: 'alert',
        options: {
          ...opts,
          title: opts?.title || 'Notice',
          message,
          confirmText: opts?.confirmText || 'OK',
          type: opts?.type || 'info',
        },
        resolve: (value) => resolve(value as void),
      })),
    [enqueue],
  );

  const showConfirm = useCallback(
    (message: string, opts?: Omit<ModalOptions, 'message'>): Promise<boolean> =>
      new Promise((resolve) => enqueue({
        mode: 'confirm',
        options: {
          ...opts,
          title: opts?.title || 'Confirmation Required',
          message,
          confirmText: opts?.confirmText || 'Confirm',
          cancelText: opts?.cancelText || 'Cancel',
          type: opts?.type || 'warning',
        },
        resolve: (value) => resolve(value as boolean),
      })),
    [enqueue],
  );

  const showPrompt = useCallback(
    (message: string, opts?: Omit<ModalOptions, 'message'>): Promise<string | null> =>
      new Promise((resolve) => enqueue({
        mode: 'prompt',
        options: {
          ...opts,
          title: opts?.title || 'Input Required',
          message,
          confirmText: opts?.confirmText || 'Save',
          cancelText: opts?.cancelText || 'Cancel',
          placeholder: opts?.placeholder || '',
          type: opts?.type || 'info',
        },
        resolve: (value) => resolve(value as string | null),
      })),
    [enqueue],
  );

  const handleConfirm = () => {
    feedbackRef.current?.play?.('success');
    feedbackRef.current?.vibrate?.(10);
    const request = activeRef.current;
    if (!request) return;
    if (request.mode === 'prompt') settle(inputValue);
    else if (request.mode === 'confirm') settle(true);
    else settle(undefined);
  };

  const handleCancel = () => {
    feedbackRef.current?.vibrate?.(6);
    const request = activeRef.current;
    if (request) settle(cancelledValue(request.mode));
  };

  useEffect(() => {
    const preferences = createBrowserPreferencesPort();
    void preferences.load().then((value) => { preferencesRef.current = value; });
    const feedback = createWebFeedbackPort(() => preferencesRef.current);
    feedbackRef.current = feedback;
    const cleanupUnlock = installWebFeedbackUnlock(feedback);
    return () => {
      cleanupUnlock();
      feedbackRef.current = null;
    };
  }, []);

  useEffect(() => () => {
    const current = activeRef.current;
    activeRef.current = null;
    if (current) current.resolve(cancelledValue(current.mode));
    for (const request of queueRef.current.splice(0)) {
      request.resolve(cancelledValue(request.mode));
    }
  }, []);

  const options = active?.options ?? { title: '', message: '' };
  const mode = active?.mode ?? 'alert';
  const IconComponent =
    options.type === 'danger'
      ? AlertCircle
      : options.type === 'warning'
        ? HelpCircle
        : options.type === 'success'
          ? CheckCircle2
          : Info;

  const iconColor =
    options.type === 'danger'
      ? 'text-pw-danger'
      : options.type === 'warning'
        ? 'text-pw-warning'
        : options.type === 'success'
          ? 'text-pw-success'
          : 'text-pw-primary';

  return (
    <AppModalContext.Provider value={{ showAlert, showConfirm, showPrompt }}>
      {children}

      <Dialog open={Boolean(active)} onOpenChange={(open) => !open && handleCancel()}>
        <DialogContent className="max-w-lg w-[96%] bg-pw-surface/40 bkblur border border-white/4 text-pw-text rounded-[25px] shadow-2xl pt-5 overflow-hidden">
          <DialogHeader className="space-y-3 py-4 p-2 sm:p-3 sm:py-6">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl bg-white/5 border border-white/10 ${iconColor}`}>
                <IconComponent className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold font-display text-white">
                  {options.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-white/80 mt-2 leading-tight">
                  {options.message}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {mode === 'prompt' && (
            <div className="py-3">
              <Input
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                placeholder={options.placeholder}
                className="bg-white/5 border-white/10 h-10 text-xs font-semibold focus:border-pw-primary rounded-xl"
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleConfirm();
                  if (event.key === 'Escape') handleCancel();
                }}
              />
            </div>
          )}

          <DialogFooter className="flex flex-row justify-end gap-2 mt-2 p-3 sm:p-4 rounded-3xl flex-wrap bkblur" style={{ borderBottomRightRadius: 0, borderBottomLeftRadius: 0 }}>
            {mode !== 'alert' && (
              <Button
                variant="outline"
                onClick={handleCancel}
                className="h-9 px-4 border-white/10 text-xs font-semibold hover:bg-white/5 rounded-[20px]"
              >
                {options.cancelText || 'Cancel'}
              </Button>
            )}
            <Button
              onClick={handleConfirm}
              className={`h-9 px-5 text-xs font-bold ${options.type === 'danger' ? 'bg-pw-danger hover:bg-pw-danger/90 text-white' : 'btn-primary'}`}
            >
              {options.confirmText || 'OK'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppModalContext.Provider>
  );
}

export function useAppModal() {
  const context = useContext(AppModalContext);
  if (!context) {
    throw new Error('useAppModal must be used within an AppModalProvider');
  }
  return context;
}
