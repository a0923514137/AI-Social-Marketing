-- Telegram binding foundation; no changes to existing reply settings.
create table app_private.telegram_bindings (
 user_id uuid primary key references public.app_members(user_id) on delete cascade,
 telegram_user_id bigint not null unique check(telegram_user_id>0),
 bound_at timestamptz not null default now(),
 notifications_enabled boolean not null default false
);
create table app_private.telegram_link_codes (
 user_id uuid primary key references public.app_members(user_id) on delete cascade,
 code_hash text not null unique check(code_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null
);
alter table app_private.telegram_bindings enable row level security;
alter table app_private.telegram_link_codes enable row level security;
revoke all on app_private.telegram_bindings,app_private.telegram_link_codes from public,anon,authenticated;
grant select,insert,update,delete on app_private.telegram_bindings,app_private.telegram_link_codes to service_role;
create function public.app_telegram_issue_link(p_user uuid,p_hash text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not public.app_active(p_user,'social_auto') then raise exception 'inactive_member'; end if;
 insert into app_private.telegram_link_codes values(p_user,p_hash,now()+interval '5 minutes')
 on conflict(user_id) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at;
end $$;
create function public.app_telegram_bind(p_hash text,p_actor bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare u uuid;
begin
 if p_actor is null or p_actor<=0 then return false; end if;
 delete from app_private.telegram_link_codes where code_hash=p_hash and expires_at>now() returning user_id into u;
 if u is null or not public.app_active(u,'social_auto') then return false; end if;
 insert into app_private.telegram_bindings(user_id,telegram_user_id) values(u,p_actor)
 on conflict do nothing;
 return exists(select 1 from app_private.telegram_bindings where user_id=u and telegram_user_id=p_actor);
end $$;
create function public.app_telegram_owner(p_actor bigint) returns uuid language sql stable security invoker set search_path='' as $$
select user_id from app_private.telegram_bindings where telegram_user_id=p_actor and public.app_active(user_id,'social_auto');
$$;
revoke all on function public.app_telegram_issue_link(uuid,text),public.app_telegram_bind(text,bigint),public.app_telegram_owner(bigint) from public,anon,authenticated;
grant execute on function public.app_telegram_issue_link(uuid,text),public.app_telegram_bind(text,bigint),public.app_telegram_owner(bigint) to service_role;
