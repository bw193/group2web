-- Job titles that employees set for themselves in the CMS (My profile). The
-- inquiry thank-you page shows the salesperson's title under their name.
--
-- A table of its own, not a column on `users`: the login and /api/auth/me read
-- whole `users` rows, so a new column there, deployed before its migration,
-- would stop everyone signing in. Here, until this is applied, only the My
-- profile page fails to load, and the thank-you page shows names without titles.
-- Apply it before deploying the code that uses it anyway.
--
-- To undo: DROP TABLE public.user_profiles;

CREATE TABLE public.user_profiles (
  user_id integer PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  job_title text,
  updated_at timestamp NOT NULL DEFAULT now()
);

-- Keeps Supabase's public Data API out (no policies: anon and signed-in API
-- users get nothing). The site's own connection is the postgres role, which
-- bypasses row level security.
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
