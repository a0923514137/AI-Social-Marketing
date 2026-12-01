create table app_private.status_log(id bigint generated always as identity primary key, actor uuid not null, user_id uuid not null, revoked boolean not null, reason text not null, created_at timestamptz not null default now());
alter table app_private.status_log enable row level security;
revoke all on app_private.status_log from public,anon,authenticated;
create function app_private.is_admin() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from app_private.app_admins where user_id=auth.uid()) $$;
create function app_private.members_page(p_offset integer) returns table(user_id uuid,trial_ends_at timestamptz,paid_until timestamptz,revoked boolean) language plpgsql security definer set search_path='' as $$ begin
if not app_private.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
return query select s.user_id,s.trial_ends_at,s.paid_until,s.revoked from public.app_subscriptions s where s.product_code='social_auto' order by s.user_id limit 100 offset greatest(0,coalesce(p_offset,0)); end $$;
create function app_private.set_status(p_user uuid,p_revoked boolean,p_reason text) returns void language plpgsql security definer set search_path='' as $$ begin
if not app_private.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
if p_revoked is null or p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'invalid status'; end if;
if exists(select 1 from app_private.app_admins where user_id=p_user) then raise exception 'protected admin'; end if;
update public.app_subscriptions set revoked=p_revoked where user_id=p_user and product_code='social_auto';
if not found then raise exception 'member missing'; end if;
insert into app_private.status_log(actor,user_id,revoked,reason) values(auth.uid(),p_user,p_revoked,trim(p_reason)); end $$;
revoke all on function app_private.is_admin(),app_private.members_page(integer),app_private.set_status(uuid,boolean,text) from public,anon,authenticated;
grant execute on function app_private.is_admin(),app_private.members_page(integer),app_private.set_status(uuid,boolean,text) to authenticated;
create function public.app_is_admin() returns boolean language sql stable security invoker set search_path='' as $$ select app_private.is_admin() $$;
create function public.app_members_page(p_offset integer) returns table(user_id uuid,trial_ends_at timestamptz,paid_until timestamptz,revoked boolean) language sql security invoker set search_path='' as $$ select * from app_private.members_page(p_offset) $$;
create function public.app_set_status(p_user uuid,p_revoked boolean,p_reason text) returns void language sql security invoker set search_path='' as $$ select app_private.set_status(p_user,p_revoked,p_reason) $$;
revoke all on function public.app_is_admin(),public.app_members_page(integer),public.app_set_status(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.app_is_admin(),public.app_members_page(integer),public.app_set_status(uuid,boolean,text) to authenticated;