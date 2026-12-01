begin;
insert into auth.users(id,is_anonymous) values ('11111111-1111-4111-8111-111111111111',false),('22222222-2222-4222-8222-222222222222',false);
insert into app_private.app_admins values ('11111111-1111-4111-8111-111111111111');
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$ begin
begin perform public.app_record_payment('22222222-2222-4222-8222-222222222222','social_auto','test-1',100,30); raise exception 'non-admin accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.app_record_payment('22222222-2222-4222-8222-222222222222','social_auto','test-1',100,30);
do $$ begin
begin perform public.app_record_payment('22222222-2222-4222-8222-222222222222','social_auto','test-1',100,30); raise exception 'duplicate accepted'; exception when unique_violation then null; end;
end $$;
reset role;
do $$ begin
if (select count(*) from app_private.payment_log where reference='test-1')<>1 then raise exception 'audit missing'; end if;
if not exists(select 1 from public.app_subscriptions where user_id='22222222-2222-4222-8222-222222222222' and paid_until=trial_ends_at+interval '30 days') then raise exception 'renewal incorrect'; end if;
end $$;
rollback;