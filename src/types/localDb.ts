/**
 * Canonical 13-table Local-First Database schema for Body Garage.
 *
 * Identical logical schema shared between:
 *  - Web App: IndexedDB via Dexie.js (`src/storage/localDb.ts`)
 *  - Android APK: SQLite via Android Room (`android-room/...`)
 *
 * Privacy guarantee: All personal fitness data stays strictly on the user's device.
 * API keys, tokens, and secrets must NEVER be stored in any local database table.
 */

export const LOCAL_DB_NAME = 'body_garage_relational_v1';
export const LOCAL_DB_SCHEMA_VERSION = 2;

export const CANONICAL_TABLE_NAMES = [
  'user_profiles',
  'workout_programs',
  'daily_workouts',
  'exercises',
  'workout_logs',
  'daily_moods',
  'motivational_content',
  'motivation_history',
  'workout_reminders',
  'notification_history',
  'fitness_progress',
  'daily_activity',
  'app_settings',
] as const;

export type CanonicalTableName = (typeof CANONICAL_TABLE_NAMES)[number];

/** TABLE 1: user_profiles */
export interface UserProfileRow {
  id: string;
  full_name: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  height: number; // cm
  current_weight: number; // kg
  target_weight: number; // kg
  fitness_goal: string;
  experience_level: 'beginner' | 'intermediate' | 'advanced';
  preferred_language: string;
  created_at: string;
  updated_at: string;
}

/** TABLE 2: workout_programs (FK: user_id -> user_profiles.id) */
export interface WorkoutProgramRow {
  id: string;
  user_id: string;
  program_name: string;
  program_category: string;
  description: string;
  difficulty: string;
  duration_days: number;
  is_active: boolean;
  created_at: string;
}

/** TABLE 3: daily_workouts (FK: program_id -> workout_programs.id) */
export type DailyWorkoutStatus = 'scheduled' | 'in_progress' | 'completed' | 'skipped';

export interface DailyWorkoutRow {
  id: string;
  program_id: string;
  workout_date: string; // YYYY-MM-DD
  muscle_group: string;
  scheduled_time: string; // HH:MM
  estimated_duration: number; // minutes
  status: DailyWorkoutStatus;
  started_at: string | null;
  completed_at: string | null;
}

/** TABLE 4: exercises */
export interface ExerciseRow {
  id: string;
  exercise_name: string;
  muscle_group: string;
  secondary_muscles: string; // JSON string array for SQLite/IDB parity
  equipment: string;
  difficulty: string;
  instructions: string;
  video_url: string;
  calories_estimate: number;
}

/** TABLE 5: workout_logs (FK: daily_workout_id -> daily_workouts.id, exercise_id -> exercises.id) */
export interface WorkoutLogRow {
  id: string;
  daily_workout_id: string;
  exercise_id: string;
  set_number: number;
  weight: number; // kg
  repetitions: number;
  completed: boolean;
  rest_duration: number; // seconds
  logged_at: string;
}

/** TABLE 6: daily_moods (unique: mood_date) */
export type MoodOption =
  | 'motivated'
  | 'happy'
  | 'tired'
  | 'sad'
  | 'frustrated'
  | 'stressed'
  | 'confident'
  | 'lazy'
  | 'need_inspiration'
  | 'energized'
  | 'calm'
  | 'low'
  | 'focused'
  | 'sore';

export type MotivationCategory =
  | 'bodybuilding'
  | 'fat_loss'
  | 'aesthetic'
  | 'army_police'
  | 'discipline'
  | 'mental_strength'
  | 'athlete'
  | 'beginner';

export interface DailyMoodRow {
  id: string;
  mood_date: string; // YYYY-MM-DD (UNIQUE per day)
  selected_mood: MoodOption;
  energy_level: number; // 1..5
  motivation_level: number; // 1..5
  optional_note: string;
  created_at: string;
}

/** TABLE 7: motivational_content */
export type MotivationalContentType = 'quote' | 'poem' | 'slogan' | 'tip';

export interface MotivationalContentRow {
  id: string;
  content_type: MotivationalContentType;
  category: string;
  title: string;
  quote: string;
  poem: string;
  slogan: string;
  author: string;
  image_path: string;
  language: string;
  created_at: string;
}

