begin;
insert into auth.users(id,aud,role) values('00000000-0000-4000-8000-000000000061','authenticated','authenticated'),('00000000-0000-4000-8000-000000000062','authenticated','authenticated');
insert into public.app_social_accounts values('00000000-0000-4000-8000-000000000061','facebook','app-test-a'),('00000000-0000-4000-8000-000000000062','facebook','app-test-b');
insert into public.app_post_rules values('00000000-0000-4000-8000-000000000062','facebook','app-test-b','p','k','r',false);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000061',true);
do $$begin
if (select count(*) from public.app_social_accounts)<>1 then raise exception 'account isolation failed'; end if;
if (select count(*) from public.app_post_rules)<>0 then raise exception 'rule isolation failed'; end if;
insert into public.app_post_rules values('00000000-0000-4000-8000-000000000061','facebook','app-test-a','p','k','r',false);
begin
insert into public.app_post_rules values('00000000-0000-4000-8000-000000000062','facebook','app-test-b','p','x','r',false);
raise exception 'cross tenant insert allowed'; exception when insufficient_privilege then null; end;
end$$;
reset role;
rollback;