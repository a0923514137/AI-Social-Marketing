create table app_private.social_comment_ledger(user_id uuid not null,platform text not null,account_id text not null,comment_id text not null,post_id text not null,created_at timestamptz not null default now(),primary key(user_id,platform,account_id,comment_id),foreign key(user_id,platform,account_id) references public.app_social_accounts(user_id,platform,account_id) on delete cascade);
alter table app_private.social_comment_ledger enable row level security;
revoke all on app_private.social_comment_ledger from public,anon,authenticated;
grant select,insert on app_private.social_comment_ledger to service_role;
create function public.app_claim_comment_preview(p_user uuid,p_platform text,p_account text,p_post text,p_comment text) returns boolean language plpgsql security invoker set search_path='' as $$ begin
if not public.app_active(p_user,'social_auto') or not exists(select 1 from public.app_post_rules where user_id=p_user and platform=p_platform and account_id=p_account and post_id=p_post and enabled) then return false; end if;
insert into app_private.social_comment_ledger(user_id,platform,account_id,post_id,comment_id) values(p_user,p_platform,p_account,p_post,p_comment) on conflict do nothing; return found; end $$;
revoke all on function public.app_claim_comment_preview(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.app_claim_comment_preview(uuid,text,text,text,text) to service_role;