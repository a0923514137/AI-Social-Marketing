-- APP10: trusted post publication metadata; no cleanup schedule.
create table public.app_post_dates (
 user_id uuid not null, platform text not null, account_id text not null, post_id text not null,
 published_at timestamptz not null, expires_at timestamptz not null,
 primary key(user_id,platform,account_id,post_id),
 foreign key(user_id,platform,account_id) references public.app_social_accounts(user_id,platform,account_id) on delete cascade,
 check(expires_at = ((published_at at time zone 'UTC') + interval '3 months') at time zone 'UTC')
);
alter table public.app_post_dates enable row level security;
revoke all on public.app_post_dates from public,anon,authenticated;
grant select,insert on public.app_post_dates to service_role;
grant select on public.app_post_dates to authenticated;
create policy app_post_dates_owner on public.app_post_dates for select to authenticated using ((select auth.uid())=user_id);
create or replace function public.app_claim_social_reply(p_user uuid,p_platform text,p_account text,p_post text,p_comment text,p_keyword text,p_reply text)
returns boolean language plpgsql set search_path='' as $$
begin
 if not public.app_active(p_user,'social_auto') then return false; end if;
 if not exists(select 1 from public.app_post_rules r join public.app_post_dates d using(user_id,platform,account_id,post_id)
 where r.user_id=p_user and r.platform=p_platform and r.account_id=p_account and r.post_id=p_post and r.keyword=p_keyword and r.reply=p_reply and r.enabled and d.published_at<=now() and d.expires_at>now()) then return false; end if;
 insert into app_private.social_reply_ledger(user_id,platform,account_id,comment_id,post_id) values(p_user,p_platform,p_account,p_comment,p_post) on conflict do nothing;
 return found;
end; $$;
revoke all on function public.app_claim_social_reply(uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.app_claim_social_reply(uuid,text,text,text,text,text,text) to service_role;

create or replace function public.app_store_post_dates(p_user uuid,p_platform text,p_account text,p_posts jsonb)
returns setof text language plpgsql security invoker set search_path='' as $$
begin
 if not public.app_active(p_user,'social_auto') then raise exception 'inactive_member'; end if;
 if not exists(select 1 from public.app_social_accounts a where a.user_id=p_user and a.platform=p_platform and a.account_id=p_account) then raise exception 'account_unavailable'; end if;
 if jsonb_typeof(p_posts) is distinct from 'array' then raise exception 'invalid_posts'; end if;
 if jsonb_array_length(p_posts)>100 then raise exception 'too_many_posts'; end if;
 insert into public.app_post_dates(user_id,platform,account_id,post_id,published_at,expires_at)
 select p_user,p_platform,p_account,x.post_id,x.published_at,((x.published_at at time zone 'UTC')+interval '3 months') at time zone 'UTC'
 from jsonb_to_recordset(p_posts) as x(post_id text,published_at timestamptz)
 where x.post_id ~ '^[0-9]+(_[0-9]+)?$' and x.published_at<=now()
 on conflict do nothing;
 return query select d.post_id from public.app_post_dates d
 join jsonb_to_recordset(p_posts) as x(post_id text,published_at timestamptz)
 on x.post_id=d.post_id and x.published_at=d.published_at
 where d.user_id=p_user and d.platform=p_platform and d.account_id=p_account and d.published_at<=now() and d.expires_at>now();
end; $$;
revoke all on function public.app_store_post_dates(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.app_store_post_dates(uuid,text,text,jsonb) to service_role;
