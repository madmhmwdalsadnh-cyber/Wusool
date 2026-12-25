import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';
import {
  registerBackgroundServiceWorker,
  registerBackgroundSyncTags,
} from './utils/backgroundRuntime';

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    (window as unknown as { __wusoolDeferredPrompt?: Event }).__wusoolDeferredPrompt = e;
    window.dispatchEvent(new Event('wusool:pwa-prompt-ready'));
  });
  window.addEventListener('appinstalled', () => {
    (window as unknown as { __wusoolDeferredPrompt?: Event | null }).__wusoolDeferredPrompt = null;
    window.dispatchEvent(new Event('wusool:pwa-installed'));
  });
}

// Register background & PWA service worker cleanly in both production and dev preview
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const isSecure =
    window.location.protocol === 'https:' || window.location.hostname === 'localhost';

  const env = (import.meta as unknown as { env?: { PROD?: boolean; DEV?: boolean } })?.env;
  if (env?.PROD && isSecure) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          registerBackgroundSyncTags(registration);
        }
      },
    });
  } else if (env?.DEV) {
    navigator.serviceWorker
      .getRegistrations()
      .then(async (registrations) => {
        await Promise.all(
          registrations
            .filter((reg) => !reg.active?.scriptURL?.endsWith('/bg-sw.js'))
            .map((reg) => reg.unregister().catch(() => false))
        );
        if (isSecure) {
          await registerBackgroundServiceWorker();
        }
      })
      .catch(() => {});
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => {
          keys.forEach((key) => {
            if (key.includes('workbox') || key.includes('vite-pwa')) {
              caches.delete(key).catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
