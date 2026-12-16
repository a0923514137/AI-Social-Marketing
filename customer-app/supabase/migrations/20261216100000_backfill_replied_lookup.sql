-- Backfill preview: list which of the given comments are already in the
-- reply ledger (claimed/sent/failed/uncertain), so preview can exclude
-- already-replied comments instead of re-listing the same hits every run.
-- Apply BEFORE deploying the updated telegram-member function; the code
-- falls back to no exclusion (execution claim still prevents duplicates)
-- if this RPC is missing.
create or replace function public.app_replied_comment_ids(p_user uuid, p_platform text, p_account text, p_comments text[])
 returns setof text language sql stable set search_path to '' as $function$
 select comment_id from app_private.social_reply_ledger
 where user_id=p_user and platform=p_platform and account_id=p_account
 and comment_id = any(coalesce(p_comments,'{}'::text[]))
$function$;
revoke all on function public.app_replied_comment_ids(uuid,text,text,text[]) from public, anon, authenticated;
grant execute on function public.app_replied_comment_ids(uuid,text,text,text[]) to service_role;
