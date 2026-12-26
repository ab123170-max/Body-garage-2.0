import { DatabaseState, ProgressPhoto } from '../types/fitness';

/**
 * Local-first IndexedDB storage layer for Body Garage 2.0.
 *
 * Keeps synchronous localStorage boot intact while mirroring structured slices
 * and offloading large binary/data-URL progress photos into IndexedDB so the
 * browser's ~5 MB localStorage ceiling never blocks user saves.
 *
 * Zero cloud dependencies — all records remain on the user's device.
 */

const IDB_NAME = 'body_garage_local_v1';
const IDB_VERSION = 1;

const STORES = {
  snapshots: 'snapshots',
  progressPhotos: 'progressPhotos',
  workoutSessions: 'workoutSessions',
  foodLogs: 'foodLogs',
  runningSessions: 'runningSessions',
  metadata: 'metadata',
} as const;

export interface StorageEstimateInfo {
  indexedDbSupported: boolean;
  indexedDbSynced: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  lastSyncedAt: string | null;
  photoCountStored: number;
}

function isIdbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIdbAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.snapshots)) {
        db.createObjectStore(STORES.snapshots);
      }
      if (!db.objectStoreNames.contains(STORES.progressPhotos)) {
        db.createObjectStore(STORES.progressPhotos, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.workoutSessions)) {
        db.createObjectStore(STORES.workoutSessions, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.foodLogs)) {
        db.createObjectStore(STORES.foodLogs, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.runningSessions)) {
        db.createObjectStore(STORES.runningSessions, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.metadata)) {
        db.createObjectStore(STORES.metadata);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

/**
 * Mirrors the full validated DatabaseState into IndexedDB structured stores
 * (including full-resolution progress photos).
 */
export async function syncStateToIndexedDb(state: DatabaseState): Promise<boolean> {
  if (!isIdbAvailable()) return false;
  let idb: IDBDatabase | null = null;
  try {
    idb = await openDb();
    const tx = idb.transaction(
      [
        STORES.snapshots,
        STORES.progressPhotos,
        STORES.workoutSessions,
        STORES.foodLogs,
        STORES.runningSessions,
        STORES.metadata,
      ],
      'readwrite'
    );

    tx.objectStore(STORES.snapshots).put(state, 'main');

    const photoStore = tx.objectStore(STORES.progressPhotos);
    photoStore.clear();
    for (const photo of state.progressPhotos) {
      if (photo && photo.id) photoStore.put(photo);
    }

    const wsStore = tx.objectStore(STORES.workoutSessions);
    wsStore.clear();
    for (const ws of state.workoutSessions) {
      if (ws && ws.id) wsStore.put(ws);
    }

    const foodStore = tx.objectStore(STORES.foodLogs);
    foodStore.clear();
    for (const f of state.foodLogs) {
      if (f && f.id) foodStore.put(f);
    }

    const runStore = tx.objectStore(STORES.runningSessions);
    runStore.clear();
    for (const r of state.runningSessions) {
      if (r && r.id) runStore.put(r);
    }

    tx.objectStore(STORES.metadata).put(
      {
        schemaVersion: state.schemaVersion,
        lastSyncedAt: new Date().toISOString(),
        photoCount: state.progressPhotos.length,
        workoutCount: state.workoutSessions.length,
      },
      'status'
    );

    await txComplete(tx);
    return true;
  } catch {
    return false;
  } finally {
    idb?.close();
  }
}

/**
 * Loads the latest valid DatabaseState snapshot from IndexedDB (for recovery
 * or hydrating large progress photos that exceeded localStorage quota).
 */
export async function loadSnapshotFromIndexedDb(): Promise<DatabaseState | null> {
  if (!isIdbAvailable()) return null;
  let idb: IDBDatabase | null = null;
  try {
    idb = await openDb();
    const tx = idb.transaction([STORES.snapshots, STORES.progressPhotos], 'readonly');
    const snapReq = tx.objectStore(STORES.snapshots).get('main');
    const photosReq = tx.objectStore(STORES.progressPhotos).getAll();

    const [snap, photos] = await Promise.all([
      new Promise<DatabaseState | undefined>((res, rej) => {
        snapReq.onsuccess = () => res(snapReq.result as DatabaseState | undefined);
        snapReq.onerror = () => rej(snapReq.error);
      }),
      new Promise<ProgressPhoto[]>((res, rej) => {
        photosReq.onsuccess = () => res((photosReq.result as ProgressPhoto[]) || []);
        photosReq.onerror = () => rej(photosReq.error);
      }),
    ]);

    if (!snap || typeof snap !== 'object') return null;
    if (photos.length > 0 && (!Array.isArray(snap.progressPhotos) || snap.progressPhotos.length < photos.length)) {
      return { ...snap, progressPhotos: photos };
    }
    return snap;
  } catch {
    return null;
  } finally {
    idb?.close();
  }
}

export async function clearIndexedDb(): Promise<void> {
  if (!isIdbAvailable()) return;
  let idb: IDBDatabase | null = null;
  try {
    idb = await openDb();
    const tx = idb.transaction(Object.values(STORES), 'readwrite');
    for (const store of Object.values(STORES)) {
      tx.objectStore(store).clear();
    }
    await txComplete(tx);
  } catch {
    // ignore cleanup failures
  } finally {
    idb?.close();
  }
}

export async function getStorageEstimateInfo(): Promise<StorageEstimateInfo> {
  const supported = isIdbAvailable();
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  let lastSyncedAt: string | null = null;
  let photoCountStored = 0;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usageBytes = est.usage;
      if (typeof est.quota === 'number') quotaBytes = est.quota;
    } catch {
      // ignore
    }
  }

  if (supported) {
    let idb: IDBDatabase | null = null;
    try {
      idb = await openDb();
      const tx = idb.transaction(STORES.metadata, 'readonly');
      const req = tx.objectStore(STORES.metadata).get('status');
      const meta = await new Promise<{ lastSyncedAt?: string; photoCount?: number } | undefined>((res, rej) => {
        req.onsuccess = () => res(req.result as { lastSyncedAt?: string; photoCount?: number } | undefined);
        req.onerror = () => rej(req.error);
      });
      if (meta?.lastSyncedAt) lastSyncedAt = meta.lastSyncedAt;
      if (typeof meta?.photoCount === 'number') photoCountStored = meta.photoCount;
    } catch {
      // ignore
    } finally {
      idb?.close();
    }
  }

  return {
    indexedDbSupported: supported,
    indexedDbSynced: Boolean(lastSyncedAt),
    usageBytes,
    quotaBytes,
    lastSyncedAt,
    photoCountStored,
  };
}
