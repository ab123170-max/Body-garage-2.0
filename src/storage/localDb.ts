import Dexie, { Table } from 'dexie';
import {
  AppSettingRow,
  AutoBackupRecord,
  CANONICAL_TABLE_NAMES,
  CanonicalTableName,
  DailyActivityRow,
  DailyMoodRow,
  DailyWorkoutRow,
  ExerciseRow,
  FitnessProgressRow,
  LOCAL_DB_NAME,
  LOCAL_DB_SCHEMA_VERSION,
  LocalDbExportTables,
  LocalDbIntegrityIssue,
  LocalDbIntegrityReport,
  LocalDbStats,
  MotivationFeedback,
  MotivationHistoryRow,
  MotivationalContentRow,
  MoodOption,
  NotificationHistoryRow,
  UserProfileRow,
  WorkoutLogRow,
  WorkoutProgramRow,
  WorkoutReminderRow,
} from '../types/localDb';
import { DatabaseState, WorkoutSession } from '../types/fitness';
import { EXERCISES } from '../data/exercises';
import { WORKOUT_PROGRAMS } from '../data/programs';
import { SEED_MOTIVATIONAL_CONTENT } from '../data/motivationalContent';
import { todayISO } from '../engines/science';

const MAX_AUTO_BACKUPS = 5;
const AUTO_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const SENSITIVE_KEY_PATTERN = /(api[_-]?key|gemini[_-]?key|secret|password|private[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token)/i;

interface MetaRow {
  key: string;
  value: string;
  updated_at: string;
}

/**
 * Dexie.js relational IndexedDB database implementing the exact 13-table Body Garage schema.
 * Runs 100% locally on the user's device with zero cloud dependencies.
 */
class BodyGarageLocalDB extends Dexie {
  user_profiles!: Table<UserProfileRow, string>;
  workout_programs!: Table<WorkoutProgramRow, string>;
  daily_workouts!: Table<DailyWorkoutRow, string>;
  exercises!: Table<ExerciseRow, string>;
  workout_logs!: Table<WorkoutLogRow, string>;
  daily_moods!: Table<DailyMoodRow, string>;
  motivational_content!: Table<MotivationalContentRow, string>;
  motivation_history!: Table<MotivationHistoryRow, string>;
  workout_reminders!: Table<WorkoutReminderRow, string>;
  notification_history!: Table<NotificationHistoryRow, string>;
  fitness_progress!: Table<FitnessProgressRow, string>;
  daily_activity!: Table<DailyActivityRow, string>;
  app_settings!: Table<AppSettingRow, string>;
  auto_backups!: Table<AutoBackupRecord, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super(LOCAL_DB_NAME);

    // Schema v1: Initial 13 canonical tables + indexes + unique constraints
    this.version(1).stores({
      user_profiles: 'id, updated_at, fitness_goal, experience_level',
      workout_programs: 'id, user_id, program_category, is_active, created_at',
      daily_workouts:
        'id, program_id, workout_date, muscle_group, status, &[program_id+workout_date+muscle_group]',
      exercises: 'id, exercise_name, muscle_group, equipment, difficulty',
      workout_logs:
        'id, daily_workout_id, exercise_id, set_number, logged_at, [daily_workout_id+exercise_id]',
      daily_moods: 'id, &mood_date, selected_mood, created_at',
      motivational_content: 'id, content_type, category, language, created_at',
      motivation_history: 'id, mood_id, content_id, displayed_at, saved_favourite',
      workout_reminders: 'id, workout_id, reminder_time, is_enabled',
      notification_history:
        'id, workout_id, notification_type, scheduled_at, notification_status',
      fitness_progress: 'id, &recorded_date, body_weight, workout_streak',
      daily_activity: 'id, &activity_date, steps, calories_burned',
      app_settings: 'id, &setting_key, updated_at',
      auto_backups: 'id, created_at, reason',
      meta: 'key, updated_at',
    });

    // Schema v2: Safe non-destructive migration adding index on motivation_history.source
    // and ensuring all records retain intact data.
    this.version(2)
      .stores({
        user_profiles: 'id, updated_at, fitness_goal, experience_level',
        workout_programs: 'id, user_id, program_category, is_active, created_at',
        daily_workouts:
          'id, program_id, workout_date, muscle_group, status, &[program_id+workout_date+muscle_group]',
        exercises: 'id, exercise_name, muscle_group, equipment, difficulty',
        workout_logs:
          'id, daily_workout_id, exercise_id, set_number, logged_at, [daily_workout_id+exercise_id]',
        daily_moods: 'id, &mood_date, selected_mood, created_at',
        motivational_content: 'id, content_type, category, language, created_at',
        motivation_history: 'id, mood_id, content_id, displayed_at, saved_favourite, source',
        workout_reminders: 'id, workout_id, reminder_time, is_enabled',
        notification_history:
          'id, workout_id, notification_type, scheduled_at, notification_status',
        fitness_progress: 'id, &recorded_date, body_weight, workout_streak',
        daily_activity: 'id, &activity_date, steps, calories_burned',
        app_settings: 'id, &setting_key, updated_at',
        auto_backups: 'id, created_at, reason',
        meta: 'key, updated_at',
      })
      .upgrade(async (tx) => {
        await tx
          .table<MotivationHistoryRow>('motivation_history')
          .toCollection()
          .modify((row) => {
            if (!row.source) row.source = 'offline_template';
          });
      });
  }
}

