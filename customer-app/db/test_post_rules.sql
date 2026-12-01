begin;
insert into auth.users(id,is_anonymous) values ('11111111-1111-4111-8111-111111111111',false),('22222222-2222-4222-8222-222222222222',false);
insert into public.app_social_accounts values ('11111111-1111-4111-8111-111111111111','facebook','a'),('22222222-2222-4222-8222-222222222222','facebook','b');
insert into public.app_post_rules(user_id,platform,account_id,post_id,keyword,reply) values ('22222222-2222-4222-8222-222222222222','facebook','b','p','AI','hello');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into public.app_post_rules(user_id,platform,account_id,post_id,keyword,reply) values ('11111111-1111-4111-8111-111111111111','facebook','a','p','AI','hello');
insert into public.app_social_settings(user_id) values ('11111111-1111-4111-8111-111111111111');
do $$ begin
if (select count(*) from public.app_post_rules)<>1 then raise exception 'tenant leak'; end if;
if exists(select 1 from public.app_post_rules where enabled) then raise exception 'enabled by default'; end if;
if exists(select 1 from public.app_social_settings where threads_patrol or threads_post_polling) then raise exception 'polling by default'; end if;
begin perform 1 from public.app_social_credentials; raise exception 'credential access'; exception when insufficient_privilege then null; end;
begin insert into public.app_post_rules values ('11111111-1111-4111-8111-111111111111','facebook','b','p','x','y',true); raise exception 'foreign account'; exception when foreign_key_violation then null; end;
end $$;
reset role;
update public.app_subscriptions set trial_ends_at=now() where user_id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
do $$ begin
if public.app_active('11111111-1111-4111-8111-111111111111','social_auto') then raise exception 'expiry'; end if;
begin insert into public.app_post_rules values ('11111111-1111-4111-8111-111111111111','facebook','a','p','other','y',true); raise exception 'expired write'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.app_subscriptions set paid_until=now()+interval '30 days' where user_id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
do $$ begin if not public.app_active('11111111-1111-4111-8111-111111111111','social_auto') then raise exception 'renewal'; end if; end $$;
rollback;
