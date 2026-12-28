import { DatabaseState } from '../types/fitness';
import { getEnvConfig, isCloudBackendConfigured } from '../config/appVersion';

export type SyncStatusKind =
  | 'online_synced'
  | 'offline'
  | 'pending'
  | 'failed'
  | 'local_only';

export interface SyncQueueEntry {
  id: string;
  reason: string;
  queuedAt: string;
  attempts: number;
  lastError?: string;
}

export interface SyncMetadataState {
  status: SyncStatusKind;
  lastSyncedAt: string | null;
  lastError: string | null;
  pendingCount: number;
  cloudConfigured: boolean;
  isOnline: boolean;
}

const SYNC_QUEUE_KEY = 'musclemania_sync_queue_v1';
const SYNC_META_KEY = 'musclemania_sync_meta_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors for queue metadata
  }
}

export function loadSyncQueue(): SyncQueueEntry[] {
  return readJson<SyncQueueEntry[]>(SYNC_QUEUE_KEY, []);
}

export function saveSyncQueue(queue: SyncQueueEntry[]): void {
  writeJson(SYNC_QUEUE_KEY, queue.slice(-50));
}

export function enqueueSyncChange(reason: string): SyncQueueEntry[] {
  const queue = loadSyncQueue();
  const next: SyncQueueEntry[] = [
    ...queue.filter((q) => q.reason !== reason),
    {
      id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      reason,
      queuedAt: new Date().toISOString(),
      attempts: 0,
    },
  ].slice(-50);
  saveSyncQueue(next);
  return next;
}

export function clearSyncQueue(): void {
  saveSyncQueue([]);
}

export function loadLastSyncedAt(): string | null {
  const meta = readJson<{ lastSyncedAt?: string | null }>(SYNC_META_KEY, {});
  return meta.lastSyncedAt || null;
}

export function saveLastSyncedAt(iso: string): void {
  writeJson(SYNC_META_KEY, { lastSyncedAt: iso });
}

export function getSyncStatusLabel(status: SyncStatusKind): string {
  switch (status) {
    case 'online_synced':
      return 'Online & Synchronized';
    case 'offline':
      return 'Offline (Saved Locally)';
    case 'pending':
      return 'Synchronization Pending';
    case 'failed':
      return 'Synchronization Failed';
    default:
      return 'Local-Only Mode';
  }
}

export function computeSyncStatus(params: {
  isOnline: boolean;
  cloudConfigured: boolean;
  pendingCount: number;
  lastError: string | null;
}): SyncStatusKind {
  if (!params.isOnline) return 'offline';
  if (!params.cloudConfigured) return 'local_only';
  if (params.lastError) return 'failed';
  if (params.pendingCount > 0) return 'pending';
  return 'online_synced';
}

/**
 * Union-merge helper for timestamped record arrays so neither Web nor APK
 * ever overwrites or deletes historical records during synchronization.
 */
function mergeById<T extends { id: string }>(
  localArr: T[],
  remoteArr: T[],
  timestampOf?: (item: T) => string | undefined
): T[] {
  const map = new Map<string, T>();
  for (const item of remoteArr) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  for (const localItem of localArr) {
    if (!localItem || typeof localItem.id !== 'string') continue;
    const existing = map.get(localItem.id);
    if (!existing) {
      map.set(localItem.id, localItem);
      continue;
    }
    if (timestampOf) {
      const lt = new Date(timestampOf(localItem) || 0).getTime();
      const rt = new Date(timestampOf(existing) || 0).getTime();
      map.set(localItem.id, lt >= rt ? localItem : existing);
    } else {
      map.set(localItem.id, localItem);
    }
  }
  return Array.from(map.values());
}

/**
 * Deterministic, non-destructive conflict resolution between local (Web/APK) and remote state.
 * Preserves ALL workout history, weight records, food/water logs, and routine completions.
 */
