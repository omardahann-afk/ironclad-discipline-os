-- food_entries: simple manual food diary
CREATE TABLE public.food_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  calories INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  meal_time TEXT NOT NULL DEFAULT 'meal',
  eaten_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.food_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_entries select own" ON public.food_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "food_entries insert own" ON public.food_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "food_entries update own" ON public.food_entries FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "food_entries delete own" ON public.food_entries FOR DELETE USING (auth.uid() = user_id);
CREATE INDEX idx_food_entries_user_date ON public.food_entries (user_id, eaten_on DESC);
CREATE TRIGGER trg_food_entries_updated BEFORE UPDATE ON public.food_entries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- exercise_weights: progression tracking
CREATE TABLE public.exercise_weights (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  exercise TEXT NOT NULL,
  weight_kg NUMERIC(6,2) NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  sets INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  performed_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.exercise_weights ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exercise_weights select own" ON public.exercise_weights FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "exercise_weights insert own" ON public.exercise_weights FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "exercise_weights update own" ON public.exercise_weights FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "exercise_weights delete own" ON public.exercise_weights FOR DELETE USING (auth.uid() = user_id);
CREATE INDEX idx_exercise_weights_user_date ON public.exercise_weights (user_id, performed_on DESC);
CREATE INDEX idx_exercise_weights_user_ex ON public.exercise_weights (user_id, exercise);
CREATE TRIGGER trg_exercise_weights_updated BEFORE UPDATE ON public.exercise_weights FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- schedule_days: short-term training schedule
CREATE TABLE public.schedule_days (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  scheduled_date DATE NOT NULL,
  workout_title TEXT NOT NULL DEFAULT '',
  workout_notes TEXT NOT NULL DEFAULT '',
  completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, scheduled_date)
);
ALTER TABLE public.schedule_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY "schedule_days select own" ON public.schedule_days FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "schedule_days insert own" ON public.schedule_days FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "schedule_days update own" ON public.schedule_days FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "schedule_days delete own" ON public.schedule_days FOR DELETE USING (auth.uid() = user_id);
CREATE INDEX idx_schedule_days_user_date ON public.schedule_days (user_id, scheduled_date);
CREATE TRIGGER trg_schedule_days_updated BEFORE UPDATE ON public.schedule_days FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();