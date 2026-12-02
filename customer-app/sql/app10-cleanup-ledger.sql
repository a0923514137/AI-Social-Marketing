-- APP10 D10: only terminal reply execution records, never member configuration.
create or replace function public.app_cleanup_reply_ledger()
returns bigint language plpgsql security invoker set search_path='' as $$
declare removed bigint;
begin
 delete from app_private.social_reply_ledger
 where status in ('sent','failed','uncertain')
 and finished_at is not null
 and ((created_at at time zone 'UTC')+interval '3 months') at time zone 'UTC' < now()
 and ((finished_at at time zone 'UTC')+interval '3 months') at time zone 'UTC' < now();
 get diagnostics removed = row_count;
 return removed;
end; $$;
revoke all on function public.app_cleanup_reply_ledger() from public,anon,authenticated;
grant execute on function public.app_cleanup_reply_ledger() to service_role;