const SHARED_APP_FALLBACK_ORIGIN =
  'https://ais-pre-3w7jzyscnurrzfuruf7fyu-345320032627.europe-west1.run.app';

/**
 * Returns a shareable app origin instead of the private owner-only `ais-dev-*` preview URL,
 * which displays "Action required to load your app" on other devices and in-app browsers.
 */
export function getShareableAppOrigin(): string {
  if (typeof window === 'undefined') return SHARED_APP_FALLBACK_ORIGIN;
  const { protocol, hostname, origin } = window.location;
  if (protocol !== 'http:' && protocol !== 'https:') {
    return SHARED_APP_FALLBACK_ORIGIN;
  }
  if (hostname.startsWith('ais-dev-')) {
    return `${protocol}//${hostname.replace(/^ais-dev-/, 'ais-pre-')}`;
  }
  return origin;
}

/**
 * Detects restricted social in-app browsers (Instagram, Facebook, TikTok, Snapchat, etc.)
 * that block security cookies, downloads, and Google Sign-In.
 */
export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Instagram|FBAN|FBAV|FB_IAB|TikTok|Bytedance|Snapchat|Line\/|Twitter|WhatsApp/i.test(ua);
}
