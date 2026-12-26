-- Body Garage 2.0 Shared Cloud Sync Schema (Optional Supabase Setup)
-- Run this migration in your Supabase SQL Editor if you connect Supabase via
-- VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
-- Uses strict Row Level Security (RLS) so every user can ONLY access their own data.

CREATE TABLE IF NOT EXISTS public.user_state_snapshots (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  schema_version INTEGER NOT NULL DEFAULT 11,
  state_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workout_sessions (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  title TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  total_volume_kg NUMERIC NOT NULL DEFAULT 0,
  total_sets INTEGER NOT NULL DEFAULT 0,
  compliance_score INTEGER,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS public.daily_routine_completions (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  date DATE NOT NULL,
  item_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed', 'skipped', 'missed')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, date, item_id)
);

CREATE TABLE IF NOT EXISTS public.app_releases (
  version TEXT PRIMARY KEY,
  android_version_code INTEGER NOT NULL,
  schema_version INTEGER NOT NULL,
  apk_download_url TEXT,
  release_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  released_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.user_state_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_routine_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;

-- Strict per-user policies
DROP POLICY IF EXISTS "users_read_own_snapshot" ON public.user_state_snapshots;
CREATE POLICY "users_read_own_snapshot" ON public.user_state_snapshots
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_upsert_own_snapshot" ON public.user_state_snapshots;
CREATE POLICY "users_upsert_own_snapshot" ON public.user_state_snapshots
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_update_own_snapshot" ON public.user_state_snapshots;
CREATE POLICY "users_update_own_snapshot" ON public.user_state_snapshots
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_manage_own_sessions" ON public.workout_sessions;
CREATE POLICY "users_manage_own_sessions" ON public.workout_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_manage_own_completions" ON public.daily_routine_completions;
CREATE POLICY "users_manage_own_completions" ON public.daily_routine_completions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Public read-only release catalog for in-app update checks
DROP POLICY IF EXISTS "anyone_read_releases" ON public.app_releases;
CREATE POLICY "anyone_read_releases" ON public.app_releases
  FOR SELECT USING (true);
