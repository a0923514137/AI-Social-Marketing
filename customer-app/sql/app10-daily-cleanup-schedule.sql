-- Requires pg_cron and app10-cleanup-ledger.sql. Cron timezone GMT/UTC.
create extension if not exists pg_cron;
select cron.schedule('app10-reply-ledger-cleanup','0 19 * * *','select public.app_cleanup_reply_ledger();');
