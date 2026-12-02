create table app_private.social_reply_ledger (
 user_id uuid not null, platform text not null, account_id text not null, comment_id text not null, post_id text not null,
 status text not null default 'pending' check(status in ('pending','sent','failed','uncertain')),
 reply_id text, created_at timestamptz not null default now(), finished_at timestamptz,
 primary key(user_id,platform,account_id,comment_id),
 foreign key(user_id,platform,account_id) references public.app_social_accounts(user_id,platform,account_id) on delete cascade,
 check(status <> 'sent' or reply_id is not null)
);
alter table app_private.social_reply_ledger enable row level security;
revoke all on app_private.social_reply_ledger from public,anon,authenticated;
grant select,insert,update on app_private.social_reply_ledger to service_role;
create function public.app_claim_social_reply(p_user uuid,p_platform text,p_account text,p_post text,p_comment text,p_keyword text,p_reply text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not public.app_active(p_user,'social_auto') then return false; end if;
 if not exists(select 1 from public.app_post_rules where user_id=p_user and platform=p_platform and account_id=p_account and post_id=p_post and keyword=p_keyword and reply=p_reply and enabled) then return false; end if;
 insert into app_private.social_reply_ledger(user_id,platform,account_id,comment_id,post_id) values(p_user,p_platform,p_account,p_comment,p_post) on conflict do nothing;
 return found;
end; $$;
create function public.app_finish_social_reply(p_user uuid,p_platform text,p_account text,p_comment text,p_status text,p_reply_id text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_status not in ('sent','failed','uncertain') or (p_status='sent' and coalesce(p_reply_id,'')='') then raise exception 'invalid_outcome'; end if;
 update app_private.social_reply_ledger set status=p_status,reply_id=case when p_status='sent' then p_reply_id else null end,finished_at=now() where user_id=p_user and platform=p_platform and account_id=p_account and comment_id=p_comment and status='pending';
 return found;
end; $$;
revoke all on function public.app_claim_social_reply(uuid,text,text,text,text,text,text),public.app_finish_social_reply(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.app_claim_social_reply(uuid,text,text,text,text,text,text),public.app_finish_social_reply(uuid,text,text,text,text,text) to service_role;
