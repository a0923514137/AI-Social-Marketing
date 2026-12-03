BEGIN;
CREATE FUNCTION public.arsenal_lookup_line_member(p_sub text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT EXISTS(SELECT 1 FROM line_membership_staging.members WHERE line_user_id=p_sub AND p_sub ~ '^U[0-9a-fA-F]{32}$') $$;
REVOKE ALL ON FUNCTION public.arsenal_lookup_line_member(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT(line_user_id) ON line_membership_staging.members TO service_role;
GRANT EXECUTE ON FUNCTION public.arsenal_lookup_line_member(text) TO service_role;
COMMIT;