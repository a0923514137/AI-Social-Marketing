\set ON_ERROR_STOP on
create table public.social_reply_switch(singleton boolean primary key,enabled boolean,activated_at timestamptz);
create table public.r54_reply_claims(platform text,comment_id text,post_id text,state text,created_at timestamptz default now(),primary key(platform,comment_id));
\ir ../migrations/20261130094000_meta_reply_daily_cap.sql
insert into public.social_reply_switch values(true,true,now()-interval '1 hour');
do $$
declare a timestamptz; i int;
begin
select activated_at into a from public.social_reply_switch;
for i in 1..20 loop
if not public.social_reserve_reply('facebook',i::text,'p',now(),a) then raise exception 'unexpected rejection %',i; end if;
end loop;
if public.social_reserve_reply('facebook','21','p',now(),a) then raise exception 'cap bypass'; end if;
if not public.social_reserve_reply('instagram','1','p',now(),a) then raise exception 'platform isolation'; end if;
if public.social_reserve_reply('instagram','1','p',now(),a) then raise exception 'duplicate'; end if;
update public.social_reply_switch set enabled=false;
if public.social_reserve_reply('instagram','2','p',now(),a) then raise exception 'switch bypass'; end if;
end $$;
