begin;
insert into auth.users(id,aud,role) values('00000000-0000-4000-8000-000000000064','authenticated','authenticated'),('00000000-0000-4000-8000-000000000065','authenticated','authenticated');
set local role service_role;
select public.app_save_verified_accounts('[{"user_id":"00000000-0000-4000-8000-000000000064","platform":"threads","account_id":"test64","ciphertext":"mock-envelope","key_version":"v1"}]'::jsonb);
do $$begin
if not exists(select 1 from app_private.social_credentials where account_id='test64') then raise exception 'missing credential'; end if;
begin
perform public.app_save_verified_accounts('[{"user_id":"00000000-0000-4000-8000-000000000065","platform":"threads","account_id":"test65","ciphertext":"mock","key_version":"v1"},{"user_id":"00000000-0000-4000-8000-000000000065","platform":"threads","account_id":"test64","ciphertext":"mock","key_version":"v1"}]'::jsonb);
raise exception 'ownership conflict accepted'; exception when unique_violation then null; end;
if exists(select 1 from public.app_social_accounts where account_id='test65') then raise exception 'partial write'; end if;
if has_function_privilege('authenticated','public.app_save_verified_accounts(jsonb)','EXECUTE') then raise exception 'member access'; end if;
end$$;
select 'PASS' as result;
rollback;