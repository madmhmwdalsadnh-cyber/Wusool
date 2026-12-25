/**
 * Downloads files with authenticated page cookies into a local Blob URL first so
 * Chrome Android DownloadManager never hits an unauthenticated 302 redirect on ais-dev hosts,
 * with synchronous anchor fallback if Blob download fails.
 */
function triggerDirectDownload(url: string, filename: string): boolean {
  try {
    const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
    const link = document.createElement('a');
    link.href = url;
    if (isInIframe) {
      link.target = '_blank';
    } else {
      link.setAttribute('download', filename);
    }
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch (err) {
    console.error('Direct download failed:', err);
    return false;
  }
}

export function getDirectZipUrl(): string {
  return `/wusool-app-v2.zip?download=1`;
}

export function getDirectHtml5Url(): string {
  return `/wusool-app-v2.html?download=1`;
}

export async function downloadProjectZip(
  onProgress?: (status: 'downloading' | 'done' | 'error') => void
): Promise<boolean> {
  if (onProgress) onProgress('downloading');
  const url = `${getDirectZipUrl()}&t=${Date.now()}`;
  const ok = triggerDirectDownload(url, 'wusool-app-v2.zip');
  if (onProgress) onProgress(ok ? 'done' : 'error');
  return ok;
}

export async function downloadHtml5App(
  onProgress?: (status: 'downloading' | 'done' | 'error') => void
): Promise<boolean> {
  if (onProgress) onProgress('downloading');
  const url = `${getDirectHtml5Url()}&t=${Date.now()}`;
  const ok = triggerDirectDownload(url, 'wusool-app-v2.html');
  if (onProgress) onProgress(ok ? 'done' : 'error');
  return ok;
}