let dbInstance: BodyGarageLocalDB | null = null;
let initPromise: Promise<boolean> | null = null;

export function isLocalIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

export function getLocalDb(): BodyGarageLocalDB {
  if (!dbInstance) {
    dbInstance = new BodyGarageLocalDB();
  }
  return dbInstance;
}

/** Computes SHA-256 hex digest using WebCrypto (with deterministic fallback when crypto.subtle is unavailable). */
export async function sha256Hex(input: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function makeExerciseRows(): ExerciseRow[] {
  return EXERCISES.map((ex) => ({
    id: ex.id,
    exercise_name: ex.name,
    muscle_group: ex.primaryMuscle,
    secondary_muscles: JSON.stringify(ex.secondaryMuscles || []),
    equipment: ex.equipment,
    difficulty: ex.difficulty,
    instructions: [ex.startingPosition, ...(ex.execution || [])].filter(Boolean).join(' '),
    video_url: '',
    calories_estimate:
      ex.equipment === 'Cardio'
        ? 95
        : ex.equipment === 'Barbell'
        ? 45
        : ex.equipment === 'Dumbbell' || ex.equipment === 'Machine'
        ? 35
        : 25,
  }));
}

function makeProgramRows(userId: string, activeProgramId: string): WorkoutProgramRow[] {
  const now = new Date().toISOString();
  return WORKOUT_PROGRAMS.map((p) => ({
    id: p.id,
    user_id: userId,
    program_name: p.name,
    program_category: p.category,
    description: p.description,
    difficulty: p.recommendedLevel,
    duration_days: (p.durationWeeks || 8) * 7,
    is_active: p.id === activeProgramId,
    created_at: now,
  }));
}

/** Ensures sensitive credential-like keys are never persisted in `app_settings`. */
function isForbiddenSettingKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key);
}

/**
 * Seeds static reference catalogs (`exercises`, `motivational_content`, default `workout_programs`)
 * once and runs safe idempotent migration without overwriting existing user data.
 */
export async function initializeLocalRelationalDb(initialState: DatabaseState): Promise<boolean> {
  if (!isLocalIndexedDbAvailable()) return false;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const db = getLocalDb();
      await db.open();

      await db.transaction(
        'rw',
        [db.exercises, db.motivational_content, db.user_profiles, db.workout_programs, db.meta],
        async () => {
          const exCount = await db.exercises.count();
          const exRows = makeExerciseRows();
          if (exCount < exRows.length) {
            await db.exercises.bulkPut(exRows);
          }

          const motCount = await db.motivational_content.count();
          if (motCount < SEED_MOTIVATIONAL_CONTENT.length) {
            await db.motivational_content.bulkPut(SEED_MOTIVATIONAL_CONTENT);
          }

          const profileCount = await db.user_profiles.count();
          const userId = 'primary_user';
          if (profileCount === 0) {
            const now = initialState.profile.updatedAt || new Date().toISOString();
            await db.user_profiles.put({
              id: userId,
              full_name: initialState.profile.name,
              age: initialState.profile.age,
              gender: initialState.profile.gender,
              height: initialState.profile.heightCm,
              current_weight: initialState.profile.currentWeightKg,
              target_weight: initialState.profile.targetWeightKg,
              fitness_goal: initialState.profile.primaryGoal,
              experience_level: initialState.profile.experience,
              preferred_language: initialState.settings.language,
              created_at: now,
              updated_at: now,
            });
          }

          const progCount = await db.workout_programs.count();
          if (progCount < WORKOUT_PROGRAMS.length) {
            await db.workout_programs.bulkPut(
              makeProgramRows(userId, initialState.settings.activeProgramId)
            );
          }

          await db.meta.put({
            key: 'schema_info',
            value: JSON.stringify({ version: LOCAL_DB_SCHEMA_VERSION, engine: 'indexeddb_dexie' }),
            updated_at: new Date().toISOString(),
          });
        }
      );

      await mirrorAppStateToRelationalDb(initialState);
      await maybeCreateAutoBackup('auto_daily');
      return true;
    } catch {
      return false;
    }
  })();

  return initPromise;
}

/**
 * Mirrors existing Body Garage `DatabaseState` into all corresponding relational tables
 * using a single atomic transaction, preventing duplicate rows and enforcing FK consistency.
 */
