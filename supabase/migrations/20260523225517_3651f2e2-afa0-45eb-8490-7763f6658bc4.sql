-- 1. Hash session_token in page_views before insert
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.hash_page_view_token()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.session_token IS NOT NULL AND length(NEW.session_token) > 0 THEN
    -- Only hash if it doesn't already look like a sha256 hex digest
    IF NEW.session_token !~ '^[a-f0-9]{64}$' THEN
      NEW.session_token := encode(digest(NEW.session_token, 'sha256'), 'hex');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hash_page_view_token_trg ON public.page_views;
CREATE TRIGGER hash_page_view_token_trg
BEFORE INSERT ON public.page_views
FOR EACH ROW
EXECUTE FUNCTION public.hash_page_view_token();

-- 2. Explicit deny-all UPDATE policy on user_roles (no role mutations in place)
DROP POLICY IF EXISTS "No updates on user_roles" ON public.user_roles;
CREATE POLICY "No updates on user_roles"
ON public.user_roles
FOR UPDATE
USING (false)
WITH CHECK (false);

-- 3. Lock down EXECUTE on SECURITY DEFINER functions
-- Trigger-only functions: revoke from everyone (only the trigger system needs them)
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hash_page_view_token() FROM PUBLIC, anon, authenticated;

-- has_role: needed by RLS policies; revoke from anon (RLS runs as the function owner, not the caller)
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

-- claim_first_admin: only signed-in users should be able to call it
REVOKE EXECUTE ON FUNCTION public.claim_first_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_first_admin() TO authenticated;