/** TABLE 8: motivation_history (FK: mood_id -> daily_moods.id, content_id -> motivational_content.id) */
export type MotivationSource = 'gemini_ai' | 'offline_template' | 'local_library';
export type MotivationFeedback = 'none' | 'helpful' | 'loved' | 'not_now';

export interface MotivationHistoryRow {
  id: string;
  mood_id: string;
  content_id: string | null;
  generated_message: string;
  displayed_at: string;
  user_feedback: MotivationFeedback;
  saved_favourite: boolean;
  source?: MotivationSource;
}

/** TABLE 9: workout_reminders (FK: workout_id -> daily_workouts.id) */
export interface WorkoutReminderRow {
  id: string;
  workout_id: string;
  reminder_time: string; // HH:MM
  reminder_type: string;
  is_enabled: boolean;
  notification_sound: string;
  voice_enabled: boolean;
}

/** TABLE 10: notification_history (FK: workout_id -> daily_workouts.id nullable) */
export type NotificationStatus = 'scheduled' | 'delivered' | 'dismissed' | 'missed';

export interface NotificationHistoryRow {
  id: string;
  workout_id: string | null;
  notification_type: string;
  message: string;
  scheduled_at: string;
  delivered_at: string | null;
  notification_status: NotificationStatus;
}

/** TABLE 11: fitness_progress */
export interface FitnessProgressRow {
  id: string;
  recorded_date: string; // YYYY-MM-DD (UNIQUE per day)
  body_weight: number; // kg
  body_fat_percentage: number | null;
  muscle_mass: number | null;
  workout_streak: number;
  calories_burned: number;
}

/** TABLE 12: daily_activity */
export interface DailyActivityRow {
  id: string;
  activity_date: string; // YYYY-MM-DD (UNIQUE per day)
  steps: number;
  distance: number; // km
  active_minutes: number;
  calories_burned: number;
  water_intake: number; // liters
}

/** TABLE 13: app_settings */
export interface AppSettingRow {
  id: string;
  setting_key: string; // UNIQUE
  setting_value: string; // JSON-encoded value
  updated_at: string;
}

/** Rolling automatic local backup snapshot */
export interface AutoBackupRecord {
  id: string;
  created_at: string;
  schema_version: number;
  reason: 'auto_daily' | 'pre_import' | 'pre_migration' | 'manual_snapshot';
  checksum_sha256: string;
  size_bytes: number;
  record_count: number;
  payload_json: string;
}

/** Full portable snapshot containing all 13 relational tables + optional app state */
export interface LocalDbExportTables {
  user_profiles: UserProfileRow[];
  workout_programs: WorkoutProgramRow[];
  daily_workouts: DailyWorkoutRow[];
  exercises: ExerciseRow[];
  workout_logs: WorkoutLogRow[];
  daily_moods: DailyMoodRow[];
  motivational_content: MotivationalContentRow[];
  motivation_history: MotivationHistoryRow[];
  workout_reminders: WorkoutReminderRow[];
  notification_history: NotificationHistoryRow[];
  fitness_progress: FitnessProgressRow[];
  daily_activity: DailyActivityRow[];
  app_settings: AppSettingRow[];
}

export interface LocalDbIntegrityIssue {
  table: CanonicalTableName | 'meta';
  severity: 'error' | 'warning';
  message: string;
}

export interface LocalDbIntegrityReport {
  ok: boolean;
  checked_at: string;
  schema_version: number;
  total_records: number;
  table_counts: Record<CanonicalTableName, number>;
  duplicate_count: number;
  orphan_fk_count: number;
  issues: LocalDbIntegrityIssue[];
}

export interface LocalDbStats {
  engine: 'indexeddb_dexie' | 'unavailable';
  db_name: string;
  schema_version: number;
  table_counts: Record<CanonicalTableName, number>;
  total_records: number;
  auto_backup_count: number;
  last_auto_backup_at: string | null;
  last_integrity_check_at: string | null;
  usage_bytes: number | null;
  quota_bytes: number | null;
}