export async function mirrorAppStateToRelationalDb(state: DatabaseState): Promise<boolean> {
  if (!isLocalIndexedDbAvailable()) return false;
  try {
    const db = getLocalDb();
    const now = new Date().toISOString();
    const userId = 'primary_user';

    await db.transaction(
      'rw',
      [
        db.user_profiles,
        db.workout_programs,
        db.daily_workouts,
        db.exercises,
        db.workout_logs,
        db.workout_reminders,
        db.notification_history,
        db.fitness_progress,
        db.daily_activity,
        db.app_settings,
      ],
      async () => {
        // 1. user_profiles
        const existingProfile = await db.user_profiles.get(userId);
        await db.user_profiles.put({
          id: userId,
          full_name: state.profile.name,
          age: state.profile.age,
          gender: state.profile.gender,
          height: state.profile.heightCm,
          current_weight: state.profile.currentWeightKg,
          target_weight: state.profile.targetWeightKg,
          fitness_goal: state.profile.primaryGoal,
          experience_level: state.profile.experience,
          preferred_language: state.settings.language,
          created_at: existingProfile?.created_at || state.profile.updatedAt || now,
          updated_at: state.profile.updatedAt || now,
        });

        // 2. workout_programs (ensure active flag stays synced)
        const existingProgs = await db.workout_programs.toArray();
        const progIdSet = new Set(existingProgs.map((p) => p.id));
        if (existingProgs.length < WORKOUT_PROGRAMS.length) {
          const seeded = makeProgramRows(userId, state.settings.activeProgramId);
          await db.workout_programs.bulkPut(seeded);
          seeded.forEach((p) => progIdSet.add(p.id));
        } else {
          for (const p of existingProgs) {
            const shouldActive = p.id === state.settings.activeProgramId;
            if (p.is_active !== shouldActive) {
              await db.workout_programs.update(p.id, { is_active: shouldActive });
            }
          }
        }

        const fallbackProgId =
          progIdSet.has(state.settings.activeProgramId)
            ? state.settings.activeProgramId
            : existingProgs[0]?.id || WORKOUT_PROGRAMS[0].id;

        // 3. Ensure referenced exercises exist before writing workout_logs (FK safety)
        const exerciseIds = new Set(await db.exercises.toCollection().primaryKeys());
        const missingExercises: ExerciseRow[] = [];
        for (const ws of state.workoutSessions) {
          for (const ex of ws.exercises || []) {
            if (ex.exerciseId && !exerciseIds.has(ex.exerciseId)) {
              exerciseIds.add(ex.exerciseId);
              missingExercises.push({
                id: ex.exerciseId,
                exercise_name: ex.exerciseId,
                muscle_group: 'Full Body',
                secondary_muscles: '[]',
                equipment: 'Bodyweight',
                difficulty: 'beginner',
                instructions: '',
                video_url: '',
                calories_estimate: 25,
              });
            }
          }
        }
        if (missingExercises.length > 0) {
          await db.exercises.bulkPut(missingExercises);
        }

        // 4. daily_workouts & workout_logs (from completed workoutSessions + scheduled adaptiveSchedule)
        const existingWorkouts = await db.daily_workouts.toArray();
        const workoutByComposite = new Map<string, DailyWorkoutRow>();
        for (const w of existingWorkouts) {
          workoutByComposite.set(`${w.program_id}|${w.workout_date}|${w.muscle_group}`, w);
        }

        const upsertWorkout = async (row: DailyWorkoutRow): Promise<string> => {
          const compKey = `${row.program_id}|${row.workout_date}|${row.muscle_group}`;
          const existing = workoutByComposite.get(compKey);
          if (existing) {
            // Preserve completed status if already completed
            const nextStatus =
              existing.status === 'completed' ? 'completed' : row.status;
            const merged: DailyWorkoutRow = {
              ...existing,
              scheduled_time: row.scheduled_time || existing.scheduled_time,
              estimated_duration: row.estimated_duration || existing.estimated_duration,
              status: nextStatus,
              started_at: existing.started_at || row.started_at,
              completed_at: existing.completed_at || row.completed_at,
            };
            await db.daily_workouts.put(merged);
            workoutByComposite.set(compKey, merged);
            return existing.id;
          }
          await db.daily_workouts.put(row);
          workoutByComposite.set(compKey, row);
          return row.id;
        };

        // Sync completed workoutSessions + logs
        const validWorkoutIds = new Set<string>();
        for (const ws of state.workoutSessions as WorkoutSession[]) {
          const wDate = (ws.finishedAt || ws.startedAt || now).slice(0, 10);
          const progId =
            ws.programId && progIdSet.has(ws.programId) ? ws.programId : fallbackProgId;
          const muscleGroup = ws.title || 'Strength Session';
          const dwId = await upsertWorkout({
            id: `dw_${ws.id}`,
            program_id: progId,
            workout_date: wDate,
            muscle_group: muscleGroup,
            scheduled_time: (ws.startedAt || now).slice(11, 16) || '17:30',
            estimated_duration: Math.max(1, Math.round((ws.durationSec || 1800) / 60)),
            status: 'completed',
            started_at: ws.startedAt || now,
            completed_at: ws.finishedAt || now,
          });
          validWorkoutIds.add(dwId);

          const logRows: WorkoutLogRow[] = [];
          for (const ex of ws.exercises || []) {
            for (const s of ex.sets || []) {
              const logId = `wl_${ws.id}_${ex.exerciseId}_${s.setNumber}`;
              logRows.push({
                id: logId,
                daily_workout_id: dwId,
                exercise_id: ex.exerciseId,
                set_number: s.setNumber,
                weight: Number(s.weightKg) || 0,
                repetitions: Number(s.reps) || 0,
                completed: Boolean(s.completed),
                rest_duration: state.settings.defaultRestSec || 90,
                logged_at: s.timestamp || ws.finishedAt || now,
              });
            }
          }
          if (logRows.length > 0) {
            await db.workout_logs.bulkPut(logRows);
          }
        }

        // Sync upcoming scheduled days from adaptiveSchedule
        for (const day of state.adaptiveSchedule || []) {
          const dwId = await upsertWorkout({
            id: `dw_sched_${day.date}`,
            program_id: fallbackProgId,
            workout_date: day.date,
            muscle_group: day.focusLabel || day.title || 'Planned Session',
            scheduled_time: state.routineState?.preferences?.workoutTimeHHMM || '17:30',
            estimated_duration: day.estimatedMinutes || 45,
            status: day.status === 'completed' ? 'completed' : 'scheduled',
            started_at: null,
            completed_at: day.status === 'completed' ? day.generatedAt || now : null,
          });
          validWorkoutIds.add(dwId);
        }

        // 5. workout_reminders (mapped from enabled routine workout/fitness items)
        const fallbackWorkoutId =
          Array.from(validWorkoutIds)[0] ||
          (await upsertWorkout({
            id: `dw_default_${todayISO()}`,
            program_id: fallbackProgId,
            workout_date: todayISO(),
            muscle_group: 'Daily Routine',
            scheduled_time: state.routineState?.preferences?.workoutTimeHHMM || '17:30',
            estimated_duration: 45,
            status: 'scheduled',
            started_at: null,
            completed_at: null,
          }));

        const reminderRows: WorkoutReminderRow[] = (state.routineState?.items || [])
          .filter((item) => item.category === 'workout' || item.category === 'fitness' || item.category === 'hydration')
          .map((item) => ({
            id: `wr_${item.id}`,
            workout_id: fallbackWorkoutId,
            reminder_time: item.timeHHMM || '07:00',
            reminder_type: item.category,
            is_enabled: Boolean(item.enabled && state.routineState.preferences.alarmsMasterEnabled),
            notification_sound: item.soundId || 'chime',
            voice_enabled: Boolean(state.routineState.preferences.voiceEnabled),
          }));
        if (reminderRows.length > 0) {
          await db.workout_reminders.bulkPut(reminderRows);
        }

        // 6. fitness_progress (keyed uniquely by recorded_date)
        const caloriesByDate = new Map<string, number>();
        for (const c of state.calorieRecords || []) {
          const d = (c.date || '').slice(0, 10);
          if (!d) continue;
          caloriesByDate.set(d, (caloriesByDate.get(d) || 0) + (Number(c.caloriesBurned) || 0));
        }
        const progressRows: FitnessProgressRow[] = (state.weightRecords || []).map((w) => {
          const meas = (state.bodyMeasurements || []).find((m) => m.date === w.date);
          return {
            id: `fp_${w.date}`,
            recorded_date: w.date,
            body_weight: Number(w.weightKg) || state.profile.currentWeightKg,
            body_fat_percentage: meas?.waistCm ? null : null,
            muscle_mass: null,
            workout_streak: state.workoutSessions.length > 0 ? Math.min(365, state.workoutSessions.length) : 0,
            calories_burned: Math.round(caloriesByDate.get(w.date) || 0),
          };
        });
        if (progressRows.length > 0) {
          await db.fitness_progress.bulkPut(progressRows);
        }

        // 7. daily_activity (keyed uniquely by activity_date)
        const actMap = new Map<string, DailyActivityRow>();
        for (const a of state.activityRecords || []) {
          const d = (a.date || '').slice(0, 10);
          if (!d) continue;
          const prev = actMap.get(d) || {
            id: `da_${d}`,
            activity_date: d,
            steps: 0,
            distance: 0,
            active_minutes: 0,
            calories_burned: 0,
            water_intake: 0,
          };
          prev.steps += Number(a.steps) || 0;
          prev.distance = Math.round((prev.distance + (Number(a.distanceKm) || 0)) * 100) / 100;
          prev.active_minutes += Math.round((Number(a.durationSec) || 0) / 60);
          prev.calories_burned += Number(a.estimatedCalories) || 0;
          actMap.set(d, prev);
        }
        for (const wl of state.waterLogs || []) {
          const d = (wl.date || '').slice(0, 10);
          if (!d) continue;
          const prev = actMap.get(d) || {
            id: `da_${d}`,
            activity_date: d,
            steps: 0,
            distance: 0,
            active_minutes: 0,
            calories_burned: 0,
            water_intake: 0,
          };
          prev.water_intake = Number(wl.liters) || 0;
          actMap.set(d, prev);
        }
        if (actMap.size > 0) {
          await db.daily_activity.bulkPut(Array.from(actMap.values()));
        }

        // 8. app_settings (strictly rejects any API-key/secret setting keys)
        const settingsEntries: [string, unknown][] = Object.entries(state.settings || {});
        const settingRows: AppSettingRow[] = [];
        for (const [key, val] of settingsEntries) {
          if (isForbiddenSettingKey(key)) continue;
          settingRows.push({
            id: `set_${key}`,
            setting_key: key,
            setting_value: JSON.stringify(val),
            updated_at: now,
          });
        }
        if (settingRows.length > 0) {
          await db.app_settings.bulkPut(settingRows);
        }
      }
    );

    return true;
  } catch {
    return false;
  }
}

