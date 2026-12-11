-- FB/IG keyword private reply (DM). NOT applied to cloud yet: apply manually
-- in Supabase SQL editor (or migration flow) BEFORE deploying social-webhook.
-- Default off: existing rules keep public-reply-only behavior.
alter table public.app_post_rules add column if not exists dm_enabled boolean not null default false;
alter table public.app_post_rules add column if not exists dm_message text;
alter table app_private.social_reply_ledger add column if not exists dm_status text;
alter table app_private.social_reply_ledger add column if not exists dm_id text;
alter table app_private.social_reply_ledger add column if not exists dm_finished_at timestamp with time zone;
-- Atomically claim the one private reply for a comment whose public reply sent.
create or replace function public.app_claim_social_dm(p_user uuid, p_platform text, p_account text, p_comment text)
 returns boolean language plpgsql set search_path to '' as $function$
begin
 if p_platform not in ('facebook','instagram') then return false; end if;
 if not public.app_active(p_user,'social_auto') then return false; end if;
 update app_private.social_reply_ledger set dm_status='pending'
 where user_id=p_user and platform=p_platform and account_id=p_account
 and comment_id=p_comment and status='sent' and dm_status is null;
 return found;
end; $function$;
create or replace function public.app_finish_social_dm(p_user uuid, p_platform text, p_account text, p_comment text, p_status text, p_dm_id text)
 returns boolean language plpgsql set search_path to '' as $function$
begin
 if p_status not in ('sent','failed','uncertain') or (p_status='sent' and coalesce(p_dm_id,'')='') then raise exception 'invalid_outcome'; end if;
 update app_private.social_reply_ledger
 set dm_status=p_status, dm_id=case when p_status='sent' then p_dm_id else null end, dm_finished_at=now()
 where user_id=p_user and platform=p_platform and account_id=p_account
 and comment_id=p_comment and dm_status='pending';
 return found;
end; $function$;
revoke all on function public.app_claim_social_dm(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.app_finish_social_dm(uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.app_claim_social_dm(uuid,text,text,text) to service_role;
grant execute on function public.app_finish_social_dm(uuid,text,text,text,text,text) to service_role;
