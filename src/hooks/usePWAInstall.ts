import { useEffect, useState } from 'react';
import { getShareableAppOrigin } from '../utils/shareUrl';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const getCapturedPrompt = (): BeforeInstallPromptEvent | null => {
    if (typeof window === 'undefined') return null;
    return (
      (window as unknown as { __wusoolDeferredPrompt?: BeforeInstallPromptEvent | null })
        .__wusoolDeferredPrompt || null
    );
  };

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getCapturedPrompt()
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    // Detect standalone mode (already installed or running as PWA)
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    // Detect user platform
    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    const android = /android/.test(ua);
    setIsIOS(ios);
    setIsAndroid(android);

    // Detect if running inside iframe (e.g. AI Studio preview)
    const inIframe = window.self !== window.top;
    setIsInIframe(inIframe);

    const existing = getCapturedPrompt();
    if (existing) {
      setDeferredPrompt(existing);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      (window as unknown as { __wusoolDeferredPrompt?: BeforeInstallPromptEvent }).__wusoolDeferredPrompt =
        e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handlePromptReady = () => {
      setDeferredPrompt(getCapturedPrompt());
    };

    const handleAppInstalled = () => {
      (window as unknown as { __wusoolDeferredPrompt?: null }).__wusoolDeferredPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('wusool:pwa-prompt-ready', handlePromptReady);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('wusool:pwa-installed', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('wusool:pwa-prompt-ready', handlePromptReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('wusool:pwa-installed', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'manual_needed'> => {
    const activePrompt = deferredPrompt || getCapturedPrompt();
    if (activePrompt) {
      try {
        await activePrompt.prompt();
        const choice = await activePrompt.userChoice;
        if (choice.outcome === 'accepted') {
          (window as unknown as { __wusoolDeferredPrompt?: null }).__wusoolDeferredPrompt = null;
          setIsInstalled(true);
          setDeferredPrompt(null);
          return 'accepted';
        }
        return 'dismissed';
      } catch (err) {
        console.warn('Install prompt error:', err);
        return 'manual_needed';
      }
    }
    return 'manual_needed';
  };

  const getDirectAppUrl = () => {
    return getShareableAppOrigin();
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    getDirectAppUrl,
    install,
    promptEvent: deferredPrompt,
  };
}
