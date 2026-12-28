import { EXERCISES, getExerciseById } from '../data/exercises';
import { CompletedSet, MuscleGroup, UnitSystem, WorkoutSession } from '../types/fitness';
import { estimate1RM, formatWeight, todayISO } from './science';

export interface ExerciseHistoryRecord {
  recordId: string; // Strictly unique: `${sessionId}__${exerciseId}`
  sessionId: string;
  exerciseId: string;
  exerciseName: string;
  primaryMuscle: MuscleGroup;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO
  topWeightKg: number;
  avgReps: number;
  totalReps: number;
  setsCompleted: number;
  setDetails: Array<{
    setNumber: number;
    weightKg: number;
    reps: number;
    rir: number;
  }>;
  restSec: number;
  durationSec: number;
  totalVolumeKg: number;
  estimated1RMKg: number;
  isPersonalRecord: boolean;
  prSummary?: string;
  programId?: string;
  programDayId?: string;
  sessionTitle?: string;
}

export interface LastSessionSnapshot {
  exerciseId: string;
  exerciseName: string;
  date: string;
  topWeightKg: number;
  repsAtTopWeight: number;
  avgReps: number;
  setsCompleted: number;
  totalVolumeKg: number;
  estimated1RMKg: number;
  personalRecordWeightKg: number;
  personalRecord1RMKg: number;
  personalRecordDate: string;
  totalSessionsRecorded: number;
  record: ExerciseHistoryRecord;
}

export interface SmartWeightRecommendation {
  headline: string;
  detail: string;
  sameWeightKg: number;
  sameWeightTargetReps: number;
  upWeightKg: number;
  upWeightTargetReps: number;
  isFirstTime: boolean;
}

export interface SessionComparisonResult {
  hasPrevious: boolean;
  weightDeltaKg: number;
  repsDelta: number;
  volumeDeltaKg: number;
  volumeDeltaPct: number;
  strengthDeltaPct: number;
  currentTopWeightKg: number;
  currentAvgReps: number;
  currentVolumeKg: number;
  current1RMKg: number;
  achievedWeightPR: boolean;
  achieved1RMPR: boolean;
  achievedVolumePR: boolean;
  summaryLabel: string;
}

// ─────────────────────────────────────────────────────────────────────────
// DURABLE APPEND-ONLY LOCAL ANDROID STORAGE (IndexedDB + localStorage)
// Survives app close, phone restart, APK update, and offline usage.
// Never overwrites historical records when creating a new session.
// ─────────────────────────────────────────────────────────────────────────
const IDB_NAME = 'muscle_mania_workout_memory_v1';
const IDB_STORE = 'exercise_history';
const LS_ARCHIVE_KEY = 'mm_workout_memory_archive_v1';

let memoryCache: Map<string, ExerciseHistoryRecord> | null = null;
let idbHydrated = false;

