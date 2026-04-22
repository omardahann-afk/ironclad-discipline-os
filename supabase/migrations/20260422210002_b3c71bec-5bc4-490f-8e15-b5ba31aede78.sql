
CREATE TABLE public.synced_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  provider text NOT NULL DEFAULT 'other',
  external_activity_id text NOT NULL DEFAULT '',
  activity_type text NOT NULL DEFAULT 'workout',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  duration_minutes integer NOT NULL DEFAULT 0,
  calories integer,
  distance_km numeric,
  source text NOT NULL DEFAULT 'wearable',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.synced_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "synced_activities select own"
ON public.synced_activities FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "synced_activities insert own"
ON public.synced_activities FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "synced_activities update own"
ON public.synced_activities FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "synced_activities delete own"
ON public.synced_activities FOR DELETE
USING (auth.uid() = user_id);

-- Dedupe: same provider + external id can't be inserted twice for one user
-- (only enforced when external_activity_id is non-empty).
CREATE UNIQUE INDEX synced_activities_external_unique
ON public.synced_activities (user_id, provider, external_activity_id)
WHERE external_activity_id <> '';

CREATE INDEX synced_activities_user_started_idx
ON public.synced_activities (user_id, started_at DESC);

CREATE TRIGGER trg_synced_activities_updated_at
BEFORE UPDATE ON public.synced_activities
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
