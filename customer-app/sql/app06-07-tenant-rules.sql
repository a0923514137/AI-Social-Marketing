create table public.app_social_accounts (
user_id uuid not null references public.app_members(user_id) on delete cascade,
platform text not null check(platform in ('facebook','instagram','threads')),
account_id text not null check(length(account_id) between 1 and 255),
primary key(user_id,platform,account_id), unique(platform,account_id));
create table public.app_post_rules (
user_id uuid not null, platform text not null, account_id text not null,
post_id text not null check(length(trim(post_id)) between 1 and 255),
keyword text not null check(length(trim(keyword)) between 1 and 100),
reply text not null check(length(trim(reply)) between 1 and 2000),
enabled boolean not null default false,
primary key(user_id,platform,account_id,post_id,keyword),
foreign key(user_id,platform,account_id) references public.app_social_accounts on delete cascade);
alter table public.app_social_accounts enable row level security;
alter table public.app_post_rules enable row level security;
revoke all on public.app_social_accounts,public.app_post_rules from anon,authenticated;
grant select on public.app_social_accounts to authenticated;
grant select,insert,update,delete on public.app_post_rules to authenticated;
grant all on public.app_social_accounts,public.app_post_rules to service_role;
create policy own_accounts on public.app_social_accounts for select to authenticated using(user_id=(select auth.uid()));
create policy own_rules_read on public.app_post_rules for select to authenticated using(user_id=(select auth.uid()));
create policy own_rules_insert on public.app_post_rules for insert to authenticated with check(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto'));
create policy own_rules_update on public.app_post_rules for update to authenticated using(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto')) with check(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto'));
create policy own_rules_delete on public.app_post_rules for delete to authenticated using(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto'));