function readLocalArchive(): ExerciseHistoryRecord[] {
  try {
    const raw = localStorage.getItem(LS_ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExerciseHistoryRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalArchive(records: ExerciseHistoryRecord[]): void {
  try {
    localStorage.setItem(LS_ARCHIVE_KEY, JSON.stringify(records));
  } catch {
    // localStorage full — IndexedDB holds full durable copy
  }
}

function openMemoryIDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, { keyPath: 'recordId' });
          store.createIndex('exerciseId', 'exerciseId', { unique: false });
          store.createIndex('date', 'date', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function persistRecordsToIDB(records: ExerciseHistoryRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openMemoryIDB();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      for (const rec of records) {
        // Put ONLY if not already present (strict append-only semantics — never overwrite history)
        const getReq = store.get(rec.recordId);
        getReq.onsuccess = () => {
          if (!getReq.result) {
            store.put(rec);
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function hydrateWorkoutMemoryFromIDB(): Promise<ExerciseHistoryRecord[]> {
  const db = await openMemoryIDB();
  if (!db) return getMemoryCacheArray();
  const idbRows = await new Promise<ExerciseHistoryRecord[]>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  const cache = ensureMemoryCache();
  let changed = false;
  for (const row of idbRows) {
    if (row?.recordId && !cache.has(row.recordId)) {
      cache.set(row.recordId, row);
      changed = true;
    }
  }
  if (changed) {
    writeLocalArchive(Array.from(cache.values()));
  }
  idbHydrated = true;
  return Array.from(cache.values());
}

function ensureMemoryCache(): Map<string, ExerciseHistoryRecord> {
  if (!memoryCache) {
    memoryCache = new Map();
    for (const rec of readLocalArchive()) {
      if (rec?.recordId && !memoryCache.has(rec.recordId)) {
        memoryCache.set(rec.recordId, rec);
      }
    }
  }
  return memoryCache;
}

function getMemoryCacheArray(): ExerciseHistoryRecord[] {
  return Array.from(ensureMemoryCache().values());
}

/**
 * Converts a completed WorkoutSession into strictly unique append-only ExerciseHistoryRecords.
 */
export function extractHistoryRecordsFromSession(
  session: WorkoutSession,
  restSecByEx?: Record<string, number>
): ExerciseHistoryRecord[] {
  const dateStr = (session.finishedAt || session.startedAt || todayISO()).slice(0, 10);
  const timestamp = session.finishedAt || session.startedAt || new Date().toISOString();
  const prSet = new Set((session.prsAchieved || []).map((p) => p.exerciseId));
  const out: ExerciseHistoryRecord[] = [];

  for (const entry of session.exercises) {
    const completedSets = (entry.sets || []).filter((s) => s.completed !== false && s.reps > 0);
    if (completedSets.length === 0) continue;

    const exMeta = getExerciseById(entry.exerciseId);
    const recordId = `${session.id}__${entry.exerciseId}`;
    let topWeightKg = 0;
    let totalReps = 0;
    let totalVolumeKg = 0;
    let best1RM = 0;

    const setDetails = completedSets.map((s, idx) => {
      const wt = Number(s.weightKg) || 0;
      const reps = Number(s.reps) || 0;
      if (wt > topWeightKg) topWeightKg = wt;
      totalReps += reps;
      totalVolumeKg += wt * reps;
      const e1 = estimate1RM(wt, reps);
      if (e1 > best1RM) best1RM = e1;
      return {
        setNumber: s.setNumber || idx + 1,
        weightKg: wt,
        reps,
        rir: s.rir ?? 1,
      };
    });

    const prMatch = (session.prsAchieved || []).find((p) => p.exerciseId === entry.exerciseId);

    out.push({
      recordId,
      sessionId: session.id,
      exerciseId: entry.exerciseId,
      exerciseName: exMeta?.name || entry.exerciseId,
      primaryMuscle: exMeta?.primaryMuscle || 'Full Body',
      date: dateStr,
      timestamp,
      topWeightKg: Number(topWeightKg.toFixed(2)),
      avgReps: Math.round((totalReps / completedSets.length) * 10) / 10,
      totalReps,
      setsCompleted: completedSets.length,
      setDetails,
      restSec: restSecByEx?.[entry.exerciseId] ?? exMeta?.defaultRestSec ?? 90,
      durationSec: Math.max(0, Number(session.durationSec) || 0),
      totalVolumeKg: Math.round(totalVolumeKg),
      estimated1RMKg: Number(best1RM.toFixed(1)),
      isPersonalRecord: prSet.has(entry.exerciseId),
      prSummary: prMatch
        ? `${prMatch.metric === 'weight' ? 'Weight PR' : prMatch.metric === '1rm' ? '1RM PR' : 'Volume PR'} (${prMatch.value})`
        : undefined,
      programId: session.programId,
      programDayId: session.programDayId,
      sessionTitle: session.title,
    });
  }

  return out;
}

/**
 * Permanently appends every exercise record from a newly finished session.
 * Never overwrites or duplicates existing records.
 */
export function recordCompletedSessionToMemory(
  session: WorkoutSession,
  restSecByEx?: Record<string, number>
): ExerciseHistoryRecord[] {
  const newRecs = extractHistoryRecordsFromSession(session, restSecByEx);
  const cache = ensureMemoryCache();
  const appended: ExerciseHistoryRecord[] = [];
  for (const rec of newRecs) {
    if (!cache.has(rec.recordId)) {
      cache.set(rec.recordId, rec);
      appended.push(rec);
    }
  }
  if (appended.length > 0) {
    writeLocalArchive(Array.from(cache.values()));
    void persistRecordsToIDB(appended);
  }
  return appended;
}

/**
 * Returns the complete, deduplicated historical record list (archive + active db.workoutSessions)
 * sorted newest-first. Even if plans change or sessions are deleted from a split, archive stays intact.
 */
export function getAllExerciseMemoryRecords(sessions: WorkoutSession[]): ExerciseHistoryRecord[] {
  const map = new Map<string, ExerciseHistoryRecord>();

  // 1. Load permanent append-only cache first
  for (const rec of ensureMemoryCache().values()) {
    map.set(rec.recordId, rec);
  }

  // 2. Merge any sessions in live db.workoutSessions that aren't archived yet
  const newlyDiscovered: ExerciseHistoryRecord[] = [];
  for (const s of sessions || []) {
    const recs = extractHistoryRecordsFromSession(s);
    for (const r of recs) {
      if (!map.has(r.recordId)) {
        map.set(r.recordId, r);
        ensureMemoryCache().set(r.recordId, r);
        newlyDiscovered.push(r);
      }
    }
  }

  if (newlyDiscovered.length > 0) {
    writeLocalArchive(Array.from(ensureMemoryCache().values()));
    void persistRecordsToIDB(newlyDiscovered);
  }

  return Array.from(map.values()).sort((a, b) =>
    b.timestamp.localeCompare(a.timestamp)
  );
}

export function getMemoryStorageStatus(): {
  idbSupported: boolean;
  idbHydrated: boolean;
  archivedCount: number;
} {
  return {
    idbSupported: typeof indexedDB !== 'undefined',
    idbHydrated,
    archivedCount: ensureMemoryCache().size,
  };
}

export function getExerciseHistory(
  exerciseId: string,
  sessions: WorkoutSession[]
): ExerciseHistoryRecord[] {
  return getAllExerciseMemoryRecords(sessions).filter((r) => r.exerciseId === exerciseId);
}

export function getLastSessionSnapshot(
  exerciseId: string,
  sessions: WorkoutSession[]
): LastSessionSnapshot | null {
  const history = getExerciseHistory(exerciseId, sessions);
  if (history.length === 0) return null;

  const latest = history[0];
  let prWeight = 0;
  let pr1RM = 0;
  let prDate = latest.date;

  for (const rec of history) {
    if (rec.topWeightKg > prWeight) {
      prWeight = rec.topWeightKg;
      if (!prDate || rec.estimated1RMKg >= pr1RM) prDate = rec.date;
    }
    if (rec.estimated1RMKg > pr1RM) {
      pr1RM = rec.estimated1RMKg;
      prDate = rec.date;
    }
  }

  const topSet = latest.setDetails.reduce(
    (best, cur) => (cur.weightKg > best.weightKg ? cur : best),
    latest.setDetails[0]
  );

  return {
    exerciseId,
    exerciseName: latest.exerciseName,
    date: latest.date,
    topWeightKg: latest.topWeightKg,
    repsAtTopWeight: topSet?.reps || Math.round(latest.avgReps),
    avgReps: latest.avgReps,
    setsCompleted: latest.setsCompleted,
    totalVolumeKg: latest.totalVolumeKg,
    estimated1RMKg: latest.estimated1RMKg,
    personalRecordWeightKg: prWeight,
    personalRecord1RMKg: pr1RM,
    personalRecordDate: prDate,
    totalSessionsRecorded: history.length,
    record: latest,
  };
}

/**
 * Generates a gentle, form-first smart recommendation based on previous session.
 * NEVER forces weight increases.
 */
export function computeSmartWeightRecommendation(
  last: LastSessionSnapshot | null,
  units: UnitSystem
): SmartWeightRecommendation {
  if (!last) {
    return {
      headline: 'First Recorded Session',
      detail: 'Start with a comfortable weight you can lift cleanly for 10–12 reps with 2 reps in reserve.',
      sameWeightKg: 0,
      sameWeightTargetReps: 10,
      upWeightKg: 0,
      upWeightTargetReps: 10,
      isFirstTime: true,
    };
  }

  const prevWeight = last.topWeightKg;
  const prevReps = last.repsAtTopWeight;
  const stepKg = prevWeight >= 40 ? 2.5 : prevWeight >= 10 ? 2.5 : 1.0;
  const upWeightKg = Number((prevWeight + stepKg).toFixed(1));
  const sameWeightTargetReps = prevReps + 1;
  const upWeightTargetReps = Math.max(6, prevReps - 2);

  if (prevWeight <= 0) {
    return {
      headline: `Try ${prevReps + 1} clean bodyweight reps`,
      detail: `Last session: ${prevReps} reps × ${last.setsCompleted} sets. Add 1 controlled rep only if form stays strict.`,
      sameWeightKg: 0,
      sameWeightTargetReps: prevReps + 1,
      upWeightKg: 0,
      upWeightTargetReps: prevReps + 1,
      isFirstTime: false,
    };
  }

  return {
    headline: `Try ${formatWeight(prevWeight, units)} × ${sameWeightTargetReps} reps`,
    detail: `Previous: ${formatWeight(prevWeight, units)} × ${prevReps} reps × ${last.setsCompleted} sets. Try ${formatWeight(prevWeight, units)} × ${sameWeightTargetReps} reps or ${formatWeight(upWeightKg, units)} × ${upWeightTargetReps} reps if form remains correct.`,
    sameWeightKg: prevWeight,
    sameWeightTargetReps,
    upWeightKg,
    upWeightTargetReps,
    isFirstTime: false,
  };
}

/**
 * Live comparison between the current session's checked sets and the previous recorded session.
 */
export function compareCurrentVsPrevious(
  currentSets: CompletedSet[],
  last: LastSessionSnapshot | null,
  historyForPR?: ExerciseHistoryRecord[]
): SessionComparisonResult {
  const done = currentSets.filter((s) => s.completed && s.reps > 0);
  let curTop = 0;
  let curTotalReps = 0;
  let curVol = 0;
  let cur1RM = 0;

  for (const s of done) {
    if (s.weightKg > curTop) curTop = s.weightKg;
    curTotalReps += s.reps;
    curVol += s.weightKg * s.reps;
    const e1 = estimate1RM(s.weightKg, s.reps);
    if (e1 > cur1RM) cur1RM = e1;
  }

  const curAvgReps = done.length > 0 ? Math.round((curTotalReps / done.length) * 10) / 10 : 0;

  if (!last || done.length === 0) {
    return {
      hasPrevious: Boolean(last),
      weightDeltaKg: 0,
      repsDelta: 0,
      volumeDeltaKg: 0,
      volumeDeltaPct: 0,
      strengthDeltaPct: 0,
      currentTopWeightKg: curTop,
      currentAvgReps: curAvgReps,
      currentVolumeKg: Math.round(curVol),
      current1RMKg: Number(cur1RM.toFixed(1)),
      achievedWeightPR: false,
      achieved1RMPR: false,
      achievedVolumePR: false,
      summaryLabel: done.length === 0 ? 'Check off sets to compare live' : 'First session baseline logged',
    };
  }

  const weightDeltaKg = Number((curTop - last.topWeightKg).toFixed(2));
  const repsDelta = Math.round((curAvgReps - last.avgReps) * 10) / 10;
  const volumeDeltaKg = Math.round(curVol - last.totalVolumeKg);
  const volumeDeltaPct =
    last.totalVolumeKg > 0 ? Math.round(((curVol - last.totalVolumeKg) / last.totalVolumeKg) * 100) : 0;
  const strengthDeltaPct =
    last.estimated1RMKg > 0 ? Math.round(((cur1RM - last.estimated1RMKg) / last.estimated1RMKg) * 100) : 0;

  const bestPrevVol = (historyForPR || [last.record]).reduce((m, r) => Math.max(m, r.totalVolumeKg), 0);
  const achievedWeightPR = curTop > last.personalRecordWeightKg && curTop > 0;
  const achieved1RMPR = cur1RM > last.personalRecord1RMKg + 0.2;
  const achievedVolumePR = curVol > bestPrevVol && bestPrevVol > 0;

  const summaryLabel =
    achievedWeightPR || achieved1RMPR
      ? 'New Personal Record!'
      : weightDeltaKg > 0 || repsDelta > 0 || volumeDeltaKg > 0
      ? 'Progressing ahead of last session'
      : weightDeltaKg === 0 && repsDelta === 0
      ? 'Matching last session'
      : 'Recovery / lighter load vs last session';

  return {
    hasPrevious: true,
    weightDeltaKg,
    repsDelta,
    volumeDeltaKg,
    volumeDeltaPct,
    strengthDeltaPct,
    currentTopWeightKg: curTop,
    currentAvgReps: curAvgReps,
    currentVolumeKg: Math.round(curVol),
    current1RMKg: Number(cur1RM.toFixed(1)),
    achievedWeightPR,
    achieved1RMPR,
    achievedVolumePR,
    summaryLabel,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// MUSCLE PROGRESSION (Weekly & Monthly Graphs)
// ─────────────────────────────────────────────────────────────────────────
export type MuscleBucket =
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Biceps'
  | 'Triceps'
  | 'Legs'
  | 'Abs'
  | 'Other';

export const MUSCLE_BUCKETS: MuscleBucket[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Legs',
  'Abs',
  'Other',
];

function mapMuscleToBucket(muscle: MuscleGroup): MuscleBucket {
  switch (muscle) {
    case 'Chest':
      return 'Chest';
    case 'Back':
      return 'Back';
    case 'Shoulders':
      return 'Shoulders';
    case 'Biceps':
      return 'Biceps';
    case 'Triceps':
      return 'Triceps';
    case 'Quadriceps':
    case 'Hamstrings':
    case 'Glutes':
    case 'Calves':
      return 'Legs';
    case 'Abs':
      return 'Abs';
    default:
      return 'Other';
  }
}

export interface MuscleProgressionPoint {
  period: string;
  volumeKg: number;
  sets: number;
  avg1RMKg: number;
}

export function buildMuscleProgressionSeries(
  sessions: WorkoutSession[],
  bucket: MuscleBucket,
  timeframe: 'weekly' | 'monthly'
): MuscleProgressionPoint[] {
  const all = getAllExerciseMemoryRecords(sessions).filter(
    (r) => mapMuscleToBucket(r.primaryMuscle) === bucket
  );

  const grouped = new Map<string, { volumeKg: number; sets: number; rmSum: number; rmCount: number }>();

  const now = new Date();
  const numBuckets = timeframe === 'weekly' ? 8 : 6;
  const keysOrder: string[] = [];

  if (timeframe === 'weekly') {
    for (let i = numBuckets - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i * 7);
      const day = d.getDay();
      const monday = new Date(d);
      monday.setDate(d.getDate() - ((day + 6) % 7));
      const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
      if (!keysOrder.includes(key)) keysOrder.push(key);
      if (!grouped.has(key)) grouped.set(key, { volumeKg: 0, sets: 0, rmSum: 0, rmCount: 0 });
    }
    for (const r of all) {
      const d = new Date(`${r.date}T12:00:00`);
      const day = d.getDay();
      const monday = new Date(d);
      monday.setDate(d.getDate() - ((day + 6) % 7));
      const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
      if (!grouped.has(key)) continue;
      const g = grouped.get(key)!;
      g.volumeKg += r.totalVolumeKg;
      g.sets += r.setsCompleted;
      if (r.estimated1RMKg > 0) {
        g.rmSum += r.estimated1RMKg;
        g.rmCount += 1;
      }
    }
  } else {
    for (let i = numBuckets - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      keysOrder.push(key);
      grouped.set(key, { volumeKg: 0, sets: 0, rmSum: 0, rmCount: 0 });
    }
    for (const r of all) {
      const key = r.date.slice(0, 7);
      if (!grouped.has(key)) continue;
      const g = grouped.get(key)!;
      g.volumeKg += r.totalVolumeKg;
      g.sets += r.setsCompleted;
      if (r.estimated1RMKg > 0) {
        g.rmSum += r.estimated1RMKg;
        g.rmCount += 1;
      }
    }
  }

  return keysOrder.map((key) => {
    const g = grouped.get(key)!;
    const label =
      timeframe === 'weekly'
        ? `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}`
        : new Date(`${key}-01T12:00:00`).toLocaleDateString(undefined, { month: 'short' });
    return {
      period: label,
      volumeKg: Math.round(g.volumeKg),
      sets: g.sets,
      avg1RMKg: g.rmCount > 0 ? Math.round((g.rmSum / g.rmCount) * 10) / 10 : 0,
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────
// WORKOUT CALENDAR (Completed dates, exercises & missed workouts)
// ─────────────────────────────────────────────────────────────────────────
export type CalendarDayStatus = 'completed' | 'missed' | 'today' | 'rest' | 'upcoming';

export interface CalendarDayInfo {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  status: CalendarDayStatus;
  records: ExerciseHistoryRecord[];
  totalVolumeKg: number;
  prCount: number;
}

export function buildWorkoutCalendarMonth(
  year: number,
  monthIndex: number,
  sessions: WorkoutSession[],
  trainingDaysPerWeek: number
): CalendarDayInfo[] {
  const all = getAllExerciseMemoryRecords(sessions);
  const byDate = new Map<string, ExerciseHistoryRecord[]>();
  for (const r of all) {
    const arr = byDate.get(r.date) || [];
    arr.push(r);
    byDate.set(r.date, arr);
  }

  const today = todayISO();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const result: CalendarDayInfo[] = [];

  // Default expected training weekdays based on days/wk (Mon..Sat pattern)
  const expectedWeekdays = new Set<number>(
    trainingDaysPerWeek >= 6
      ? [1, 2, 3, 4, 5, 6]
      : trainingDaysPerWeek === 5
      ? [1, 2, 3, 5, 6]
      : trainingDaysPerWeek === 4
      ? [1, 2, 4, 5]
      : trainingDaysPerWeek === 3
      ? [1, 3, 5]
      : [2, 5]
  );

  // Earliest logged workout date so we don't mark prehistoric dates as "missed"
  const earliestDate = all.length > 0 ? all[all.length - 1].date : today;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, monthIndex, d);
    const dateStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const records = byDate.get(dateStr) || [];
    const totalVolumeKg = records.reduce((s, r) => s + r.totalVolumeKg, 0);
    const prCount = records.filter((r) => r.isPersonalRecord).length;

    let status: CalendarDayStatus;
    if (records.length > 0) {
      status = 'completed';
    } else if (dateStr === today) {
      status = 'today';
    } else if (dateStr > today) {
      status = 'upcoming';
    } else if (dateStr >= earliestDate && expectedWeekdays.has(dateObj.getDay())) {
      status = 'missed';
    } else {
      status = 'rest';
    }

    result.push({
      date: dateStr,
      dayOfMonth: d,
      status,
      records,
      totalVolumeKg: Math.round(totalVolumeKg),
      prCount,
    });
  }

  return result;
}

export function getTrackedExerciseCatalogSummary(sessions: WorkoutSession[]) {
  const all = getAllExerciseMemoryRecords(sessions);
  const byEx = new Map<string, ExerciseHistoryRecord[]>();
  for (const r of all) {
    const arr = byEx.get(r.exerciseId) || [];
    arr.push(r);
    byEx.set(r.exerciseId, arr);
  }
  return EXERCISES.map((ex) => {
    const recs = byEx.get(ex.id) || [];
    return {
      exercise: ex,
      sessionCount: recs.length,
      lastDate: recs[0]?.date || null,
      lastTopWeightKg: recs[0]?.topWeightKg || 0,
      lastSets: recs[0]?.setsCompleted || 0,
      lastAvgReps: recs[0]?.avgReps || 0,
    };
  }).sort((a, b) => b.sessionCount - a.sessionCount);
}
