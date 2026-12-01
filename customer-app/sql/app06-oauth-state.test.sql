begin;
insert into auth.users(id,aud,role) values('00000000-0000-4000-8000-000000000063','authenticated','authenticated');
insert into app_private.social_oauth_states(state_hash,user_id,platform,expires_at) values(repeat('a',64),'00000000-0000-4000-8000-000000000063','threads',now()+interval '10 minutes'),(repeat('b',64),'00000000-0000-4000-8000-000000000063','threads',now()-interval '1 minute');
do $$begin
if (select count(*) from app_private.consume_social_oauth_state(repeat('a',64),'facebook'))<>0 then raise exception 'wrong platform accepted'; end if;
if (select count(*) from app_private.consume_social_oauth_state(repeat('b',64),'threads'))<>0 then raise exception 'expired accepted'; end if;
if (select count(*) from app_private.consume_social_oauth_state(repeat('a',64),'threads'))<>1 then raise exception 'valid rejected'; end if;
if (select count(*) from app_private.consume_social_oauth_state(repeat('a',64),'threads'))<>0 then raise exception 'replay accepted'; end if;
if has_function_privilege('authenticated','app_private.consume_social_oauth_state(text,text)','EXECUTE') then raise exception 'member access'; end if;
end$$;
select 'PASS' as result;
rollback;