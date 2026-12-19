import {HistoryRecord} from '../types/studio';

const DB_NAME = 'pixel_studio_temp_history';
const STORE_NAME = 'operations';
const MAX_RECORDS = 20;
const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_STORED_BLOB_BYTES = 3 * 1024 * 1024; // Avoid filling browser storage with huge blobs

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {keyPath: 'id'});
        store.createIndex('createdAt', 'createdAt', {unique: false});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function purgeExpiredHistory(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    await new Promise<void>((resolve) => {
      req.onsuccess = () => {
        const now = Date.now();
        const items = (req.result as HistoryRecord[]).sort((a, b) => b.createdAt - a.createdAt);
        items.forEach((item, idx) => {
          if (item.expiresAt <= now || idx >= MAX_RECORDS) {
            store.delete(item.id);
          }
        });
        resolve();
      };
      req.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Incognito or storage disabled
  }
}

export async function getTemporaryHistory(): Promise<HistoryRecord[]> {
  await purgeExpiredHistory();
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const items = await new Promise<HistoryRecord[]>((resolve) => {
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as HistoryRecord[]) || []);
      req.onerror = () => resolve([]);
    });
    db.close();
    const now = Date.now();
    return items.filter((i) => i.expiresAt > now).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function saveHistoryRecord(
  params: {
    tool: string;
    originalName: string;
    originalSize: number;
    outputSize: number;
    width: number;
    height: number;
    format: string;
    previewCanvas?: HTMLCanvasElement;
    outputBlob?: Blob;
  },
  privacyMode: boolean
): Promise<void> {
  if (privacyMode) return;
  try {
    let thumbnailDataUrl: string | undefined;
    if (params.previewCanvas) {
      const thumb = document.createElement('canvas');
      try {
        const scale = Math.min(1, 200 / Math.max(params.previewCanvas.width, params.previewCanvas.height));
        thumb.width = Math.max(1, Math.round(params.previewCanvas.width * scale));
        thumb.height = Math.max(1, Math.round(params.previewCanvas.height * scale));
        const ctx = thumb.getContext('2d');
        if (ctx) {
          ctx.drawImage(params.previewCanvas, 0, 0, thumb.width, thumb.height);
          thumbnailDataUrl = thumb.toDataURL('image/jpeg', 0.72);
        }
      } finally {
        thumb.width = 0;
        thumb.height = 0;
      }
    }

    const now = Date.now();
    const record: HistoryRecord = {
      id: crypto.randomUUID(),
      tool: params.tool,
      originalName: params.originalName,
      originalSize: params.originalSize,
      outputSize: params.outputSize,
      width: params.width,
      height: params.height,
      format: params.format,
      createdAt: now,
      expiresAt: now + TTL_MS,
      thumbnailDataUrl,
      outputBlob: params.outputBlob && params.outputBlob.size <= MAX_STORED_BLOB_BYTES ? params.outputBlob : undefined,
    };

    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
    await purgeExpiredHistory();
  } catch {
    // Graceful no-op if storage full or restricted
  }
}

export async function deleteHistoryRecord(id: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearAllTemporaryHistory(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}
