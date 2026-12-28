'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

/** Register the shared worker and let users choose when an available update activates. */
export function ServiceWorkerManager() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== 'production'
      || typeof window === 'undefined'
      || !window.isSecureContext
      || !('serviceWorker' in navigator)
    ) {
      return;
    }

    let active = true;
    let registration: ServiceWorkerRegistration | null = null;
    let updatePrompted = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      // Do not reload the first visit when the initial worker claims the page.
      // If another tab accepts an update, refresh this already-controlled tab too.
      if (hadController) window.location.reload();
    };

    const showUpdatePrompt = () => {
      const waitingWorker = registration?.waiting;
      if (!active || updatePrompted || !waitingWorker || !navigator.serviceWorker.controller) {
        return;
      }

      updatePrompted = true;
      toast.info('A Ping World update is ready', {
        description: 'Reload when convenient to apply the latest version.',
        action: {
          label: 'Reload',
          onClick: () => {
            const waiting = registration?.waiting;
            if (!waiting) return;
            waiting.postMessage({ type: 'PW_SKIP_WAITING' });
          },
        },
        duration: 12_000,
      });
    };

    const onUpdateFound = () => {
      const installing = registration?.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed') showUpdatePrompt();
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void registration?.update().catch(() => undefined);
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    void navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    }).then((nextRegistration) => {
      if (!active) return;
      registration = nextRegistration;
      registration.addEventListener('updatefound', onUpdateFound);
      document.addEventListener('visibilitychange', onVisibilityChange);
      showUpdatePrompt();
    }).catch((error: unknown) => {
      console.warn(
        '[Ping World] Service worker registration failed:',
        error instanceof Error ? error.message : 'unknown error',
      );
    });

    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      registration?.removeEventListener('updatefound', onUpdateFound);
    };
  }, []);

  return null;
}
