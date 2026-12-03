BEGIN;
CREATE TABLE public.arsenal_owner_sessions(digest text PRIMARY KEY,line_user_id text NOT NULL CHECK(line_user_id ~ '^U[0-9a-fA-F]{32}$'),expires_at timestamptz NOT NULL);
ALTER TABLE public.arsenal_owner_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arsenal_owner_sessions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,DELETE ON public.arsenal_owner_sessions TO service_role;
COMMIT;