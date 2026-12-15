'use client';

import { useEffect } from 'react';
import { registerServiceWorker } from '@/lib/client/pwa';

/** Registers the service worker once the page has loaded (production builds only). Renders nothing. */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    const register = () => void registerServiceWorker();
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);
  return null;
}
