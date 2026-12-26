-- ============================================================================
-- Body Garage Local-First SQLite Database Schema (v2)
-- Shared logical schema parity with Web IndexedDB (Dexie.js: body_garage_relational_v1)
-- Foreign keys MUST be enabled on every SQLite connection: PRAGMA foreign_keys = ON;
-- Privacy rule: Never store API keys, tokens, or credentials in any local table.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- TABLE 1: USER PROFILE
CREATE TABLE IF NOT EXISTS user_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  full_name TEXT NOT NULL,
  age INTEGER NOT NULL,
  gender TEXT NOT NULL,
  height REAL NOT NULL,
  current_weight REAL NOT NULL,
  target_weight REAL NOT NULL,
  fitness_goal TEXT NOT NULL,
  experience_level TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_profiles_updated_at ON user_profiles(updated_at);
CREATE INDEX IF NOT EXISTS idx_user_profiles_goal ON user_profiles(fitness_goal);

-- TABLE 2: WORKOUT PROGRAMS
CREATE TABLE IF NOT EXISTS workout_programs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  program_name TEXT NOT NULL,
  program_category TEXT NOT NULL,
  description TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  duration_days INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_profiles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_workout_programs_user_id ON workout_programs(user_id);
CREATE INDEX IF NOT EXISTS idx_workout_programs_active ON workout_programs(is_active);
CREATE INDEX IF NOT EXISTS idx_workout_programs_category ON workout_programs(program_category);

-- TABLE 3: DAILY WORKOUT ROUTINE
CREATE TABLE IF NOT EXISTS daily_workouts (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL,
  workout_date TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  estimated_duration INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  started_at TEXT,
  completed_at TEXT,
  FOREIGN KEY (program_id) REFERENCES workout_programs(id) ON DELETE CASCADE,
  UNIQUE (program_id, workout_date, muscle_group)
);
CREATE INDEX IF NOT EXISTS idx_daily_workouts_program_id ON daily_workouts(program_id);
CREATE INDEX IF NOT EXISTS idx_daily_workouts_date ON daily_workouts(workout_date);
CREATE INDEX IF NOT EXISTS idx_daily_workouts_status ON daily_workouts(status);

-- TABLE 4: EXERCISE DATABASE
CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY NOT NULL,
  exercise_name TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  secondary_muscles TEXT NOT NULL DEFAULT '[]',
  equipment TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  instructions TEXT NOT NULL,
  video_url TEXT NOT NULL DEFAULT '',
  calories_estimate REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_exercises_muscle_group ON exercises(muscle_group);
CREATE INDEX IF NOT EXISTS idx_exercises_equipment ON exercises(equipment);
CREATE INDEX IF NOT EXISTS idx_exercises_difficulty ON exercises(difficulty);