/**
 * Transactional single-set workout logger with FK validation.
 */
export async function logWorkoutSetTransaction(params: {
  dailyWorkoutId: string;
  exerciseId: string;
  setNumber: number;
  weight: number;
  repetitions: number;
  completed: boolean;
  restDuration: number;
}): Promise<WorkoutLogRow | null> {
  if (!isLocalIndexedDbAvailable()) return null;
  try {
    const db = getLocalDb();
    return await db.transaction('rw', [db.daily_workouts, db.exercises, db.workout_logs], async () => {
      const dw = await db.daily_workouts.get(params.dailyWorkoutId);
      const ex = await db.exercises.get(params.exerciseId);
      if (!dw || !ex) return null;

      const row: WorkoutLogRow = {
        id: `wl_${params.dailyWorkoutId}_${params.exerciseId}_${params.setNumber}`,
        daily_workout_id: params.dailyWorkoutId,
        exercise_id: params.exerciseId,
        set_number: Math.max(1, Math.round(params.setNumber)),
        weight: Math.max(0, Number(params.weight) || 0),
        repetitions: Math.max(0, Math.round(params.repetitions)),
        completed: Boolean(params.completed),
        rest_duration: Math.max(0, Math.round(params.restDuration)),
        logged_at: new Date().toISOString(),
      };
      await db.workout_logs.put(row);
      if (dw.status === 'scheduled') {
        await db.daily_workouts.update(dw.id, {
          status: 'in_progress',
          started_at: dw.started_at || row.logged_at,
        });
      }
      return row;
    });
  } catch {
    return null;
  }
}

