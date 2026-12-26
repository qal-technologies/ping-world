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
import { DEFAULT_PREFERENCES, normalizePreferences, RequestQueue } from '@ping-world/core';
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
  const queueRef = useRef<RequestQueue<ModalRequest, ModalValue> | null>(null);
  if (!queueRef.current) {
    queueRef.current = new RequestQueue((request) => cancelledValue(request.mode));
  }
  const queue = queueRef.current;
  const [active, setActive] = useState(() => queue.getSnapshot());
  const [inputValue, setInputValue] = useState('');
  const feedbackRef = useRef<FeedbackPort | null>(null);
  const preferencesRef = useRef(normalizePreferences(DEFAULT_PREFERENCES));

  const enqueue = useCallback((request: ModalRequest) => queue.enqueue(request), [queue]);
  const settle = useCallback((value: ModalValue) => queue.settle(value), [queue]);

  const showAlert = useCallback(
    (message: string, opts?: Omit<ModalOptions, 'message'>): Promise<void> =>
      enqueue({
        mode: 'alert',
        options: {
          ...opts,
          title: opts?.title || 'Notice',
          message,
          confirmText: opts?.confirmText || 'OK',
          type: opts?.type || 'info',
        },
      }).then(() => undefined),
    [enqueue],
  );

  const showConfirm = useCallback(
    (message: string, opts?: Omit<ModalOptions, 'message'>): Promise<boolean> =>
      enqueue({
        mode: 'confirm',
        options: {
          ...opts,
          title: opts?.title || 'Confirmation Required',
          message,
          confirmText: opts?.confirmText || 'Confirm',
          cancelText: opts?.cancelText || 'Cancel',
          type: opts?.type || 'warning',
        },
      }).then((value) => value === true),
    [enqueue],
  );

  const showPrompt = useCallback(
    (message: string, opts?: Omit<ModalOptions, 'message'>): Promise<string | null> =>
      enqueue({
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
      }).then((value) => typeof value === 'string' ? value : null),
    [enqueue],
  );

  useEffect(() => {
    const syncActive = () => {
      const next = queue.getSnapshot();
      setActive(next);
      setInputValue(next?.options.mode === 'prompt' ? next.options.options.defaultValue ?? '' : '');
    };
    const unsubscribe = queue.subscribe(syncActive);
    syncActive();
    return () => {
      unsubscribe();
      queue.cancelAll();
    };
  }, [queue]);

  const handleConfirm = () => {
    feedbackRef.current?.play?.('success');
    feedbackRef.current?.vibrate?.(10);
    const request = active?.options;
    if (!request) return;
    if (active.options.mode === 'prompt') settle(inputValue);
    else if (active.options.mode === 'confirm') settle(true);
    else settle(undefined);
  };

  const handleCancel = () => {
    feedbackRef.current?.vibrate?.(6);
    const request = active?.options;
    if (request) settle(cancelledValue(active.options.mode));
  };

  useEffect(() => {
    const preferences = createBrowserPreferencesPort();
    const syncPreferences = () => {
      void preferences.load().then((value) => { preferencesRef.current = value; });
    };
    syncPreferences();
    window.addEventListener('pw_platform_preferences', syncPreferences);
    const feedback = createWebFeedbackPort(() => preferencesRef.current);
    feedbackRef.current = feedback;
    const cleanupUnlock = installWebFeedbackUnlock(feedback);
    return () => {
      window.removeEventListener('pw_platform_preferences', syncPreferences);
      cleanupUnlock();
      feedbackRef.current = null;
    };
  }, []);

  const options = active?.options.options ?? { title: '', message: '' };
  const mode = active?.options.mode ?? 'alert';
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