export function mergeDatabaseStates(local: DatabaseState, remote: DatabaseState): DatabaseState {
  const localProfileMs = new Date(local.profile.updatedAt || 0).getTime();
  const remoteProfileMs = new Date(remote.profile.updatedAt || 0).getTime();
  const winnerProfile = localProfileMs >= remoteProfileMs ? local.profile : remote.profile;

  // Water logs merge by date taking the higher recorded total (never loses logged glasses)
  const waterMap = new Map<string, DatabaseState['waterLogs'][number]>();
  for (const w of [...remote.waterLogs, ...local.waterLogs]) {
    const prev = waterMap.get(w.date);
    if (!prev || w.liters > prev.liters) waterMap.set(w.date, w);
  }

  // Routine completions merge by date+itemId preserving latest timestamp
  const compMap = new Map<string, DatabaseState['routineState']['completions'][number]>();
  for (const c of [...remote.routineState.completions, ...local.routineState.completions]) {
    const k = `${c.date}|${c.itemId}`;
    const prev = compMap.get(k);
    if (!prev || new Date(c.timestamp).getTime() >= new Date(prev.timestamp).getTime()) {
      compMap.set(k, c);
    }
  }

  const localRoutineMs = new Date(local.routineState.preferences.generatedFromProfileAt || 0).getTime();
  const remoteRoutineMs = new Date(remote.routineState.preferences.generatedFromProfileAt || 0).getTime();
  const useLocalRoutine = localRoutineMs >= remoteRoutineMs;

  return {
    ...local,
    schemaVersion: Math.max(local.schemaVersion, remote.schemaVersion),
    profile: winnerProfile,
    workoutSessions: mergeById(local.workoutSessions, remote.workoutSessions, (s) => s.finishedAt).sort(
      (a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime()
    ),
    weightRecords: mergeById(local.weightRecords, remote.weightRecords, (w) => w.date).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    foodLogs: mergeById(local.foodLogs, remote.foodLogs, (f) => f.timestamp),
    customFoods: mergeById(local.customFoods, remote.customFoods),
    bodyMeasurements: mergeById(local.bodyMeasurements, remote.bodyMeasurements, (m) => m.date).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    progressPhotos: mergeById(local.progressPhotos, remote.progressPhotos, (p) => p.date),
    activityRecords: mergeById(local.activityRecords, remote.activityRecords, (a) => a.timestamp || a.date),
    coreTrainerLogs: mergeById(local.coreTrainerLogs, remote.coreTrainerLogs, (l) => l.timestamp),
    runningSessions: mergeById(local.runningSessions, remote.runningSessions, (r) => r.finishedAt),
    exerciseFeedback: mergeById(local.exerciseFeedback, remote.exerciseFeedback, (f) => f.timestamp),
    waterLogs: Array.from(waterMap.values()),
    routineState: {
      ...(useLocalRoutine ? local.routineState : remote.routineState),
      items: mergeById(
        useLocalRoutine ? local.routineState.items : remote.routineState.items,
        useLocalRoutine ? remote.routineState.items : local.routineState.items
      ),
      completions: Array.from(compMap.values()),
    },
    adaptiveSchedule: mergeById(local.adaptiveSchedule, remote.adaptiveSchedule, (d) => d.generatedAt).sort(
      (a, b) => a.date.localeCompare(b.date)
    ),
    customProgramDays: {
      ...(remote.customProgramDays || {}),
      ...(local.customProgramDays || {}),
    },
    videoOverrides: (() => {
      const merged: NonNullable<DatabaseState['videoOverrides']> = {
        ...(remote.videoOverrides || {}),
      };
      for (const [k, localOv] of Object.entries(local.videoOverrides || {})) {
        const remOv = merged[k];
        if (!remOv || new Date(localOv.updatedAt).getTime() >= new Date(remOv.updatedAt).getTime()) {
          merged[k] = localOv;
        }
      }
      return merged;
    })(),
  };
}

/**
 * Attempts real synchronization ONLY when a cloud backend (Supabase or custom REST endpoint)
 * is explicitly configured via environment variables. Never fakes cloud sync!
 */
export async function pushAndPullSync(
  localDb: DatabaseState,
  accessToken?: string
): Promise<{
  ok: boolean;
  merged?: DatabaseState;
  syncedAt?: string;
  error?: string;
  notConfigured?: boolean;
}> {
  if (!isCloudBackendConfigured()) {
    return { ok: false, notConfigured: true };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'Device is offline. Changes stay queued safely on this device.' };
  }

  const cfg = getEnvConfig();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  try {
    if (cfg.syncEndpointUrl) {
      const pullRes = await fetch(cfg.syncEndpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'sync', payload: localDb }),
      });
      if (!pullRes.ok) {
        return { ok: false, error: `Sync server returned HTTP ${pullRes.status}` };
      }
      const data = (await pullRes.json()) as { state?: DatabaseState; syncedAt?: string };
      const merged = data.state ? mergeDatabaseStates(localDb, data.state) : localDb;
      const syncedAt = data.syncedAt || new Date().toISOString();
      saveLastSyncedAt(syncedAt);
      clearSyncQueue();
      return { ok: true, merged, syncedAt };
    }

    // Supabase PostgREST endpoint (requires user Bearer JWT + RLS policies from supabase/migrations/001_body_garage_sync.sql)
    if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
      if (!accessToken) {
        return { ok: false, error: 'Sign in with your Supabase account to synchronize across devices.' };
      }
      headers.apikey = cfg.supabaseAnonKey;
      const res = await fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/rest/v1/user_state_snapshots?select=state_json,updated_at&limit=1`, {
        method: 'GET',
        headers,
      });
      if (!res.ok) {
        return { ok: false, error: `Supabase pull failed (HTTP ${res.status})` };
      }
      const rows = (await res.json()) as { state_json?: DatabaseState }[];
      const merged = rows[0]?.state_json ? mergeDatabaseStates(localDb, rows[0].state_json) : localDb;
      const syncedAt = new Date().toISOString();

      const upsertRes = await fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/rest/v1/user_state_snapshots`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({ state_json: merged, updated_at: syncedAt, schema_version: merged.schemaVersion }),
      });
      if (!upsertRes.ok) {
        return { ok: false, error: `Supabase push failed (HTTP ${upsertRes.status})` };
      }
      saveLastSyncedAt(syncedAt);
      clearSyncQueue();
      return { ok: true, merged, syncedAt };
    }

    return { ok: false, notConfigured: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during synchronization.',
    };
  }
}
