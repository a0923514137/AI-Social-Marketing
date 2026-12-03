-- M06-04C candidate: execute only after backup restore validation.
-- Deliberately fail on any existing target object; no overwrite.
BEGIN;
CREATE TABLE public.vip_passwords (
 month text PRIMARY KEY CHECK (month ~ '^[0-9]{4}-[0-9]{2}$'),
 hash text NOT NULL, enabled boolean NOT NULL DEFAULT false, version text NOT NULL
);
CREATE TABLE public.vip_resources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL,
 content text NOT NULL, published boolean NOT NULL DEFAULT false,
 category text NOT NULL DEFAULT 'tutorial' CHECK (category IN ('tool','tutorial','template'))
);
CREATE TABLE public.vip_sessions (
 digest text PRIMARY KEY, month text NOT NULL, version text NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE public.vip_rate_limits (
 bucket text PRIMARY KEY, window_start timestamptz NOT NULL, hits integer NOT NULL
);
ALTER TABLE public.vip_passwords ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vip_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vip_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vip_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vip_passwords,public.vip_resources,public.vip_sessions,public.vip_rate_limits FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.vip_passwords,public.vip_resources,public.vip_sessions,public.vip_rate_limits TO service_role;
CREATE FUNCTION public.vip_consume_limit(p_bucket text) RETURNS boolean
LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$
 INSERT INTO public.vip_rate_limits AS r(bucket,window_start,hits)
 VALUES(p_bucket,now(),1)
 ON CONFLICT(bucket) DO UPDATE SET
 hits=CASE WHEN r.window_start <= now()-interval '1 minute' THEN 1 ELSE least(r.hits+1,1000000) END,
 window_start=CASE WHEN r.window_start <= now()-interval '1 minute' THEN now() ELSE r.window_start END
 RETURNING hits<=10
$$;
REVOKE ALL ON FUNCTION public.vip_consume_limit(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vip_consume_limit(text) TO service_role;
DO $$
DECLARE t text; role_name text; privilege_name text;
BEGIN
 FOREACH t IN ARRAY ARRAY['vip_passwords','vip_resources','vip_sessions','vip_rate_limits'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN RAISE EXCEPTION 'RLS missing'; END IF;
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
   FOREACH privilege_name IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
    IF has_table_privilege(role_name,'public.'||t,privilege_name) THEN RAISE EXCEPTION 'Unexpected table privilege'; END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 IF has_function_privilege('anon','public.vip_consume_limit(text)','EXECUTE') OR has_function_privilege('authenticated','public.vip_consume_limit(text)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected RPC privilege'; END IF;
 IF NOT has_function_privilege('service_role','public.vip_consume_limit(text)','EXECUTE') THEN RAISE EXCEPTION 'Missing service RPC privilege'; END IF;
END $$;
COMMIT;
-- Data import is a separate local operation, restricted to vip_passwords and vip_resources.
-- No legacy sessions, social records, members, credentials or payment records.
