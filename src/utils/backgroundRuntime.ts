// Background execution utilities: Service Worker keepalive, Web Worker timer, Wake Lock, App Badge, MediaSession, and Background Notifications

export interface BackgroundNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  icon?: string;
  requireInteraction?: boolean;
  renotify?: boolean;
  silent?: boolean;
  actions?: Array<{ action: string; title: string }>;
  data?: Record<string, unknown>;
}

let cachedSwRegistration: ServiceWorkerRegistration | null = null;
let wakeLockSentinel: WakeLockSentinel | null = null;

export async function getActiveSWRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (cachedSwRegistration) return cachedSwRegistration;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      cachedSwRegistration = reg;
      return reg;
    }
    const readyReg = await navigator.serviceWorker.ready;
    cachedSwRegistration = readyReg;
    return readyReg;
  } catch {
    return null;
  }
}

export async function registerBackgroundServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  const isSecureContext =
    window.location.protocol === 'https:' || window.location.hostname === 'localhost';
  if (!isSecureContext) return null;

  try {
    const reg = await navigator.serviceWorker.register('/bg-sw.js', { scope: '/' });
    cachedSwRegistration = reg;
    await registerBackgroundSyncTags(reg);
    return reg;
  } catch {
    return null;
  }
}

export async function registerBackgroundSyncTags(
  registration?: ServiceWorkerRegistration | null
): Promise<void> {
  const reg = registration || (await getActiveSWRegistration());
  if (!reg) return;

  try {
    const syncManager = (reg as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    }).sync;
    if (syncManager && typeof syncManager.register === 'function') {
      await syncManager.register('wusool-bg-sync').catch(() => {});
    }
  } catch {
    // ignore unsupported Background Sync
  }

  try {
    const periodicSync = (reg as ServiceWorkerRegistration & {
      periodicSync?: { register: (tag: string, options: { minInterval: number }) => Promise<void> };
    }).periodicSync;
    if (periodicSync && typeof periodicSync.register === 'function') {
      await periodicSync
        .register('wusool-bg-refresh', { minInterval: 15 * 60 * 1000 })
        .catch(() => {});
    }
  } catch {
    // ignore unsupported Periodic Sync
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestBackgroundNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      await registerBackgroundSyncTags();
    }
    return permission;
  } catch {
    return Notification.permission;
  }
}

export async function showBackgroundNotification(
  payload: BackgroundNotificationPayload
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const notificationOptions: NotificationOptions & {
    renotify?: boolean;
    actions?: Array<{ action: string; title: string }>;
    vibrate?: number[];
  } = {
    body: payload.body,
    icon: payload.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || 'wusool-bg-alert',
    dir: 'rtl',
    lang: 'ar',
    requireInteraction: Boolean(payload.requireInteraction),
    renotify: Boolean(payload.renotify ?? true),
    silent: Boolean(payload.silent),
    vibrate: [180, 90, 180],
    data: payload.data || {},
    ...(payload.actions ? { actions: payload.actions } : {}),
  };

  try {
    const reg = await getActiveSWRegistration();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(payload.title, notificationOptions);
      return true;
    }
  } catch {
    // fall through to window Notification
  }

  try {
    const { actions: _omitActions, ...basicOptions } = notificationOptions;
    new Notification(payload.title, basicOptions);
    return true;
  } catch {
    return false;
  }
}

export function updateAppBadge(unreadCount: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (unreadCount > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(unreadCount).catch(() => {});
    } else if (unreadCount <= 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // ignore unsupported Badging API
  }
}

export async function acquireScreenWakeLock(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false;
  if (wakeLockSentinel && !wakeLockSentinel.released) return true;

  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
    });
    return true;
  } catch {
    return false;
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  if (!wakeLockSentinel) return;
  try {
    await wakeLockSentinel.release();
  } catch {
    // ignore
  } finally {
    wakeLockSentinel = null;
  }
}

export interface MediaSessionConfig {
  title: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  isPlaying: boolean;
  onPlay?: () => void;
  onPause?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
}

export function updateMediaSession(config: MediaSessionConfig): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const artworkSrc = config.artworkUrl || '/pwa-512x512.png';
    navigator.mediaSession.metadata = new MediaMetadata({
      title: config.title || 'وصول',
      artist: config.artist || 'شبكة وصول',
      album: config.album || 'وصول',
      artwork: [
        { src: artworkSrc, sizes: '192x192', type: 'image/png' },
        { src: artworkSrc, sizes: '512x512', type: 'image/png' },
      ],
    });
    navigator.mediaSession.playbackState = config.isPlaying ? 'playing' : 'paused';

    navigator.mediaSession.setActionHandler('play', config.onPlay || null);
    navigator.mediaSession.setActionHandler('pause', config.onPause || null);
    navigator.mediaSession.setActionHandler('nexttrack', config.onNext || null);
    navigator.mediaSession.setActionHandler('previoustrack', config.onPrev || null);
  } catch {
    // ignore unsupported mediaSession actions
  }
}

export function clearMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = 'none';
    navigator.mediaSession.setActionHandler('play', null);
    navigator.mediaSession.setActionHandler('pause', null);
    navigator.mediaSession.setActionHandler('nexttrack', null);
    navigator.mediaSession.setActionHandler('previoustrack', null);
  } catch {
    // ignore
  }
}

export function createKeepaliveWorker(onTick: () => void, intervalMs = 15000): () => void {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    const id = window.setInterval(onTick, intervalMs);
    return () => window.clearInterval(id);
  }

  let worker: Worker | null = null;
  let blobUrl: string | null = null;
  let fallbackTimer: number | null = null;

  try {
    const workerCode = `
      let timerId = null;
      self.onmessage = function(e) {
        if (e.data && e.data.cmd === 'start') {
          if (timerId) clearInterval(timerId);
          const interval = Number(e.data.interval) || 15000;
          timerId = setInterval(() => {
            self.postMessage({ type: 'tick', ts: Date.now() });
          }, interval);
        } else if (e.data && e.data.cmd === 'stop') {
          if (timerId) clearInterval(timerId);
          timerId = null;
        }
      };
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    blobUrl = URL.createObjectURL(blob);
    worker = new Worker(blobUrl);
    worker.onmessage = () => {
      onTick();
    };
    worker.postMessage({ cmd: 'start', interval: intervalMs });
  } catch {
    fallbackTimer = window.setInterval(onTick, intervalMs);
  }

  return () => {
    if (fallbackTimer !== null) {
      window.clearInterval(fallbackTimer);
    }
    if (worker) {
      try {
        worker.postMessage({ cmd: 'stop' });
        worker.terminate();
      } catch {
        // ignore
      }
    }
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
    }
  };
}