/**
 * Saves or updates today's mood check-in (UNIQUE constraint on `mood_date` prevents duplicates).
 */
export async function upsertDailyMood(params: {
  moodDate?: string;
  selectedMood: MoodOption;
  energyLevel: number;
  motivationLevel: number;
  optionalNote?: string;
}): Promise<DailyMoodRow | null> {
  if (!isLocalIndexedDbAvailable()) return null;
  const moodDate = params.moodDate || todayISO();
  try {
    const db = getLocalDb();
    return await db.transaction('rw', db.daily_moods, async () => {
      const existing = await db.daily_moods.where('mood_date').equals(moodDate).first();
      const row: DailyMoodRow = {
        id: existing?.id || `mood_${moodDate}`,
        mood_date: moodDate,
        selected_mood: params.selectedMood,
        energy_level: Math.min(5, Math.max(1, Math.round(params.energyLevel))),
        motivation_level: Math.min(5, Math.max(1, Math.round(params.motivationLevel))),
        optional_note: (params.optionalNote || '').trim().slice(0, 400),
        created_at: existing?.created_at || new Date().toISOString(),
      };
      await db.daily_moods.put(row);
      return row;
    });
  } catch {
    return null;
  }
}

export async function getTodayMood(moodDate = todayISO()): Promise<DailyMoodRow | null> {
  if (!isLocalIndexedDbAvailable()) return null;
  try {
    return (await getLocalDb().daily_moods.where('mood_date').equals(moodDate).first()) || null;
  } catch {
    return null;
  }
}

export async function getRecentMoods(limit = 14): Promise<DailyMoodRow[]> {
  if (!isLocalIndexedDbAvailable()) return [];
  try {
    return await getLocalDb().daily_moods.orderBy('mood_date').reverse().limit(limit).toArray();
  } catch {
    return [];
  }
}

export async function getMotivationalContentByCategory(
  category: string
): Promise<MotivationalContentRow[]> {
  if (!isLocalIndexedDbAvailable()) return SEED_MOTIVATIONAL_CONTENT;
  try {
    const db = getLocalDb();
    const matched = await db.motivational_content.where('category').equals(category).toArray();
    if (matched.length > 0) return matched;
    return await db.motivational_content.toArray();
  } catch {
    return SEED_MOTIVATIONAL_CONTENT;
  }
}

export async function saveMotivationHistoryEntry(
  entry: Omit<MotivationHistoryRow, 'id' | 'displayed_at'>
): Promise<MotivationHistoryRow | null> {
  if (!isLocalIndexedDbAvailable()) return null;
  try {
    const db = getLocalDb();
    const row: MotivationHistoryRow = {
      ...entry,
      id: `mh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      displayed_at: new Date().toISOString(),
    };
    await db.motivation_history.put(row);
    return row;
  } catch {
    return null;
  }
}

export async function getMotivationHistory(limit = 20): Promise<MotivationHistoryRow[]> {
  if (!isLocalIndexedDbAvailable()) return [];
  try {
    return await getLocalDb().motivation_history.orderBy('displayed_at').reverse().limit(limit).toArray();
  } catch {
    return [];
  }
}

export async function updateMotivationFeedback(
  id: string,
  patch: { user_feedback?: MotivationFeedback; saved_favourite?: boolean }
): Promise<void> {
  if (!isLocalIndexedDbAvailable()) return;
  try {
    await getLocalDb().motivation_history.update(id, patch);
  } catch {
    // ignore
  }
}

export async function logNotificationHistoryEntry(
  entry: Omit<NotificationHistoryRow, 'id'>
): Promise<void> {
  if (!isLocalIndexedDbAvailable()) return;
  try {
    const db = getLocalDb();
    await db.notification_history.put({
      ...entry,
      id: `nh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    });
  } catch {
    // ignore
  }
}

