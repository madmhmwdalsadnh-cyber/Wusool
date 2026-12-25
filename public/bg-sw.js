// Background Service Worker runtime for Wusool (shared between Dev & Prod Workbox SW)
self.addEventListener('install', (event) => {
  if (typeof self.skipWaiting === 'function') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  if (self.clients && typeof self.clients.claim === 'function') {
    event.waitUntil(self.clients.claim());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;
  try {
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/ws') ||
      url.pathname.startsWith('/@') ||
      url.pathname.startsWith('/src/') ||
      url.pathname.startsWith('/node_modules/') ||
      url.pathname.startsWith('/wusool-app')
    ) {
      return;
    }
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
  } catch {
    // ignore malformed URLs
  }
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'WUSOOL_BG_PING') {
    if (event.source && typeof event.source.postMessage === 'function') {
      event.source.postMessage({ type: 'WUSOOL_BG_PONG', ts: Date.now() });
    }
    return;
  }

  if (payload.type === 'WUSOOL_SHOW_NOTIFICATION') {
    const title = payload.title || 'وصول';
    const options = payload.options || {};
    event.waitUntil(
      self.registration
        .showNotification(title, {
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          dir: 'rtl',
          lang: 'ar',
          ...options,
        })
        .catch(() => {})
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'wusool-bg-sync') {
    event.waitUntil(
      (async () => {
        try {
          await fetch('/api/health', { cache: 'no-store' });
        } catch {
          // ignore network errors during background sync
        }
        const windowClients = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        windowClients.forEach((client) => {
          client.postMessage({ type: 'WUSOOL_BG_SYNC_TICK', ts: Date.now() });
        });
      })()
    );
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'wusool-bg-refresh') {
    event.waitUntil(
      (async () => {
        try {
          await fetch('/api/health', { cache: 'no-store' });
        } catch {
          // ignore
        }
        const windowClients = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        windowClients.forEach((client) => {
          client.postMessage({ type: 'WUSOOL_BG_SYNC_TICK', ts: Date.now() });
        });
      })()
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'وصول';
  const body = data.body || 'لديك إشعار جديد في تطبيق وصول';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
      data: data.data || {},
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action || 'open';
  const data = notification.data || {};
  notification.close();

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      if (allClients.length > 0) {
        const targetClient =
          allClients.find((c) => c.focused) || allClients[0];
        if (typeof targetClient.focus === 'function' && action !== 'reject') {
          try {
            await targetClient.focus();
          } catch {
            // ignore focus restriction
          }
        }
        allClients.forEach((client) => {
          client.postMessage({
            type: 'WUSOOL_NOTIFICATION_ACTION',
            action,
            data,
          });
        });
        return;
      }

      if (action !== 'reject' && self.clients.openWindow) {
        await self.clients.openWindow(data.url || '/');
      }
    })()
  );
});
