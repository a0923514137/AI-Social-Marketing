create function public.app_save_verified_accounts(p_records jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare r jsonb; u uuid; p text; a text;
begin
if jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records) not between 1 and 100 then raise exception 'invalid records'; end if;
for r in select value from jsonb_array_elements(p_records) loop
u:=(r->>'user_id')::uuid; p:=r->>'platform'; a:=r->>'account_id';
if not public.app_active(u,'social_auto') then raise exception 'inactive member'; end if;
insert into public.app_social_accounts(user_id,platform,account_id) values(u,p,a) on conflict(user_id,platform,account_id) do nothing;
insert into app_private.social_credentials(user_id,platform,account_id,ciphertext,key_version) values(u,p,a,r->>'ciphertext',r->>'key_version')
on conflict(user_id,platform,account_id) do update set ciphertext=excluded.ciphertext,key_version=excluded.key_version,updated_at=now();
end loop;
end $$;
revoke all on function public.app_save_verified_accounts(jsonb) from public,anon,authenticated;
grant execute on function public.app_save_verified_accounts(jsonb) to service_role;
grant usage on schema app_private to service_role;