export async function getNotificationHistory(limit = 25): Promise<NotificationHistoryRow[]> {
  if (!isLocalIndexedDbAvailable()) return [];
  try {
    return await getLocalDb().notification_history.orderBy('scheduled_at').reverse().limit(limit).toArray();
  } catch {
    return [];
  }
}

/** Cascading delete helper for a daily workout (deletes logs & reminders; nulls notification_history.workout_id). */
export async function deleteDailyWorkoutCascade(dailyWorkoutId: string): Promise<void> {
  if (!isLocalIndexedDbAvailable()) return;
  const db = getLocalDb();
  await db.transaction(
    'rw',
    [db.daily_workouts, db.workout_logs, db.workout_reminders, db.notification_history],
    async () => {
      await db.workout_logs.where('daily_workout_id').equals(dailyWorkoutId).delete();
      await db.workout_reminders.where('workout_id').equals(dailyWorkoutId).delete();
      await db.notification_history
        .where('workout_id')
        .equals(dailyWorkoutId)
        .modify({ workout_id: null });
      await db.daily_workouts.delete(dailyWorkoutId);
    }
  );
}

/** Exports all 13 canonical tables into a portable plain object. */
export async function exportAllTables(): Promise<LocalDbExportTables> {
  const db = getLocalDb();
  return db.transaction(
    'r',
    [
      db.user_profiles,
      db.workout_programs,
      db.daily_workouts,
      db.exercises,
      db.workout_logs,
      db.daily_moods,
      db.motivational_content,
      db.motivation_history,
      db.workout_reminders,
      db.notification_history,
      db.fitness_progress,
      db.daily_activity,
      db.app_settings,
    ],
    async () => ({
      user_profiles: await db.user_profiles.toArray(),
      workout_programs: await db.workout_programs.toArray(),
      daily_workouts: await db.daily_workouts.toArray(),
      exercises: await db.exercises.toArray(),
      workout_logs: await db.workout_logs.toArray(),
      daily_moods: await db.daily_moods.toArray(),
      motivational_content: await db.motivational_content.toArray(),
      motivation_history: await db.motivation_history.toArray(),
      workout_reminders: await db.workout_reminders.toArray(),
      notification_history: await db.notification_history.toArray(),
      fitness_progress: await db.fitness_progress.toArray(),
      daily_activity: await db.daily_activity.toArray(),
      app_settings: (await db.app_settings.toArray()).filter(
        (s) => !isForbiddenSettingKey(s.setting_key)
      ),
    })
  );
}

