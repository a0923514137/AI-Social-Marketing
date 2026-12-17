-- Telegram wizard DM fields: let the wizard set dm_enabled/dm_message
-- (columns added in 20261211140000) instead of manual SQL after every rule.
-- Apply manually in the Supabase SQL editor BEFORE deploying the updated
-- telegram-member function. The new parameters default to null, so the
-- currently deployed telegram-member keeps working unchanged either way.
--
-- Behavior:
-- * add/edit with p_dm_enabled=true  -> dm on, dm_message replaced
--   (facebook/instagram only, 1..2000 chars).
-- * add/edit with p_dm_enabled=false -> dm off; existing dm_message is
--   KEPT, not deleted, so re-opening later does not lose the old text.
-- * add/edit with p_dm_enabled=null  -> dm fields untouched (old clients).
-- * action 'dm' updates only the dm fields of an existing rule.
-- * list now also returns dm_enabled/dm_message for the wizard labels.
--
-- The old signatures are dropped and recreated with defaulted extra
-- parameters to avoid PostgREST overload ambiguity.

drop function if exists public.app_telegram_add_enabled(bigint, text, text, text, text, text);
drop function if exists public.app_telegram_manage(bigint, text, text, text, text, text, text);

create or replace function public.app_telegram_manage(
  p_actor bigint, p_action text,
  p_platform text default null, p_account text default null,
  p_post text default null, p_keyword text default null,
  p_reply text default null,
  p_dm_enabled boolean default null, p_dm_message text default null)
 returns jsonb
 language plpgsql
 set search_path to ''
as $function$
declare u uuid; n integer; result jsonb;
begin
 u:=public.app_telegram_owner(p_actor);
 if u is null then raise exception 'inactive_or_unbound'; end if;
 if p_action in ('notify_on','notify_off') then
  update app_private.telegram_bindings set notifications_enabled=(p_action='notify_on') where user_id=u and telegram_user_id=p_actor;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (select platform,account_id,post_id,keyword,reply,enabled,dm_enabled,dm_message from public.app_post_rules where user_id=u order by platform,account_id,post_id,keyword limit 100) r;
  return result;
 end if;
 if p_action='posts' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (select platform,account_id,post_id,published_at from public.app_post_dates where user_id=u and published_at<=now() and expires_at>now() order by published_at desc limit 100) r;
  return result;
 end if;
 if p_action is null or p_action not in ('add','edit','dm','delete','on','off') then raise exception 'invalid_action'; end if;
 if p_platform is null or p_account is null or p_post is null or p_keyword is null or char_length(trim(p_keyword)) not between 1 and 100 then raise exception 'invalid_rule'; end if;
 if p_action in ('add','edit') and (p_reply is null or char_length(trim(p_reply)) not between 1 and 500) then raise exception 'invalid_reply'; end if;
 if p_dm_enabled is true then
  if p_platform not in ('facebook','instagram') then raise exception 'dm_unsupported_platform'; end if;
  if p_dm_message is null or char_length(trim(p_dm_message)) not between 1 and 2000 then raise exception 'invalid_dm_message'; end if;
 end if;
 if p_action='dm' and p_dm_enabled is null then raise exception 'invalid_dm'; end if;
 if p_action in ('add','edit','on') and not exists(select 1 from public.app_post_dates where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and published_at<=now() and expires_at>now()) then raise exception 'expired_or_unknown_post'; end if;
 if p_action='add' then
  insert into public.app_post_rules(user_id,platform,account_id,post_id,keyword,reply,enabled,dm_enabled,dm_message)
  values(u,p_platform,p_account,p_post,trim(p_keyword),trim(p_reply),false,
         coalesce(p_dm_enabled,false),
         case when p_dm_enabled is true then trim(p_dm_message) end)
  on conflict do nothing;
 elsif p_action='delete' then
  delete from public.app_post_rules where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and keyword=p_keyword;
 else
  update public.app_post_rules set
   reply=case when p_action='edit' then trim(p_reply) else reply end,
   enabled=case when p_action='on' then true when p_action='off' then false else enabled end,
   dm_enabled=case when p_action in ('edit','dm') and p_dm_enabled is not null then p_dm_enabled else dm_enabled end,
   dm_message=case when p_action in ('edit','dm') and p_dm_enabled is true then trim(p_dm_message) else dm_message end
  where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and keyword=p_keyword;
 end if;
 get diagnostics n=row_count;
 return jsonb_build_object('ok',n=1,'affected',n);
end $function$;

create or replace function public.app_telegram_add_enabled(
  p_actor bigint, p_platform text, p_account text, p_post text,
  p_keyword text, p_reply text,
  p_dm_enabled boolean default null, p_dm_message text default null)
 returns jsonb
 language plpgsql
 set search_path to ''
as $function$
declare r jsonb;
begin
 r:=public.app_telegram_manage(p_actor,'add',p_platform,p_account,p_post,p_keyword,p_reply,p_dm_enabled,p_dm_message);
 if r->>'ok' is distinct from 'true' then return r; end if;
 r:=public.app_telegram_manage(p_actor,'on',p_platform,p_account,p_post,trim(p_keyword),null);
 if r->>'ok' is distinct from 'true' then raise exception 'enable_failed'; end if;
 return r;
end $function$;

revoke all on function public.app_telegram_manage(bigint,text,text,text,text,text,text,boolean,text) from public, anon, authenticated;
revoke all on function public.app_telegram_add_enabled(bigint,text,text,text,text,text,boolean,text) from public, anon, authenticated;
grant execute on function public.app_telegram_manage(bigint,text,text,text,text,text,text,boolean,text) to service_role;
grant execute on function public.app_telegram_add_enabled(bigint,text,text,text,text,text,boolean,text) to service_role;