-- TABLE 5: WORKOUT TRACKER
CREATE TABLE IF NOT EXISTS workout_logs (
  id TEXT PRIMARY KEY NOT NULL,
  daily_workout_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  set_number INTEGER NOT NULL,
  weight REAL NOT NULL,
  repetitions INTEGER NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  rest_duration INTEGER NOT NULL DEFAULT 0,
  logged_at TEXT NOT NULL,
  FOREIGN KEY (daily_workout_id) REFERENCES daily_workouts(id) ON DELETE CASCADE,
  FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_workout_logs_daily_workout_id ON workout_logs(daily_workout_id);
CREATE INDEX IF NOT EXISTS idx_workout_logs_exercise_id ON workout_logs(exercise_id);
CREATE INDEX IF NOT EXISTS idx_workout_logs_logged_at ON workout_logs(logged_at);

-- TABLE 6: DAILY MOOD (unique per day prevents duplicate check-ins)
CREATE TABLE IF NOT EXISTS daily_moods (
  id TEXT PRIMARY KEY NOT NULL,
  mood_date TEXT NOT NULL UNIQUE,
  selected_mood TEXT NOT NULL,
  energy_level INTEGER NOT NULL,
  motivation_level INTEGER NOT NULL,
  optional_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_daily_moods_selected_mood ON daily_moods(selected_mood);
CREATE INDEX IF NOT EXISTS idx_daily_moods_created_at ON daily_moods(created_at);

-- TABLE 7: MOTIVATIONAL CONTENT
CREATE TABLE IF NOT EXISTS motivational_content (
  id TEXT PRIMARY KEY NOT NULL,
  content_type TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  quote TEXT NOT NULL,
  poem TEXT NOT NULL DEFAULT '',
  slogan TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  image_path TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'en',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_motivational_content_type ON motivational_content(content_type);
CREATE INDEX IF NOT EXISTS idx_motivational_content_category ON motivational_content(category);
CREATE INDEX IF NOT EXISTS idx_motivational_content_language ON motivational_content(language);

-- TABLE 8: MOTIVATION HISTORY
CREATE TABLE IF NOT EXISTS motivation_history (
  id TEXT PRIMARY KEY NOT NULL,
  mood_id TEXT NOT NULL,
  content_id TEXT,
  generated_message TEXT NOT NULL,
  displayed_at TEXT NOT NULL,
  user_feedback TEXT NOT NULL DEFAULT 'none',
  saved_favourite INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'offline_template',
  FOREIGN KEY (mood_id) REFERENCES daily_moods(id) ON DELETE CASCADE,
  FOREIGN KEY (content_id) REFERENCES motivational_content(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_motivation_history_mood_id ON motivation_history(mood_id);
CREATE INDEX IF NOT EXISTS idx_motivation_history_content_id ON motivation_history(content_id);
CREATE INDEX IF NOT EXISTS idx_motivation_history_displayed_at ON motivation_history(displayed_at);
CREATE INDEX IF NOT EXISTS idx_motivation_history_favourite ON motivation_history(saved_favourite);
CREATE INDEX IF NOT EXISTS idx_motivation_history_source ON motivation_history(source);

-- TABLE 9: WORKOUT REMINDERS
CREATE TABLE IF NOT EXISTS workout_reminders (
  id TEXT PRIMARY KEY NOT NULL,
  workout_id TEXT NOT NULL,
  reminder_time TEXT NOT NULL,
  reminder_type TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  notification_sound TEXT NOT NULL DEFAULT 'chime',
  voice_enabled INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (workout_id) REFERENCES daily_workouts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_workout_reminders_workout_id ON workout_reminders(workout_id);
CREATE INDEX IF NOT EXISTS idx_workout_reminders_enabled ON workout_reminders(is_enabled);

-- TABLE 10: NOTIFICATION HISTORY
CREATE TABLE IF NOT EXISTS notification_history (
  id TEXT PRIMARY KEY NOT NULL,
  workout_id TEXT,
  notification_type TEXT NOT NULL,
  message TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  delivered_at TEXT,
  notification_status TEXT NOT NULL DEFAULT 'scheduled',
  FOREIGN KEY (workout_id) REFERENCES daily_workouts(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_notification_history_workout_id ON notification_history(workout_id);
CREATE INDEX IF NOT EXISTS idx_notification_history_status ON notification_history(notification_status);
CREATE INDEX IF NOT EXISTS idx_notification_history_scheduled_at ON notification_history(scheduled_at);

-- TABLE 11: FITNESS PROGRESS
CREATE TABLE IF NOT EXISTS fitness_progress (
  id TEXT PRIMARY KEY NOT NULL,
  recorded_date TEXT NOT NULL UNIQUE,
  body_weight REAL NOT NULL,
  body_fat_percentage REAL,
  muscle_mass REAL,
  workout_streak INTEGER NOT NULL DEFAULT 0,
  calories_burned INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_fitness_progress_weight ON fitness_progress(body_weight);

-- TABLE 12: DAILY ACTIVITY
CREATE TABLE IF NOT EXISTS daily_activity (
  id TEXT PRIMARY KEY NOT NULL,
  activity_date TEXT NOT NULL UNIQUE,
  steps INTEGER NOT NULL DEFAULT 0,
  distance REAL NOT NULL DEFAULT 0,
  active_minutes INTEGER NOT NULL DEFAULT 0,
  calories_burned INTEGER NOT NULL DEFAULT 0,
  water_intake REAL NOT NULL DEFAULT 0
);

-- TABLE 13: APP SETTINGS
CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY NOT NULL,
  setting_key TEXT NOT NULL UNIQUE,
  setting_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
