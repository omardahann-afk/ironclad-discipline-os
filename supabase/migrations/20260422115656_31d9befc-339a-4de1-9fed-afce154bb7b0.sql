ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS training_goal text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS experience text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS session_minutes integer NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS training_location text NOT NULL DEFAULT '';