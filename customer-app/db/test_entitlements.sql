-- Run only in disposable Supabase database after entitlements.sql.
begin;
insert into auth.users(id,is_anonymous) values('11111111-1111-4111-8111-111111111111',false),('22222222-2222-4222-8222-222222222222',false);
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ begin
if (select count(*) from public.app_subscriptions) <> 1 then raise exception 'tenant leak'; end if;
if not public.app_active('11111111-1111-4111-8111-111111111111','social_auto') then raise exception 'trial missing'; end if;
if public.app_active('22222222-2222-4222-8222-222222222222','social_auto') then raise exception 'other tenant'; end if;
begin update public.app_subscriptions set paid_until=now()+interval '1 year'; raise exception 'self upgrade allowed'; exception when insufficient_privilege then null; end;
begin insert into public.app_keywords(user_id,keyword,reply) values('22222222-2222-4222-8222-222222222222','x','y'); raise exception 'cross tenant write'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.app_subscriptions set trial_ends_at=now() where user_id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
do $$ begin
if public.app_active('11111111-1111-4111-8111-111111111111','social_auto') then raise exception 'expired allowed'; end if;
begin insert into public.app_keywords(user_id,keyword,reply) values('11111111-1111-4111-8111-111111111111','x','y'); raise exception 'expired write'; exception when insufficient_privilege then null; end;
end $$;
rollback;