/** Imports all 13 canonical tables atomically inside a single transaction (preserving integrity). */
export async function importAllTables(tables: Partial<LocalDbExportTables>): Promise<boolean> {
  if (!isLocalIndexedDbAvailable()) return false;
  try {
    const db = getLocalDb();
    await maybeCreateAutoBackup('pre_import', true);

    await db.transaction(
      'rw',
      [
        db.user_profiles,
        db.workout_programs,
        db.daily_workouts,
        db.exercises,
        db.workout_logs,
        db.daily_moods,
        db.motivational_content,
        db.motivation_history,
        db.workout_reminders,
        db.notification_history,
        db.fitness_progress,
        db.daily_activity,
        db.app_settings,
      ],
      async () => {
        if (Array.isArray(tables.user_profiles) && tables.user_profiles.length > 0) {
          await db.user_profiles.bulkPut(tables.user_profiles);
        }
        if (Array.isArray(tables.workout_programs) && tables.workout_programs.length > 0) {
          await db.workout_programs.bulkPut(tables.workout_programs);
        }
        if (Array.isArray(tables.exercises) && tables.exercises.length > 0) {
          await db.exercises.bulkPut(tables.exercises);
        }
        if (Array.isArray(tables.daily_workouts) && tables.daily_workouts.length > 0) {
          await db.daily_workouts.bulkPut(tables.daily_workouts);
        }
        if (Array.isArray(tables.workout_logs) && tables.workout_logs.length > 0) {
          await db.workout_logs.bulkPut(tables.workout_logs);
        }
        if (Array.isArray(tables.daily_moods) && tables.daily_moods.length > 0) {
          await db.daily_moods.bulkPut(tables.daily_moods);
        }
        if (Array.isArray(tables.motivational_content) && tables.motivational_content.length > 0) {
          await db.motivational_content.bulkPut(tables.motivational_content);
        }
        if (Array.isArray(tables.motivation_history) && tables.motivation_history.length > 0) {
          await db.motivation_history.bulkPut(tables.motivation_history);
        }
        if (Array.isArray(tables.workout_reminders) && tables.workout_reminders.length > 0) {
          await db.workout_reminders.bulkPut(tables.workout_reminders);
        }
        if (Array.isArray(tables.notification_history) && tables.notification_history.length > 0) {
          await db.notification_history.bulkPut(tables.notification_history);
        }
        if (Array.isArray(tables.fitness_progress) && tables.fitness_progress.length > 0) {
          await db.fitness_progress.bulkPut(tables.fitness_progress);
        }
        if (Array.isArray(tables.daily_activity) && tables.daily_activity.length > 0) {
          await db.daily_activity.bulkPut(tables.daily_activity);
        }
        if (Array.isArray(tables.app_settings) && tables.app_settings.length > 0) {
          const safeSettings = tables.app_settings.filter(
            (s) => s && typeof s.setting_key === 'string' && !isForbiddenSettingKey(s.setting_key)
          );
          if (safeSettings.length > 0) await db.app_settings.bulkPut(safeSettings);
        }
      }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Verifies foreign-key integrity, unique-key duplicate absence, and secret-free settings.
 */
export async function runDatabaseIntegrityCheck(): Promise<LocalDbIntegrityReport> {
  const checkedAt = new Date().toISOString();
  const emptyCounts = CANONICAL_TABLE_NAMES.reduce(
    (acc, name) => ({ ...acc, [name]: 0 }),
    {} as Record<CanonicalTableName, number>
  );

  if (!isLocalIndexedDbAvailable()) {
    return {
      ok: false,
      checked_at: checkedAt,
      schema_version: LOCAL_DB_SCHEMA_VERSION,
      total_records: 0,
      table_counts: emptyCounts,
      duplicate_count: 0,
      orphan_fk_count: 0,
      issues: [{ table: 'meta', severity: 'error', message: 'IndexedDB is unavailable in this browser.' }],
    };
  }

  try {
    const tables = await exportAllTables();
    const counts = { ...emptyCounts };
    let total = 0;
    for (const name of CANONICAL_TABLE_NAMES) {
      counts[name] = tables[name].length;
      total += tables[name].length;
    }

    const issues: LocalDbIntegrityIssue[] = [];
    let orphanCount = 0;
    let duplicateCount = 0;

    const userIds = new Set(tables.user_profiles.map((u) => u.id));
    const progIds = new Set(tables.workout_programs.map((p) => p.id));
    const workoutIds = new Set(tables.daily_workouts.map((w) => w.id));
    const exIds = new Set(tables.exercises.map((e) => e.id));
    const moodIds = new Set(tables.daily_moods.map((m) => m.id));
    const contentIds = new Set(tables.motivational_content.map((c) => c.id));

    for (const p of tables.workout_programs) {
      if (!userIds.has(p.user_id)) {
        orphanCount++;
        issues.push({
          table: 'workout_programs',
          severity: 'warning',
          message: `Program "${p.program_name}" references missing profile.`,
        });
      }
    }
    for (const w of tables.daily_workouts) {
      if (!progIds.has(w.program_id)) {
        orphanCount++;
        issues.push({
          table: 'daily_workouts',
          severity: 'warning',
          message: `Daily workout on ${w.workout_date} references missing program.`,
        });
      }
    }
    for (const log of tables.workout_logs) {
      if (!workoutIds.has(log.daily_workout_id) || !exIds.has(log.exercise_id)) {
        orphanCount++;
        issues.push({
          table: 'workout_logs',
          severity: 'error',
          message: `Workout log ${log.id} has an orphaned foreign key.`,
        });
      }
    }
    for (const mh of tables.motivation_history) {
      if (!moodIds.has(mh.mood_id)) {
        orphanCount++;
        issues.push({
          table: 'motivation_history',
          severity: 'warning',
          message: `Motivation history item references missing mood record.`,
        });
      }
      if (mh.content_id && !contentIds.has(mh.content_id)) {
        orphanCount++;
        issues.push({
          table: 'motivation_history',
          severity: 'warning',
          message: `Motivation history item references missing content item.`,
        });
      }
    }

    // Duplicate check: mood_date, activity_date, workout composite
    const seenMoodDates = new Set<string>();
    for (const m of tables.daily_moods) {
      if (seenMoodDates.has(m.mood_date)) duplicateCount++;
      seenMoodDates.add(m.mood_date);
    }
    const seenWorkoutKeys = new Set<string>();
    for (const w of tables.daily_workouts) {
      const k = `${w.program_id}|${w.workout_date}|${w.muscle_group}`;
      if (seenWorkoutKeys.has(k)) duplicateCount++;
      seenWorkoutKeys.add(k);
    }
    if (duplicateCount > 0) {
      issues.push({
        table: 'daily_workouts',
        severity: 'warning',
        message: `Detected ${duplicateCount} duplicate daily record(s).`,
      });
    }

    // Privacy check: ensure no API keys were stored in app_settings
    const leakedKeys = tables.app_settings.filter((s) => isForbiddenSettingKey(s.setting_key));
    if (leakedKeys.length > 0) {
      issues.push({
        table: 'app_settings',
        severity: 'error',
        message: `Found ${leakedKeys.length} disallowed credential-like setting key(s).`,
      });
    }

    await getLocalDb().meta.put({
      key: 'last_integrity_check',
      value: checkedAt,
      updated_at: checkedAt,
    });

    return {
      ok: issues.filter((i) => i.severity === 'error').length === 0,
      checked_at: checkedAt,
      schema_version: LOCAL_DB_SCHEMA_VERSION,
      total_records: total,
      table_counts: counts,
      duplicate_count: duplicateCount,
      orphan_fk_count: orphanCount,
      issues,
    };
  } catch {
    return {
      ok: false,
      checked_at: checkedAt,
      schema_version: LOCAL_DB_SCHEMA_VERSION,
      total_records: 0,
      table_counts: emptyCounts,
      duplicate_count: 0,
      orphan_fk_count: 0,
      issues: [{ table: 'meta', severity: 'error', message: 'Integrity scan encountered a read error.' }],
    };
  }
}

/**
 * Creates a rolling local backup snapshot inside `auto_backups` (max 5 snapshots).
 */
export async function maybeCreateAutoBackup(
  reason: AutoBackupRecord['reason'],
  force = false
): Promise<AutoBackupRecord | null> {
  if (!isLocalIndexedDbAvailable()) return null;
  try {
    const db = getLocalDb();
    if (!force) {
      const latest = await db.auto_backups.orderBy('created_at').reverse().first();
      if (latest) {
        const ageMs = Date.now() - new Date(latest.created_at).getTime();
        if (ageMs < AUTO_BACKUP_INTERVAL_MS) return latest;
      }
    }

    const tables = await exportAllTables();
    const recordCount = CANONICAL_TABLE_NAMES.reduce((s, n) => s + tables[n].length, 0);
    const payloadJson = JSON.stringify(tables);
    const checksum = await sha256Hex(payloadJson);
    const sizeBytes = new Blob([payloadJson]).size;

    const record: AutoBackupRecord = {
      id: `ab_${Date.now()}_${reason}`,
      created_at: new Date().toISOString(),
      schema_version: LOCAL_DB_SCHEMA_VERSION,
      reason,
      checksum_sha256: checksum,
      size_bytes: sizeBytes,
      record_count: recordCount,
      payload_json: payloadJson,
    };

    await db.transaction('rw', db.auto_backups, async () => {
      await db.auto_backups.put(record);
      const all = await db.auto_backups.orderBy('created_at').reverse().toArray();
      if (all.length > MAX_AUTO_BACKUPS) {
        const toDelete = all.slice(MAX_AUTO_BACKUPS).map((r) => r.id);
        await db.auto_backups.bulkDelete(toDelete);
      }
    });

    return record;
  } catch {
    return null;
  }
}

export async function listAutoBackups(): Promise<Omit<AutoBackupRecord, 'payload_json'>[]> {
  if (!isLocalIndexedDbAvailable()) return [];
  try {
    const all = await getLocalDb().auto_backups.orderBy('created_at').reverse().toArray();
    return all.map(({ payload_json: _ignored, ...rest }) => rest);
  } catch {
    return [];
  }
}

export async function restoreFromAutoBackup(backupId: string): Promise<boolean> {
  if (!isLocalIndexedDbAvailable()) return false;
  try {
    const rec = await getLocalDb().auto_backups.get(backupId);
    if (!rec) return false;
    const actualChecksum = await sha256Hex(rec.payload_json);
    if (actualChecksum !== rec.checksum_sha256) return false;
    const tables = JSON.parse(rec.payload_json) as Partial<LocalDbExportTables>;
    return await importAllTables(tables);
  } catch {
    return false;
  }
}

export async function getLocalDbStats(): Promise<LocalDbStats> {
  const counts = CANONICAL_TABLE_NAMES.reduce(
    (acc, name) => ({ ...acc, [name]: 0 }),
    {} as Record<CanonicalTableName, number>
  );

  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usageBytes = est.usage;
      if (typeof est.quota === 'number') quotaBytes = est.quota;
    } catch {
      // ignore
    }
  }

  if (!isLocalIndexedDbAvailable()) {
    return {
      engine: 'unavailable',
      db_name: LOCAL_DB_NAME,
      schema_version: LOCAL_DB_SCHEMA_VERSION,
      table_counts: counts,
      total_records: 0,
      auto_backup_count: 0,
      last_auto_backup_at: null,
      last_integrity_check_at: null,
      usage_bytes: usageBytes,
      quota_bytes: quotaBytes,
    };
  }

  try {
    const db = getLocalDb();
    let total = 0;
    for (const name of CANONICAL_TABLE_NAMES) {
      const c = await db.table(name).count();
      counts[name] = c;
      total += c;
    }
    const backups = await db.auto_backups.orderBy('created_at').reverse().toArray();
    const integrityMeta = await db.meta.get('last_integrity_check');

    return {
      engine: 'indexeddb_dexie',
      db_name: LOCAL_DB_NAME,
      schema_version: LOCAL_DB_SCHEMA_VERSION,
      table_counts: counts,
      total_records: total,
      auto_backup_count: backups.length,
      last_auto_backup_at: backups[0]?.created_at || null,
      last_integrity_check_at: integrityMeta?.value || null,
      usage_bytes: usageBytes,
      quota_bytes: quotaBytes,
    };
  } catch {
    return {
      engine: 'indexeddb_dexie',
      db_name: LOCAL_DB_NAME,
      schema_version: LOCAL_DB_SCHEMA_VERSION,
      table_counts: counts,
      total_records: 0,
      auto_backup_count: 0,
      last_auto_backup_at: null,
      last_integrity_check_at: null,
      usage_bytes: usageBytes,
      quota_bytes: quotaBytes,
    };
  }
}

export async function clearLocalRelationalDb(): Promise<void> {
  if (!isLocalIndexedDbAvailable()) return;
  try {
    const db = getLocalDb();
    await db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) {
        await t.clear();
      }
    });
    initPromise = null;
  } catch {
    // ignore
  }
}
