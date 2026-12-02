create or replace function public.app_timestamp_samples(p_user uuid)
returns table(platform text,account_id text,comment_id text)
language sql stable security invoker set search_path='' as $$
select distinct on (l.platform) l.platform,l.account_id,l.comment_id
from app_private.social_reply_ledger l
where l.user_id=p_user and l.status='sent' and public.app_active(p_user,'social_auto')
order by l.platform,l.created_at desc;
$$;
revoke all on function public.app_timestamp_samples(uuid) from public,anon,authenticated;
grant execute on function public.app_timestamp_samples(uuid) to service_role;