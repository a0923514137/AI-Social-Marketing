begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault;
select vault.create_secret('__ANON_JWT__','customer_social_anon') where not exists(select 1 from vault.secrets where name='customer_social_anon');
select vault.create_secret('__SCHEDULER_KEY__','customer_social_scheduler') where not exists(select 1 from vault.secrets where name='customer_social_scheduler');
select vault.update_secret(id,'__ANON_JWT__') from vault.secrets where name='customer_social_anon';
select vault.update_secret(id,'__SCHEDULER_KEY__') from vault.secrets where name='customer_social_scheduler';
select cron.schedule('customer_social_threads_5min','*/5 * * * *',$job$
select net.http_post(url:='https://__PROJECT_REF__.supabase.co/functions/v1/social-worker',headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='customer_social_anon'),'x-social-scheduler-key',(select decrypted_secret from vault.decrypted_secrets where name='customer_social_scheduler')),body:='{"task":"threads_scan","mode":"scan"}'::jsonb,timeout_milliseconds:=60000);
$job$);
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'customer_social_threads_5min';
commit;