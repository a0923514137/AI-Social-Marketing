-- Requires app10-telegram-binding.sql. All operations derive owner from verified Telegram actor.
create function public.app_telegram_manage(p_actor bigint,p_action text,p_platform text default null,p_account text default null,p_post text default null,p_keyword text default null,p_reply text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare u uuid; n integer; result jsonb;
begin
 u:=public.app_telegram_owner(p_actor);
 if u is null then raise exception 'inactive_or_unbound'; end if;
 if p_action in ('notify_on','notify_off') then
 update app_private.telegram_bindings set notifications_enabled=(p_action='notify_on') where user_id=u and telegram_user_id=p_actor;
 return jsonb_build_object('ok',true);
 end if;
 if p_action='list' then
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (select platform,account_id,post_id,keyword,reply,enabled from public.app_post_rules where user_id=u order by platform,account_id,post_id,keyword limit 100) r;
 return result;
 end if;
 if p_action='posts' then
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (select platform,account_id,post_id,published_at from public.app_post_dates where user_id=u and published_at<=now() and expires_at>now() order by published_at desc limit 100) r;
 return result;
 end if;
 if p_action is null or p_action not in ('add','edit','delete','on','off') then raise exception 'invalid_action'; end if;
 if p_platform is null or p_account is null or p_post is null or p_keyword is null or char_length(trim(p_keyword)) not between 1 and 100 then raise exception 'invalid_rule'; end if;
 if p_action in ('add','edit') and (p_reply is null or char_length(trim(p_reply)) not between 1 and 500) then raise exception 'invalid_reply'; end if;
 if p_action in ('add','edit','on') and not exists(select 1 from public.app_post_dates where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and published_at<=now() and expires_at>now()) then raise exception 'expired_or_unknown_post'; end if;
 if p_action='add' then
 insert into public.app_post_rules(user_id,platform,account_id,post_id,keyword,reply,enabled) values(u,p_platform,p_account,p_post,trim(p_keyword),trim(p_reply),false) on conflict do nothing;
 elsif p_action='delete' then
 delete from public.app_post_rules where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and keyword=p_keyword;
 else
 update public.app_post_rules set reply=case when p_action='edit' then trim(p_reply) else reply end,enabled=case when p_action='on' then true when p_action='off' then false else enabled end where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and keyword=p_keyword;
 end if;
 get diagnostics n=row_count;
 return jsonb_build_object('ok',n=1,'affected',n);
end $$;
revoke all on function public.app_telegram_manage(bigint,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.app_telegram_manage(bigint,text,text,text,text,text,text) to service_role;
