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
