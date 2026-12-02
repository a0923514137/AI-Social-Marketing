-- Independent notification reservation, not the reply ledger.
create table app_private.telegram_comment_notifications(
 user_id uuid not null references public.app_members(user_id) on delete cascade,
 platform text not null, account_id text not null, comment_id text not null,
 created_at timestamptz not null default now(),
 primary key(user_id,platform,account_id,comment_id)
);
alter table app_private.telegram_comment_notifications enable row level security;
revoke all on app_private.telegram_comment_notifications from public,anon,authenticated;
grant select,insert on app_private.telegram_comment_notifications to service_role;
create function public.app_telegram_claim_notification(p_user uuid,p_platform text,p_account text,p_comment text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare actor bigint; n integer;
begin
 select telegram_user_id into actor from app_private.telegram_bindings where user_id=p_user and notifications_enabled;
 if actor is null or not public.app_active(p_user,'social_auto') or not exists(select 1 from public.app_social_accounts where user_id=p_user and platform=p_platform and account_id=p_account) then return null; end if;
 insert into app_private.telegram_comment_notifications(user_id,platform,account_id,comment_id) values(p_user,p_platform,p_account,p_comment) on conflict do nothing;
 get diagnostics n=row_count;
 if n=0 then return null; end if;
 return actor;
end $$;
revoke all on function public.app_telegram_claim_notification(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.app_telegram_claim_notification(uuid,text,text,text) to service_role;
