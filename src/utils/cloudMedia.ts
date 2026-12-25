import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';

export const MEDIA_URI_PREFIX = 'wusool-media://';
export const MAX_SHARED_VIDEO_BYTES = 45 * 1024 * 1024; // 45 MB
const CHUNK_BINARY_SIZE = 480 * 1024; // ~640 KB base64 per chunk (< 750 KB rule limit)
const INLINE_VIDEO_BYTES_LIMIT = 180 * 1024; // <= ~240 KB base64 fits safely with avatar inside reel/story doc

const CACHE_DB_NAME = 'wusool_shared_media_cache_db';
const CACHE_STORE_NAME = 'media_blobs';
const CACHE_DB_VERSION = 1;

const objectUrlMemoryCache = new Map<string, string>();
const inflightResolutions = new Map<string, Promise<string>>();

function openMediaCacheDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const idb = (ev.target as IDBOpenDBRequest).result;
      if (!idb.objectStoreNames.contains(CACHE_STORE_NAME)) {
        idb.createObjectStore(CACHE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getCachedBlob(mediaId: string): Promise<Blob | null> {
  try {
    const idb = await openMediaCacheDB();
    return await new Promise((resolve) => {
      const tx = idb.transaction(CACHE_STORE_NAME, 'readonly');
      const store = tx.objectStore(CACHE_STORE_NAME);
      const req = store.get(mediaId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function putCachedBlob(mediaId: string, blob: Blob): Promise<void> {
  try {
    const idb = await openMediaCacheDB();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(CACHE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(CACHE_STORE_NAME);
      store.put(blob, mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cache errors
  }
}

async function deleteCachedBlob(mediaId: string): Promise<void> {
  try {
    const idb = await openMediaCacheDB();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(CACHE_STORE_NAME, 'readwrite');
      tx.objectStore(CACHE_STORE_NAME).delete(mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const sliceSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const chunk = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length;
  const buffer = new ArrayBuffer(len);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isChunkedMediaUri(url?: string | null): boolean {
  return typeof url === 'string' && url.startsWith(MEDIA_URI_PREFIX);
}

export function extractMediaId(uri: string): string {
  return uri.slice(MEDIA_URI_PREFIX.length);
}

export async function compressStoryImageToDataUrl(blob: Blob): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    reader.readAsDataURL(blob);
  });

  if (blob.type === 'image/gif' && rawDataUrl.length <= 680_000) {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const attempts: Array<{ maxDim: number; quality: number }> = [
        { maxDim: 1080, quality: 0.8 },
        { maxDim: 900, quality: 0.68 },
        { maxDim: 720, quality: 0.55 },
      ];

      for (const { maxDim, quality } of attempts) {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl.slice(0, 680_000));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        if (compressed.length <= 680_000) {
          resolve(compressed);
          return;
        }
      }

      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 560 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.45));
      } else {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function uploadSharedVideoToCloud(
  blob: Blob,
  uid: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (blob.size > MAX_SHARED_VIDEO_BYTES) {
    throw new Error('حجم الفيديو يتجاوز الحد المسموح (45 ميجابايت). يرجى اختيار مقطع أقصر أو مضغوط.');
  }

  const mimeType = (blob.type && blob.type.slice(0, 100)) || 'video/mp4';
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.byteLength <= INLINE_VIDEO_BYTES_LIMIT) {
    const b64 = uint8ArrayToBase64(bytes);
    const dataUrl = `data:${mimeType};base64,${b64}`;
    if (dataUrl.length <= 280_000) {
      onProgress?.(100);
      return dataUrl;
    }
  }

  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'user';
  const mediaId = `media_${safeUid}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const totalChunks = Math.ceil(bytes.byteLength / CHUNK_BINARY_SIZE);

  await setDoc(doc(db, 'mediaAssets', mediaId), {
    ownerId: uid,
    mimeType,
    totalChunks,
    totalBytes: bytes.byteLength,
    createdAtMs: Date.now(),
  });

  onProgress?.(5);

  // Batch chunk writes in groups of 8 (~5.1 MB base64, well below Firestore's 10 MiB batch ceiling)
  const chunkBatchSize = 8;
  for (let start = 0; start < totalChunks; start += chunkBatchSize) {
    const end = Math.min(start + chunkBatchSize, totalChunks);
    const batch = writeBatch(db);

    for (let chunkIndex = start; chunkIndex < end; chunkIndex++) {
      const offset = chunkIndex * CHUNK_BINARY_SIZE;
      const slice = bytes.subarray(offset, Math.min(offset + CHUNK_BINARY_SIZE, bytes.byteLength));
      const b64 = uint8ArrayToBase64(slice);
      batch.set(doc(db, 'mediaAssets', mediaId, 'chunks', `chunk_${chunkIndex}`), {
        ownerId: uid,
        mediaId,
        index: chunkIndex,
        data: b64,
      });
    }

    await batch.commit();
    const pct = Math.min(98, Math.round((end / totalChunks) * 95) + 3);
    onProgress?.(pct);
  }

  await putCachedBlob(mediaId, blob);
  const localUrl = URL.createObjectURL(blob);
  objectUrlMemoryCache.set(mediaId, localUrl);
  onProgress?.(100);

  return `${MEDIA_URI_PREFIX}${mediaId}`;
}

export async function resolveSharedMediaUrl(mediaRef: string): Promise<string> {
  if (!mediaRef) return '';
  if (!isChunkedMediaUri(mediaRef)) return mediaRef;

  const mediaId = extractMediaId(mediaRef);
  const cachedMem = objectUrlMemoryCache.get(mediaId);
  if (cachedMem) return cachedMem;

  const existingInflight = inflightResolutions.get(mediaId);
  if (existingInflight) return existingInflight;

  const promise = (async () => {
    try {
      const cachedBlob = await getCachedBlob(mediaId);
      if (cachedBlob) {
        const url = URL.createObjectURL(cachedBlob);
        objectUrlMemoryCache.set(mediaId, url);
        return url;
      }

      const [manifestSnap, chunksSnap] = await Promise.all([
        getDoc(doc(db, 'mediaAssets', mediaId)),
        getDocs(
          query(
            collection(db, 'mediaAssets', mediaId, 'chunks'),
            orderBy('index', 'asc'),
            limit(105)
          )
        ),
      ]);

      if (!manifestSnap.exists() || chunksSnap.empty) {
        return '';
      }

      const manifest = manifestSnap.data();
      const mimeType = typeof manifest.mimeType === 'string' ? manifest.mimeType : 'video/mp4';

      const sortedChunks = chunksSnap.docs
        .map((d) => d.data() as { index?: number; data?: string })
        .filter((c) => typeof c.data === 'string' && typeof c.index === 'number')
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

      if (sortedChunks.length === 0) return '';

      const arrays = sortedChunks.map((c) => base64ToUint8Array(c.data!));
      const blob = new Blob(arrays, { type: mimeType });
      await putCachedBlob(mediaId, blob);

      const url = URL.createObjectURL(blob);
      objectUrlMemoryCache.set(mediaId, url);
      return url;
    } catch (err) {
      console.warn('Failed to resolve shared media asset:', mediaId, err);
      return '';
    } finally {
      inflightResolutions.delete(mediaId);
    }
  })();

  inflightResolutions.set(mediaId, promise);
  return promise;
}

export async function deleteSharedMediaAsset(mediaRef?: string | null): Promise<void> {
  if (!isChunkedMediaUri(mediaRef)) return;
  const mediaId = extractMediaId(mediaRef!);
  objectUrlMemoryCache.delete(mediaId);
  await deleteCachedBlob(mediaId);

  try {
    const chunksSnap = await getDocs(
      query(collection(db, 'mediaAssets', mediaId, 'chunks'), limit(105))
    );
    const refsToDelete = [...chunksSnap.docs.map((d) => d.ref), doc(db, 'mediaAssets', mediaId)];
    for (let i = 0; i < refsToDelete.length; i += 450) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + 450).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  } catch {
    // ignore cleanup errors
  }
}
