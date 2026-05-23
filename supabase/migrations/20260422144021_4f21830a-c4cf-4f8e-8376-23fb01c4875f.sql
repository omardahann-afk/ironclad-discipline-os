-- One-shot bootstrap for the very first admin operator.
-- Returns true if the caller was promoted, false if an admin already exists
-- (or if there is no authenticated user). Safe to call repeatedly — after the
-- first success it becomes a no-op.
CREATE OR REPLACE FUNCTION public.claim_first_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
  admin_count integer;
BEGIN
  IF caller IS NULL THEN
    RETURN false;
  END IF;

  SELECT count(*) INTO admin_count
  FROM public.user_roles
  WHERE role = 'admin';

  IF admin_count > 0 THEN
    RETURN false;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (caller, 'admin')
  ON CONFLICT DO NOTHING;

  RETURN true;
END;
$$;

-- Allow any authenticated user to call it. The function itself enforces the
-- "only when no admin exists" rule, so this is safe.
GRANT EXECUTE ON FUNCTION public.claim_first_admin() TO authenticated;