DROP POLICY "Anyone can log page views" ON public.page_views;

CREATE POLICY "Anyone can log valid page views"
  ON public.page_views FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    length(path) BETWEEN 1 AND 200
    AND path LIKE '/%'
    AND length(session_token) BETWEEN 8 AND 64
    AND session_token ~ '^[a-zA-Z0-9_-]+$'
    AND (user_agent IS NULL OR length(user_agent) <= 500)
  );